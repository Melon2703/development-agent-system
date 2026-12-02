import { createHash } from 'node:crypto';
import { createReadStream, lstatSync, readdirSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { createZstdDecompress } from 'node:zlib';
import { run } from '../lib/core.mjs';
import { auditDetail, rowReference, safe as safeIdentifier } from './audit-detail.mjs';

const tokenFields = ['input_tokens', 'cached_input_tokens', 'cache_write_input_tokens',
  'output_tokens', 'reasoning_output_tokens', 'total_tokens'];
const eventFields = ['toolCalls', 'repeatedCalls', 'delegations', 'compactions', 'loggedErrors',
  'loggedFailedCommands', 'userMessages', 'configuredTurns'];
const numeric = value => Number.isSafeInteger(value) && value >= 0;
const timestamp = value => typeof value === 'string' ? Date.parse(value) : NaN;
const label = value => typeof value === 'string' && /^[a-z\d][a-z\d._-]{0,79}$/i.test(value) ? value : 'unknown';
const usage = value => Object.fromEntries(tokenFields.filter(field => numeric(value?.[field])).map(field => [field, value[field]]));
const hasUsage = value => tokenFields.some(field => numeric(value?.[field]));
const sameUsage = (a, b) => hasUsage(a) && tokenFields.every(field => a?.[field] === b?.[field]);
const count = (object, field) => { object[field] = (object[field] ?? 0) + 1; };
const logName = /\.jsonl(\.zst)?$/;

function* files(location) {
  const stat = lstatSync(location);
  if (stat.isFile() && logName.test(location)) yield location;
  if (stat.isDirectory()) {
    for (const entry of readdirSync(location, { withFileTypes: true })) {
      if (entry.isDirectory() || (entry.isFile() && logName.test(entry.name))) yield* files(path.join(location, entry.name));
    }
  }
}

function repositoryScope(repo, recordedRoot) {
  const cache = new Map();
  function identity(cwd) {
    if (typeof cwd !== 'string' || !path.isAbsolute(cwd)) return undefined;
    if (!cache.has(cwd)) {
      let result;
      try {
        const local = realpathSync(cwd);
        const git = run('git', ['rev-parse', '--git-common-dir'], local);
        if (git.status === 0) result = realpathSync(path.resolve(local, git.stdout.trim()));
        else if (/not a git repository/.test(git.stderr)) result = null;
      } catch {
        // The worktree may have moved or been removed since the session.
      }
      cache.set(cwd, result);
    }
    return cache.get(cwd);
  }
  const target = identity(repo);
  if (target === undefined) throw new Error('Cannot resolve the reporting repository.');
  function scope(cwd) {
    const candidate = identity(cwd);
    if (candidate === undefined || target !== null) return candidate === undefined ? undefined : candidate === target;
    const relative = path.relative(repo, realpathSync(cwd));
    return candidate === null && relative !== '..' && !relative.startsWith('..' + path.sep) && !path.isAbsolute(relative);
  }
  return metadata => {
    const commit = metadata.git?.commit_hash;
    const historic = recordedRoot && target !== null && metadata.cwd === recordedRoot &&
      scope(recordedRoot) === undefined && typeof commit === 'string' && /^[a-f\d]{40,64}$/i.test(commit) &&
      run('git', ['merge-base', '--is-ancestor', commit, 'HEAD'], repo).status === 0;
    return cwd => historic && cwd === recordedRoot ? true : scope(cwd);
  };
}

function recordEvents(result, row, calls) {
  const data = row.payload;
  if (row.type === 'compacted') result.compactions++;
  if (row.type === 'response_item' && ['function_call', 'custom_tool_call'].includes(data.type) && typeof data.name === 'string') {
    const digest = createHash('sha256').update(JSON.stringify([data.name, data.arguments ?? data.input ?? null])).digest('hex');
    result.toolCalls++;
    if (calls.has(digest)) result.repeatedCalls++;
    calls.add(digest);
    if (/(?:^|[._])spawn_agent$/.test(data.name)) result.delegations++;
  }
  if (row.type !== 'event_msg') return;
  if (data.type === 'user_message') result.userMessages++;
  if (data.type === 'error') result.loggedErrors++;
  if (data.type === 'exec_command_end' && Number.isInteger(data.exit_code) && data.exit_code !== 0) result.loggedFailedCommands++;
}

function snapshotUsage(info, counters, result, uncertainBaseline, report) {
  const total = info.total_token_usage;
  const last = info.last_token_usage;
  const amounts = {};
  let reset = false;
  let incomplete = false;
  const latestNative = counters.latestNative;
  const pairedNative = latestNative && (
    hasUsage(latestNative.thread_token_usage) && hasUsage(total)
      ? sameUsage(latestNative.thread_token_usage, total)
      : sameUsage(latestNative.usage, last));
  for (const field of tokenFields) {
    const previous = counters.total[field];
    const current = numeric(total?.[field]) ? total[field] : undefined;
    const increment = numeric(last?.[field]) ? last[field] : undefined;
    const interim = counters.interim[field] ?? 0;
    if (current !== undefined) counters.total[field] = current;
    if (current !== undefined && previous !== undefined && current < previous) reset = true;
    if (latestNative) {
      // Native responses are counted separately. Infer no remainder between a
      // native record and a mismatching snapshot: its attribution is unknown.
      const nativeAmount = counters.nativeUsage[field] ?? 0;
      if (!pairedNative || (current !== undefined && current !== (previous ?? 0) + interim + nativeAmount)) incomplete = true;
      if (current === undefined) {
        if (nativeAmount) counters.interim[field] = interim + nativeAmount;
      } else delete counters.interim[field];
      continue;
    }
    if (current === undefined && increment === undefined) continue;
    if (current === undefined) {
      // The next cumulative snapshot already includes this incremental event.
      counters.interim[field] = (counters.interim[field] ?? 0) + increment;
      amounts[field] = increment;
    } else {
      delete counters.interim[field];
      if (previous === undefined && !uncertainBaseline && !interim) amounts[field] = current;
      else if (previous !== undefined && current >= previous + interim) {
        const delta = current - previous - interim;
        if (report && counters.baselineInScope[field] === false && delta !== increment && delta !== 0) {
          // An aggregate crossing the cutoff or a workspace change might
          // include unobserved usage outside the selected scope.
          incomplete = true;
          if (increment !== undefined && increment <= delta) amounts[field] = increment;
        } else amounts[field] = delta;
      }
      else if (previous === undefined && current === interim) amounts[field] = 0;
      else if (increment !== undefined && increment <= current - (previous === undefined ? interim : 0)) {
        amounts[field] = increment;
        if (previous === undefined && current !== increment + interim) incomplete = true;
      }
      else incomplete = true;
    }
  }
  for (const field of tokenFields) {
    if (numeric(total?.[field])) counters.baselineInScope[field] = report;
  }
  if (report && reset) result.decreasingTokenCounters++;
  if (report && incomplete) result.ambiguousTokenSnapshots++;
  counters.latestNative = undefined;
  counters.nativeUsage = {};
  return amounts;
}

function recordContext(context, info, window) {
  const size = numeric(info?.model_context_window) && info.model_context_window > 0 ? info.model_context_window : window;
  if (!size) return;
  context.windows.add(size);
  // Codex uses the last request's total as a proxy for occupied context.
  const latest = info?.last_token_usage?.total_tokens;
  if (!numeric(latest)) return;
  context.samples++;
  context.peakPercent = Math.max(context.peakPercent ?? 0, Math.round(1000 * latest / size) / 10);
}

function activeMilliseconds(intervals) {
  let total = 0;
  let end = -Infinity;
  for (const [from, to] of intervals.sort(([a], [b]) => a - b)) {
    total += Math.max(0, to - Math.max(from, end));
    end = Math.max(end, to);
  }
  return total;
}

function* snapshotLines(snapshot) {
  for (let start = 0; start < snapshot.length;) {
    const end = snapshot.indexOf(10, start);
    if (end < 0) throw new Error('Expected a complete-line input snapshot.');
    yield snapshot.toString('utf8', start, snapshot[end - 1] === 13 ? end - 1 : end);
    start = end + 1;
  }
}

async function session(file, repository, since, until, options) {
  const snapshot = options.snapshots?.get(file);
  const input = snapshot ? null : createReadStream(file);
  const decoder = input && file.endsWith('.zst') ? createZstdDecompress() : null;
  const decoded = decoder && pipeline(input, decoder).then(() => null, error => error);
  const reader = input && createInterface({ input: decoder ?? input, crlfDelay: Infinity });
  const lines = snapshot ? snapshotLines(snapshot) : reader;
  let result;
  let scope;
  let lineNumber = 0;
  let start;
  let currentScope;
  let legacyHistory;
  let inherited;
  let modelWindow;
  let checkpoint;
  let replayedNative;
  let settings;
  let unknownScope = false;
  let changedScope = false;
  const calls = new Set();
  const observedSettings = new Set();
  const snapshots = new Set();
  const nativeResponses = new Map();
  const inputHash = createHash('sha256');
  const counters = { total: {}, interim: {}, baselineInScope: {}, latestNative: undefined, nativeUsage: {} };
  const turns = new Map();
  const turnScopes = new Map();
  const turnSettings = new Map();
  const intervals = [];
  const inPeriod = when => when >= since && when < until;
  const touch = when => {
    result.first = Math.min(result.first, when);
    result.last = Math.max(result.last, when);
  };
  const observe = when => {
    result.firstObserved = Math.min(result.firstObserved, when);
    result.lastObserved = Math.max(result.lastObserved, when);
  };
  function scopeForTurn(turnId) {
    if (turnScopes.has(turnId)) return turnScopes.get(turnId);
    if (turnId && changedScope) return undefined;
    // Older rows can omit the turn ID. Competing workspaces make that
    // fallback ambiguous even when the current workspace is known.
    for (const turn of turns.values()) {
      if (turn.inScope !== currentScope) return undefined;
    }
    return currentScope;
  }
  function observeSettings(observed) {
    if (!observed || observedSettings.has(observed.key)) return;
    observedSettings.add(observed.key);
    if (observed.model !== 'unknown') result.configuredTurns++;
    count(result.models, observed.model);
    count(result.reasoningEfforts, observed.effort);
  }
  try {
    for await (const line of lines) {
      lineNumber++;
      if (!line.trim()) continue;
      inputHash.update(line).update('\n');
      let row;
      try {
        row = JSON.parse(line);
      } catch {
        if (!result) return { unsupported: true };
        result.malformedRows++;
        continue;
      }
      const data = row?.payload;
      const when = timestamp(row?.timestamp);
      if (!result) {
        if (row?.type !== 'session_meta' || typeof data?.id !== 'string' || !data.id) return { unsupported: true };
        if (data.history_mode != null && !['legacy', 'paginated'].includes(data.history_mode)) return { unsupported: true };
        start = timestamp(data.timestamp ?? row.timestamp);
        if (!Number.isFinite(start)) return { unsupported: true };
        const parent = data.parent_thread_id ?? data.source?.subagent?.thread_spawn?.parent_thread_id;
        const role = data.thread_source === 'guardian_review' ? 'approvalReview'
          : parent || data.source?.subagent || data.thread_source === 'subagent' ? 'subagent'
            : data.forked_from_id ? 'fork' : 'root';
        legacyHistory = data.history_mode !== 'paginated' && (role !== 'root' || Boolean(data.forked_from_id));
        inherited = legacyHistory;
        if (options.sessionId && data.id !== options.sessionId) return {};
        if (options.turnIdsBySession && !options.turnIdsBySession.has(data.id)) return {};
        if (options.expectedParents?.has(data.id)) {
          const expected = options.expectedParents.get(data.id);
          if (expected === null ? role !== 'root' : role !== 'subagent' || parent !== expected) {
            return { unverifiedLineage: true };
          }
        }
        if ((options.list || options.sessionId) && start >= until) return {};
        scope = repository(data);
        currentScope = scope(data.cwd);
        if (options.list && !options.sessionId && currentScope === false) return {};
        if (options.list && !options.sessionId && currentScope === undefined) return { unverifiedWorkspace: true };
        result = { id: data.id, role, first: Infinity, last: -Infinity, latest: start, ownRows: 0, matched: false,
          malformedRows: 0, untimedRows: 0, tokenSnapshots: 0, nativeRecords: [], duplicateSnapshots: 0, unsupportedUsageRows: 0,
          decreasingTokenCounters: 0, ambiguousTokenSnapshots: 0, nativeUsageGaps: 0, ambiguousHistoryRows: 0, excludedHistoryRows: 0,
          unresolvedWorkspaceRows: 0, incompleteTurns: 0, completedTurns: 0, abortedTurns: 0, overlappingTurns: 0,
          activeMs: 0, tokens: {},
          models: Object.create(null), reasoningEfforts: Object.create(null),
          context: { windows: new Set(), samples: 0, peakPercent: null },
          ...Object.fromEntries(eventFields.map(field => [field, 0])) };
        result.source = file;
        result.started = start;
        result.initialScope = currentScope;
        result.firstObserved = Infinity;
        result.lastObserved = -Infinity;
        result.parent = safeIdentifier(parent);
        result.forkedFrom = safeIdentifier(data.forked_from_id);
        result.detail = options.detail ? auditDetail(options.limit ?? 200) : null;
        if (currentScope) touch(start);
        continue;
      }
      if (!data || typeof data !== 'object') continue;
      if (!Number.isFinite(when)) {
        result.untimedRows++;
        continue;
      }
      const event = row.type === 'event_msg' ? data.type : null;
      const info = event === 'token_count' ? data.info : null;
      const native = row.type === 'token_usage_record' && data.thread_id === result.id && hasUsage(data.usage);
      if (row.type === 'compacted' && data.latest_token_usage_record) checkpoint = data.latest_token_usage_record;
      if (row.type === 'token_usage_record' && data.thread_id && data.thread_id !== result.id) {
        if (hasUsage(data.thread_token_usage)) checkpoint = data;
        if (currentScope && inPeriod(when)) result.excludedHistoryRows++;
        continue;
      }
      if (inherited && event === 'task_started' && numeric(data.started_at) && data.started_at >= Math.floor(start / 1000)) inherited = false;
      // A fork can replay old rows with new timestamps. Only explicit ownership
      // or a local turn start establishes new work in a legacy fork.
      if (row.type === 'session_meta' || when < start || (inherited && !native)) {
        if (inPeriod(when) && currentScope) count(result, inherited && when >= start && row.type !== 'session_meta' ? 'ambiguousHistoryRows' : 'excludedHistoryRows');
        continue;
      }
      if (native) checkpoint = undefined;
      if (info && checkpoint) {
        const replayed = sameUsage(checkpoint.thread_token_usage, info.total_token_usage) &&
          sameUsage(checkpoint.usage, info.last_token_usage);
        checkpoint = undefined;
        if (replayed) {
          // A resumed window can emit a prior request's counters as an initial snapshot.
          Object.assign(counters.total, usage(info.total_token_usage));
          counters.interim = {};
          for (const field of tokenFields) {
            if (numeric(info.total_token_usage?.[field])) counters.baselineInScope[field] = false;
          }
          if (currentScope && inPeriod(when)) result.excludedHistoryRows++;
          continue;
        }
      }
      if (row.type === 'compacted' && checkpoint?.thread_id && checkpoint.thread_id !== result.id) {
        if (currentScope && inPeriod(when)) result.excludedHistoryRows++;
        continue;
      }
      result.latest = Math.max(result.latest, when);
      result.ownRows++;
      const scheduled = typeof data.turn_id === 'string' ? data.turn_id : '';
      const ref = result.detail && rowReference(lineNumber, when, scheduled);
      if (row.type === 'turn_context') {
        if (data.cwd !== undefined) {
          // A start marker may precede its corresponding context record.
          const nextScope = scope(data.cwd);
          if (nextScope !== currentScope) {
            changedScope = true;
            for (const field of tokenFields) counters.baselineInScope[field] = false;
          }
          currentScope = nextScope;
          if (turns.has(scheduled)) turns.get(scheduled).inScope = currentScope;
          if (scheduled) turnScopes.set(scheduled, currentScope);
        }
        if (numeric(data.model_context_window) && data.model_context_window > 0) modelWindow = data.model_context_window;
        const model = label(data.model);
        const effort = label(data.effort ?? data.reasoning_effort);
        settings = { key: JSON.stringify([scheduled || when, model, effort]), model, effort, modelWindow };
        if (scheduled) turnSettings.set(scheduled, settings);
      }
      if (event === 'task_started' || event === 'turn_started') {
        modelWindow = numeric(data.model_context_window) && data.model_context_window > 0 ? data.model_context_window : undefined;
        settings = undefined;
        if (scheduled && !turnScopes.has(scheduled)) turnScopes.set(scheduled, currentScope);
        turns.set(scheduled, { start: when, inScope: turnScopes.has(scheduled) ? turnScopes.get(scheduled) : currentScope, ref,
          id: scheduled });
        continue;
      }
      const recordedSettings = turnSettings.get(scheduled) ?? settings;
      let rowScope = scopeForTurn(scheduled);
      let unresolvedTurn = false;
      const includedTurns = options.turnIdsBySession?.get(result.id);
      if (includedTurns && rowScope === true) {
        const active = scheduled || (turns.size === 1 ? turns.keys().next().value : '');
        unresolvedTurn = !active;
        rowScope = Boolean(active && includedTurns.has(active));
      }
      const rootTurns = options.rootTurnIdsByChild?.get(result.id);
      if (rootTurns && rowScope === true) {
        unresolvedTurn = !native || typeof data.root_turn_id !== 'string';
        rowScope = !unresolvedTurn && rootTurns.has(data.root_turn_id);
      }
      if (unresolvedTurn && inPeriod(when)) count(result, 'unresolvedTurnRows');
      if (event === 'task_complete' || event === 'turn_complete' || event === 'turn_aborted') {
        const opened = turns.get(scheduled);
        turns.delete(scheduled);
        const from = numeric(data.duration_ms) && data.duration_ms <= when ? when - data.duration_ms : opened?.start;
        if (rowScope === true) {
          if (inPeriod(when)) count(result, event === 'turn_aborted' ? 'abortedTurns' : 'completedTurns');
          if (from === undefined || from > when) {
            if (inPeriod(when)) {
              result.incompleteTurns++;
              result.detail?.turn(ref, { started: null, ended: ref.timestamp, status: 'incomplete',
                boundary: 'end-only' });
            }
          } else if (from < until && when >= since) {
            intervals.push([Math.max(since, start, from), Math.min(until, when)]);
            result.overlappingTurns++;
            result.matched = true;
            touch(Math.max(start, from));
            touch(when);
            result.detail?.turn(ref, { started: new Date(Math.max(start, from)).toISOString(),
              ended: ref.timestamp, status: event === 'turn_aborted' ? 'aborted' : 'completed',
              boundary: numeric(data.duration_ms) && data.duration_ms <= when ? 'duration' : 'paired-start' });
            observeSettings(recordedSettings);
          }
        }
      }
      if (rowScope === undefined && inPeriod(when)) {
        unknownScope = true;
        result.unresolvedWorkspaceRows++;
      }
      const report = rowScope === true && inPeriod(when);
      result.detail?.event(row, ref, result.id, report, line);
      if (rowScope) touch(when);
      if (report) {
        result.matched = true;
        observe(when);
        observeSettings(recordedSettings);
        recordEvents(result, row, calls);
        if (row.type === 'token_usage_record' && !data.thread_id && hasUsage(data.usage)) result.ambiguousTokenSnapshots++;
        if ((row.type === 'token_usage_record' && !hasUsage(data.usage)) ||
          (event === 'token_count' && !hasUsage(info?.total_token_usage) && !hasUsage(info?.last_token_usage))) result.unsupportedUsageRows++;
        if (row.type === 'turn_context') recordContext(result.context, null, modelWindow);
      }
      if (native) {
        const id = typeof data.response_id === 'string' && data.response_id;
        const prior = nativeResponses.get(id);
        if (id && prior) {
          replayedNative = data;
          if (report) {
            result.nativeRecords.push([id, usage(data.usage), prior.report, ref]);
            if (!prior.report || !sameUsage(prior.usage, data.usage)) result.ambiguousTokenSnapshots++;
          }
        } else {
          replayedNative = undefined;
          counters.latestNative = data;
          addUsage(counters.nativeUsage, data.usage);
          if (report && tokenFields.some(field => {
            const total = data.thread_token_usage?.[field];
            return numeric(total) && total !== (counters.total[field] ?? 0) +
              (counters.interim[field] ?? 0) + (counters.nativeUsage[field] ?? 0);
          })) result.nativeUsageGaps++;
          if (id) nativeResponses.set(id, { usage: data.usage, report });
          if (report) {
            if (id) result.nativeRecords.push([id, usage(data.usage), true, ref]);
            else result.ambiguousTokenSnapshots++;
          }
        }
      }
      if (!info || (!hasUsage(info.total_token_usage) && !hasUsage(info.last_token_usage))) continue;
      const replay = replayedNative;
      replayedNative = undefined;
      const key = JSON.stringify([row.timestamp, usage(info.total_token_usage), usage(info.last_token_usage)]);
      if (snapshots.has(key)) {
        if (report) result.duplicateSnapshots++;
        continue;
      }
      snapshots.add(key);
      if (replay && sameUsage(replay.usage, info.last_token_usage) &&
        (!hasUsage(info.total_token_usage) || sameUsage(replay.thread_token_usage, info.total_token_usage))) {
        if (report) {
          result.duplicateSnapshots++;
          // Equal increments without a cumulative anchor can also be distinct requests.
          if (!hasUsage(info.total_token_usage)) result.ambiguousTokenSnapshots++;
        }
        continue;
      }
      if (report) {
        result.tokenSnapshots++;
        recordContext(result.context, info, recordedSettings?.modelWindow ?? modelWindow);
      }
      const needsBaseline = legacyHistory || result.role !== 'root' || start < since || changedScope || result.malformedRows > 0;
      const amounts = snapshotUsage(info, counters, result, needsBaseline, report);
      if (report) {
        addUsage(result.tokens, amounts);
        result.detail?.usage('legacyUsage', ref, amounts, { requestSize: info.last_token_usage?.input_tokens });
      }
    }
    if (decoded) {
      const error = await decoded;
      if (error) throw error;
    }
    if (!result) return { unsupported: true };
    for (const turn of turns.values()) {
      if (options.rootTurnIdsByChild?.has(result.id)
        || options.turnIdsBySession && !options.turnIdsBySession.get(result.id).has(turn.id)) continue;
      if (turn.inScope && turn.start < until && (turn.start >= since || result.last >= since)) {
        result.incompleteTurns++;
        result.matched = true;
        touch(turn.start);
        if (inPeriod(turn.start)) observe(turn.start);
        result.detail?.turn(turn.ref, { started: new Date(turn.start).toISOString(),
          ended: null, status: 'incomplete', boundary: 'start-only' });
      }
    }
    return { ...result, fingerprint: inputHash.digest('hex'), unknownScope, activeMs: activeMilliseconds(intervals) };
  } finally {
    reader?.close();
    input?.destroy();
    decoder?.destroy();
  }
}

function addUsage(target, values) {
  for (const field of tokenFields) {
    if (numeric(values[field])) target[field] = (target[field] ?? 0) + values[field];
  }
}

export async function audit(locations, repo, since, until, options = {}) {
  const sessions = new Map();
  const scope = options.snapshots ? () => options.workspaceScope : repositoryScope(realpathSync(repo), options.recordedRoot);
  let unsupportedLogs = 0;
  let unreadableLogs = 0;
  let duplicates = 0;
  let differingCopies = 0;
  let unverifiedWorkspaces = 0;
  let unverifiedLineage = 0;
  const scopedRepository = options.exactWorkspace ? metadata => {
    const matches = scope(metadata);
    return cwd => cwd === options.exactWorkspace ? matches(cwd) : false;
  } : scope;
  const discovered = new Set(options.snapshots?.keys());
  for (const location of options.snapshots ? [] : locations) {
    try {
      const found = [...files(location)];
      if (!found.length && lstatSync(location).isFile()) unsupportedLogs++;
      for (const file of found) {
        if (options.nativeFilenameId && !path.basename(file).endsWith(`-${options.sessionId}.jsonl`) &&
          !path.basename(file).endsWith(`-${options.sessionId}.jsonl.zst`)) continue;
        discovered.add(path.resolve(file));
      }
    } catch {
      unreadableLogs++;
    }
  }
  for (const file of [...discovered].sort()) {
    let value;
    try {
      value = await session(file, scopedRepository, since, until, options);
    } catch (error) {
      if (options.snapshots) throw error;
      unreadableLogs++;
      continue;
    }
    if (value.unsupported) unsupportedLogs++;
    if (value.unverifiedWorkspace) unverifiedWorkspaces++;
    if (value.unverifiedLineage) unverifiedLineage++;
    if (!value.id) continue;
    const prior = sessions.get(value.id);
    if (prior) {
      duplicates++;
      if (value.fingerprint !== prior.fingerprint) differingCopies++;
    }
    if (!prior || value.latest > prior.latest || (value.latest === prior.latest && value.ownRows > prior.ownRows)) sessions.set(value.id, value);
  }
  const all = [...sessions.values()];
  const matched = all.filter(item => item.matched);
  if (options.turnIdsBySession) {
    matched.sort((a, b) => Number(b.role === 'root') - Number(a.role === 'root'));
  }
  const candidate = item => ({
    id: safeIdentifier(item.id), role: item.role, parent: item.parent, forkedFrom: item.forkedFrom, source: item.source,
    started: new Date(item.started).toISOString(),
    firstObservedInScope: Number.isFinite(item.firstObserved) ? new Date(item.firstObserved).toISOString() : null,
    lastObservedInScope: Number.isFinite(item.lastObserved) ? new Date(item.lastObserved).toISOString() : null,
  });
  if (options.list) return {
    candidates: all.filter(item => item.matched || (item.initialScope && item.started >= since && item.started < until))
      .sort((a, b) => (Number.isFinite(b.lastObserved) ? b.lastObserved : b.started) -
        (Number.isFinite(a.lastObserved) ? a.lastObserved : a.started) || a.id.localeCompare(b.id)).map(candidate),
    unverifiedWorkspaces, unreadableLogs, unsupportedLogs, duplicates, differingCopies,
  };
  const sum = (field, items = matched) => items.reduce((total, item) => total + item[field], 0);
  const responses = new Map();
  let duplicateResponses = 0;
  let conflictingResponses = 0;
  for (const item of matched) {
    for (const [id, amounts, attributable, ref] of item.nativeRecords) {
      if (!attributable || responses.has(id)) {
        duplicateResponses++;
        if (responses.has(id) && !sameUsage(responses.get(id), amounts)) conflictingResponses++;
      } else {
        responses.set(id, amounts);
        addUsage(item.tokens, amounts);
        item.detail?.usage('nativeUsage', ref, amounts, { id, requestSize: amounts.input_tokens });
      }
    }
  }
  const tokens = Object.fromEntries(tokenFields.map(field => {
    const observed = matched.filter(item => item.tokens[field] !== undefined);
    return [field, { count: observed.length ? observed.reduce((n, item) => n + item.tokens[field], 0) : null, sessions: observed.length }];
  }));
  const observedEvents = Object.fromEntries(eventFields.map(field => [field, matched.length ? sum(field) : null]));
  const group = (map, values) => {
    for (const [key, value] of Object.entries(values)) map[key] = (map[key] ?? 0) + value;
    return map;
  };
  const breakdown = field => matched.reduce((map, item) => group(map, item[field]), Object.create(null));
  const context = matched.filter(item => item.context.samples);
  const scopes = matched.map(item => [Math.max(since, item.first), Math.min(until, item.last)]);
  const ambiguousHistoryRows = sum('ambiguousHistoryRows', all);
  const coverageReasons = Object.entries({
    unsupportedLogs, unreadableLogs, unverifiedLineage, differingCopies, conflictingResponses, ambiguousHistoryRows,
    unresolvedWorkspaceRows: sum('unresolvedWorkspaceRows', all),
    unresolvedTurnRows: all.reduce((total, item) => total + (item.unresolvedTurnRows ?? 0), 0),
    malformedRows: sum('malformedRows', all), untimedRows: sum('untimedRows', all),
    decreasingTokenCounters: sum('decreasingTokenCounters'), ambiguousTokenSnapshots: sum('ambiguousTokenSnapshots'),
    unsupportedUsageRows: sum('unsupportedUsageRows'), nativeUsageGaps: sum('nativeUsageGaps'),
    sessionsWithoutTokenUsage: matched.filter(item => !hasUsage(item.tokens)).length,
  }).filter(([, amount]) => amount > 0).map(([reason]) => reason);
  return {
    sessions: matched.length,
    sessionKinds: Object.fromEntries(['root', 'fork', 'subagent', 'approvalReview'].map(role => [role, matched.filter(item => item.role === role).length])),
    duplicates, differingCopies, duplicateResponses, conflictingResponses, unsupportedLogs, unreadableLogs,
    unresolvedWorkspaceLogs: all.filter(item => item.unknownScope).length,
    unresolvedWorkspaceRows: sum('unresolvedWorkspaceRows', all),
    malformedRows: sum('malformedRows', all), untimedRows: sum('untimedRows', all),
    excludedHistoryRows: sum('excludedHistoryRows', all), ambiguousHistoryRows,
    tokenSnapshots: sum('tokenSnapshots'), duplicateSnapshots: sum('duplicateSnapshots'), nativeResponses: responses.size,
    unsupportedUsageRows: sum('unsupportedUsageRows'), nativeUsageGaps: sum('nativeUsageGaps'),
    tokenCoveredSessions: matched.filter(item => hasUsage(item.tokens)).length,
    decreasingTokenCounters: sum('decreasingTokenCounters'), ambiguousTokenSnapshots: sum('ambiguousTokenSnapshots'),
    tokenCoverage: {
      status: !matched.some(item => hasUsage(item.tokens)) ? 'unavailable' : coverageReasons.length ? 'partial' : 'observed',
      reasons: coverageReasons,
    },
    taskCoverage: {
      scope: options.turnIdsBySession ? 'selected-turns' : options.sessionId ? 'single-session' : 'selected-sessions',
      relatedSessions: 'unverified',
    },
    ...(options.expectedParents && { unverifiedLineage }),
    tokens, models: breakdown('models'), reasoningEfforts: breakdown('reasoningEfforts'),
    context: { windows: [...new Set(matched.flatMap(item => [...item.context.windows]))].sort((a, b) => a - b),
      samples: context.reduce((n, item) => n + item.context.samples, 0),
      peakObservedRequestPercent: context.length ? Math.max(...context.map(item => item.context.peakPercent)) : null },
    sessionSpanSeconds: matched.length ? Math.round(scopes.reduce((n, [first, last]) => n + Math.max(0, last - first), 0) / 1000) : null,
    activeTurnSeconds: sum('overlappingTurns') ? Math.round(sum('activeMs') / 1000) : null,
    overlappingTurns: sum('overlappingTurns'), completedTurns: sum('completedTurns'),
    abortedTurns: sum('abortedTurns'), incompleteTurns: sum('incompleteTurns'),
    observedEvents,
    unavailable: ['billing or credits', 'exclusive model compute time', 'verification outcomes', 'confirmed rework or human intervention'],
    ...(options.detail ? {
      window: { since: Number.isFinite(since) ? new Date(since).toISOString() : null,
        untilExclusive: Number.isFinite(until) ? new Date(until).toISOString() : null },
      details: matched.map(item => ({ ...candidate(item), ...item.detail.report() })),
    } : {}),
  };
}

function date(value) {
  const ms = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(value) : NaN;
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== value) throw new Error('Provide dates as YYYY-MM-DD (UTC).');
  return ms;
}

export function boundary(value) {
  if (value.length === 10) return date(value);
  const ms = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value) ? Date.parse(value) : NaN;
  if (!Number.isFinite(ms) || new Date(ms).toISOString() !== value.replace(/(?<=:\d{2})Z$/, '.000Z')) {
    throw new Error('Provide a UTC date or UTC timestamp with seconds and optional milliseconds.');
  }
  return ms;
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    repo: { type: 'string' }, since: { type: 'string' }, until: { type: 'string' },
    session: { type: 'string' }, 'recorded-root': { type: 'string' },
    list: { type: 'boolean' }, detail: { type: 'boolean' }, limit: { type: 'string' },
  } });
  if (!values.repo || (!values.session && (!values.since || !values.until))) {
    throw new Error('Provide --repo DIR and both --since and --until, or --repo DIR and --session ID. Log paths are optional.');
  }
  if (values.session !== undefined && !/^[a-z\d][a-z\d._-]{0,127}$/i.test(values.session)) {
    throw new Error('Provide a valid session ID.');
  }
  if ((values.detail && (!values.session || values.list)) || (values.limit !== undefined && !values.detail)) {
    throw new Error('--detail requires one --session and cannot be combined with --list. --limit requires --detail.');
  }
  const limit = values.limit === undefined ? 200 : Number(values.limit);
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 2000) throw new Error('--limit must be between 1 and 2000.');
  const recordedRoot = values['recorded-root'];
  if (recordedRoot !== undefined && (!path.isAbsolute(recordedRoot) || path.normalize(recordedRoot) !== recordedRoot)) {
    throw new Error('--recorded-root requires the verified, absolute historical workspace path.');
  }
  if (!positionals.length && !values.list && !values.session) {
    throw new Error('Use --list or --session for native discovery, or supply explicit log paths for an aggregate.');
  }
  const since = values.since === undefined ? -Infinity : boundary(values.since);
  const until = values.until === undefined ? Infinity : boundary(values.until);
  if (until <= since) throw new Error('The until date must be after since (exclusive).');
  const nativeRoots = ['sessions', 'archived_sessions'].map(name => path.join(process.env.CODEX_HOME || path.join(homedir(), '.codex'), name));
  const locations = positionals.length ? positionals.map(location => path.resolve(location)) : nativeRoots;
  console.log(JSON.stringify(await audit(locations, values.repo, since, until, {
    list: values.list, detail: values.detail, sessionId: values.session, recordedRoot, limit,
    nativeFilenameId: !positionals.length && values.session,
  }), null, 2));
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.code ? `Audit input could not be opened (${error.code}).` : error.message);
    process.exitCode = 1;
  });
}
