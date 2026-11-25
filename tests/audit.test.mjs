import assert from 'node:assert/strict';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { audit } from '../scripts/audit-sessions.mjs';

const start = Date.parse('2026-11-01');
const end = Date.parse('2026-11-08');
const row = (type, payload, limit = 0) => JSON.stringify({ type, payload, timestamp: new Date(start + limit * 1000).toISOString() });
const tokens = (total, time) => row('event_msg', { type: 'token_count', info: {
  total_token_usage: { input_tokens: total, cached_input_tokens: 5 },
  last_token_usage: { input_tokens: 999 },
} }, time);

test('Codex aggregate scopes logs, deduplicates sessions and cumulative tokens, and emits only counts', async t => {
  const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'das-audit-test-')));
  t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const repo = path.join(tmp, 'product');
  fs.mkdirSync(repo);
  const create = (name, ...rows) => fs.writeFileSync(path.join(tmp, name + '.jsonl'), rows.join('\n') + '\n');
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
