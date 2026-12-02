import { closeSync, existsSync, fsyncSync, linkSync, lstatSync, mkdirSync, openSync, readdirSync,
  realpathSync, renameSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join, relative } from 'node:path';
import { CHECKPOINT_DIRECTORY } from '../../lib/core.mjs';
import { flushDirectory, maxArtifact, maxCheckpoint, openNativeCheckpoint, verifiedFile } from './checkpoint.mjs';
import { digest, hash, id, requireThat, sha, shape } from './validation.mjs';

const bindingFile = 'das-relocation.json';
const backupName = 'das-relocation-backup';
const controlLimit = 128 * 1024;
const artifactName = /^(?:check-([a-f0-9]{64})\.tap|artifact-([a-f0-9]{64})\.snapshot)$/;

function folder(path, restricted = true) {
  const stat = lstatSync(path);
  requireThat(realpathSync(path) === path && stat.isDirectory() && (!restricted || !(stat.mode & 0o077)),
    'Use an ordinary canonical directory with owner-only access for control files');
  return stat;
}

function writeOnce(file, bytes) {
  const fd = openSync(file, 'wx', 0o600);
  try {
    writeFileSync(fd, bytes);
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
}

function createControl(root, name, value) {
  const pending = join(root, `.das-control-${randomUUID()}`);
  const file = join(root, name);
  writeOnce(pending, JSON.stringify(value) + '\n');
  try {
    linkSync(pending, file);
  } finally {
    unlinkSync(pending);
  }
  flushDirectory(root);
}

const control = (path, limit = controlLimit) => JSON.parse(verifiedFile(path, limit, true));

function withOperation(root, resume, work) {
  const path = join(root, 'das-relocation.lock');
  if (existsSync(path)) {
    requireThat(resume, 'Migration operator lock exists; request recovery after stopping the previous operator');
    const { pid } = control(path);
    requireThat(Number.isSafeInteger(pid) && pid > 1, 'Unverified migration operator lock');
    let live = true;
    try {
      process.kill(pid, 0);
    } catch (error) {
      if (error.code === 'ESRCH') live = false;
      else throw error;
    }
    requireThat(!live, 'Migration operator is still running');
    // A concurrent recovery must first win an O_EXCL acquisition at this path.
    const stale = join(root, `das-relocation-dead-${pid}.json`);
    // Keep evidence and serialize recovery contenders without replacing an existing live lock.
    linkSync(path, stale);
    unlinkSync(path);
    flushDirectory(root);
  }
  createControl(root, 'das-relocation.lock', { pid: process.pid });
  try {
    return work();
  } finally {
    unlinkSync(path);
    flushDirectory(root);
  }
}

function filesAt(path) {
  folder(path);
  const rows = {};
  for (const name of readdirSync(path).sort()) {
    if (name === 'writer.lock') continue;
    const pattern = artifactName.exec(name);
    requireThat(name === 'checkpoint.json' || pattern, 'Unsupported legacy checkpoint member; preserve it for investigation');
    const bytes = verifiedFile(join(path, name), name === 'checkpoint.json' ? maxCheckpoint : maxArtifact, true);
    const checksum = hash(bytes);
    requireThat(!pattern || checksum === (pattern[1] ?? pattern[2]), 'Retained checkpoint artifact hash differs');
    rows[name] = checksum;
  }
  requireThat(rows['checkpoint.json'], 'Checkpoint is missing');
  return rows;
}

function migrationWriter(path, authorization) {
  const lock = join(path, 'writer.lock');
  const token = join(lock, 'das-relocation.json');
  if (existsSync(lock)) {
    folder(lock);
    requireThat(existsSync(token) && digest(control(token)) === digest(authorization),
      'Checkpoint writer is busy or interrupted; preserve the existing lock');
    return;
  }
  mkdirSync(lock, { mode: 0o700 });
  writeOnce(token, JSON.stringify(authorization));
  flushDirectory(lock);
  flushDirectory(path);
}

function releaseWriter(path) {
  const lock = join(path, 'writer.lock');
  unlinkSync(join(lock, 'das-relocation.json'));
  rmdirSync(lock);
  flushDirectory(path);
}

function verifyHistory(state, rows) {
  const revisions = new Set();
  requireThat(state.revision <= 4096, 'Checkpoint exceeds the supported event limit');
  for (const [key, receipt] of Object.entries(state.receipts)) {
    id(key, 'event');
    requireThat(receipt?.id === key && Number.isSafeInteger(receipt.revision) && receipt.revision > 0
      && receipt.revision <= state.revision && !revisions.has(receipt.revision), 'Unsupported checkpoint event index');
    sha(receipt.fingerprint);
    revisions.add(receipt.revision);
  }
  for (const [key, task] of Object.entries(state.tasks)) {
    requireThat(task?.id === key && (!task.predecessor || Object.hasOwn(state.tasks, task.predecessor)),
      'Checkpoint task identity or dependency is damaged');
  }
  for (const task of Object.values(state.tasks)) {
    if (!task.acceptance) continue;
    const outputs = state.receipts[task.acceptance.result]?.record?.body?.outputs;
    requireThat(Array.isArray(outputs), 'Accepted result has no retained output references');
    for (const artifact of outputs) {
      sha(artifact.sha256);
      requireThat(rows[`artifact-${artifact.sha256}.snapshot`] === artifact.sha256,
        'An accepted artifact snapshot is missing or damaged');
    }
  }
}

// Legacy native v2 stays byte-identical. Conversion to semantic assignments is a separate operation.
export function relocateCheckpoint(product, privateRoot, request, boundary = () => {}) {
  shape(request, ['action', 'authorization'], ['recover']);
  const { action, authorization } = request;
  shape(authorization, ['product', 'project', 'sourceSha256']);
  id(authorization.project, 'source project');
  sha(authorization.sourceSha256);
  requireThat(authorization.product === product && ['migrate', 'rollback'].includes(action)
    && (request.recover === undefined || typeof request.recover === 'boolean'),
  'Explicit authorization must bind the exact canonical project and checkpoint bytes');
  const productStat = folder(product, false);
  const privateStat = folder(privateRoot);
  requireThat(productStat.dev === privateStat.dev && relative(product, privateRoot).startsWith('../')
    && relative(privateRoot, product).startsWith('../'), 'Use disjoint roots on one filesystem');
  const source = join(product, CHECKPOINT_DIRECTORY);
  const target = join(privateRoot, CHECKPOINT_DIRECTORY);
  const backup = join(privateRoot, backupName);
  const binding = join(privateRoot, bindingFile);
  const seal = join(privateRoot, 'das-relocation-seal.json');
  const rollback = join(privateRoot, 'das-relocation-rollback.json');
  const sourceCheckpoint = join(source, 'checkpoint.json');
  const tombstone = join(source, 'relocated');
  const identity = { ...authorization, privateRoot };
  return withOperation(privateRoot, request.recover, () => {
    if (!existsSync(binding)) {
      requireThat(action === 'migrate' && !existsSync(target) && !existsSync(backup), 'Migration destination is already owned');
      const state = openNativeCheckpoint(product).read();
      requireThat(state.version === 2 && !state.config.semantic && state.config.project === authorization.project
        && hash(verifiedFile(sourceCheckpoint, maxCheckpoint, true)) === authorization.sourceSha256,
      'Unsupported checkpoint or source authorization changed');
      createControl(privateRoot, bindingFile, identity);
    } else requireThat(digest(control(binding)) === digest(identity), 'Relocation authorization does not match the existing operation');
    if (action === 'migrate') {
      requireThat(!existsSync(rollback), 'Rollback was requested; finish rollback before a new migration');
      if (!existsSync(target)) {
        migrationWriter(source, identity);
        const state = openNativeCheckpoint(product).read();
        requireThat(state.config.project === authorization.project && !state.config.semantic,
          'Source checkpoint project or format changed');
        const rows = filesAt(source);
        requireThat(rows['checkpoint.json'] === authorization.sourceSha256, 'Authorized source checkpoint changed');
        verifyHistory(state, rows);
        if (!existsSync(backup)) mkdirSync(backup, { mode: 0o700 });
        folder(backup);
        for (const name of Object.keys(rows)) {
          const dest = join(backup, name);
          if (!existsSync(dest)) writeOnce(dest, verifiedFile(join(source, name), name === 'checkpoint.json' ? maxCheckpoint : maxArtifact, true));
        }
        flushDirectory(backup);
        requireThat(digest(filesAt(backup)) === digest(rows), 'Backup bytes differ from the source');
        if (!existsSync(seal)) createControl(privateRoot, 'das-relocation-seal.json', rows);
        requireThat(digest(control(seal)) === digest(rows), 'The previously sealed state differs');
        boundary('before-activation');
        renameSync(source, target);
        flushDirectory(product);
        flushDirectory(privateRoot);
        boundary('after-move');
      }
      const targetLocked = existsSync(join(target, 'writer.lock', bindingFile));
      if (targetLocked) {
        migrationWriter(target, identity);
        requireThat(digest(filesAt(target)) === digest(control(seal)), 'Checkpoint changed during activation');
        if (!existsSync(source)) mkdirSync(source, { mode: 0o700 });
        folder(source);
        if (!existsSync(tombstone)) writeOnce(tombstone, 'Relocated by DAS. Restore with the authorized private runtime.\n');
        requireThat(readdirSync(source).join() === 'relocated', 'Legacy checkpoint path is occupied');
        flushDirectory(source);
        flushDirectory(product);
        const state = openNativeCheckpoint(product, { privateRoot }).read();
        releaseWriter(target);
        return { status: 'migrated', revision: state.revision, sourceSha256: authorization.sourceSha256 };
      }
      requireThat(existsSync(tombstone) && !existsSync(sourceCheckpoint), 'Migration location is inconsistent');
      return { status: 'migrated', revision: openNativeCheckpoint(product, { privateRoot }).read().revision,
        sourceSha256: authorization.sourceSha256 };
    }

    if (!existsSync(target) && !existsSync(rollback) && existsSync(sourceCheckpoint)) {
      migrationWriter(source, identity);
      const state = openNativeCheckpoint(product).read();
      const rows = filesAt(source);
      requireThat(rows['checkpoint.json'] === authorization.sourceSha256, 'Legacy state changed; preserve it for reconciliation');
      verifyHistory(state, rows);
      createControl(privateRoot, 'das-relocation-rollback.json', identity);
      releaseWriter(source);
      return { status: 'rolled_back', revision: state.revision, sourceSha256: authorization.sourceSha256 };
    }
    if (existsSync(target)) {
      requireThat(existsSync(seal) && digest(filesAt(backup)) === digest(control(seal)), 'Verified pre-migration backup is unavailable');
      migrationWriter(target, identity);
      const current = hash(verifiedFile(join(target, 'checkpoint.json'), maxCheckpoint, true));
      if (current !== authorization.sourceSha256 || digest(filesAt(target)) !== digest(control(seal))) {
        releaseWriter(target);
        return { status: 'held', reason: 'post_migration_changes', sourceSha256: authorization.sourceSha256 };
      }
      if (!existsSync(rollback)) createControl(privateRoot, 'das-relocation-rollback.json', identity);
      if (existsSync(source)) {
        folder(source);
        requireThat(readdirSync(source).every(name => name === 'relocated'), 'Legacy checkpoint path is occupied');
        if (existsSync(tombstone)) unlinkSync(tombstone);
        rmdirSync(source);
        flushDirectory(product);
      }
      boundary('before-rollback-move');
      renameSync(target, source);
      flushDirectory(privateRoot);
      flushDirectory(product);
      boundary('after-rollback-move');
    }
    requireThat(existsSync(rollback) && existsSync(sourceCheckpoint), 'Rollback requires an activated migration');
    const state = openNativeCheckpoint(product).read();
    if (existsSync(join(source, 'writer.lock', bindingFile))) {
      migrationWriter(source, identity);
      const restored = filesAt(source);
      if (existsSync(seal)) requireThat(digest(restored) === digest(control(seal)), 'Restored checkpoint differs from the exact backup');
      else requireThat(restored['checkpoint.json'] === authorization.sourceSha256, 'Restored legacy checkpoint changed');
      releaseWriter(source);
    }
    return { status: 'rolled_back', revision: state.revision, sourceSha256: authorization.sourceSha256 };
  });
}
