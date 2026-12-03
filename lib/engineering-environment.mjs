import * as fs from 'node:fs';
import path from 'node:path';
import { assert } from './core.mjs';

const gitRoots = [
  '/Library/Developer/CommandLineTools/usr',
  '/Applications/Xcode.app/Contents/Developer/Toolchains/XcodeDefault.xctoolchain/usr',
];
const domains = [
  'registry.npmjs.org', 'registry.yarnpkg.com', 'nodejs.org',
  'github.com', 'api.github.com', 'raw.githubusercontent.com', 'codeload.github.com',
  'objects.githubusercontent.com', 'release-assets.githubusercontent.com',
  'cdn.playwright.dev', 'playwright.download.prss.microsoft.com', 'storage.googleapis.com',
  'developer.mozilla.org', 'docs.npmjs.com', 'pnpm.io', 'yarnpkg.com',
];

const gitLauncher = `#!/bin/sh
for usr in ${gitRoots.join(' ')}; do
  if [ -x "$usr/bin/git" ] && [ -d "$usr/libexec/git-core" ]; then
    export GIT_EXEC_PATH="$usr/libexec/git-core"
    exec "$usr/bin/git" "$@"
  fi
done
echo "DAS Git requires Apple Command Line Tools or Xcode in /Applications/Xcode.app." >&2
exit 127
`;

function linkTool(directory, name, target) {
  const link = path.join(directory, name);
  try { fs.symlinkSync(target, link); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  assert(fs.lstatSync(link).isSymbolicLink() && fs.readlinkSync(link) === target,
    'Managed engineering tool has changed. Restore the reviewed launcher environment.');
}

function managedFile(directory, name, contents, mode) {
  const file = path.join(directory, name);
  try { fs.writeFileSync(file, contents, { mode, flag: 'wx' }); }
  catch (error) { if (error.code !== 'EEXIST') throw error; }
  const stat = fs.lstatSync(file);
  assert(stat.isFile() && stat.uid === process.getuid() && (stat.mode & 0o777) === mode
    && fs.readFileSync(file, 'utf8') === contents, 'Managed engineering file has changed.');
  return file;
}

export function engineeringEnvironment({ node, cfg, profile, bin, shellHome, tmp }) {
  const permissions = cfg.permissions[profile];
  const reads = permissions.filesystem;
  const corepack = path.resolve(path.dirname(node), '../lib/node_modules/corepack');
  for (const name of ['pnpm', 'pnpx', 'yarn', 'yarnpkg']) {
    linkTool(bin, name, path.join(corepack, 'dist', name + '.js'));
  }
  managedFile(bin, 'git', gitLauncher, 0o700);
  const npmUserConfig = managedFile(bin, 'npmrc', '', 0o600);
  for (const root of gitRoots) {
    reads[path.join(root, 'bin/git')] = 'read';
    reads[path.join(root, 'libexec/git-core')] = 'read';
    reads[path.join(root, 'share/git-core')] = 'read';
  }
  reads[corepack] = 'read';
  reads[bin] = 'read';
  reads[shellHome] = 'write';
  // This profile enables TCP loopback for local servers. Keep proxied egress
  // scoped to these destinations and leave Unix socket access disabled.
  permissions.network = {
    enabled: true, allow_local_binding: true, allow_upstream_proxy: false,
    enable_socks5: false, enable_socks5_udp: false, dangerously_allow_all_unix_sockets: false,
    domains: Object.fromEntries(domains.map(host => [host, 'allow'])),
  };
  cfg.features.network_proxy = true;
  Object.assign(cfg.shell_environment_policy.set, {
    PATH: bin + ':' + cfg.shell_environment_policy.set.PATH,
    HOME: shellHome,
    TMPDIR: tmp,
    XDG_CACHE_HOME: path.join(shellHome, '.cache'),
    NODE_USE_ENV_PROXY: '1',
    NO_PROXY: 'localhost,127.0.0.1,::1',
    no_proxy: 'localhost,127.0.0.1,::1',
    COREPACK_ENV_FILE: '0',
    COREPACK_ENABLE_DOWNLOAD_PROMPT: '0',
    COREPACK_DEFAULT_TO_LATEST: '0',
    NPM_CONFIG_GLOBALCONFIG: '/dev/null',
    NPM_CONFIG_USERCONFIG: npmUserConfig,
    GIT_CONFIG_NOSYSTEM: '1',
    GIT_CONFIG_GLOBAL: '/dev/null',
    GIT_TERMINAL_PROMPT: '0',
  });
  return { git: gitRoots.some(root => fs.existsSync(path.join(root, 'bin/git'))
    && fs.existsSync(path.join(root, 'libexec/git-core'))) };
}
