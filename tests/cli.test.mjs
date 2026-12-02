import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { transaction } from '../lib/core.mjs';
import { verifyStructure } from '../lib/workflow.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const read = file => fs.readFileSync(file, 'utf8');
const write = (file, content) => fs.writeFileSync(file, content);
const save = (file, value) => write(file, JSON.stringify(value, null, 2) + '\n');
const hash = content => createHash('sha256').update(content).digest('hex');
const selected = { sourceType: 'github', source: 'fixture/skills', installMode: 'copy' };
const sha = 'a'.repeat(40);
const prose = name => `---\nname: ${name}\ndescription: Test skill\n---\n`;
const lock = (name, commit = sha, skillPath = `skills/${name}/SKILL.md`) => ({ version: 2, skills: {
  [name]: { ...selected, skillPath, commit, computedHash: hash(prose(name)) },
} });

function fixture(t) {
  const temp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'das-cli-test-')));
  t.after(() => fs.rmSync(temp, { recursive: true, force: true }));
  const pkg = path.join(temp, 'toolkit');
  const product = path.join(temp, 'product');
  fs.mkdirSync(pkg);
  fs.mkdirSync(product);
  for (const folder of ['bin', 'lib', 'scripts', 'workflow']) fs.cpSync(path.join(root, folder), path.join(pkg, folder), {
    recursive: true, filter: file => !file.includes('/workflow/tools'),
  });
  // Native configuration is exercised separately with the actual installed Codex binary.
  write(path.join(pkg, 'lib', 'native-install.mjs'), `
    export function prepareNativeInstall() {
      return { changes: [], verify() {}, rollback() {} };
    }
    export function validateNativeInstall() {}
  `);
  const provider = path.join(temp, 'provider');
  fs.mkdirSync(provider);
  const invoke = (cmd, args, cwd, env = {}) => spawnSync(cmd, args, {
    cwd, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 15000,
  });
  const git = (args, folder = product) => {
    const result = invoke('git', args, folder);
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trim();
  };
  git(['init', '-q'], provider);
  git(['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', 'commit', '--allow-empty', '-qm', 'fixture'], provider);

  const skillsPkg = path.join(pkg, 'node_modules', 'skills');
  fs.mkdirSync(path.join(skillsPkg, 'bin'), { recursive: true });
  save(path.join(skillsPkg, 'package.json'), { type: 'module', exports: { './bin/cli.mjs': './bin/cli.mjs' } });
  write(path.join(skillsPkg, 'bin', 'cli.mjs'), `
    import * as fs from 'node:fs';
    import { createHash } from 'node:crypto';
    const [cmd, url, , name] = process.argv.slice(2);
    const root = '.agents/skills';
    const file = 'skills-lock.json';
    const hash = content => createHash('sha256').update(content).digest('hex');
    const prose = name => '---\\nname: ' + name + '\\ndescription: Test skill\\n---\\n';
    let lock = fs.existsSync(file) ? JSON.parse(fs.readFileSync(file)) : { version: 2, skills: {} };
    if (cmd === 'list') {
      console.log(JSON.stringify(Object.entries(lock.skills).map(([name, entry]) => {
        const file = root + '/' + name + '/SKILL.md';
        return { name, status: !fs.existsSync(file) ? 'missing' : hash(fs.readFileSync(file)) === entry.computedHash ? 'tracked' : 'modified' };
      })));
      process.exit(0);
    }
    if (process.env.DAS_TEST_FAIL === 'provider') process.exit(8);
    if (cmd === 'add') {
      const commit = url.split('/').at(-1);
      lock.skills[name] = { sourceType: 'github', source: 'fixture/skills', installMode: 'copy',
        commit, skillPath: process.env.DAS_TEST_SKILL_PATH || 'skills/' + name + '/SKILL.md', computedHash: hash(prose(name)) };
      if (process.env.DAS_TEST_FAIL === 'renamed') {
        lock.skills.replacement = lock.skills[name];
        delete lock.skills[name];
      }
      fs.writeFileSync(file, JSON.stringify(lock));
    }
    for (const name of Object.keys(lock.skills)) {
      const folder = root + '/' + name;
      fs.mkdirSync(folder, { recursive: true });
      fs.writeFileSync(folder + '/SKILL.md', prose(name));
      if (process.env.DAS_TEST_FAIL === 'script') fs.writeFileSync(folder + '/suspicious.sh', '#!/bin/sh');
    }
  `);
  const intercept = path.join(temp, 'network.mjs');
  write(intercept, "globalThis.fetch = async () => new Response('fixture license');\n");

  const integration = path.join(pkg, 'workflow', 'integrations');
  function profile(name, version = '2.0.0', sourcePath = `skills/${name}`) {
    save(path.join(pkg, 'package.json'), { version });
    write(path.join(integration, 'fixture-license.txt'), 'fixture license');
    save(path.join(integration, 'managed-skills.json'), { providers: {
      'fixture/skills': { license: 'fixture-license.txt', skills: { [name]: { path: sourcePath } } },
    } });
    save(path.join(integration, 'selected-skills-lock.json'), lock(name, sha, `${sourcePath}/SKILL.md`));
    const linkedDocs = ['policies/artifact-state.md',
      ...fs.readdirSync(path.join(root, 'workflow/stages')).map(file => `stages/${file}`)];
    for (const file of linkedDocs) {
      const source = read(path.join(root, 'workflow', file));
      write(path.join(pkg, 'workflow', file), source.replace(/\.agents\/skills\/[a-z0-9-]+\/SKILL\.md/g,
        `.agents/skills/${name}/SKILL.md`));
    }
  }
  profile('old-skill');
  const launch = (entry, args, env) => invoke(process.execPath, [path.join(pkg, entry), ...args], product, {
    NODE_OPTIONS: `--import ${intercept}`,
    GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: `url.file://${provider}.insteadOf`,
    GIT_CONFIG_VALUE_0: 'https://github.com/fixture/skills.git',
    DAS_TEST_FAIL: failure,
    ...env,
  });
  const cli = (...args) => launch('bin/cli.mjs', args);
  let failure = '';
  return { product, pkg, git, cli, profile, launch, setFailure: value => { failure = value; } };
}

function passed(result) {
  assert.equal(result.status, 0, result.stderr);
}

test('interrupted update reports recovery before reading missing workflow and can be retried', t => {
  const { product, pkg, cli, launch, profile } = fixture(t);
  passed(cli('init'));
  const productFile = path.join(product, 'product.txt');
  const existingSkill = path.join(product, '.agents/skills/local/SKILL.md');
  fs.mkdirSync(path.dirname(existingSkill));
  write(productFile, 'product state');
  write(existingSkill, 'local skill');
  profile('old-skill', '2.0.1');
  const interrupt = path.join(pkg, 'interrupt.mjs');
  write(interrupt, `
    import fs from 'node:fs';
    import { syncBuiltinESMExports } from 'node:module';
    const rename = fs.renameSync;
    fs.renameSync = function (source, destination) {
      rename(source, destination);
      if (destination.endsWith('/.workflow-transaction/previous/0')) process.exit(97);
    };
    syncBuiltinESMExports();
  `);
  assert.equal(launch('bin/cli.mjs', ['update'], { NODE_OPTIONS: `--import ${interrupt}` }).status, 97);
  const staging = path.join(product, '.workflow-transaction');
  const [first] = JSON.parse(read(path.join(staging, 'recovery.json')));
  const target = path.join(product, first.target);
  assert.equal(first.existed, true);
  assert.equal(fs.existsSync(target), false);
  const validation = cli('validate');
  assert.equal(validation.status, 1);
  assert.match(validation.stderr, /interrupted recovery.*\.workflow-transaction.*Resolve installation conflicts/);
  fs.renameSync(path.join(staging, 'previous/0'), target);
  fs.rmSync(staging, { recursive: true });
  passed(cli('validate'));
  passed(cli('update'));
  passed(cli('validate'));
  assert.equal(read(productFile), 'product state');
  assert.equal(read(existingSkill), 'local skill');
});

test('init, validate, restore, and no package added to product', t => {
  const { product, git, cli } = fixture(t);
  passed(cli('init'));
  assert.equal(git(['branch', '--show-current']), 'main');
  const lockPath = path.join(product, '.workflow-skills-lock.json');
  const initialLock = read(lockPath);
  assert.equal(git(['check-ignore', '.workflow-transaction/recovery.json']), '.workflow-transaction/recovery.json');
  passed(cli('init'));
  assert.equal(read(lockPath), initialLock);
  fs.rmSync(path.join(product, '.agents', 'skills', 'old-skill'), { recursive: true });
  passed(cli('restore'));
  passed(cli('validate'));
  assert.equal(read(lockPath), initialLock);
  assert.ok(!fs.existsSync(path.join(product, 'package.json')));
});

test('adopt preserves instructions, native lock and unrelated skills', t => {
  const { git, cli, product } = fixture(t);
  git(['init', '-q']);
  write(path.join(product, 'AGENTS.md'), '# Project rules\r\nKeep this section verbatim.\r\n');
  const ignore = '# Keep these rules\r\ndist/\r\n!/.workflow-transaction/';
  const ignoreFile = path.join(product, '.gitignore');
  write(ignoreFile, ignore);
  save(path.join(product, 'skills-lock.json'), { skills: { unrelated: { source: 'other/repo' } } });
  const unmanaged = path.join(product, '.agents', 'skills', 'unrelated');
  fs.mkdirSync(unmanaged, { recursive: true });
  write(path.join(unmanaged, 'SKILL.md'), 'existing');
  write(path.join(product, 'product.md'), 'existing');
  passed(cli('adopt'));
  assert.ok(read(path.join(product, 'AGENTS.md')).startsWith('# Project rules\r\nKeep this section verbatim.\r\n'));
  assert.equal(read(path.join(unmanaged, 'SKILL.md')), 'existing');
  assert.equal(read(path.join(product, 'product.md')), 'existing');
  assert.match(read(path.join(product, 'skills-lock.json')), /other\/repo/);
  assert.equal(read(ignoreFile), ignore + '\r\n/.workflow-transaction/\r\n/das-codex\r\n');
  assert.equal(git(['check-ignore', 'dist/output', '.workflow-transaction/recovery.json']), 'dist/output\n.workflow-transaction/recovery.json');
  passed(cli('update'));
  assert.equal(read(ignoreFile), ignore + '\r\n/.workflow-transaction/\r\n/das-codex\r\n');
});

test('selective updates, combined update, and managed dependency migration', t => {
  const { cli, profile, product } = fixture(t);
  passed(cli('init'));
  const lockFile = path.join(product, '.workflow-skills-lock.json');
  const version = path.join(product, 'workflow', 'VERSION');
  const existing = read(lockFile);
  fs.unlinkSync(path.join(product, '.gitignore')); // Installations made before the ignore rule.
  profile('old-skill', '2.1.0');
  passed(cli('update', '--workflow'));
  assert.equal(read(lockFile), existing);
  assert.equal(read(version).trim(), '2.1.0');
  assert.equal(read(path.join(product, '.gitignore')), '/.workflow-transaction/\n');
  profile('new-skill', '2.2.0');
  assert.match(cli('update', '--workflow').stderr, /reviewed profile/);
  assert.equal(read(version).trim(), '2.1.0');
  passed(cli('update', '--skills'));
  assert.equal(read(version).trim(), '2.1.0');
  assert.equal(read(lockFile), existing);
  passed(cli('update'));
  assert.equal(read(version).trim(), '2.2.0');
  assert.deepEqual(Object.keys(JSON.parse(read(lockFile)).skills), ['new-skill']);
  assert.ok(!fs.existsSync(path.join(product, '.agents', 'skills', 'old-skill')));
  passed(cli('validate'));
});

test('failed and incompatible updates keep both previously installed parts', t => {
  const { cli, profile, product, setFailure } = fixture(t);
  passed(cli('init'));
  const receipt = path.join(product, '.workflow-install.json');
  const lockFile = path.join(product, '.workflow-skills-lock.json');
  const snapshot = [read(receipt), read(lockFile)];
  profile('new-skill', '2.1.0');
  for (const fault of ['provider', 'script']) {
    setFailure(fault);
    assert.equal(cli('update').status, 1, fault);
    assert.deepEqual([read(receipt), read(lockFile)], snapshot, fault);
    assert.ok(!fs.existsSync(path.join(product, '.workflow-transaction')));
  }
  setFailure('');
  write(path.join(product, '.agents', 'skills', 'old-skill', 'SKILL.md'), 'user change');
  assert.match(cli('update').stderr, /differs from its managed lock/);
  assert.deepEqual([read(receipt), read(lockFile)], snapshot);
});

test('3.0.0 migrates only the supported 2.x receipts and preserves product state', async t => {
  for (const [from, to, flags, supported] of [
    ['2.2.2', '3.0.0', ['--workflow'], true],
    ['2.3.0', '3.0.0', [], true],
    ['2.2.1', '3.0.0', [], false],
    ['2.3.0', '3.0.1', [], false],
  ]) {
    await t.test(`${from} to ${to} ${flags.join(' ')}`.trim(), t => {
      const { cli, product, profile } = fixture(t);
      profile('old-skill', from);
      passed(cli('init'));
      const receipt = path.join(product, '.workflow-install.json');
      const lock = path.join(product, '.workflow-skills-lock.json');
      const version = path.join(product, 'workflow', 'VERSION');
      const productFile = path.join(product, 'product.md');
      const unrelatedSkill = path.join(product, '.agents/skills/local/SKILL.md');
      fs.mkdirSync(path.dirname(unrelatedSkill));
      write(productFile, 'product state');
      write(unrelatedSkill, 'local skill');
      const previous = read(receipt);
      const previousLock = read(lock);
      profile('old-skill', to);
      const update = cli('update', ...flags);
      if (supported) {
        passed(update);
        assert.equal(read(version).trim(), to);
        assert.equal(JSON.parse(read(receipt)).version, to);
      } else {
        assert.equal(update.status, 1);
        assert.match(update.stderr, /explicit schema migration/);
        assert.equal(read(version).trim(), from);
        assert.equal(read(receipt), previous);
      }
      passed(cli('validate'));
      assert.equal(read(lock), previousLock);
      assert.equal(read(productFile), 'product state');
      assert.equal(read(unrelatedSkill), 'local skill');
      assert.ok(!fs.existsSync(path.join(product, '.workflow-transaction')));
    });
  }
});

test('workflow replacement holds over existing checkpoint data and preserves project hooks', t => {
  const { cli, product, profile } = fixture(t);
  profile('old-skill', '2.3.0');
  passed(cli('init', '--workflow'));
  const template = 'workflow/setup/codex-hooks.template.json';
  const receipt = path.join(product, '.workflow-install.json');
  const customHooks = path.join(product, '.codex/hooks.json');
  const staging = path.join(product, '.workflow-transaction');
  const checkpoint = path.join(product, '.das-pilot');
  const oldReceipt = read(receipt);
  fs.mkdirSync(path.dirname(customHooks));
  write(customHooks, 'project-owned configuration\n');
  fs.mkdirSync(checkpoint);
  write(path.join(checkpoint, 'checkpoint.json'), 'prior checkpoint and history\n');
  profile('old-skill', '3.0.0');
  assert.match(cli('update', '--workflow').stderr, /execution checkpoint already exists/);
  assert.equal(read(receipt), oldReceipt);
  assert.equal(read(path.join(product, 'workflow/VERSION')), '2.3.0\n');
  assert.equal(read(path.join(checkpoint, 'checkpoint.json')), 'prior checkpoint and history\n');
  assert.equal(read(customHooks), 'project-owned configuration\n');
  assert.ok(!fs.existsSync(staging));
  fs.renameSync(checkpoint, path.join(product, 'preserved-history'));
  passed(cli('update', '--workflow'));
  assert.equal(read(path.join(product, template)), read(path.join(root, template)));
  assert.equal(read(customHooks), 'project-owned configuration\n');
});

test('workflow-only mode persists until intentional skills enrollment', t => {
  const { cli, product, profile } = fixture(t);
  passed(cli('init', '--workflow'));
  const lockFile = path.join(product, '.workflow-skills-lock.json');
  assert.ok(!fs.existsSync(lockFile));
  profile('new-skill', '2.1.0');
  passed(cli('update'));
  passed(cli('validate'));
  assert.ok(!fs.existsSync(lockFile));
  passed(cli('update', '--skills'));
  assert.deepEqual(Object.keys(JSON.parse(read(lockFile)).skills), ['new-skill']);
  passed(cli('validate'));
});

test('validation and restore reject a lock for a different workflow profile', t => {
  const { cli, product } = fixture(t);
  passed(cli('init'));
  save(path.join(product, '.workflow-skills-lock.json'), lock('wrong-skill'));
  assert.match(cli('validate').stderr, /reviewed profile/);
  assert.match(cli('restore').stderr, /reviewed profile/);
  save(path.join(product, '.workflow-skills-lock.json'), lock('old-skill', 'b'.repeat(40)));
  assert.match(cli('validate').stderr, /reviewed profile/);
});

test('maintainers stage upstream candidates separately and accept only the reviewed hash', t => {
  const { pkg, product, launch, setFailure } = fixture(t);
  const candidate = path.join(product, 'candidate');
  const seed = path.join(pkg, 'workflow/integrations/selected-skills-lock.json');
  const original = read(seed);
  setFailure('renamed');
  assert.match(launch('scripts/skills-seed.mjs', ['prepare', candidate]).stderr, /missing, renamed/);
  assert.equal(read(seed), original);
  setFailure('');
  const prepared = launch('scripts/skills-seed.mjs', ['prepare', candidate]);
  passed(prepared);
  assert.equal(read(seed), original);
  assert.match(launch('scripts/skills-seed.mjs', ['accept', candidate, sha.padEnd(64, 'a')]).stderr, /changed after review/);
  const observed = prepared.stdout.match(/SHA-256: ([a-f0-9]{64})/)[1];
  passed(launch('scripts/skills-seed.mjs', ['accept', candidate, observed]));
  assert.equal(read(seed), read(path.join(candidate, '.workflow-skills-lock.json')));
});

test('upstream skill relocation preserves local links across candidate review and update', t => {
  const { pkg, product, cli, launch, profile } = fixture(t);
  passed(cli('init'));
  const stage = 'workflow/stages/product-framing.md';
  const before = read(path.join(product, stage));
  const seed = path.join(pkg, 'workflow/integrations/selected-skills-lock.json');
  const oldSeed = read(seed);
  const candidate = path.join(path.dirname(product), 'relocated-candidate');
  profile('old-skill', '2.1.0', 'skills/discovery/old-skill');
  write(seed, oldSeed);
  const prepared = launch('scripts/skills-seed.mjs', ['prepare', candidate], {
    DAS_TEST_SKILL_PATH: 'skills/discovery/old-skill/SKILL.md',
  });
  passed(prepared);
  assert.equal(read(seed), oldSeed);
  const observed = prepared.stdout.match(/SHA-256: ([a-f0-9]{64})/)[1];
  passed(launch('scripts/skills-seed.mjs', ['accept', candidate, observed]));
  assert.match(cli('update', '--workflow').stderr, /reviewed profile/);
  passed(cli('update'));
  passed(cli('validate'));
  assert.equal(read(path.join(product, stage)), before);
  assert.equal(read(path.join(product, '.agents/skills/old-skill/SKILL.md')), prose('old-skill'));
  assert.equal(JSON.parse(read(path.join(product, '.workflow-skills-lock.json'))).skills['old-skill'].skillPath,
    'skills/discovery/old-skill/SKILL.md');
});

test('skill links validate against the profile without local originals', t => {
  const { pkg, product, cli } = fixture(t);
  const workflow = path.join(pkg, 'workflow');
  const stage = path.join(workflow, 'stages/product-framing.md');
  const original = read(stage);
  verifyStructure(workflow);
  write(stage, original.replaceAll('/old-skill/SKILL.md', '/renamed-skill/SKILL.md'));
  assert.throws(() => verifyStructure(workflow), /outside the reviewed profile/);
  write(stage, original.replace('/old-skill/SKILL.md', '/old-skill/missing.md'));
  assert.throws(() => verifyStructure(workflow), /Invalid managed skill link/);
  write(stage, original);
  const seed = path.join(workflow, 'integrations/selected-skills-lock.json');
  const pin = read(seed);
  save(seed, lock('wrong-skill'));
  assert.throws(() => verifyStructure(workflow), /outside the reviewed profile/);
  write(seed, pin);
  passed(cli('init'));
  fs.unlinkSync(path.join(product, '.agents/skills/old-skill/SKILL.md'));
  assert.match(cli('validate').stderr, /missing or differs from its managed lock/);
  write(path.join(product, '.agents/skills/old-skill/SKILL.md'), prose('wrong-skill'));
  assert.match(cli('validate').stderr, /missing or differs from its managed lock/);
});

test('conflicts and broken routes are rejected', t => {
  const { git, cli, product } = fixture(t);
  git(['init', '-q']);
  write(path.join(product, 'AGENTS.override.md'), 'user override');
  assert.match(cli('adopt').stderr, /AGENTS.override.md/);
  assert.ok(!fs.existsSync(path.join(product, 'workflow')));
  const broken = path.join(path.dirname(product), 'toolkit', 'workflow', 'stages', 'feature-intake.md');
  write(broken, read(broken).replace('work-scope.md', 'missing.md'));
  fs.unlinkSync(path.join(product, 'AGENTS.override.md'));
  assert.match(cli('adopt').stderr, /Broken workflow link/);
});

test('failed verification during publication rolls back owned paths', async t => {
  const { product } = fixture(t);
  const target = path.join(product, 'owned');
  write(target, 'previous');
  await assert.rejects(transaction(product, (staging, publish) => {
    const next = path.join(staging, 'next');
    write(next, 'candidate');
    publish([['owned', next]], () => { throw new Error('failed check'); });
  }), /failed check/);
  assert.equal(read(target), 'previous');
  assert.ok(!fs.existsSync(path.join(product, '.workflow-transaction')));
});

test('production workflow routes and links are valid', () => {
  verifyStructure(path.join(root, 'workflow'));
});

test('Product framing links the mandatory Grilling original in its procedure', () => {
  const stage = read(path.join(root, 'workflow/stages/product-framing.md'));
  const procedure = stage.split(/^## Procedure[ \t]*\r?$/m)[1]?.split(/^## /m)[0];
  assert.match(procedure ?? '', /\[[^\]\n]+\]\(\.\.\/\.\.\/\.agents\/skills\/grilling\/SKILL\.md\)/,
    'Product framing Procedure must link the mandatory Grilling original.');
});

test('stage ownership and execution routing are independent of client integrations', () => {
  const workflow = path.join(root, 'workflow');
  const stages = path.join(workflow, 'stages');
  const router = read(path.join(workflow, 'README.md'));
  assert.doesNotMatch(router, /ChatGPT|Codex|Figma|MCP/i);
  for (const stage of fs.readdirSync(stages)) {
    const owner = read(path.join(stages, stage)).split('\n').find(line => line.includes('**Owner**'));
    assert.ok(owner, stage);
    assert.doesNotMatch(owner, /ChatGPT|Codex|Figma|MCP/i, stage);
  }
  assert.match(router, /policies\/context-and-task\.md#supervised-tasks/);
  assert.match(router, /At the assignment boundary, stop and hand off even when the next stage is ready/);
  assert.match(router, /policies\/context-and-task\.md#adaptive-execution/);
  assert.match(router, /policies\/artifact-state\.md#resume-across-sessions-and-environments/);
  const scope = read(path.join(stages, 'work-scope.md'));
  assert.match(scope, /`design-first`/);
  assert.match(scope, /setup\/product\.md#existing-work-records/);
  assert.match(read(path.join(workflow, 'setup', 'product.md')), /`figma-first` as `design-first`/);
});
