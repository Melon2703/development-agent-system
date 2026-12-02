#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, renameSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const sha256 = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const manifest = path => JSON.parse(readFileSync(path, 'utf8'));

function requireThat(condition, error) {
  if (!condition) throw new Error(error);
}

function checked(command, args, cwd, env) {
  // npm and archive diagnostics may contain machine paths or registry values.
  return spawnSync(command, args, { cwd, env, stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' });
}

function verifyDependencies(root, lock) {
  const receipt = manifest(join(root, 'node_modules/.package-lock.json')).packages;
  const entries = Object.entries(lock.packages).filter(([path]) => path);
  requireThat(entries.length && Object.keys(receipt).length === entries.length, 'Dependency inventory differs from the reviewed lock.');
  for (const [path, expected] of entries) {
    requireThat(/^node_modules\/(?:[@a-z0-9_.-]+\/)*[a-z0-9_.-]+$/i.test(path)
      && !path.split('/').some(part => part === '.' || part === '..'), 'Invalid reviewed dependency path.');
    const actual = receipt[path];
    const installed = manifest(join(root, path, 'package.json'));
    requireThat(actual && expected.integrity && actual.integrity === expected.integrity
      && actual.resolved === expected.resolved && actual.version === expected.version
      && installed.version === expected.version && installed.name === (expected.name ?? path.split('node_modules/').at(-1)),
    'Installed dependency identity differs from the reviewed lock.');
  }
  return entries.length;
}

function install([archive, expected, target, npm, cache, ...extra]) {
  requireThat(archive && target && npm && cache && !extra.length && /^[a-f0-9]{64}$/.test(expected ?? ''),
    'Usage: node install-locked.mjs <tarball> <reviewed-sha256> <fresh-prefix> <npm-cli.js> <cache>');
  const [major, minor] = process.versions.node.split('.').map(Number);
  requireThat(major > 22 || major === 22 && minor >= 20, 'Use Node 22.20.0 or newer.');
  requireThat(process.platform === 'darwin' && process.arch === 'arm64', 'This installation profile supports macOS arm64.');
  requireThat(manifest(join(dirname(dirname(realpathSync(npm))), 'package.json')).version === '11.4.2', 'Use reviewed npm 11.4.2.');
  const destination = resolve(target);
  requireThat(realpathSync(dirname(destination)) === dirname(destination) && !existsSync(destination),
    'Choose a new installation directory under a canonical owner-controlled parent.');
  const staging = mkdtempSync(join(dirname(destination), '.das-install-'));
  try {
    const payload = join(staging, 'package.tgz');
    cpSync(archive, payload);
    requireThat(sha256(payload) === expected, 'Package SHA-256 differs from the reviewed artifact.');
    const prefix = join(staging, 'install');
    const modules = join(prefix, 'node_modules');
    const root = join(modules, 'development-agent-system');
    const temporary = join(staging, 'tmp');
    for (const folder of [root, temporary]) mkdirSync(folder, { recursive: true, mode: 0o700 });
    const userConfig = join(staging, 'user.npmrc');
    const globalConfig = join(staging, 'global.npmrc');
    writeFileSync(userConfig, '', { mode: 0o600 });
    writeFileSync(globalConfig, '', { mode: 0o600 });
    const env = { PATH: '/usr/bin:/bin', HOME: staging, TMPDIR: temporary };
    requireThat(checked('/usr/bin/tar', ['-xzf', payload, '--strip-components', '1'], root, env).status === 0,
      'The reviewed archive could not be extracted.');
    const lockPath = join(root, 'npm-shrinkwrap.json');
    const lock = manifest(lockPath);
    const pkg = manifest(join(root, 'package.json'));
    const lockSha256 = sha256(lockPath);
    requireThat(pkg.name === 'development-agent-system' && pkg.name === lock.name && pkg.version === lock.version,
      'Package identity differs from the reviewed lock.');
    const npmResult = checked(process.execPath, [resolve(npm), 'ci', '--ignore-scripts', '--no-audit', '--no-fund',
      '--include=dev', '--include=optional', '--userconfig', userConfig, '--globalconfig', globalConfig,
      '--cache', resolve(cache)], root, env);
    requireThat(npmResult.status === 0, 'Locked npm installation failed. Check runtime, cache and access to the reviewed dependency registry.');
    requireThat(sha256(lockPath) === lockSha256, 'The reviewed dependency lock changed during installation.');
    const dependencies = verifyDependencies(root, lock);
    const cli = join(root, 'bin/cli.mjs');
    const probe = checked(process.execPath, [cli, '--version'], root, env);
    requireThat(probe.status === 0 && probe.stdout.trim() === pkg.version, 'Installed CLI validation failed.');
    const bin = join(modules, '.bin');
    mkdirSync(bin);
    symlinkSync('../development-agent-system/bin/cli.mjs', join(bin, 'development-agent-system'));
    const evidence = { packageSha256: expected, lockSha256, version: pkg.version, dependencies,
      node: process.versions.node, npm: '11.4.2', platform: process.platform, architecture: process.arch };
    writeFileSync(join(prefix, 'installation.json'), JSON.stringify(evidence, null, 2) + '\n', { mode: 0o600 });
    requireThat(!existsSync(destination), 'Installation directory appeared during validation.');
    renameSync(prefix, destination);
    process.stdout.write(JSON.stringify(evidence) + '\n');
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }
}

try {
  install(process.argv.slice(2));
} catch (error) {
  process.stderr.write(error.code ? 'Locked install could not read or publish the requested local files.\n'
    : error instanceof SyntaxError ? 'Package, lock or installation receipt is not valid JSON.\n'
      : `${error.message}\n`);
  process.exitCode = 1;
}
