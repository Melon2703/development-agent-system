import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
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
