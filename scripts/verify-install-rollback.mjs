import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const [previousPrefix, previousTarball, candidatePrefix, candidateTarball, report] = process.argv.slice(2);
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
const evidence = { passed: false };
const workspace = mkdtempSync(join(realpathSync(tmpdir()), 'das-install-rollback-'));
try {
  const root = join(workspace, 'product');
  const deployment = join(workspace, 'deployment');
  const previous = join(deployment, 'previous');
  const candidate = join(deployment, 'candidate');
  const oldHome = join(deployment, 'previous-codex-home');
  mkdirSync(root);
  mkdirSync(deployment);
  mkdirSync(oldHome, { mode: 0o700 });
  cpSync(resolve(previousPrefix), previous, { recursive: true, verbatimSymlinks: true });
  cpSync(resolve(candidatePrefix), candidate, { recursive: true, verbatimSymlinks: true });
  const moduleRoot = prefix => join(prefix, 'node_modules/development-agent-system');
  const oldCli = join(moduleRoot(previous), 'bin/cli.mjs');
  const newCli = join(moduleRoot(candidate), 'bin/cli.mjs');
  const cli = (file, ...args) => spawnSync(process.execPath, [file, ...args],
    { cwd: root, encoding: 'utf8', timeout: 5000 });
  const { transaction } = await import(pathToFileURL(join(moduleRoot(candidate), 'lib/core.mjs')));
  const { initializeCheckpoint, openNativeCheckpoint } = await import(pathToFileURL(join(moduleRoot(previous), 'pilot/lib/checkpoint.mjs')));
  const { relocateCheckpoint } = await import(pathToFileURL(join(moduleRoot(candidate), 'pilot/lib/relocation.mjs')));
  const priorDigest = sha(readFileSync(previousTarball));
  const nextDigest = sha(readFileSync(candidateTarball));
  assert.notEqual(priorDigest, nextDigest);
  const previousConfig = 'approval_policy = "never"\nweb_search = "disabled"\n';
  writeFileSync(join(oldHome, 'config.toml'), previousConfig);
  const active = join(deployment, 'active.json');
  const oldSelection = JSON.stringify({ package: priorDigest, cli: oldCli, config: join(oldHome, 'config.toml') }) + '\n';
  writeFileSync(active, oldSelection);
  const config = join(deployment, 'config.toml');
  writeFileSync(config, previousConfig);
  const unrelated = join(deployment, 'user-setting.txt');
  const productFile = join(root, 'README.md');
  writeFileSync(unrelated, 'User-owned preference fixture.\n');
  writeFileSync(productFile, 'Existing product bytes.\n');
  const skillLock = join(root, '.workflow-skills-lock.json');
  cpSync(join(moduleRoot(previous), 'workflow/integrations/selected-skills-lock.json'), skillLock);
  const skill = join(root, '.agents/skills/grilling/SKILL.md');
  mkdirSync(join(root, '.agents/skills/grilling'), { recursive: true });
  cpSync(new URL('../tests/fixtures/pilot-originals/grilling/SKILL.md', import.meta.url), skill);
  const privateRoot = join(deployment, 'private-state');
  mkdirSync(privateRoot, { mode: 0o700 });
  const runner = join(deployment, 'fixture-runner.mjs');
  writeFileSync(runner, 'process.exitCode = 0;\n');
  initializeCheckpoint(root, { native: 'codex-0.172.0', enabled: true, recording: true, project: 'install-fixture',
    owner: 'owner', mode: 'candidate', candidate: priorDigest, execution: { runner: sha(readFileSync(runner)), path: runner } });
  const state = join(root, '.das-pilot/checkpoint.json');
  const before = openNativeCheckpoint(root).read();
  const preserved = [active, config, unrelated, productFile, skillLock, skill, oldCli, join(oldHome, 'config.toml'), state];
  const expected = preserved.map(path => sha(readFileSync(path)));
  assert.equal(cli(oldCli, '--version').stdout.trim(), '3.0.0');
  assert.equal(cli(newCli, '--version').stdout.trim(), '3.0.0');
  const invalid = Error('synthetic activation verifier rejected candidate');
  await assert.rejects(transaction(deployment, (staging, publish) => {
    const next = join(staging, 'selection.json');
    const nextConfig = join(staging, 'new-config.toml');
    writeFileSync(next, JSON.stringify({ package: nextDigest, cli: newCli }));
    writeFileSync(nextConfig, 'approval_policy = "never"\n');
    publish([['active.json', next], ['config.toml', nextConfig]], () => {
      assert.equal(JSON.parse(readFileSync(active)).package, nextDigest);
      throw invalid;
    });
  }), error => error === invalid);
  assert.deepEqual(preserved.map(path => sha(readFileSync(path))), expected);
  assert.equal(JSON.parse(readFileSync(active)).package, priorDigest);
  const authorization = { product: root, project: 'install-fixture', sourceSha256: sha(readFileSync(state)) };
  assert.equal(relocateCheckpoint(root, privateRoot, { action: 'migrate', authorization }).status, 'migrated');
  assert.equal(existsSync(state), false);
  assert.equal(relocateCheckpoint(root, privateRoot, { action: 'rollback', authorization }).status, 'rolled_back');
  assert.deepEqual(openNativeCheckpoint(root).read(), before);
  const reopened = spawnSync(process.execPath, [oldCli, 'pilot', 'status'],
    { cwd: root, input: JSON.stringify({ thread: 'rollback-check', intent: { kind: 'continue' } }),
      encoding: 'utf8', timeout: 5000 });
  assert.equal(reopened.status, 0);
  assert.equal(JSON.parse(reopened.stdout).task, null);
  assert.deepEqual(preserved.map(path => sha(readFileSync(path))), expected);
  evidence.passed = true;
  evidence.previousPackage = priorDigest;
  evidence.candidatePackage = nextDigest;
  evidence.previousExecutable = sha(readFileSync(oldCli));
  evidence.previousConfigRestored = true;
  evidence.previousSelectionRestored = true;
  evidence.previousCheckpointRestored = true;
  evidence.previousSkillsAndUserFilesPreserved = true;
} catch {
  process.exitCode = 1;
} finally {
  rmSync(workspace, { recursive: true, force: true });
  if (report) writeFileSync(report, JSON.stringify(evidence, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
  process.stdout.write(JSON.stringify({ passed: evidence.passed }) + '\n');
}
