import { isUtf8 } from 'node:buffer';
import * as fs from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { assert, gitRoot, hash } from '../../lib/core.mjs';
import { audit, boundary } from '../../scripts/audit-sessions.mjs';

const schemaVersion = 1;
const MiB = 1024 * 1024;
const maxFile = 64 * MiB;
const maxPackage = 128 * MiB;
const maxEntries = 128;
const maxRows = 250_000;
const classes = ['environment', 'execution', 'derived', 'artifacts', 'references'];
const outcomes = ['completed', 'interrupted', 'unknown'];
const gaps = ['missing', 'inaccessible', 'unsupported', 'redacted', 'not-applicable'];
const supplementalGaps = {
  missing: 'No supplemental files were supplied for this class.',
  inaccessible: 'The exporter reported that the evidence could not be accessed.',
  unsupported: 'The exporter reported that the evidence format was unsupported.',
  redacted: 'The exporter intentionally omitted this class.',
  'not-applicable': 'The exporter reported that this class did not apply.',
};
const sourceGaps = {
  missing: 'The expected native source was unavailable.',
  unsupported: 'The supplied source is outside the supported Codex JSONL format.',
  redacted: 'Original native bytes were intentionally omitted.',
};
const name = value => typeof value === 'string' && /^[a-z0-9][a-z0-9._-]{0,127}$/.test(value) && !value.endsWith('.');
const sha = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value);
const bytes = value => Number.isSafeInteger(value) && value >= 0 && value <= maxFile;
const workspace = value => typeof value === 'string' && value.length <= 4096 && !value.includes('\0') &&
  (path.posix.isAbsolute(value) || /^[a-z]:[\\/]|^\\\\[^\\]+\\[^\\]+/i.test(value));
const unique = values => new Set(values).size === values.length;
const ordered = values => unique(values) && values.every((value, index) => !index || values[index - 1] < value);
const nativePath = id => `native-${id}.jsonl`;

function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
}

function exactKeys(value, keys) {
  assert(value && typeof value === 'object' && !Array.isArray(value) &&
    Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key)),
  'Unexpected evidence fields.');
}

function readBytes(file, max, appendOnly = false) {
  assert(fs.lstatSync(file).isFile(), 'Evidence files must be regular files.');
  const fd = fs.openSync(file, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW | fs.constants.O_NONBLOCK);
  try {
    const start = fs.fstatSync(fd, { bigint: true });
    assert(start.isFile() && start.nlink === 1n, 'Evidence files must be regular files with one link.');
    assert(start.size <= BigInt(max), 'Evidence file exceeds its byte limit.');
    const data = Buffer.alloc(Number(start.size));
    for (let offset = 0; offset < data.length;) {
      const count = fs.readSync(fd, data, offset, data.length - offset, offset);
      assert(count > 0, 'Evidence source shrank during capture.');
      offset += count;
    }
    const end = fs.fstatSync(fd, { bigint: true });
    assert(end.size >= start.size && (end.size > start.size ? appendOnly :
      end.mtimeNs === start.mtimeNs && end.ctimeNs === start.ctimeNs), 'Evidence source changed during capture.');
    if (end.size > start.size) {
      const chunk = Buffer.alloc(MiB);
      for (let offset = 0; offset < data.length;) {
        const count = fs.readSync(fd, chunk, 0, Math.min(chunk.length, data.length - offset), offset);
        assert(count > 0 && chunk.subarray(0, count).equals(data.subarray(offset, offset + count)),
          'Evidence prefix changed during capture.');
        offset += count;
      }
      assert(fs.fstatSync(fd, { bigint: true }).size >= end.size, 'Evidence source shrank during capture.');
    }
    return data;
  } finally {
    fs.closeSync(fd);
  }
}

function nativeSessionMetadata(data) {
  const newline = data.indexOf(10);
  const first = newline < 0 ? data.length : newline;
  if (first > MiB) return null;
  try {
    const row = JSON.parse(data.subarray(0, first).toString());
    return row?.type === 'session_meta' && typeof row.payload?.id === 'string' ? row : null;
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
}

function nativeHeader(data) {
  if (data.indexOf(10) < 0 || !isUtf8(data)) return null;
  const row = nativeSessionMetadata(data);
  const meta = row?.payload;
  if (!name(meta?.id) || !Number.isFinite(Date.parse(meta.timestamp ?? row.timestamp)) ||
      (meta.history_mode != null && !['legacy', 'paginated'].includes(meta.history_mode))) return null;
  return meta;
}

function physicalRows(data) {
  let rows = 0;
  for (let i = data.indexOf(10), start = 0; i >= 0; start = i + 1, i = data.indexOf(10, start)) {
    assert(i - start <= 16 * MiB, 'Native row exceeds its byte limit.');
    assert(++rows <= maxRows, 'Native log exceeds its row limit.');
  }
  for (let i = data.indexOf(13); i >= 0; i = data.indexOf(13, i + 1)) {
    assert(data[i + 1] === 10, 'Native log contains a bare carriage return.');
  }
  return rows;
}

function coverage(mode, sessions, attachments, overrides) {
  const observed = sessions.filter(session => session.capture);
  const state = observed.length
    ? observed.length === sessions.length && observed.every(session => session.state === 'available') ? 'available' : 'partial'
    : sessions.every(session => session.state === sessions[0].state) ? sessions[0].state : 'partial';
  return {
    native: { state, reason: observed.length
      ? 'Only indexed complete-line prefixes are available. Check individual session cutoffs and audit coverage.'
      : 'No original native rows are available. See individual session reasons.' },
    ...Object.fromEntries(classes.map(kind => {
      const included = attachments.some(file => file.kind === kind);
      if (!included) {
        const state = overrides[kind] ?? 'missing';
        return [kind, { state, reason: supplementalGaps[state] }];
      }
      return [kind, mode === 'shareable'
        ? { state: 'redacted', reason: 'Shareable derivatives are supplemental. Source fidelity and external access are unverified.' }
        : { state: 'available', reason: 'Explicitly selected supplemental files. Content and external access are unverified.' }];
    })),
  };
}

function validateManifest(manifest) {
  assert(manifest?.schemaVersion === schemaVersion, 'Unsupported evidence schema version.');
  exactKeys(manifest, ['schemaVersion', 'packageId', 'createdAt', 'content']);
  const { content } = manifest;
  exactKeys(content, ['mode', 'scope', 'sessions', 'attachments', 'coverage']);
  assert(['local', 'shareable'].includes(content.mode), 'Invalid package mode.');
  const { scope, sessions, attachments } = content;
  exactKeys(scope, ['since', 'untilExclusive', 'status', 'workspaces']);
  assert(typeof scope.since === 'string' && typeof scope.untilExclusive === 'string' &&
    boundary(scope.since) < boundary(scope.untilExclusive) && outcomes.includes(scope.status), 'Invalid execution scope.');
  assert(Array.isArray(scope.workspaces) && scope.workspaces.length <= maxEntries &&
    scope.workspaces.every(workspace) && ordered(scope.workspaces), 'Invalid recorded workspace scope.');
  assert(Array.isArray(sessions) && sessions.length > 0 && Array.isArray(attachments) &&
    sessions.length + attachments.length <= maxEntries, 'Invalid evidence index size.');

  for (const session of sessions) {
    assert(name(session?.id), 'Invalid session ID.');
    if (session.capture) {
      exactKeys(session, ['id', 'state', 'capture']);
      const capture = session.capture;
      exactKeys(capture, ['file', 'size', 'sha256', 'observedBytes', 'observedSha256', 'rows']);
      assert(content.mode === 'local' && scope.workspaces.length > 0 && capture.file === nativePath(session.id) &&
        bytes(capture.size) && capture.size > 0 && sha(capture.sha256) &&
        bytes(capture.observedBytes) && capture.observedBytes >= capture.size && sha(capture.observedSha256) &&
        Number.isSafeInteger(capture.rows) && capture.rows > 0 && capture.rows <= capture.size &&
        (capture.observedBytes === capture.size
          ? session.state === 'available' && capture.observedSha256 === capture.sha256
          : session.state === 'partial'), 'Invalid native capture boundary or file reference.');
    } else {
      exactKeys(session, ['id', 'state', 'reason']);
      assert(typeof session.state === 'string' && Object.hasOwn(sourceGaps, session.state) && session.reason === sourceGaps[session.state] &&
        (content.mode !== 'shareable' || ['missing', 'redacted'].includes(session.state)), 'Invalid native evidence gap.');
    }
  }
  assert(ordered(sessions.map(session => session.id)), 'Duplicate or unordered session IDs.');
  assert(content.mode !== 'shareable' || scope.workspaces.length === 0, 'Shareable evidence must omit recorded workspaces.');
  for (const entry of attachments) {
    exactKeys(entry, ['kind', 'label', 'file', 'size', 'sha256']);
    assert(classes.includes(entry.kind) && name(entry.label) && entry.file === `${entry.kind}-${entry.label}` &&
      bytes(entry.size) && sha(entry.sha256), 'Invalid supplemental file reference.');
  }
  assert(ordered(attachments.map(entry => entry.file)), 'Duplicate or unordered supplemental files.');

  exactKeys(content.coverage, ['native', ...classes]);
  for (const entry of Object.values(content.coverage)) {
    exactKeys(entry, ['state', 'reason']);
    assert(typeof entry.state === 'string' && typeof entry.reason === 'string', 'Invalid coverage entry.');
  }
  const overrides = Object.fromEntries(classes.map(kind => {
    const state = content.coverage[kind]?.state;
    assert(state === 'available' || gaps.includes(state), 'Invalid supplemental coverage state.');
    return [kind, state === 'available' ? 'missing' : state];
  }));
  assert(canonical(content.coverage) === canonical(coverage(content.mode, sessions, attachments, overrides)), 'Invalid coverage report.');
  const files = [...sessions.flatMap(session => session.capture ? [session.capture] : []), ...attachments];
  assert(files.reduce((total, entry) => total + entry.size, 0) <= maxPackage, 'Evidence package exceeds its byte limit.');
  assert(sessions.reduce((total, session) => total + (session.capture?.rows ?? 0), 0) <= maxRows, 'Evidence package exceeds its row limit.');
  assert(typeof manifest.createdAt === 'string' && Number.isFinite(Date.parse(manifest.createdAt)) &&
    new Date(manifest.createdAt).toISOString() === manifest.createdAt &&
    manifest.packageId === hash(canonical(content)), 'Invalid package timestamp or content fingerprint.');
  return files;
}

function pair(value) {
  const index = value.indexOf('=');
  assert(index > 0 && index < value.length - 1, 'Use NAME=VALUE for evidence mappings.');
  return [value.slice(0, index), value.slice(index + 1)];
}

function exportEvidence(destination, values) {
  const mode = values.shareable ? 'shareable' : 'local';
  const logs = (values.log ?? []).map(pair);
  const missing = values.missing ?? [];
  const redacted = values.redacted ?? [];
  const declarations = (values.attach ?? []).map(pair);
  const gapEntries = (values.gap ?? []).map(pair);
  assert(gapEntries.every(([kind, state]) => classes.includes(kind) && gaps.includes(state)) &&
    unique(gapEntries.map(([kind]) => kind)), 'Invalid or duplicate supplemental coverage override.');
  const overrides = Object.fromEntries(gapEntries);
  const ids = [...logs.map(([id]) => id), ...missing, ...redacted];
  assert(ids.length && ids.length + declarations.length <= maxEntries && ids.every(name) && unique(ids),
    'Supply unique lowercase session IDs using --log, --missing or --redacted.');
  assert(values.shareable ? !logs.length && !values.workspace?.length : !redacted.length,
    'Shareable export accepts omitted sessions and reviewed attachments only. Local export uses original sources.');
  const workspaces = [...new Set(values.workspace)].sort();
  assert(workspaces.length <= maxEntries && workspaces.every(workspace) && (!logs.length || workspaces.length),
    'Supply the exact recorded product workspace(s) for native logs.');
  assert(values.since && values.until && boundary(values.since) < boundary(values.until), 'Supply a valid half-open UTC window.');
  const status = values.status ?? 'unknown';
  assert(outcomes.includes(status), 'Invalid execution status.');
  const scope = { since: new Date(boundary(values.since)).toISOString(),
    untilExclusive: new Date(boundary(values.until)).toISOString(), status, workspaces };
  const sessions = [];
  const attachments = [];
  const payloads = new Map();
  let total = 0;
  const add = (file, data) => {
    assert(!payloads.has(file), 'Duplicate evidence file.');
    total += data.length;
    assert(total <= maxPackage, 'Evidence package exceeds its byte limit.');
    payloads.set(file, data);
    return { file, size: data.length, sha256: hash(data) };
  };
  const gap = (id, state) => sessions.push({ id, state, reason: sourceGaps[state] });
  for (const id of missing) gap(id, 'missing');
  for (const id of redacted) gap(id, 'redacted');
  for (const [id, source] of logs) {
    let observed;
    try {
      observed = readBytes(source, Math.min(maxFile, maxPackage - total), true);
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
      gap(id, 'missing');
      continue;
    }
    const complete = observed.lastIndexOf(10) + 1;
    const data = complete === observed.length ? observed : Buffer.from(observed.subarray(0, complete));
    const meta = source.endsWith('.jsonl') && nativeHeader(data);
    if (!meta) {
      gap(id, 'unsupported');
      continue;
    }
    assert(meta.id === id, 'Declared session ID differs from the native header.');
    const rows = physicalRows(data);
    const capture = { ...add(nativePath(id), data), observedBytes: observed.length, observedSha256: hash(observed), rows };
    sessions.push({ id, state: data.length === observed.length ? 'available' : 'partial', capture });
  }
  for (const [mapping, source] of declarations) {
    const [kind, label, extra] = mapping.split('/');
    assert(classes.includes(kind) && name(label) && extra === undefined && !Object.hasOwn(overrides, kind),
      'Use --attach CLASS/LABEL=FILE with a valid class and filename label. A class with files cannot have a gap override.');
    const data = readBytes(source, Math.min(maxFile, maxPackage - total));
    assert(mode === 'local' || !nativeSessionMetadata(data), 'A shareable attachment contains a native log.');
    attachments.push({ kind, label, ...add(`${kind}-${label}`, data) });
  }
  sessions.sort((a, b) => a.id < b.id ? -1 : Number(a.id > b.id));
  attachments.sort((a, b) => a.file < b.file ? -1 : Number(a.file > b.file));
  const content = { mode, scope, sessions, attachments, coverage: coverage(mode, sessions, attachments, overrides) };
  const manifest = { schemaVersion, packageId: hash(canonical(content)), createdAt: new Date().toISOString(), content };
  validateManifest(manifest);
  const index = JSON.stringify(manifest, null, 2) + '\n';
  assert(Buffer.byteLength(index) <= MiB, 'Evidence index exceeds its byte limit.');
  const root = path.join(fs.realpathSync(path.dirname(destination)), path.basename(destination));
  assert(gitRoot(path.dirname(root)) === null, 'Place evidence outside the Git worktree.');
  fs.mkdirSync(root, { mode: 0o700 });
  const write = (name, data) => fs.writeFileSync(path.join(root, name), data, { flag: 'wx', mode: 0o600 });
  for (const [file, data] of payloads) write(file, data);
  write('manifest.pending', index);
  fs.renameSync(path.join(root, 'manifest.pending'), path.join(root, 'manifest.json'));
  return manifest;
}

function loadEvidence(directory) {
  assert(fs.lstatSync(directory).isDirectory(), 'Import requires an extracted indexed folder.');
  const root = fs.realpathSync(directory);
  const raw = readBytes(path.join(root, 'manifest.json'), MiB);
  let manifest;
  try {
    assert(isUtf8(raw), 'Invalid manifest encoding.');
    manifest = JSON.parse(raw);
  } catch (error) {
    if (error instanceof SyntaxError) throw new Error('Malformed evidence manifest.');
    throw error;
  }
  const files = validateManifest(manifest);
  const expected = new Set(['manifest.json', ...files.map(entry => entry.file)]);
  const dir = fs.opendirSync(root);
  try {
    let entry;
    while ((entry = dir.readSync())) {
      assert(entry.isFile() && expected.delete(entry.name), 'Unexpected or unsafe package entry.');
    }
  } finally {
    dir.closeSync();
  }
  assert(expected.size === 0, 'Package is missing an indexed file.');
  const native = new Map(manifest.content.sessions.filter(session => session.capture)
    .map(session => [session.capture.file, session.id]));
  const snapshots = new Map();
  for (const entry of files) {
    const data = readBytes(path.join(root, entry.file), entry.size);
    assert(data.length === entry.size && hash(data) === entry.sha256, 'Evidence size or SHA-256 mismatch.');
    if (!native.has(entry.file)) {
      assert(manifest.content.mode === 'local' || !nativeSessionMetadata(data), 'A shareable attachment contains a native log.');
      continue;
    }
    assert(nativeHeader(data)?.id === native.get(entry.file) && data.at(-1) === 10 &&
      physicalRows(data) === entry.rows, 'Native snapshot does not match its indexed session or line boundary.');
    snapshots.set(entry.file, data);
  }
  return { manifest, snapshots };
}

async function main() {
  const [command, ...args] = process.argv.slice(2);
  const formats = {
    since: { type: 'string' }, until: { type: 'string' }, status: { type: 'string' },
    shareable: { type: 'boolean' },
  };
  for (const key of ['workspace', 'log', 'missing', 'redacted', 'attach', 'gap']) formats[key] = { type: 'string', multiple: true };
  assert(['export', 'validate', 'audit'].includes(command), 'Use export, validate or audit with an evidence directory.');
  const { values, positionals: [location, ...extra] } = parseArgs({ args, allowPositionals: true,
    options: command === 'export' ? formats : command === 'audit' ? { session: { type: 'string' } } : {} });
  assert(location && !extra.length, 'Supply one evidence directory.');
  const directory = path.resolve(location);
  if (command === 'export') return exportEvidence(directory, values);

  const { manifest, snapshots } = loadEvidence(directory);
  if (command === 'validate') return manifest;
  const { scope, sessions } = manifest.content;
  assert(values.session === undefined || sessions.some(session => session.id === values.session),
    'The requested session is outside the package index.');
  const available = values.session ? snapshots.has(nativePath(values.session)) : snapshots.size > 0;
  const workspaces = new Set(scope.workspaces);
  const metrics = available ? await audit([], null, boundary(scope.since), boundary(scope.untilExclusive), {
    snapshots, workspaceScope: cwd => workspace(cwd) ? workspaces.has(cwd) : undefined,
    sessionId: values.session, detail: true,
  }) : null;
  const analyzer = available ? Object.fromEntries(['audit-sessions.mjs', 'audit-detail.mjs'].map(file => [file,
    hash(fs.readFileSync(new URL(`../../scripts/${file}`, import.meta.url)))])) : null;
  return { manifest, selectedSession: values.session ?? null, analyzer, metrics,
    taskCoverage: {
      scope: values.session ? 'single-session' : 'package-sessions',
      relatedSessions: 'unverified',
      unavailableIndexedSessions: sessions.filter(session => session.state !== 'available')
        .map(({ id, state }) => ({ id, state })),
    },
  };
}

main().then(result => console.log(JSON.stringify(result, null, 2))).catch(error => {
  console.error(error.code ? `Evidence operation failed (${error.code}).` : error.message);
  process.exitCode = 1;
});
