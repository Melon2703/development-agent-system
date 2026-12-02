import { spawnSync } from 'node:child_process';
import { mkdtempSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { isAbsolute, join, relative } from 'node:path';
import { ExecutionHold } from './execution.mjs';
import { digest, hash } from './validation.mjs';

const argv = ['--test', '--experimental-test-isolation=none', '--test-reporter=tap', 'check.mjs'];
const limits = { timeout: 4000, killSignal: 'SIGKILL', maxBuffer: 64 * 1024 };
const locale = 'C';

export function prepareCheckRunner(root, runner, expected, readFile, task, contract, outputs, resolveArtifact = path => join(root, path), runnableFiles = []) {
  const script = readRunner(root, runner, expected, readFile);
  const environment = { LC_ALL: locale, DAS_PILOT_OUTPUTS: JSON.stringify(outputs.map(item => resolveArtifact(item.path))),
    ...(contract.gates.includes('exact_release_authority') && { DAS_PILOT_RELEASE_CANDIDATE: resolveArtifact(task.input.path) }),
    ...(runnableFiles.length && { DAS_PILOT_RUNNABLE_FILES: JSON.stringify(runnableFiles.map(item => resolveArtifact(item.path))) }) };
  const { dev, ino, size, ctimeNs } = statSync(process.execPath, { bigint: true });
  const identity = { path: runner, sha256: hash(script), argv: ['--permission', ...argv], limits,
    environment: digest(environment),
    runtime: { executable: process.execPath, file: [dev, ino, size, ctimeNs].map(String),
      platform: process.platform, arch: process.arch, versions: process.versions } };
  return { script, environment, identity, resolveArtifact };
}

export function checkIdentity(root, task, state, tool, refs, outputs, runner) {
  return { version: 1, tool, task: task.id, scope: task.scope, prepared: task.prepared,
    binding: task.binding, contract: task.contract, candidate: state.config.candidate,
    operands: digest({ root, refs: [...new Set(refs.map(item => digest(item)))].sort(), outputs }),
    ...(runner && { runner }) };
}

export function readRunner(root, runner, expected, readFile) {
  try {
    if (!isAbsolute(runner ?? '') || !relative(root, runner).startsWith('../')) throw new Error();
    const script = readFile(runner, 32 * 1024);
    if (hash(script) !== expected) throw new Error();
    return script;
  } catch {
    throw new ExecutionHold('runner_unavailable', 'node-test', 'Restore the exact driver-pinned runner.',
      'Driver-pinned Node test runner unavailable or changed');
  }
}

export function checkRunner(refs, { script, environment, resolveArtifact }) {
  const scratch = mkdtempSync(join(realpathSync(tmpdir()), 'das-pilot-check-'));
  try {
    const scriptPath = join(scratch, 'check.mjs');
    writeFileSync(scriptPath, script, { flag: 'wx', mode: 0o600 });
    const paths = [...new Set(refs.map(item => resolveArtifact(item.path)))];
    const args = ['--permission', ...[scratch, ...paths].map(file => `--allow-fs-read=${file}`),
      ...argv];
    const options = { cwd: scratch, ...limits, env: environment };
    let run = spawnSync(process.execPath, args, options);
    if (['EAGAIN', 'EMFILE'].includes(run.error?.code) && !run.pid) {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25);
      run = spawnSync(process.execPath, args, options);
    }
    const tap = run.stdout?.toString() ?? '';
    if (run.error || ![0, 1].includes(run.status) || !/^# tests [1-9]\d*$/m.test(tap)
      || !['cancelled', 'skipped', 'todo'].every(label => tap.split('\n').includes(`# ${label} 0`))) {
      throw new ExecutionHold('runner_interrupted', run.error?.code ?? run.signal ?? 'node-test',
        'Reconcile the interrupted check before authorizing further work.', 'Node test runner did not return a usable result');
    }
    return { exitCode: run.status, bytes: Buffer.concat([run.stdout, run.stderr]) };
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}
