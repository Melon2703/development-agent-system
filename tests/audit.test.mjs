import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { zstdCompressSync } from 'node:zlib';
import { audit } from '../scripts/audit-sessions.mjs';

const start = Date.parse('2026-11-01');
const end = Date.parse('2026-11-08');
const row = (type, payload, limit = 0) => JSON.stringify({ type, payload, timestamp: new Date(start + limit * 1000).toISOString() });
const tokens = (total, time) => row('event_msg', { type: 'token_count', info: {
  total_token_usage: { input_tokens: total, cached_input_tokens: 5 },
  last_token_usage: { input_tokens: 999 },
} }, time);

function fixture(t) {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'das-audit-test-')));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const repo = path.join(tmp, 'product');
  fs.mkdirSync(repo);
  const create = (name, ...rows) => fs.writeFileSync(path.join(tmp, name + '.jsonl'), rows.join('\n') + '\n');
  return { tmp, repo, create };
}

test('Codex aggregate scopes logs, deduplicates sessions and cumulative tokens, and emits only counts', async t => {
  const { tmp, repo, create } = fixture(t);
  const meta = row('session_meta', { id: 'private-id', cwd: repo });
  const call = time => row('response_item', {
    type: 'function_call', name: 'multi_agent_v1.spawn_agent', arguments: 'private-token-and-product',
  }, time);
  create('short', meta, tokens(8, 1));
  create('long', meta, tokens(8, 1), call(2), call(3), tokens(11, 4), tokens(11, 5),
    row('compacted', {}, 6), row('event_msg', { type: 'error', message: 'private-error' }, 7),
    row('event_msg', { type: 'exec_command_end', exit_code: 1, stdout: 'private-output' }, 8),
    row('event_msg', { type: 'user_message', message: 'private-message' }, 9), 'malformed');
  create('other', row('session_meta', { id: 'other', cwd: repo + '-different' }), tokens(600, 2));
  create('unknown', row('unrecognized', { secret: 'private-content' }));
  fs.symlinkSync(path.join(tmp, 'long.jsonl'), path.join(tmp, 'link.jsonl'));
  const before = fs.readFileSync(path.join(tmp, 'long.jsonl'));
  const result = await audit([tmp], repo, start, end);
  assert.equal(result.sessions, 1);
  assert.equal(result.duplicates, 1);
  assert.equal(result.unsupportedLogs, 1);
  assert.equal(result.malformedRows, 1);
  assert.deepEqual(result.tokens.input_tokens, { count: 11, sessions: 1 });
  assert.deepEqual(result.tokens.reasoning_output_tokens, { count: null, sessions: 0 });
  assert.equal(result.sessionSpanSeconds, 9);
  assert.equal(result.observedEvents.repeatedCalls, 1);
  assert.equal(result.observedEvents.delegations, 2);
  assert.equal(result.observedEvents.compactions, 1);
  assert.equal(result.observedEvents.loggedFailedCommands, 1);
  assert.equal(result.observedEvents.userMessages, 1);
  assert.doesNotMatch(JSON.stringify(result), /private-|short\.jsonl|product/);
  assert.deepEqual(fs.readFileSync(path.join(tmp, 'long.jsonl')), before);
  assert.equal((await audit([tmp], repo, end, end + 86400000)).observedEvents.toolCalls, null);
});

test('resumed rollouts count in-window deltas and explicit increments without adding snapshots twice', async t => {
  const { repo, create, tmp } = fixture(t);
  const usage = input_tokens => ({ input_tokens });
  const snapshot = (time, total, delta) => row('event_msg', { type: 'token_count', info: {
    total_token_usage: total === null ? null : usage(total), last_token_usage: delta === null ? null : usage(delta),
  } }, time);
  create('resumed', row('session_meta', { id: 'resumed', cwd: repo }, -100), snapshot(-50, 100, 100),
    snapshot(0, 112, 12), snapshot(1, 112, 12), snapshot(2, null, 3), snapshot(2, null, 3),
    snapshot(3, 117, 2), snapshot(4, 4, 4), snapshot(5, 2, null), snapshot(6, 3, 1),
    snapshot((end - start) / 1000, 300, 297));
  create('missing-baseline', row('session_meta', { id: 'missing-baseline', cwd: repo }, -10), snapshot(3, 500, null));
  const result = await audit([tmp], repo, start, end);
  assert.equal(result.sessions, 2);
  assert.equal(result.tokenSnapshots, 8);
  assert.equal(result.decreasingTokenCounters, 2);
  assert.equal(result.ambiguousTokenSnapshots, 2);
  assert.deepEqual(result.tokens.input_tokens, { count: 22, sessions: 1 });
});

test('native response records attribute linked worktrees and exclude copied history and nested repositories', async t => {
  const { repo, create, tmp } = fixture(t);
  const worktree = path.join(tmp, 'linked');
  const nested = path.join(repo, 'nested');
  const unknown = path.join(tmp, 'removed');
  const git = (args, cwd = repo) => execFileSync('git', args, { cwd, stdio: 'pipe' });
  git(['init', '-q']);
  git(['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', 'commit', '--allow-empty', '-qm', 'fixture']);
  git(['worktree', 'add', '-qb', 'linked', worktree]);
  fs.mkdirSync(nested);
  git(['init', '-q'], nested);
  const event = (type, time, fields = {}) => row('event_msg', { type, ...fields }, time);
  const meta = (id, cwd, time, fields = {}) => row('session_meta', { id, cwd, history_mode: 'paginated', ...fields }, time);
  const native = (thread_id, response_id, amount, time) => row('token_usage_record', {
    thread_id, response_id, usage: { input_tokens: amount, total_tokens: amount },
  }, time);
  const snapshot = event('token_count', 4, { info: {
    last_token_usage: { input_tokens: 20, total_tokens: 20 }, total_token_usage: { input_tokens: 200, total_tokens: 200 },
  } });
  const context = (turn_id, cwd, time) => row('turn_context', { turn_id, cwd, model: 'test-model', effort: 'high' }, time);
  const main = [meta('parent', repo, -10), event('task_started', -5, { turn_id: 'turn1', model_context_window: 100 }),
    context('turn1', worktree, -4), native('parent', 'response-1', 20, 3), snapshot,
    event('task_complete', 10, { turn_id: 'turn1' }), event('task_started', 20, { turn_id: 'foreign' }),
    context('foreign', nested, 21), native('parent', 'response-2', 900, 22),
    event('task_complete', 30, { turn_id: 'foreign' })];
  create('parent', ...main);
  create('duplicate', ...main.slice(0, 5));
  create('subagent', meta('child', worktree, 1, { source: { subagent: { thread_spawn: { parent_thread_id: 'parent' } } } }),
    row('compacted', { latest_token_usage_record: {
      thread_id: 'parent', usage: { input_tokens: 20, total_tokens: 20 },
      thread_token_usage: { input_tokens: 200, total_tokens: 200 },
    } }, 2),
    native('parent', 'response-1', 20, 3), snapshot, context('child-turn', worktree, 4), native('child', 'response-3', 12, 5),
    native('child', 'response-3', 12, 5), row('compacted', {}, 6));
  create('nested', meta('nested', nested, 2), native('nested', 'response-nested', 700, 10));
  create('removed', meta('removed', unknown, 2), native('removed', 'response-removed', 700, 10));
  const result = await audit([tmp], repo, start, end);
  assert.equal(result.sessions, 2);
  assert.equal(result.duplicates, 1);
  assert.equal(result.duplicateResponses, 1);
  assert.equal(result.excludedHistoryRows, 3);
  assert.equal(result.unresolvedWorkspaceLogs, 1);
  assert.equal(result.nativeResponses, 2);
  assert.equal(result.sessionKinds.subagent, 1);
  assert.equal(result.observedEvents.compactions, 1);
  assert.deepEqual(result.tokens.input_tokens, { count: 32, sessions: 2 });
  assert.deepEqual({ ...result.models }, { 'test-model': 2 });
  assert.deepEqual({ ...result.reasoningEfforts }, { high: 2 });
  assert.deepEqual(result.context, { windows: [100], samples: 1, peakObservedRequestPercent: 20 });
  assert.equal(result.activeTurnSeconds, 10);
  assert.equal(result.sessionSpanSeconds, 15);
});

test('legacy fork history stays excluded and compressed logs are read without writing output files', async t => {
  const { repo, create, tmp } = fixture(t);
  const meta = row('session_meta', { id: 'fork', forked_from_id: 'parent', cwd: repo }, 10);
  const begin = (startTime, rowTime) => row('event_msg', { type: 'task_started', turn_id: 'turn',
    started_at: start / 1000 + startTime }, rowTime);
  const snapshot = row('event_msg', { type: 'token_count', info: {
    total_token_usage: { input_tokens: 516 }, last_token_usage: { input_tokens: 16 },
  } }, 20);
  const rows = [meta, row('session_meta', { id: 'parent', cwd: repo }, 11),
    begin(2, 12), tokens(500, 13), begin(15, 15), snapshot,
    row('event_msg', { type: 'turn_aborted', turn_id: 'turn' }, 25)];
  const compressed = zstdCompressSync(rows.join('\n') + '\n');
  const file = path.join(tmp, 'fork.jsonl.zst');
  fs.writeFileSync(file, compressed);
  create('unproven', meta.replace('"fork"', '"unproven"'), begin(2, 12), tokens(500, 13));
  fs.writeFileSync(path.join(tmp, 'bad.jsonl.zst'), 'invalid input');
  const result = await audit([tmp, path.join(tmp, 'missing')], repo, start, end);
  assert.equal(result.sessions, 1);
  assert.equal(result.sessionKinds.fork, 1);
  assert.equal(result.ambiguousHistoryRows, 4);
  assert.equal(result.unreadableLogs, 2);
  assert.deepEqual(result.tokens.input_tokens, { count: 16, sessions: 1 });
  assert.equal(result.activeTurnSeconds, 10);
  assert.deepEqual(fs.readFileSync(file), compressed);
});

const totals = total_tokens => ({ input_tokens: total_tokens, total_tokens });
const snapshot = (time, total, last) => row('event_msg', { type: 'token_count', info: {
  total_token_usage: total === null ? null : totals(total), last_token_usage: totals(last),
} }, time);

test('nonadjacent incremental replay does not add usage or collapse later equal increments', async t => {
  const { repo, tmp, create } = fixture(t);
  const replay = snapshot(1, null, 10);
  const meta = row('session_meta', { id: 'replay', cwd: repo });
  create('replay', meta, replay, snapshot(2, null, 7), replay);
  const result = await audit([tmp], repo, start, end);
  assert.equal(result.tokens.total_tokens.count, 17);
  assert.equal(result.duplicateSnapshots, 1);
  create('replay', meta, replay, snapshot(2, null, 7), replay, snapshot(3, null, 10));
  assert.equal((await audit([tmp], repo, start, end)).tokens.total_tokens.count, 27);
});

test('a matching last increment cannot make an unpaired native and cumulative gap complete', async t => {
  const { repo, tmp, create } = fixture(t);
  const meta = row('session_meta', { id: 'mixed', cwd: repo });
  const native = row('token_usage_record', {
    thread_id: 'mixed', response_id: 'response', usage: totals(10), thread_token_usage: totals(110),
  }, 2);
  create('mixed', meta, snapshot(1, 100, 100), native, snapshot(3, 120, 10));
  const partial = await audit([tmp], repo, start, end);
  assert.equal(partial.tokens.total_tokens.count, 110);
  assert.deepEqual(partial.tokenCoverage, { status: 'partial', reasons: ['ambiguousTokenSnapshots'] });
  create('mixed', meta, snapshot(1, 100, 100), native, snapshot(2, 110, 10), snapshot(3, 120, 10));
  const paired = await audit([tmp], repo, start, end);
  assert.equal(paired.tokens.total_tokens.count, 120);
  assert.deepEqual(paired.tokenCoverage, { status: 'observed', reasons: [] });
});

test('a cumulative anchor keeps native usage accounted across incremental-only snapshots', async t => {
  const { repo, tmp, create } = fixture(t);
  const meta = row('session_meta', { id: 'interim', cwd: repo });
  const native = fields => row('token_usage_record', {
    thread_id: 'interim', response_id: 'response', usage: totals(10), ...fields,
  }, 2);
  create('interim', meta, snapshot(1, 100, 100), native({}), snapshot(2, null, 10), snapshot(3, 120, 10));
  const paired = await audit([tmp], repo, start, end);
  assert.equal(paired.tokens.total_tokens.count, 120);
  assert.equal(paired.tokenCoverage.status, 'observed');
  create('interim', meta, native({ thread_token_usage: totals(110) }), snapshot(2, 110, 10));
  const missingBaseline = await audit([tmp], repo, start, end);
  assert.equal(missingBaseline.tokens.total_tokens.count, 10);
  assert.equal(missingBaseline.tokenCoverage.status, 'partial');
  create('interim', meta, native({}), snapshot(2, null, 10), snapshot(3, 10, 10));
  assert.equal((await audit([tmp], repo, start, end)).tokens.total_tokens.count, 10);
});

test('disagreement in native-only counters is explicitly partial', async t => {
  const { repo, tmp, create } = fixture(t);
  const meta = row('session_meta', { id: 'native-only', cwd: repo });
  const native = (time, amount, total) => row('token_usage_record', {
    thread_id: 'native-only', response_id: 'response-' + time, usage: totals(amount), thread_token_usage: totals(total),
  }, time);
  create('native-only', meta, native(1, 100, 100), native(2, 10, 120));
  const result = await audit([tmp], repo, start, end);
  assert.equal(result.tokens.total_tokens.count, 110);
  assert.deepEqual(result.tokenCoverage, { status: 'partial', reasons: ['nativeUsageGaps'] });
});

test('a repeated native response cannot add usage through a replayed companion snapshot', async t => {
  const { repo, tmp, create } = fixture(t);
  const meta = row('session_meta', { id: 'native-replay', cwd: repo });
  const native = time => row('token_usage_record', {
    thread_id: 'native-replay', response_id: 'response', usage: totals(10), thread_token_usage: totals(10),
  }, time);
  create('native-replay', meta, native(1), snapshot(1, null, 10), native(2), snapshot(2, null, 10));
  const result = await audit([tmp], repo, start, end);
  assert.equal(result.tokens.total_tokens.count, 10);
  assert.equal(result.duplicateResponses, 1);
  assert.equal(result.tokenCoverage.status, 'partial');
});

test('a cutoff replay stays outside the window and duration is separate from completion', async t => {
  const { repo, tmp, create } = fixture(t);
  const native = time => row('token_usage_record', {
    thread_id: 'cutoff', response_id: 'response', usage: totals(10), thread_token_usage: totals(10),
  }, time);
  create('cutoff', row('session_meta', { id: 'cutoff', cwd: repo }, -10),
    row('event_msg', { type: 'task_started', turn_id: 'open' }, -8), native(-1), native(1),
    row('event_msg', { type: 'task_complete', turn_id: 'open' }, (end - start) / 1000));
  const result = await audit([tmp], repo, start, end);
  assert.equal(result.tokens.total_tokens.count, null);
  assert.equal(result.duplicateResponses, 1);
  assert.equal(result.tokenCoverage.status, 'unavailable');
  assert.equal(result.overlappingTurns, 1);
  assert.equal(result.completedTurns, 0);
  assert.equal(result.activeTurnSeconds, (end - start) / 1000);
});

test('local discovery lists bounded product activity from both native roots and verifies explicit IDs', async t => {
  const { repo, tmp } = fixture(t);
  const native = path.join(tmp, 'sessions');
  const archived = path.join(tmp, 'archived_sessions');
  const foreign = path.join(tmp, 'foreign');
  for (const directory of [native, archived, foreign]) fs.mkdirSync(directory);
  const save = (directory, id, ...rows) => {
    const file = path.join(directory, `rollout-fixture-${id}.jsonl`);
    fs.writeFileSync(file, rows.join('\n') + '\n');
    return file;
  };
  const meta = (id, cwd, fields = {}) => row('session_meta', { id, cwd, ...fields }, -10);
  const current = save(native, 'current', meta('current', repo), snapshot(4, 10, 10), snapshot(60, 12, 2));
  save(archived, 'review', meta('review', repo, { thread_source: 'guardian_review', parent_thread_id: 'current',
    history_mode: 'paginated' }), snapshot(5, 5, 5));
  save(archived, 'fork', meta('fork', repo, { forked_from_id: 'current', history_mode: 'paginated' }), snapshot(3, 7, 7));
  save(native, 'mismatch', meta('other-id', foreign), 'intentionally unparsed body');
  save(native, 'gone', meta('gone', path.join(tmp, 'gone')), 'intentionally unparsed body');

  const cli = (...args) => JSON.parse(execFileSync(process.execPath,
    [fileURLToPath(new URL('../scripts/audit-sessions.mjs', import.meta.url)), '--repo', repo, ...args],
    { env: { ...process.env, CODEX_HOME: tmp }, stdio: ['ignore', 'pipe', 'pipe'] }));
  const list = cli('--list', '--since', '2026-11-01', '--until', '2026-11-01T00:00:10.000Z');
  assert.deepEqual(list.candidates.map(({ id, role, parent, forkedFrom }) => [id, role, parent, forkedFrom]), [
    ['review', 'approvalReview', 'current', null], ['current', 'root', null, null], ['fork', 'fork', null, 'current'],
  ]);
  assert.equal(list.candidates[1].lastObservedInScope, '2026-11-01T00:00:04.000Z');
  assert.equal(list.unverifiedWorkspaces, 1);
  assert.equal(cli('--session', 'mismatch', '--detail').sessions, 0);
  assert.equal(cli('--session', 'missing', '--detail').tokenCoverage.status, 'unavailable');
  assert.equal(cli('--session', 'current', '--detail').details[0].source, current);
  assert.equal(cli('--session', 'review', '--detail').details[0].role, 'approvalReview');
  assert.throws(() => cli('--session', 'current', '--detail', '--until', '2026-11-31T00:00:00Z'),
    /UTC timestamp/);
});

test('a relocated workspace requires the exact corroborated historical root and an ancestral commit', async t => {
  const { repo, tmp, create } = fixture(t);
  const historical = path.join(tmp, 'removed');
  const git = (...args) => execFileSync('git', args, { cwd: repo, stdio: 'pipe', encoding: 'utf8' }).trim();
  git('init', '-q');
  git('-c', 'user.name=test', '-c', 'user.email=test@example.invalid', 'commit', '--allow-empty', '-qm', 'fixture');
  const sha = git('rev-parse', 'HEAD');
  const meta = commit_hash => row('session_meta', { id: 'moved', cwd: historical, git: { commit_hash } });
  const withRoot = () => audit([tmp], repo, start, end, { sessionId: 'moved', detail: true, recordedRoot: historical });
  create('moved', meta('a'.repeat(40)), snapshot(1, 3, 3));
  assert.equal((await withRoot()).sessions, 0);
  create('moved', meta(sha), snapshot(1, 3, 3),
    row('turn_context', { cwd: path.join(historical, 'unknown-child'), turn_id: 'foreign' }, 2), snapshot(3, 10, 7));
  assert.equal((await audit([tmp], repo, start, end)).sessions, 0);
  assert.equal((await withRoot()).tokens.total_tokens.count, 3);
  fs.mkdirSync(historical);
  assert.equal((await withRoot()).sessions, 0);
});

test('focused detail is bounded, deduplicated, and keeps unknown usage and interrupted turns explicit', async t => {
  const { tmp, repo, create } = fixture(t);
  const meta = row('session_meta', { id: 'task', cwd: repo });
  const event = (type, time, fields) => row('event_msg', { type, ...fields }, time);
  const native = (response_id, time, usage) => row('token_usage_record', {
    thread_id: 'task', turn_id: 'working', response_id, usage,
  }, time);
  const call = (type, time, fields) => row('response_item', { type, ...fields }, time);
  const item = (time, fields, thread_id = 'task') => event('item_completed', time, { turn_id: 'working',
    thread_id, item: { arguments: 'secret-tool-argument', ...fields } });
  const browserFailure = { type: 'McpToolCall', id: 'browser', tool: 'new_page', result: { isError: true } };
  const usage = { input_tokens: 9, cached_input_tokens: 7, output_tokens: 3, reasoning_output_tokens: 1, total_tokens: 12 };
  create('task', meta, event('task_started', 1, { turn_id: 'working' }),
    call('message', 2, { role: 'user', content: 'secret-user-text' }),
    native('first', 3, usage), native('first', 3, usage), native('second', 4, { input_tokens: 15, output_tokens: 2 }),
    call('function_call', 5, { name: 'wait', arguments: 'secret-wait' }),
    call('function_call_output', 6, { output: 'secret-output' }),
    item(7, browserFailure), item(8, browserFailure),
    item(9, { ...browserFailure, id: 'foreign' }, 'unrelated'),
    item(10, { type: 'CommandExecution', id: 'tdd', status: 'failed', exit_code: 1 }),
    item(11, { type: 'CommandExecution', id: 'unknown-status', aggregated_output: 'error' }),
    event('thread_goal_updated', 12, { goal: { threadId: 'task', status: 'paused',
      tokensUsed: 3, tokenBudget: 20, timeUsedSeconds: 2, objective: 'secret-objective' } }),
    row('token_usage_record', { thread_id: 'task', response_id: 'unsupported', usage: { unrecognized: true } }, 13));
  const scoped = await audit([tmp], repo, start, end, { sessionId: 'task', detail: true, limit: 1 });
  const [detail] = scoped.details;
  assert.equal(scoped.activeTurnSeconds, null);
  assert.equal(scoped.incompleteTurns, 1);
  assert.equal(scoped.unsupportedUsageRows, 1);
  assert.equal(scoped.observedEvents.loggedErrors, 0);
  assert.equal(scoped.nativeResponses, 2);
  assert.equal(detail.nativeResponses, 2);
  assert.equal(detail.legacyUsageRecords, 0);
  assert.deepEqual(scoped.taskCoverage, { scope: 'single-session', relatedSessions: 'unverified' });
  assert.equal(detail.records.nativeUsage.rows[0].line, 4);
  assert.equal(detail.records.nativeUsage.rows[0].uncachedPlusOutput, 5);
  assert.equal(detail.records.nativeUsage.omitted, 1);
  assert.deepEqual(detail.derivedUsage.uncachedPlusOutput, { count: null, missingUnits: 1 });
  assert.equal(detail.records.turns.rows[0].status, 'incomplete');
  assert.equal(detail.records.turns.rows[0].line, 2);
  assert.equal(detail.records.goalUpdates.rows[0].chargedTokens, 3);
  assert.equal(detail.records.failures.count, 2);
  assert.equal(detail.records.failures.rows[0].resultError, true);
  assert.equal(detail.records.failures.omitted, 1);
  assert.equal(detail.commandCompletions, 2);
  assert.equal(detail.mcpCompletions, 1);
  assert.equal(detail.waitCalls, 1);
  assert.equal(detail.largestToolOutputRow.line, 8);
  assert.doesNotMatch(JSON.stringify(scoped), /secret-|unrecognized|aggregated_output/);
  const cutoff = await audit([tmp], repo, start + 8000, start + 10000, { sessionId: 'task', detail: true });
  assert.equal(cutoff.details[0].records.failures.count, 0);
});

test('interleaved token events follow their recorded turn workspace and settings', async t => {
  const { repo, tmp, create } = fixture(t);
  const foreign = path.join(tmp, 'foreign');
  fs.mkdirSync(foreign);
  const context = (turn_id, cwd, time) => row('turn_context', { turn_id, cwd, model: turn_id }, time);
  const native = (turn_id, time, amount) => row('token_usage_record', {
    turn_id, thread_id: 'switch', response_id: turn_id, usage: totals(amount),
  }, time);
  create('switch', row('session_meta', { id: 'switch', cwd: repo }),
    context('product', repo, 1), context('external', foreign, 2),
    native('product', 3, 11), context('returned', repo, 4), native('external', 5, 100));
  const result = await audit([tmp], repo, start, end, { detail: true, sessionId: 'switch' });
  assert.equal(result.tokens.total_tokens.count, 11);
  assert.equal(result.details[0].records.nativeUsage.rows[0].turn, 'product');
  assert.deepEqual({ ...result.models }, { product: 1, returned: 1 });
});

test('interleaved starts bind usage and completion and withhold ambiguous attribution', async t => {
  const { repo, tmp, create } = fixture(t);
  const foreign = path.join(tmp, 'foreign');
  fs.mkdirSync(foreign);
  const context = (turn_id, cwd, time) => row('turn_context', { turn_id, cwd }, time);
  const event = (type, turn_id, time) => row('event_msg', { type, turn_id }, time);
  const native = (turn_id, amount, time) => row('token_usage_record', {
    turn_id, thread_id: 'interleaved', response_id: `response-${time}`, usage: totals(amount),
  }, time);
  create('interleaved', row('session_meta', { id: 'interleaved', cwd: repo }),
    event('task_started', 'product', 1), context('other', foreign, 2),
    event('task_started', 'foreign', 3), native('product', 11, 4),
    event('task_complete', 'product', 5), context('returned', repo, 6),
    native('foreign', 100, 7), native(undefined, 200, 8),
    event('task_complete', 'foreign', 9), native('unbound', 300, 10),
    context('unresolvable', path.join(tmp, 'absent'), 11), native('unresolvable', 400, 12));
  const result = await audit([tmp], repo, start, end, { detail: true });
  assert.equal(result.completedTurns, 1);
  assert.equal(result.nativeResponses, 1);
  assert.equal(result.tokens.total_tokens.count, 11);
  assert.equal(result.details[0].records.nativeUsage.rows[0].turn, 'product');
  assert.equal(result.unresolvedWorkspaceRows, 4);
  assert.equal(result.tokenCoverage.status, 'partial');
  assert.ok(result.tokenCoverage.reasons.includes('unresolvedWorkspaceRows'));
});

test('zero-delta legacy records stay distinct from native model responses', async t => {
  const { repo, tmp, create } = fixture(t);
  const amounts = totals(11);
  const snapshot = time => row('event_msg', { type: 'token_count',
    info: { total_token_usage: amounts, last_token_usage: amounts } }, time);
  create('mixed', row('session_meta', { id: 'mixed', cwd: repo }),
    row('token_usage_record', {
      thread_id: 'mixed', response_id: 'native', usage: amounts, thread_token_usage: amounts,
    }, 1), snapshot(2), snapshot(3));
  const result = await audit([tmp], repo, start, end, { detail: true });
  const [detail] = result.details;
  assert.equal(result.tokens.total_tokens.count, 11);
  assert.equal(result.nativeResponses, 1);
  assert.equal(detail.nativeResponses, 1);
  assert.equal(detail.legacyUsageRecords, 1);
  assert.equal(detail.zeroDeltaLegacyRecords, 1);
  assert.equal(detail.usageUnits, 2);
});

test('unpaired completions use their turn workspace and keep raw metadata out of locators', async t => {
  const { repo, tmp, create } = fixture(t);
  const foreign = path.join(tmp, 'foreign');
  fs.mkdirSync(foreign);
  const context = (turn_id, cwd, time) => row('turn_context', { turn_id, cwd }, time);
  const completion = (turn_id, duration_ms, time) => row('event_msg',
    { type: 'task_complete', turn_id, duration_ms }, time);
  const privateText = 'private fixture / path';
  create('scope', row('session_meta', {
    id: 'scoped', cwd: repo, history_mode: 'paginated', parent_thread_id: privateText, forked_from_id: 'valid-fork',
  }), context('product', repo, 1), context('foreign', foreign, 2), completion('product', 1000, 3),
  context('unknown', path.join(tmp, 'gone'), 4), context('product', repo, 5),
  completion('foreign', 2000, 6), completion('unknown', 3000, 7));
  const report = await audit([tmp], repo, start, end, { detail: true, sessionId: 'scoped' });
  assert.equal(report.completedTurns, 1);
  assert.equal(report.overlappingTurns, 1);
  assert.equal(report.activeTurnSeconds, 1);
  assert.deepEqual(report.details[0].records.turns.rows.map(turn => turn.turn), ['product']);
  assert.equal(report.details[0].parent, null);
  assert.equal(report.details[0].forkedFrom, 'valid-fork');

  create('others', row('session_meta', { id: privateText, cwd: repo, forked_from_id: privateText }),
    row('event_msg', { type: 'user_message' }, 1));
  const discovery = await audit([path.join(tmp, 'others.jsonl')], repo, start, end, { list: true });
  assert.equal(discovery.candidates.length, 1);
  assert.equal(discovery.candidates[0].id, null);
  assert.equal(discovery.candidates[0].forkedFrom, null);
  assert.doesNotMatch(JSON.stringify(discovery), /private fixture/);
});
