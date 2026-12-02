import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import test from 'node:test';

const config = { enabled: true, project: 'project-a', mode: 'fixture', fixture: 'case-a',
  owner: 'owner-a', candidate: 'a'.repeat(64) };
const agent = { via: 'agent' };
const body = 'Fixture product idea\n';
const input = { kind: 'framing-input', path: 'idea.md', revision: '1',
  sha256: createHash('sha256').update(body).digest('hex') };

function event(id, task, revision, artifact = input) {
  return { id, project: config.project, mode: config.mode, fixture: config.fixture, task,
    expectedRevision: revision, type: 'prepare', data: {
      stage: 'product-framing', objective: 'Frame the idea', input: artifact, depth: 'major',
      scope: 'checkout', track: 'greenfield', lane: task,
    } };
}

function sandbox(t) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'das-pilot-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  writeFileSync(join(root, 'idea.md'), body);
  return root;
}

test('restart reads one checkpoint and returns exact previous receipt for a replay', async t => {
  const { initializeCheckpoint, openCheckpoint } = await import('../pilot/lib/checkpoint.mjs');
  const root = sandbox(t);
  const submitted = event('event-a', 'task-a', 0);
  const { receipt } = initializeCheckpoint(root, config).apply(submitted, agent);
  const reopened = openCheckpoint(root, config);
  assert.deepEqual(reopened.apply(submitted, agent), { receipt, replay: true });
  assert.equal(reopened.read().tasks['task-a'].status, 'waiting_launch');
  assert.throws(() => reopened.apply(event('event-b', 'task-b', 0), agent), /Stale/);
  assert.equal(reopened.read().revision, 1);
});

test('S09 missing or corrupt checkpoint holds and never reinitializes over prior state', async t => {
  const { initializeCheckpoint, openCheckpoint } = await import('../pilot/lib/checkpoint.mjs');
  const root = sandbox(t);
  const checkpoint = join(root, '.das-pilot', 'checkpoint.json');
  const store = initializeCheckpoint(root, config);
  const original = readFileSync(checkpoint);
  assert.throws(() => openCheckpoint(root, { ...config, project: 'other' }), /mismatch/);
  rmSync(checkpoint);
  assert.throws(() => openCheckpoint(root, config), /hold for recovery/);
  assert.throws(() => initializeCheckpoint(root, config), /EEXIST/);
  writeFileSync(checkpoint, '{"incomplete":true}', { mode: 0o600 });
  assert.throws(() => store.read(), /corrupt/);
  const edited = JSON.parse(original);
  edited.state.revision = 9;
  writeFileSync(checkpoint, JSON.stringify(edited));
  assert.throws(() => store.read(), /checksum mismatch/);
  writeFileSync(checkpoint, original);
  assert.equal(store.read().revision, 0);
});

test('checkpoint validates actual artifact bytes and refuses unsafe or oversized local references', async t => {
  const { initializeCheckpoint } = await import('../pilot/lib/checkpoint.mjs');
  const root = sandbox(t);
  const outside = sandbox(t);
  const store = initializeCheckpoint(root, config);
  const checkpoint = join(root, '.das-pilot', 'checkpoint.json');
  const before = readFileSync(checkpoint);
  symlinkSync(join(outside, 'idea.md'), join(root, 'escape.md'));
  writeFileSync(join(root, 'large.md'), Buffer.alloc(1024 * 1024 + 1));
  for (const [path, failure] of [
    ['../idea.md', /Unsafe/], ['.das-pilot/checkpoint.json', /Unsafe/],
    ['escape.md', /Unsafe/], ['large.md', /size limit/], ['missing.md', /Missing or stale/],
  ]) {
    assert.throws(() => store.apply(event('event-a', 'task-a', 0, { ...input, path }), agent), failure);
  }
  writeFileSync(join(root, 'idea.md'), 'changed');
  assert.throws(() => store.apply(event('event-a', 'task-a', 0), agent), /Missing or stale/);
  assert.deepEqual(readFileSync(checkpoint), before);
});

const childWorker = `
  import fs from 'node:fs';
  import { syncBuiltinESMExports } from 'node:module';
  const [url, root, configJson, eventJson, boundary] = process.argv.slice(1);
  const rename = fs.renameSync;
  if (boundary) {
    fs.renameSync = function (...args) {
      if (boundary === 'after') rename(...args);
      fs.writeSync(1, 'paused\\n');
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10000);
      throw new Error('Fault harness timed out');
    };
    syncBuiltinESMExports();
  }
  const { openCheckpoint } = await import(url);
  try {
    const result = openCheckpoint(root, JSON.parse(configJson)).apply(JSON.parse(eventJson), { via: 'agent' });
    console.log(result.receipt.revision);
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
`;

async function startChild(t, root, event, boundary = '') {
  const { spawn } = await import('node:child_process');
  const { once } = await import('node:events');
  const url = new URL('../pilot/lib/checkpoint.mjs', import.meta.url).href;
  const child = spawn(process.execPath, ['--input-type=module', '--eval', childWorker, url, root,
    JSON.stringify(config), JSON.stringify(event), boundary], { stdio: ['ignore', 'pipe', 'pipe'] });
  const done = once(child, 'close');
  t.after(() => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    return done;
  });
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8').on('data', data => { stdout += data; });
  child.stderr.setEncoding('utf8').on('data', data => { stderr += data; });
  return { child, done, stdout: () => stdout, stderr: () => stderr };
}

test('S08 two actual writers cannot overwrite each other; a stale lane retries from current state', { timeout: 10000 }, async t => {
  const { initializeCheckpoint } = await import('../pilot/lib/checkpoint.mjs');
  const root = sandbox(t);
  const store = initializeCheckpoint(root, config);
  const targets = [event('event-a', 'task-a', 0), event('event-b', 'task-b', 0)];
  const children = await Promise.all(targets.map(event => startChild(t, root, event)));
  const exits = await Promise.all(children.map(child => child.done));
  assert.deepEqual(exits.map(([code]) => code).sort(), [0, 1]);
  const failed = exits.findIndex(([code]) => code === 1);
  assert.match(children[failed].stderr(), /Stale|writer is busy/);
  assert.equal(store.read().revision, 1);
  await startChild(t, root, { ...targets[failed], expectedRevision: 1 }).then(async child => {
    assert.deepEqual(await child.done, [0, null]);
    assert.equal(child.stdout().trim(), '2');
  });
  assert.deepEqual(Object.keys(store.read().tasks).sort(), ['task-a', 'task-b']);
  assert.equal(store.read().revision, 2);
});

for (const [boundary, revision] of [['before', 0], ['after', 1]]) {
  test(`S09 SIGKILL ${boundary} rename preserves a verified checkpoint and holds the stale lock`,
    { timeout: 10000 }, async t => {
      const { initializeCheckpoint, openCheckpoint } = await import('../pilot/lib/checkpoint.mjs');
      const { once } = await import('node:events');
      const root = sandbox(t);
      initializeCheckpoint(root, config);
      const pending = await startChild(t, root, event('event-a', 'task-a', 0), boundary);
      const marker = await Promise.race([
        once(pending.child.stdout, 'data').then(([message]) => message),
        pending.done.then(() => pending.stderr()),
      ]);
      assert.equal(marker.trim(), 'paused');
      assert.throws(() => openCheckpoint(root, config).apply(event('event-b', 'task-b', 0), agent), /writer is busy/);
      pending.child.kill('SIGKILL');
      assert.deepEqual(await pending.done, [null, 'SIGKILL']);
      const reopened = openCheckpoint(root, config);
      assert.equal(reopened.read().revision, revision);
      assert.deepEqual(Object.keys(reopened.read().tasks), revision ? ['task-a'] : []);
      assert.equal(reopened.inspect(null, { kind: 'new_task', entry: 'greenfield' }).action, 'hold');
      assert.throws(() => reopened.apply(event('event-b', 'task-b', revision), agent), /interrupted/);
    });
}

test('file-backed readiness, exact acceptance and successor grant remain distinct across restart', async t => {
  const { initializeCheckpoint, openCheckpoint } = await import('../pilot/lib/checkpoint.mjs');
  const root = sandbox(t);
  const framing = initializeCheckpoint(root, config);
  const owner = { via: 'fixture-owner', fixture: config.fixture, actor: config.owner, source: 'offline-driver' };
  const runtime = { ...owner, via: 'fixture-runtime', actor: 'fixture-runtime' };
  const binding = { thread: 'framing-thread', turn: 'framing-turn' };
  function artifact(kind, path, contents) {
    writeFileSync(join(root, path), contents);
    return { kind, path, revision: '1', sha256: createHash('sha256').update(contents).digest('hex') };
  }
  const brief = artifact('product-brief', 'brief.md', 'Initial product brief\n');
  const proof = artifact('evidence', 'evidence.md', 'Fixture evidence\n');
  framing.apply(event('prepare', 'framing', 0), agent);
  function mutate(store, id, data, channel, task = 'framing') {
    const fields = event(id, task, store.read().revision);
    return store.apply({ ...fields, type: id, data }, channel);
  }
  mutate(framing, 'grant', { prepared: framing.read().tasks.framing.prepared }, owner);
  mutate(framing, 'start', { grant: 'grant', binding }, runtime);
  mutate(framing, 'result', { binding, outcome: 'ready', routes: ['brief_for_ux'], outputs: [brief],
    evidence: [proof], methods: { grilling: proof }, facts: { materialDecision: false, materialDomainChange: false } }, agent);
  const resumed = openCheckpoint(root, config);
  writeFileSync(join(root, 'brief.md'), 'Changed since check\n');
  assert.match(resumed.inspect(binding.thread, { kind: 'continue' }).blocker, /stale product-brief/);
  assert.throws(() => mutate(resumed, 'accept', { outputs: [brief], route: 'brief_for_ux' }, owner), /stale product-brief/);
  writeFileSync(join(root, 'brief.md'), 'Initial product brief\n');
  mutate(resumed, 'accept', { outputs: [brief], route: 'brief_for_ux' }, owner);
  const successor = event('prepare-ux', 'ux', resumed.read().revision, brief);
  resumed.apply({ ...successor, data: { ...successor.data, stage: 'ux-definition', predecessor: 'framing' } }, agent);
  const ux = openCheckpoint(root, config).read().tasks.ux;
  assert.equal(ux.status, 'waiting_launch');
  assert.equal(ux.grant, null);
  assert.equal(ux.binding, null);
});
