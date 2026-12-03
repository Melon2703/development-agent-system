import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assert, CHECKPOINT_DIRECTORY, hash, info, json, run, text } from './core.mjs';
import { initializeCheckpoint, openNativeCheckpoint } from '../pilot/lib/checkpoint.mjs';
import { codexProtocol } from '../pilot/lib/codex-hook.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const codexVersionPin = 'codex-cli 0.173.0';
const nodeVersion = '24.23.0';
const nodeArchive = 'fceeebf57c1f4f18aa6aa92114e60e3a55fa8a31210fffac52a2886b24a957c6';
const nodeExecutable = '894ae01870116658d6b7e55b0af48100b27f2929cd42a9da3b75be23efa7197e';
const shell = value => "'" + value.replaceAll("'", "'\\''") + "'";
const digestFile = file => hash(fs.readFileSync(file));
const contains = (outer, inner) => {
  const relative = path.relative(outer, inner);
  return !relative || !path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('../');
};

function ownerDirectory(directory) {
  const stat = fs.lstatSync(directory);
  assert(stat.isDirectory() && stat.uid === process.getuid() && !(stat.mode & 0o077)
    && fs.realpathSync(directory) === directory, 'DAS runtime directory must be private, owned, and canonical.');
  return directory;
}

function sharedRoot(product) {
  const home = fs.realpathSync(os.homedir());
  let parent = home;
  for (const part of ['.local', 'share', 'das']) {
    parent = path.join(parent, part);
    if (!info(parent)) fs.mkdirSync(parent, { mode: 0o700 });
    const stat = fs.lstatSync(parent);
    assert(stat.isDirectory() && stat.uid === process.getuid() && !(stat.mode & 0o022)
      && fs.realpathSync(parent) === parent, 'DAS requires an owner-controlled runtime path.');
  }
  ownerDirectory(parent);
  assert(!contains(parent, product) && !contains(product, parent), 'Use a product outside the private DAS runtime.');
  return { home, parent };
}

function executable(name, cwd) {
  const found = run('/bin/sh', ['-c', 'command -v "$1"', 'das-install', name], cwd);
  assert(found.status === 0 && path.isAbsolute(found.stdout.trim()), `Install ${name} before running DAS setup.`);
  return fs.realpathSync(found.stdout.trim());
}

function nativeCodex(product) {
  const entry = executable('codex', product);
  if (path.extname(entry) !== '.js') return entry;
  const manifest = createRequire(entry).resolve('@openai/codex-darwin-arm64/package.json');
  return fs.realpathSync(path.join(path.dirname(manifest), 'vendor/aarch64-apple-darwin/bin/codex'));
}

function platformNode(parent) {
  const destination = path.join(parent, `node-${nodeVersion}`);
  const bin = path.join(destination, 'bin/node');
  if (!info(destination)) {
    const staging = fs.mkdtempSync(path.join(parent, '.node-'));
    try {
      const archive = path.join(staging, 'node.tar.gz');
      const unpacked = path.join(staging, 'distribution');
      fs.mkdirSync(unpacked, { mode: 0o700 });
      execFileSync('/usr/bin/curl', ['--disable', '--proto', '=https', '--fail', '--silent', '--show-error',
        '--max-time', '120', '-o', archive, `https://nodejs.org/dist/v${nodeVersion}/node-v${nodeVersion}-darwin-arm64.tar.gz`],
      { stdio: 'ignore', env: { PATH: '/usr/bin:/bin' } });
      assert(digestFile(archive) === nodeArchive, 'The standalone Node archive differs from the DAS pin.');
      execFileSync('/usr/bin/tar', ['-xzf', archive, '--strip-components', '1', '-C', unpacked], { stdio: 'ignore' });
      assert(digestFile(path.join(unpacked, 'bin/node')) === nodeExecutable, 'Standalone Node identity differs.');
      try { fs.renameSync(unpacked, destination); } catch (error) {
        if (!['EEXIST', 'ENOTEMPTY'].includes(error.code)) throw error;
      }
    } finally { fs.rmSync(staging, { recursive: true, force: true }); }
  }
  ownerDirectory(destination);
  assert(digestFile(bin) === nodeExecutable, 'Restore the pinned standalone Node runtime.');
  return bin;
}

function pack(staging, npm) {
  const out = path.join(staging, 'native-pack');
  fs.mkdirSync(out, { mode: 0o700 });
  const userConfig = path.join(out, 'user.npmrc');
  const globalConfig = path.join(out, 'global.npmrc');
  fs.writeFileSync(userConfig, '');
  fs.writeFileSync(globalConfig, '');
  const result = run(process.execPath, [npm, 'pack', root, '--ignore-scripts', '--pack-destination', out,
    '--userconfig', userConfig, '--globalconfig', globalConfig, '--cache', path.join(out, 'npm-cache'), '--json'], root);
  assert(result.status === 0, 'Could not package the running DAS release for private installation.');
  const [archive] = fs.readdirSync(out).filter(file => /^development-agent-system-[\d.]+\.tgz$/.test(file));
  assert(archive, 'Expected one reviewed DAS package.');
  return path.join(out, archive);
}

function launcher(product, selection) {
  const entry = path.join(selection.runtime, 'install/node_modules/development-agent-system/bin/codex.mjs');
  return '#!/bin/sh\n# Managed by Development Agent System. Run restore to repair this launcher.\n'
    + `cd ${shell(product)} || exit 1\nexec /usr/bin/env -i TERM="${'$'}{TERM:-xterm-256color}" COLORTERM="${'$'}{COLORTERM:-}" `
    + `${shell(selection.node)} ${shell(entry)} ${shell(selection.runtime)} "$@"\n`;
}

export const launcherPath = 'das-codex';

export function prepareNativeInstall(product, staging, expectedVersion) {
  assert(process.platform === 'darwin' && process.arch === 'arm64', 'Integrated DAS currently requires macOS arm64. Use --workflow for the portable workflow.');
  const { home, parent } = sharedRoot(product);
  const project = path.join(parent, hash(product));
  if (!info(project)) fs.mkdirSync(project, { mode: 0o700 });
  ownerDirectory(project);
  assert(!info(path.join(product, CHECKPOINT_DIRECTORY)), 'An existing Pilot checkpoint needs owner reconciliation. Complete installation will not replace it.');
  const priorFile = path.join(project, 'selection.json');
  const active = info(priorFile) ? json(priorFile) : null;
  if (active) {
    assert(active.product === product && path.dirname(active.runtime) === project, 'DAS private selection belongs to a different project.');
    ownerDirectory(active.runtime);
    assert(openNativeCheckpoint(product, { privateRoot: active.runtime }).read().config.candidate === active.packageSha256,
      'Recover the selected protected checkpoint before changing the installation.');
    assert(active.version === expectedVersion || !Object.keys(openNativeCheckpoint(product, { privateRoot: active.runtime }).read().tasks).length,
      'The current protected checkpoint contains work. Finish or archive it with its existing DAS release before changing releases.');
  }
  const installedLauncher = path.join(product, launcherPath);
  if (info(installedLauncher) && !active) {
    assert(false, 'An unmanaged das-codex already exists. Preserve or rename it before installing DAS.');
  }
  if (info(installedLauncher) && active) {
    assert(text(installedLauncher) === launcher(product, active), 'The managed das-codex launcher has local changes.');
  }

  const npm = fs.realpathSync(process.env.npm_execpath || executable('npm', product));
  const codex = nativeCodex(product);
  const codexVersion = run(codex, ['--version'], product);
  assert(codexVersion.status === 0 && codexVersion.stdout.trim() === codexVersionPin,
    'Install the DAS-supported Codex CLI 0.173.0 before continuing.');
  const archive = pack(staging, npm);
  const packageSha256 = digestFile(archive);
  if (active && active.packageSha256 !== packageSha256) {
    assert(!Object.keys(openNativeCheckpoint(product, { privateRoot: active.runtime }).read().tasks).length,
      'A different DAS runtime cannot take ownership of an existing protected task history.');
  }
  const runtime = path.join(project, packageSha256);
  const node = platformNode(parent);
  const selection = { product, runtime, node, codex, codexSha256: digestFile(codex), packageSha256, version: expectedVersion };
  let created = false;
  try {
    if (!info(runtime)) {
      fs.mkdirSync(runtime, { mode: 0o700 });
      created = true;
      const install = run(node, [path.join(root, 'bin/install-locked.mjs'), archive, packageSha256, path.join(runtime, 'install'), npm,
        path.join(parent, 'npm-cache')], runtime);
      assert(install.status === 0, 'The locked private DAS runtime could not be installed.');
      const runner = path.join(runtime, 'install/node_modules/development-agent-system/pilot/lib/installed-check.mjs');
      initializeCheckpoint(product, {
        enabled: true, recording: true, mode: 'candidate', native: codexProtocol, semantic: { product },
        project: `das-${hash(product).slice(0, 24)}`, owner: 'owner', candidate: packageSha256,
        execution: { runner: digestFile(runner), path: runner },
      }, { privateRoot: runtime });
      fs.writeFileSync(path.join(runtime, 'installation.json'), JSON.stringify({ ...selection, home }), { mode: 0o600, flag: 'wx' });
    }
    ownerDirectory(runtime);
    assert(JSON.stringify(json(path.join(runtime, 'installation.json'))) === JSON.stringify({ ...selection, home }),
      'The pinned DAS runtime differs from this installation. Reconcile the private runtime before proceeding.');
    assert(json(path.join(runtime, 'install/installation.json')).packageSha256 === packageSha256,
      'Restore the reviewed private runtime package before changing this installation.');
    assert(openNativeCheckpoint(product, { privateRoot: runtime }).read().config.candidate === packageSha256,
      'The protected checkpoint belongs to a different package.');
    const staged = path.join(staging, launcherPath);
    fs.writeFileSync(staged, launcher(product, selection), { mode: 0o755 });
    return {
      changes: [[launcherPath, staged]],
      verify() {
        assert(text(installedLauncher) === launcher(product, selection), 'The installed launcher differs from its managed configuration.');
        const temporary = path.join(project, '.selection-' + randomUUID());
        try {
          fs.writeFileSync(temporary, JSON.stringify(selection), { mode: 0o600, flag: 'wx' });
          fs.renameSync(temporary, priorFile);
        } finally {
          fs.rmSync(temporary, { force: true });
        }
      },
      rollback() {
        if (created) fs.rmSync(runtime, { recursive: true, force: true });
      },
    };
  } catch (error) {
    if (created) fs.rmSync(runtime, { recursive: true, force: true });
    throw error;
  }
}

export function validateNativeInstall(product) {
  const { parent } = sharedRoot(product);
  const selection = json(path.join(parent, hash(product), 'selection.json'));
  assert(selection.product === product && text(path.join(product, launcherPath)) === launcher(product, selection),
    'Restore the managed DAS launcher.');
  ownerDirectory(selection.runtime);
  assert(json(path.join(selection.runtime, 'install/installation.json')).packageSha256 === selection.packageSha256,
    'Restore the reviewed private runtime package.');
  assert(openNativeCheckpoint(product, { privateRoot: selection.runtime }).read().config.candidate === selection.packageSha256,
    'The protected checkpoint belongs to a different package.');
}
