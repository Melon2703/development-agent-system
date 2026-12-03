import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { protectPaths, scopedRequestAllowed } from '../lib/approval-policy.mjs';

test('native permission requests preserve the private boundary and allow scoped Git', t => {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'das-approval-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const product = join(root, 'product');
  const shared = join(root, 'private');
  const scope = { product, normalHome: root, shared };
  mkdirSync(product);
  mkdirSync(shared);
  symlinkSync(shared, join(product, 'private-alias'));
  const grant = (access, target) => scopedRequestAllowed({
    permissions: { file_system: { entries: [{ access, path: { type: 'path', path: target } }] } },
  }, scope);
  assert.equal(grant('write', join(product, '.git')), true);
  assert.equal(grant('write', '.git/index.lock'), true);
  assert.equal(grant('read', join(root, 'reference.md')), true);
  assert.equal(grant('write', join(root, 'reference.md')), false);
  assert.equal(grant('read', 'workflow/README.md'), true);
  assert.equal(grant('write', 'workflow/README.md'), false);
  assert.equal(grant('write', '.agents/skills'), false);
  assert.equal(grant('read', '../.gitconfig'), false);
  for (const target of ['/', product, shared, join(shared, 'checkpoint.json'), '.codex/config.toml',
    'private-alias/checkpoint.json', '../.ssh/id_ed25519', '*', '\0']) {
    assert.equal(grant('read', target), false, target);
  }
  assert.equal(scopedRequestAllowed({ permissions: { network: { enabled: true } } }, scope), false);

  const filesystem = {};
  protectPaths(filesystem, [shared, join(product, '[private]')]);
  assert.equal(filesystem[shared], 'none');
  assert.equal(filesystem[shared + '/**'], 'none');
  assert.equal(filesystem[join(product, '\\[private\\]', '**')], 'none');
});
