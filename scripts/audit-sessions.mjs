import { createHash } from 'node:crypto';
import { createReadStream, lstatSync, readdirSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const tokenFields = ['input_tokens', 'cached_input_tokens', 'output_tokens', 'reasoning_output_tokens'];
const numeric = value => Number.isSafeInteger(value) && value >= 0;
const timestamp = value => typeof value === 'string' ? Date.parse(value) : NaN;

function* files(location) {
  const stat = lstatSync(location);
  if (stat.isFile() && location.endsWith('.jsonl')) yield location;
  if (stat.isDirectory()) {
    for (const entry of readdirSync(location, { withFileTypes: true })) {
      if (entry.isDirectory() || (entry.isFile() && entry.name.endsWith('.jsonl'))) yield* files(path.join(location, entry.name));
    }
  }
}

async function session(file, repo, since, until) {
  const input = createReadStream(file);
  const lines = createInterface({ input, crlfDelay: Infinity });
  let result;
  const calls = new Set();
  const amounts = {};
  try {
    for await (const line of lines) {
      if (!line.trim()) continue;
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
        if (row?.type !== 'session_meta' || typeof data?.id !== 'string' ||
          typeof data.cwd !== 'string' || !path.isAbsolute(data.cwd)) return { unsupported: true };
        let cwd;
        try {
          cwd = realpathSync(data.cwd);
        } catch {
          cwd = path.resolve(data.cwd);
        }
        const relative = path.relative(repo, cwd);
        const start = timestamp(data.timestamp ?? row.timestamp);
        if (!Number.isFinite(start)) return { unsupported: true };
        if (relative.startsWith('..' + path.sep) || relative === '..' || path.isAbsolute(relative) || start < since || start >= until) return {};
        result = { id: data.id, start, last: start, rows: 0, malformedRows: 0, tokenSnapshots: 0, counterResets: 0,
          toolCalls: 0, repeatedCalls: 0, delegations: 0, compactions: 0, loggedErrors: 0, loggedFailedCommands: 0,
          userMessages: 0, configuredTurns: 0 };
      }
      if (!Number.isFinite(when) || when < since || when >= until || !data) continue;
      result.rows++;
      result.last = Math.max(result.last, when);
      if (row.type === 'compacted') result.compactions++;
      if (row.type === 'turn_context' && typeof data.model === 'string') result.configuredTurns++;
      if (row.type === 'response_item' && ['function_call', 'custom_tool_call'].includes(data.type) && typeof data.name === 'string') {
        const digest = createHash('sha256').update(JSON.stringify([data.name, data.arguments ?? data.input ?? null])).digest('hex');
        result.toolCalls++;
        if (calls.has(digest)) result.repeatedCalls++;
        calls.add(digest);
        if (/(?:^|[._])spawn_agent$/.test(data.name)) result.delegations++;
      }
      if (row.type !== 'event_msg') continue;
      if (data.type === 'user_message') result.userMessages++;
      if (data.type === 'error') result.loggedErrors++;
      if (data.type === 'exec_command_end' && Number.isInteger(data.exit_code) && data.exit_code !== 0) result.loggedFailedCommands++;
      if (data.type !== 'token_count' || !data.info?.total_token_usage) continue;
      result.tokenSnapshots++;
      for (const field of tokenFields) {
        const value = data.info.total_token_usage[field];
        if (!numeric(value)) continue;
        if (amounts[field] !== undefined && amounts[field] > value) result.counterResets++;
        amounts[field] = Math.max(amounts[field] ?? 0, value);
      }
    }
    return result ? { ...result, tokens: amounts } : { unsupported: true };
  } finally {
    lines.close();
    input.destroy();
  }
}

export async function audit(locations, repo, since, until) {
  const sessions = new Map();
  let unsupportedLogs = 0;
  let unreadableLogs = 0;
  let duplicates = 0;
  for (const file of new Set(locations.flatMap(location => [...files(location)]))) {
    let value;
    try {
      value = await session(file, repo, since, until);
    } catch {
      unreadableLogs++;
      continue;
    }
    if (value.unsupported) unsupportedLogs++;
    if (!value.id) continue;
    const prior = sessions.get(value.id);
    if (prior) duplicates++;
    if (!prior || value.last > prior.last || (value.last === prior.last && value.rows > prior.rows)) sessions.set(value.id, value);
  }
  const matched = [...sessions.values()];
  const sum = field => matched.reduce((total, item) => total + item[field], 0);
  const tokens = Object.fromEntries(tokenFields.map(field => {
    const observed = matched.filter(item => item.tokens[field] !== undefined);
    return [field, { count: observed.length ? observed.reduce((n, item) => n + item.tokens[field], 0) : null, sessions: observed.length }];
  }));
  const observedEvents = Object.fromEntries(
    ['toolCalls', 'repeatedCalls', 'delegations', 'compactions', 'loggedErrors', 'loggedFailedCommands', 'userMessages', 'configuredTurns']
      .map(field => [field, matched.length ? sum(field) : null]));
  return {
    sessions: matched.length, duplicates, unsupportedLogs, unreadableLogs, malformedRows: sum('malformedRows'),
    tokenSnapshots: sum('tokenSnapshots'), decreasingTokenCounters: sum('counterResets'), tokens,
    sessionSpanSeconds: matched.length ? Math.round(matched.reduce((n, item) => n + item.last - item.start, 0) / 1000) : null,
    observedEvents,
    unavailable: ['billing or credits', 'active task duration', 'verification outcomes', 'confirmed rework or human intervention'],
  };
}

function date(value) {
  const ms = typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? Date.parse(value) : NaN;
  if (!Number.isFinite(ms) || new Date(ms).toISOString().slice(0, 10) !== value) throw new Error('Provide dates as YYYY-MM-DD (UTC).');
  return ms;
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: {
    repo: { type: 'string' }, since: { type: 'string' }, until: { type: 'string' },
  } });
  if (!values.repo || !positionals.length) throw new Error('Usage: npm run audit:sessions -- --repo DIR --since YYYY-MM-DD --until YYYY-MM-DD LOG_PATH...');
  const since = date(values.since);
  const until = date(values.until);
  if (until <= since) throw new Error('The until date must be after since (exclusive).');
  console.log(JSON.stringify(await audit(positionals.map(location => path.resolve(location)), realpathSync(values.repo), since, until), null, 2));
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch(error => {
    console.error(error.code ? `Audit input could not be opened (${error.code}).` : error.message);
    process.exitCode = 1;
  });
}
