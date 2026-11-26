import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { hash } from '../lib/core.mjs';
import { audit } from '../scripts/audit-sessions.mjs';

const cli = fileURLToPath(new URL('../maintenance/scripts/execution-evidence.mjs', import.meta.url));
const since = '2026-11-01';
const until = '2026-11-02';
const id = 'execution-01';
const native = `native-${id}.jsonl`;
const windowArgs = ['--since', since, '--until', until];
const row = (seconds, type, payload) => JSON.stringify({
  timestamp: new Date(Date.parse(since) + seconds * 1000).toISOString(), type, payload,
}) + '\n';
const event = (seconds, type, turn_id) => row(seconds, 'event_msg', { type, turn_id });
const usage = (seconds, input_tokens, turn_id) => row(seconds, 'token_usage_record', {
  turn_id, thread_id: id, response_id: `response-${seconds}`, usage: { input_tokens },
});

function fixture(t) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'das-evidence-test-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const product = path.join(dir, 'original-product');
  fs.mkdirSync(product);
  const log = path.join(dir, 'source.jsonl');
  const evidence = path.join(dir, 'package');
  const beginning = row(0, 'session_meta', { id, cwd: product }) + event(1, 'task_started', 'in') +
    row(2, 'turn_context', { turn_id: 'in', cwd: product, model: 'fixture', effort: 'medium' }) +
    usage(3, 14, 'in') + row(4, 'event_msg', { type: 'user_message', message: 'private fixture text' });
  const completed = beginning + event(5, 'task_complete', 'in') + event(6, 'task_started', 'out') +
    row(7, 'turn_context', { turn_id: 'out', cwd: path.join(dir, 'foreign') }) + usage(8, 99, 'out') +
    event(9, 'task_complete', 'out');
  fs.mkdirSync(path.join(dir, 'foreign'));
  fs.writeFileSync(log, completed);
  const run = (...args) => JSON.parse(execFileSync(process.execPath, [cli, ...args], { cwd: dir, encoding: 'utf8' }));
  const fail = (expected, ...args) => {
    const result = spawnSync(process.execPath, [cli, ...args], { cwd: dir, encoding: 'utf8' });
    assert.equal(result.status, 1, result.stderr);
    assert.match(result.stderr, expected);
    assert.equal(result.stdout, '');
  };
  const exportArgs = (destination = evidence) => ['export', destination, ...windowArgs, '--workspace', product, '--log', `${id}=${log}`];
  return { dir, product, log, evidence, beginning, completed, run, fail, exportArgs };
}

test('frozen captures are deterministic and relocated replay matches the local audit', async t => {
  const { dir, product, log, evidence, completed, run, fail, exportArgs } = fixture(t);
  const large = (completed + row(10, 'event_msg', { type: 'user_message', message: 'x'.repeat(256) }).repeat(1500))
    .replaceAll('\n', '\r\n');
  fs.writeFileSync(log, large);
  const another = path.join(dir, 'another');
  const copy = path.join(dir, 'new-device');
  const a = run(...exportArgs(), '--status', 'completed');
  const b = run(...exportArgs(another), '--status', 'completed');
  delete a.createdAt;
  delete b.createdAt;
  assert.deepEqual(a, b);
  assert.equal(a.content.sessions[0].capture.sha256, hash(large));
  assert.deepEqual(Object.keys(a.content.coverage), ['native', 'environment', 'execution', 'derived', 'artifacts', 'references']);
  assert.equal(fs.readFileSync(path.join(evidence, native), 'utf8'), large);
  assert.equal(fs.statSync(evidence).mode & 0o777, 0o700);
  assert.equal(fs.statSync(path.join(evidence, native)).mode & 0o777, 0o600);
  fail(/EEXIST/, ...exportArgs());
  const local = await audit([log], product, Date.parse(since), Date.parse(until), { detail: true });
  local.details[0].source = native;
  fs.cpSync(evidence, copy, { recursive: true });
  fs.rmSync(product, { recursive: true });
  fs.rmSync(log);
  const imported = run('audit', copy);
  assert.deepEqual(imported.metrics, JSON.parse(JSON.stringify(local)));
  assert.deepEqual(imported.taskCoverage, {
    scope: 'package-sessions', relatedSessions: 'unverified', unavailableIndexedSessions: [],
  });
  assert.equal(imported.metrics.tokens.input_tokens.count, 14);
  assert.equal(imported.metrics.incompleteTurns, 0);
  assert.equal(run('audit', copy, '--session', id).metrics.sessions, 1);
  fail(/outside the package index/, 'audit', copy, '--session', 'wrong');
});

test('a growing source is captured at the opening cutoff and an unfinished line and turn remain partial', t => {
  const { dir, log, evidence, beginning, run, exportArgs } = fixture(t);
  const tail = '{"unclosed":';
  const original = beginning + tail;
  fs.writeFileSync(log, original);
  const hook = path.join(dir, 'append.cjs');
  fs.writeFileSync(hook, `
    const fs = require('node:fs');
    const read = fs.readSync;
    const source = ${JSON.stringify(log)};
    const stat = fs.statSync(source);
    let appended = false;
    fs.readSync = (fd, ...args) => {
      const current = fs.fstatSync(fd);
      if (!appended && current.ino === stat.ino && current.dev === stat.dev) {
        appended = true;
        fs.appendFileSync(source, 'true}\\n');
      }
      return read(fd, ...args);
    };
    require('node:module').syncBuiltinESMExports();
  `);
  execFileSync(process.execPath, ['--require', hook, cli, ...exportArgs(), '--status', 'interrupted'], { stdio: 'pipe' });
  const result = run('audit', evidence);
  assert.equal(result.manifest.content.scope.status, 'interrupted');
  assert.equal(result.manifest.content.coverage.native.state, 'partial');
  const { capture } = result.manifest.content.sessions[0];
  assert.equal(capture.observedBytes, Buffer.byteLength(original));
  assert.equal(capture.observedSha256, hash(original));
  assert.equal(capture.rows, 5);
  assert.equal(fs.readFileSync(path.join(evidence, native), 'utf8'), beginning);
  assert.equal(fs.readFileSync(log, 'utf8'), original + 'true}\n');
  assert.equal(result.metrics.incompleteTurns, 1);
  assert.equal(result.metrics.activeTurnSeconds, null);
});

test('missing, unsupported, malformed and reviewed derivative evidence stay visible without fabricated metrics', t => {
  const { dir, log, evidence, run, fail, exportArgs } = fixture(t);
  const unsupported = path.join(dir, 'legacy.jsonl');
  const derivative = path.join(dir, 'usage.csv');
  fs.writeFileSync(unsupported, '{"type":"other"}\n');
  fs.writeFileSync(derivative, 'source_id,physical_line,input_tokens\npreflight,7,100\n');
  fs.appendFileSync(log, 'malformed row\n');
  run(...exportArgs(), '--log', `gone=${log}-missing`, '--log', `legacy=${unsupported}`, '--gap', 'references=inaccessible');
  const mixed = run('audit', evidence);
  assert.equal(mixed.manifest.content.coverage.native.state, 'partial');
  assert.deepEqual(mixed.manifest.content.sessions.map(session => session.state), ['available', 'missing', 'unsupported']);
  assert.deepEqual(mixed.taskCoverage.unavailableIndexedSessions, [
    { id: 'gone', state: 'missing' }, { id: 'legacy', state: 'unsupported' },
  ]);
  assert.equal(mixed.manifest.content.coverage.references.state, 'inaccessible');
  assert.deepEqual(mixed.metrics.tokenCoverage, { status: 'partial', reasons: ['malformedRows'] });
  assert.equal(run('audit', evidence, '--session', 'gone').metrics, null);

  const share = path.join(dir, 'share');
  const args = ['export', share, ...windowArgs, '--shareable', '--redacted', 'preflight'];
  fail(/native log/, ...args, '--attach', `artifacts/raw.jsonl=${log}`);
  fail(/reviewed attachments only/, ...exportArgs(share), '--shareable');
  run(...args, '--attach', `derived/usage.csv=${derivative}`);
  const result = run('audit', share);
  assert.equal(result.metrics, null);
  assert.equal(result.manifest.content.coverage.native.state, 'redacted');
  assert.equal(result.manifest.content.coverage.derived.state, 'redacted');
  assert.deepEqual(result.manifest.content.scope.workspaces, []);
  assert.deepEqual(fs.readdirSync(share).sort(), ['derived-usage.csv', 'manifest.json']);
  assert.doesNotMatch(JSON.stringify(result), /private fixture text|original-product/);
});

test('the index rejects unknown schemas, invalid paths, duplicate sessions and bad capture boundaries', t => {
  const { evidence, log, run, fail, exportArgs } = fixture(t);
  fail(/unique lowercase session IDs/, ...exportArgs(), '--missing', id);
  fail(/header/, ...exportArgs().map(value => value === `${id}=${log}` ? `wrong=${log}` : value));
  run(...exportArgs());
  const index = path.join(evidence, 'manifest.json');
  const original = fs.readFileSync(index);
  const change = (edit, error) => {
    const manifest = JSON.parse(original);
    edit(manifest, manifest.content.sessions[0]);
    fs.writeFileSync(index, JSON.stringify(manifest));
    fail(error, 'audit', evidence);
  };
  change(manifest => { manifest.schemaVersion = 2; }, /Unsupported evidence schema/);
  change((manifest, session) => { session.capture.file = '../source.jsonl'; }, /file reference/);
  change((manifest, session) => { session.capture.file = '/native.jsonl'; }, /file reference/);
  change((manifest, session) => { manifest.content.sessions.push(session); }, /Duplicate or unordered session/);
  change((manifest, session) => { session.capture.observedBytes = 0; }, /capture boundary/);
  change(manifest => { manifest.content.coverage.native.state = 'not-applicable'; }, /Invalid coverage report/);
  change(manifest => { manifest.packageId = '0'.repeat(64); }, /fingerprint/);
});

test('shareable evidence rejects recognizable native sources outside the replay format', t => {
  const { dir, product, log, run, fail } = fixture(t);
  const header = row(0, 'session_meta', { id, cwd: product });
  const damaged = Buffer.concat([Buffer.from(header), Buffer.from([0xff, 10])]);
  const newer = row(0, 'session_meta', { id, cwd: product, history_mode: 'future' });
  const share = path.join(dir, 'share');
  const args = ['export', share, ...windowArgs, '--shareable', '--redacted', id,
    '--attach', `derived/observation.csv=${log}`];
  for (const data of [damaged, newer, header.trimEnd()]) {
    fs.writeFileSync(log, data);
    fail(/native log/, ...args);
  }

  fs.writeFileSync(log, 'count\n1\n');
  const manifest = run(...args);
  const [entry] = manifest.content.attachments;
  fs.writeFileSync(path.join(share, entry.file), damaged);
  entry.size = damaged.length;
  entry.sha256 = hash(damaged);
  // Recompute the consistency hash so import reaches the content guard.
  const canonical = value => Array.isArray(value) ? value.map(canonical)
    : value !== null && typeof value === 'object' ? Object.fromEntries(
      Object.keys(value).sort().map(key => [key, canonical(value[key])]),
    ) : value;
  manifest.packageId = hash(JSON.stringify(canonical(manifest.content)));
  fs.writeFileSync(path.join(share, 'manifest.json'), JSON.stringify(manifest));
  fail(/native log/, 'validate', share);
});

test('import refuses damage, unsafe filesystem entries, direct archives and interrupted export', t => {
  const { dir, log, evidence, completed, run, fail, exportArgs } = fixture(t);
  run(...exportArgs());
  const file = path.join(evidence, native);
  fs.writeFileSync(file, completed.replace('private fixture text', 'altered fixture text'));
  fail(/SHA-256 mismatch/, 'audit', evidence);
  fs.unlinkSync(file);
  fail(/missing an indexed file/, 'validate', evidence);
  fs.symlinkSync(log, file);
  fail(/unsafe package entry/, 'validate', evidence);
  fs.unlinkSync(file);
  fs.linkSync(log, file);
  fail(/one link/, 'validate', evidence);
  fs.unlinkSync(file);
  fs.copyFileSync(log, file);
  const extra = path.join(evidence, 'unindexed');
  fs.writeFileSync(extra, 'untrusted extra');
  fail(/Unexpected or unsafe/, 'validate', evidence);
  fs.unlinkSync(extra);
  fs.renameSync(path.join(evidence, 'manifest.json'), path.join(evidence, 'manifest.pending'));
  fail(/ENOENT/, 'validate', evidence);
  const archive = path.join(dir, 'payload.zip');
  fs.writeFileSync(archive, 'archive input');
  fail(/extracted indexed folder/, 'validate', archive);
  const link = path.join(dir, 'directory-link');
  fs.symlinkSync(evidence, link);
  fail(/extracted indexed folder/, 'validate', link);
});

test('export bounds inputs and keeps evidence out of Git worktrees', t => {
  const { product, log, run, fail, exportArgs } = fixture(t);
  execFileSync('git', ['init', '-q'], { cwd: product });
  fail(/outside the Git worktree/, ...exportArgs(path.join(product, 'raw')));
  const fd = fs.openSync(log, 'r+');
  fs.ftruncateSync(fd, 64 * 1024 * 1024 + 1);
  fs.closeSync(fd);
  fail(/byte limit/, ...exportArgs());
  const result = run('export', path.join(product, '..', 'missing'), ...windowArgs, '--missing', id);
  assert.equal(result.content.coverage.native.state, 'missing');
});
