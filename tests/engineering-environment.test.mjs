import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, readlinkSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { engineeringEnvironment } from '../lib/engineering-environment.mjs';

test('engineering provisions scoped commands beside protected state and holds on altered shims', t => {
  const root = mkdtempSync(join(tmpdir(), 'das-engineering-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const privateRoot = join(root, 'private');
  const bin = join(privateRoot, 'engineering-bin');
  const shellHome = join(privateRoot, 'engineering-home');
  const tmp = join(shellHome, 'tmp');
  mkdirSync(bin, { recursive: true });
  mkdirSync(tmp, { recursive: true });
  const node = join(root, 'node/bin/node');
  const codexHome = join(privateRoot, 'codex-home');
  const initial = {
    features: { apps: false, plugins: false },
    shell_environment_policy: { inherit: 'none', set: { PATH: '/pinned/bin:/usr/bin:/bin' } },
    permissions: {
      engineering: { filesystem: { [privateRoot]: 'none', [codexHome]: 'none' }, network: { enabled: false } },
      review: { filesystem: { [privateRoot]: 'none' }, network: { enabled: false } },
    },
  };
  const configure = () => {
    const cfg = structuredClone(initial);
    engineeringEnvironment({ node, cfg, profile: 'engineering', bin, shellHome, tmp });
    return cfg;
  };
  const cfg = configure();
  assert.deepEqual(configure(), cfg);
  const { filesystem, network } = cfg.permissions.engineering;
  assert.equal(filesystem[privateRoot], 'none');
  assert.equal(filesystem[codexHome], 'none');
  assert.equal(filesystem[bin], 'read');
  assert.equal(filesystem[shellHome], 'write');
  assert.deepEqual(cfg.permissions.review, initial.permissions.review);
  assert.deepEqual(cfg.features, { apps: false, plugins: false, network_proxy: true });
  assert.equal(network.enabled, true);
  assert.equal(network.domains['registry.npmjs.org'], 'allow');
  assert.equal(network.domains['*'], undefined);
  assert.equal(network.allow_upstream_proxy, false);
  assert.equal(network.dangerously_allow_all_unix_sockets, false);
  assert.equal(network.unix_sockets, undefined);
  const env = cfg.shell_environment_policy.set;
  assert.equal(cfg.shell_environment_policy.inherit, 'none');
  assert.equal(env.HOME, shellHome);
  assert.equal(env.TMPDIR, tmp);
  assert.equal(env.PATH, bin + ':/pinned/bin:/usr/bin:/bin');
  assert.notEqual(env.NPM_CONFIG_GLOBALCONFIG, env.NPM_CONFIG_USERCONFIG);
  assert.equal(readFileSync(env.NPM_CONFIG_USERCONFIG, 'utf8'), '');
  assert.equal(readlinkSync(join(bin, 'pnpm')), join(root, 'node/lib/node_modules/corepack/dist/pnpm.js'));
  writeFileSync(join(bin, 'git'), 'locally modified');
  assert.throws(configure, /Managed engineering file has changed/);
});
