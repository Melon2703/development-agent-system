import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [installedCli, tarball, report] = process.argv.slice(2);
assert(report, 'Supply the exact installed CLI, package and report path');
const runtime = new URL('../pilot/lib/', pathToFileURL(realpathSync(installedCli)));
const { digest, hash } = await import(new URL('validation.mjs', runtime));
const { initializeCheckpoint, maxCheckpoint, openNativeCheckpoint } = await import(new URL('checkpoint.mjs', runtime));
const candidate = hash(readFileSync(tarball));
const root = mkdtempSync(join(realpathSync(tmpdir()), 'das-rollover-measure-'));
try {
  const product = join(root, 'product');
  const privateRoot = join(root, 'private');
  const runner = join(privateRoot, 'runner.mjs');
  mkdirSync(product, { mode: 0o700 });
  mkdirSync(privateRoot, { mode: 0o700 });
  writeFileSync(runner, 'process.exitCode = 0;\n', { mode: 0o600 });
  initializeCheckpoint(product, { project: 'measurement', owner: 'owner', candidate, mode: 'candidate',
    enabled: true, native: 'codex-0.172.0', recording: true,
    execution: { path: runner, runner: hash(readFileSync(runner)) }, semantic: { product },
  }, { privateRoot });
  const file = join(privateRoot, '.das-pilot', 'checkpoint.json');
  const active = () => JSON.parse(readFileSync(file)).state;
  const open = () => openNativeCheckpoint(product, { privateRoot });
  const hook = input => open().nativeHook(input);
  const timed = callback => {
    const start = performance.now();
    callback();
    return Math.round((performance.now() - start) * 100) / 100;
  };
  const sample = callback => Array.from({ length: 24 }, () => timed(callback)).sort((left, right) => left - right);
  const quantiles = values => ({ samples: values.length, median: values[Math.floor(values.length / 2)],
    p95: values[Math.ceil(values.length * 0.95) - 1], maximum: values.at(-1) });
  const prompt = index => ({ cwd: product, session_id: 'rollover-measurement', model: 'fixture', permission_mode: 'default',
    transcript_path: null, hook_event_name: 'UserPromptSubmit', turn_id: `turn-${index}`,
    prompt: 'Inspect the existing product scope with only the applicable current evidence.' });
  const first = prompt(0);
  hook(first);
  const activeReplay = quantiles(sample(() => assert.deepEqual(hook(first), {})));
  const disk = () => {
    const path = join(dirname(file), 'history');
    const files = readdirSync(path).filter(name => name.endsWith('.json')).map(name => statSync(join(path, name)));
    return { files: files.length, logicalBytes: files.reduce((sum, stat) => sum + stat.size, 0),
      allocatedFileBytes: files.reduce((sum, stat) => sum + stat.blocks * 512, 0) };
  };
  const scenarios = [];
  function seal(reason, count, payload, turn) {
    const state = active();
    for (let i = 0; i < count; i += 1) {
      const revision = ++state.revision;
      const key = `historical-measurement-${revision}`;
      state.receipts[key] = { id: key, revision, task: 'seeded-receipt-history', fingerprint: hash(key),
        ...(payload && { fixtureEvidence: (`Observed scoped fixture behavior at revision ${revision}.\n`).repeat(96).slice(0, payload) }) };
    }
    const contents = JSON.stringify({ state, sha256: digest(state) }) + '\n';
    assert(Buffer.byteLength(contents) <= maxCheckpoint);
    writeFileSync(file, contents);
    let output;
    const hookMilliseconds = timed(() => { output = hook(prompt(turn)); });
    const head = active();
    assert.equal(head.history.through, state.revision + 1);
    const context = output.hookSpecificOutput?.additionalContext ?? '';
    scenarios.push({ reason, preSealBytes: Buffer.byteLength(contents), preSealReceipts: Object.keys(state.receipts).length,
      activeBytes: readFileSync(file).length, revision: head.revision, activeReceipts: Object.keys(head.receipts).length,
      archive: disk(), hookMilliseconds, contextBytes: Buffer.byteLength(context) });
  }
  seal('receipt-count', 3070, 0, 1);
  seal('serialized-size', 850, 3800, 2);
  seal('receipt-count-after-two-generations', 3071, 0, 3);
  const historicalReplay = quantiles(sample(() => assert.deepEqual(hook(first), {})));
  let verify;
  const verifyMilliseconds = timed(() => { verify = open().verifyHistory(); });
  writeFileSync(resolve(report), JSON.stringify({ candidate, node: process.version, boundedActiveBytes: maxCheckpoint,
    activeReplayMilliseconds: activeReplay, archivedReplayMilliseconds: historicalReplay, verifyMilliseconds,
    verify, scenarios, scope: 'Disposable in-process native hook calls with a fresh store open for each sample. Seeded inert receipts. No model requests.' },
  null, 2) + '\n', { flag: 'wx', mode: 0o600 });
} finally {
  rmSync(root, { recursive: true, force: true });
}
