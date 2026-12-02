import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const runtime = process.env.DAS_TEST_INSTALLED_CLI
  ? new URL('../pilot/lib/', pathToFileURL(realpathSync(process.env.DAS_TEST_INSTALLED_CLI)))
  : new URL('../pilot/lib/', import.meta.url);
const { initializeCheckpoint, openNativeCheckpoint, maxCheckpoint } = await import(new URL('checkpoint.mjs', runtime));
const { digest, hash } = await import(new URL('validation.mjs', runtime));

function fixture(t) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'das-rollover-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const product = join(root, 'product');
  const privateRoot = join(root, 'private');
  const runner = join(root, 'runner.mjs');
  mkdirSync(product);
  mkdirSync(privateRoot, { mode: 0o700 });
  writeFileSync(runner, 'process.exitCode = 0;\n');
  const store = initializeCheckpoint(product, { native: 'codex-0.172.0', enabled: true, recording: true,
    project: 'rollover', owner: 'owner', mode: 'candidate', candidate: 'a'.repeat(64),
    execution: { path: runner, runner: hash(readFileSync(runner)) }, semantic: { product },
  }, { privateRoot });
  const folder = join(privateRoot, '.das-pilot');
  const checkpoint = join(folder, 'checkpoint.json');
  const active = () => JSON.parse(readFileSync(checkpoint)).state;
  const open = () => openNativeCheckpoint(product, { privateRoot });
  const start = name => ({ hook_event_name: 'SessionStart', cwd: product, session_id: name,
    source: 'startup', model: 'scripted', permission_mode: 'default', transcript_path: null });
  const pad = (additional, payload = 0) => {
    const state = active();
    for (let offset = 0; offset < additional; offset += 1) {
      state.revision += 1;
      const key = `fixture-history-${state.revision}`;
      state.receipts[key] = { id: key, revision: state.revision, task: 'historical-fixture', fingerprint: hash(key),
        ...(payload && { evidence: ('Scoped fixture observation ' + state.revision + '\n').repeat(128).slice(0, payload) }) };
    }
    const bytes = JSON.stringify({ state, sha256: digest(state) }) + '\n';
    assert(Buffer.byteLength(bytes) <= maxCheckpoint);
    writeFileSync(checkpoint, bytes);
    return Buffer.byteLength(bytes);
  };
  const objectPath = pointer => join(folder, 'history', pointer + '.json');
  return { root, product, privateRoot, store, folder, checkpoint, active, open, start, pad, objectPath };
}

test('consecutive generations roll forward without losing replay, receipts or closed sessions', t => {
  const f = fixture(t);
  const startup = f.start('first-session');
  f.store.nativeHook(startup);
  const { source, ...base } = startup;
  const before = { ...base, hook_event_name: 'UserPromptSubmit', turn_id: 'first-turn', prompt: 'Inspect scoped product evidence.' };
  f.store.nativeHook(before);
  f.store.nativeHook({ ...startup, hook_event_name: 'SessionEnd', reason: 'other' });
  f.pad(3068);
  f.store.nativeHook(f.start('second-session'));
  const first = f.active();
  assert.equal(first.revision, 3072);
  assert.equal(first.history.through, 3072);
  assert.equal(Object.keys(first.receipts).length, 0);
  assert.equal(first.sessions['first-session'], undefined);
  assert.equal(f.open().read().sessions['first-session'].closed, true);
  f.pad(3071);
  f.store.nativeHook(f.start('third-session'));
  const second = f.active();
  assert.equal(second.revision, 6144);
  assert.equal(JSON.parse(readFileSync(f.objectPath(second.history.seal))).previous, first.history.seal);
  assert.deepEqual(f.open().nativeHook(before), {});
  assert.throws(() => f.open().nativeHook({ ...before, model: 'conflicting' }), /Conflicting native event replay/);
  const fresh = f.start('new-session');
  f.open().nativeHook(fresh);
  assert.deepEqual(f.open().verifyHistory(), { revision: 6145, activeReceipts: 1, archivedReceipts: 6144,
    acceptedTasks: 0, tasks: 0, sessions: 4 });

  const archived = join(f.root, 'restored-runtime');
  mkdirSync(archived, { mode: 0o700 });
  const restoredCopy = spawnSync('/bin/cp', ['-pR', f.folder, join(archived, '.das-pilot')], { encoding: 'utf8' });
  assert.equal(restoredCopy.status, 0, restoredCopy.stderr);
  const restored = openNativeCheckpoint(f.product, { privateRoot: archived });
  assert.deepEqual(restored.verifyHistory(), f.open().verifyHistory());
  assert.deepEqual(restored.nativeHook(before), {});
  assert.equal(restored.read().receipts['fixture-history-6100'].fingerprint, hash('fixture-history-6100'));
});

test('overlapping native writers retain both observations and reject changed replay', { timeout: 10000 }, async t => {
  const f = fixture(t);
  const code = `import { openNativeCheckpoint } from ${JSON.stringify(new URL('checkpoint.mjs', runtime).href)};
    import { writeSync } from 'node:fs';
    const [product, privateRoot, input, wait] = process.argv.slice(1);
    const event = JSON.parse(input);
    openNativeCheckpoint(product, { privateRoot, boundary(step) {
      if (wait === 'hold' && step === 'before-checkpoint-activation') {
        writeSync(1, 'holding\\n');
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 550);
      }
    } }).nativeHook(event);`;
  const start = (name, mode) => {
    const actor = spawn(process.execPath, ['--input-type=module', '-e', code, f.product, f.privateRoot,
      JSON.stringify(f.start(name)), mode]);
    const closed = once(actor, 'close');
    t.after(() => {
      if (actor.exitCode === null && actor.signalCode === null) actor.kill('SIGKILL');
      return closed;
    });
    actor.stderr.resume();
    return { actor, closed };
  };
  const first = start('first-writer', 'hold');
  assert.equal((await Promise.race([once(first.actor.stdout, 'data'), first.closed.then(() => [])]))[0]?.toString(), 'holding\n');
  const second = start('second-writer', 'continue');
  assert.deepEqual(await first.closed, [0, null]);
  assert.deepEqual(await second.closed, [0, null]);
  assert.deepEqual(Object.keys(f.active().sessions).sort(), ['first-writer', 'second-writer']);
  assert.equal(f.active().revision, 2);
  assert.deepEqual(f.open().nativeHook(f.start('second-writer')), {});
  assert.throws(() => f.open().nativeHook({ ...f.start('second-writer'), model: 'modified' }), /Conflicting native event replay/);
  assert.equal(f.active().revision, 2);
});

test('serialized size triggers a generation below the receipt threshold', t => {
  const f = fixture(t);
  const bytes = f.pad(850, 3800);
  assert(bytes > 3 * 1024 * 1024);
  f.store.nativeHook(f.start('size-trigger'));
  assert.equal(f.active().history.through, 851);
  assert.equal(f.active().revision, 851);
  assert(readFileSync(f.checkpoint).length < 4096);
  assert.equal(f.open().read().receipts['fixture-history-850'].evidence.length, 3800);
});

for (const phase of ['history-sealed', 'before-checkpoint-activation', 'after-checkpoint-activation']) {
  test(`checkpoint interruption at ${phase} preserves a recoverable authoritative head`, async t => {
    const f = fixture(t);
    f.pad(3071);
    const before = readFileSync(f.checkpoint);
    const input = f.start('interrupted-publication');
    const code = `import { openNativeCheckpoint } from ${JSON.stringify(new URL('checkpoint.mjs', runtime).href)};
      import { writeSync } from 'node:fs';
      const [product, privateRoot, input, phase] = process.argv.slice(1);
      openNativeCheckpoint(product, { privateRoot, boundary(step) {
        if (step === phase) {
          writeSync(1, 'holding\\n');
          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);
        }
      } }).nativeHook(JSON.parse(input));`;
    const worker = spawn(process.execPath, ['--input-type=module', '-e', code, f.product, f.privateRoot, JSON.stringify(input), phase]);
    t.after(() => worker.kill('SIGKILL'));
    const closed = once(worker, 'close');
    const marker = Promise.race([once(worker.stdout, 'data'), closed.then(() => [])]);
    assert.equal((await marker)[0]?.toString(), 'holding\n');
    assert.throws(() => f.open().nativeHook(f.start('competing-writer')), /writer is busy/);
    assert.throws(() => f.open().recoverWriter(hash(readFileSync(f.checkpoint))), /still running/);
    worker.kill('SIGKILL');
    assert.equal((await closed)[1], 'SIGKILL');
    const active = readFileSync(f.checkpoint);
    if (phase === 'after-checkpoint-activation') assert.equal(f.active().history.through, 3072);
    else assert.deepEqual(active, before);
    assert.throws(() => f.open().recoverWriter('0'.repeat(64)), /current checkpoint bytes/);
    assert.equal(f.open().recoverWriter(hash(active)).status, 'writer_recovered');
    f.open().nativeHook(input);
    assert.equal(f.active().revision, 3072);
    assert.deepEqual(f.open().nativeHook(input), {});
    assert.equal(f.open().verifyHistory().archivedReceipts, 3072);
    assert(readdirSync(f.folder).some(name => name.startsWith('writer-abandoned-')));
  });
}

test('corrupt or missing historical data holds lookup and explicit verification', t => {
  const f = fixture(t);
  const prior = f.start('replayed');
  f.store.nativeHook(prior);
  f.pad(3070);
  f.store.nativeHook(f.start('trigger'));
  const bytes = readFileSync(f.checkpoint);
  const head = f.active().history;
  const seal = JSON.parse(readFileSync(f.objectPath(head.seal)));
  const body = f.objectPath(seal.receipts[0]);
  const content = readFileSync(body);
  writeFileSync(body, Buffer.concat([content, Buffer.from(' ')]));
  assert.throws(() => f.open().nativeHook(prior), /Historical checkpoint object unavailable.*checksum mismatch/);
  assert.throws(() => f.open().verifyHistory(), /checksum mismatch/);
  assert.deepEqual(readFileSync(f.checkpoint), bytes);
  writeFileSync(body, content);
  const indexPage = f.objectPath(seal.roots.receipts);
  renameSync(indexPage, indexPage + '.fixture-hidden');
  assert.throws(() => f.open().nativeHook(f.start('new-event')), /Historical checkpoint object unavailable.*ENOENT/);
  assert.deepEqual(readFileSync(f.checkpoint), bytes);
  renameSync(indexPage + '.fixture-hidden', indexPage);
  assert.equal(f.open().verifyHistory().archivedReceipts, 3072);
});

test('closed sessions leave the working set while preserving exact historical transcript locators', t => {
  const f = fixture(t);
  for (let n = 0; n < 68; n += 1) {
    const event = { ...f.start(`session-${n}`), transcript_path: join(f.product, `transcript-${n}.jsonl`) };
    f.store.nativeHook(event);
    f.store.nativeHook({ ...event, hook_event_name: 'SessionEnd', reason: 'other' });
  }
  assert(Object.keys(f.active().sessions).length < 48);
  assert.equal(f.open().read().sessions['session-0'].transcriptPath, join(f.product, 'transcript-0.jsonl'));
  f.open().nativeHook({ ...f.start('session-0'), source: 'resume' });
  const result = f.open().read();
  assert.equal(Object.keys(result.sessions).length, 68);
  assert.equal(result.sessions['session-0'].closed, false);
  assert.equal(result.sessions['session-0'].transcriptPath, join(f.product, 'transcript-0.jsonl'));
});
