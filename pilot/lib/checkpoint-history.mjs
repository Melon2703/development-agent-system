import { closeSync, existsSync, fsyncSync, lstatSync, mkdirSync, openSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { join } from 'node:path';
import { digest, hash, id, requireThat, sha, shape } from './validation.mjs';

export const receiptLimit = 4096;
export const rolloverReceipts = 3072;
export const rolloverBytes = 3 * 1024 * 1024;
export const rolloverAssignments = 48;
const pageBytes = 128 * 1024;
const cacheLimit = 128;
const leafKeys = 256;
const maps = new WeakMap();
const terminal = new Set(['completed', 'declined', 'cancelled']);
const own = (table, key) => Object.hasOwn(table ?? {}, key) ? table[key] : undefined;

export const attachHistory = (state, history) => {
  if (history) maps.set(state, history);
  return state;
};
export const copyHistory = (state, next) => attachHistory(next, maps.get(state));
export const canRollover = state => maps.has(state);
export const receiptAt = (state, key) => own(state?.receipts, key) ?? (state && maps.get(state))?.find('receipts', key);
export const taskAt = (state, key) => own(state?.tasks, key) ?? (state && maps.get(state))?.find('tasks', key);
export const sessionAt = (state, key) => own(state?.sessions, key) ?? (state && maps.get(state))?.find('sessions', key);

function entries(state, map) {
  const local = state?.[map] ?? {};
  const history = state && maps.get(state);
  if (!history) return Object.entries(local);
  return [...history.entries(map).filter(([key]) => !Object.hasOwn(local, key)), ...Object.entries(local)];
}
export const activeTasks = state => Object.values(state?.tasks ?? {});
function relatedTasks(state, map, keys) {
  const history = maps.get(state);
  const ids = new Set(history ? keys.flatMap(key => history.related(map, key)) : []);
  return [...[...ids].filter(id => !Object.hasOwn(state.tasks, id)).map(id => taskAt(state, id)), ...activeTasks(state)];
}
export const outputTasks = (state, path) => relatedTasks(state, 'outputTasks', [path]);
export const successorTasks = (state, predecessor) => relatedTasks(state, 'successorTasks', [predecessor]);
export const scopeNames = state => [...new Set([
  ...activeTasks(state).map(task => task.scope), ...(maps.get(state)?.keys('scopeTasks') ?? []),
])];
export const scopeTasks = (state, scope) => relatedTasks(state, 'scopeTasks', [scope]);
export const challengeTasks = (state, bindings) => relatedTasks(state, 'challengeTasks', bindings.map(({ artifact }) => digest(artifact)));
export function threadChildren(state, thread) {
  const local = Object.entries(state.sessions ?? {}).filter(([, session]) => session.child && session.rootSession === thread);
  const archived = maps.get(state)?.children(thread) ?? [];
  return [...archived.filter(([key]) => !Object.hasOwn(state.sessions, key)), ...local];
}
export const archivedThreadTask = (state, thread) => maps.get(state)?.threadTask(thread);
export function shouldSeal(state) {
  return Object.keys(state.receipts).length >= rolloverReceipts
    || Object.keys(state.tasks).length >= rolloverAssignments && Object.values(state.tasks).some(task => terminal.has(task.status))
    || Object.keys(state.sessions).length >= rolloverAssignments && Object.values(state.sessions).some(inactiveSession)
    || Buffer.byteLength(JSON.stringify(state)) >= rolloverBytes - 90;
}
const inactiveSession = session => session.closed || session.child && session.stop;

export function taskReceipts(state, task, after = 0) {
  return [
    ...(maps.get(state)?.taskReceipts(task, after) ?? []),
    ...Object.values(state.receipts).filter(row => row.revision > after && (row.task === task || row.hook?.task === task)),
  ].sort((a, b) => a.revision - b.revision);
}

// The public operator snapshot retains its complete view. Hooks use the working set and indexed lookups.
export function completeState(state) {
  const history = maps.get(state);
  if (!state.history || !history) return state;
  const receipts = Object.fromEntries([...history.allReceipts(), ...Object.entries(state.receipts)]);
  requireThat(Object.keys(receipts).length === state.revision, 'Historical and active receipt identities overlap');
  return { ...state, tasks: Object.fromEntries(entries(state, 'tasks')),
    sessions: Object.fromEntries(entries(state, 'sessions')), receipts };
}

function pages(rows, store) {
  const result = [];
  let batch = [];
  let bytes = 2;
  const flush = () => {
    if (batch.length) result.push({ pointer: store(batch), batch });
    batch = [];
    bytes = 2;
  };
  for (const row of rows) {
    const size = Buffer.byteLength(JSON.stringify(row)) + 1;
    if (batch.length >= 64 || bytes + size > pageBytes) flush();
    batch.push(row);
    bytes += size;
  }
  flush();
  return result;
}

// Immutable radix pages bind absence as well as presence. A missing or corrupt index page cannot be a cache miss.
function radix(load, store) {
  function lookup(pointer, key, address = hash(key), depth = 0) {
    for (let cursor = pointer; cursor;) {
      const node = load(cursor);
      if (node.entries) return own(node.entries, key);
      requireThat(depth < address.length && node.children, 'Invalid historical index page');
      cursor = own(node.children, address[depth++]);
    }
  }

  function* items(pointer) {
    if (!pointer) return;
    const node = load(pointer);
    if (node.entries) yield* Object.entries(node.entries);
    else for (const child of Object.values(node.children)) yield* items(child);
  }

  function update(pointer, rows, depth = 0) {
    const previous = pointer ? load(pointer) : { entries: {} };
    if (previous.entries) {
      const combined = new Map(Object.entries(previous.entries));
      for (const row of rows) combined.set(row[0], row[1]);
      if (combined.size <= leafKeys) return store({ entries: Object.fromEntries(combined) });
      rows = [...combined];
    }
    requireThat(depth < 64, 'Historical index key collision');
    const buckets = new Map();
    for (const row of rows) {
      const bucket = hash(row[0])[depth];
      if (!buckets.has(bucket)) buckets.set(bucket, []);
      buckets.get(bucket).push(row);
    }
    const children = { ...previous.children };
    for (const [bucket, pending] of buckets) children[bucket] = update(children[bucket], pending, depth + 1);
    return store({ children });
  }
  return { lookup, items, update };
}

export function checkpointHistory(folder, { verifiedFile, flushDirectory, maxCheckpoint, boundary }) {
  const directory = join(folder, 'history');
  const known = new Map();
  let failure;
  function load(pointer) {
    sha(pointer);
    if (known.has(pointer)) return known.get(pointer);
    try {
      const bytes = verifiedFile(join(directory, pointer + '.json'), maxCheckpoint, true);
      requireThat(hash(bytes) === pointer, 'checksum mismatch');
      const data = JSON.parse(bytes);
      if (known.size === cacheLimit) known.delete(known.keys().next().value);
      known.set(pointer, data);
      return data;
    } catch (error) {
      failure = new Error(`Historical checkpoint object unavailable (${error.code ?? error.message}); hold for recovery`);
      throw failure;
    }
  }

  function store(data) {
    const bytes = JSON.stringify(data);
    requireThat(Buffer.byteLength(bytes) <= maxCheckpoint, 'Historical checkpoint object is too large');
    const pointer = hash(bytes);
    const file = join(directory, pointer + '.json');
    if (existsSync(file)) {
      load(pointer);
      return pointer;
    }
    const temporary = join(directory, `pending-${randomUUID()}.tmp`);
    const fd = openSync(temporary, 'wx', 0o600);
    try {
      try {
        writeFileSync(fd, bytes);
        fsyncSync(fd);
      } finally {
        closeSync(fd);
      }
      renameSync(temporary, file);
    } finally {
      if (existsSync(temporary)) unlinkSync(temporary);
    }
    return pointer;
  }

  const index = radix(load, store);
  function read(state) {
    const head = state.history;
    if (!head) return {};
    shape(head, ['through', 'seal'], [], 'Checkpoint history');
    requireThat(Number.isSafeInteger(head.through) && head.through > 0 && head.through <= state.revision,
      'Invalid historical checkpoint revision');
    const seal = load(head.seal);
    requireThat(seal.through === head.through, 'Historical checkpoint disagrees with its active head');
    return seal;
  }

  function view(state) {
    known.clear();
    failure = undefined;
    const head = read(state);
    if (state.history) requireThat(lstatSync(directory).isDirectory() && !(lstatSync(directory).mode & 0o077),
      'Unsafe history directory');
    const roots = head.roots ?? {};
    const get = (map, key) => typeof key === 'string' && roots[map] ? index.lookup(roots[map], key) : undefined;
    const rowAt = (pointer, key) => {
      const row = load(pointer).find(([name]) => name === key);
      requireThat(row, 'Historical checkpoint index references a missing row');
      return row[1];
    };
    function related(map, key) {
      const chunks = [];
      for (let link = get(map, key); link;) {
        const segment = load(link);
        chunks.push(segment.keys);
        link = segment.previous;
      }
      return [...new Set(chunks.reverse().flat())];
    }
    return {
      related,
      keys: map => [...index.items(roots[map])].map(([key]) => key),
      find(map, key) {
        const pointer = typeof key === 'string' && get(map, key);
        return pointer ? rowAt(pointer, key) : undefined;
      },
      entries: map => [...index.items(roots[map])].map(([key, pointer]) => [key, rowAt(pointer, key)]),
      threadTask(thread) {
        return get('threadTasks', thread);
      },
      children(thread) {
        return related('threadChildren', thread).map(key => [key, rowAt(get('sessions', key), key)]);
      },
      taskReceipts(task, after) {
        const rows = [];
        for (let link = get('taskReceipts', task); link;) {
          const segment = load(link);
          if (segment.through <= after) break;
          for (const pointer of segment.pages) {
            for (const [, row] of load(pointer)) {
              if (row.revision > after && (row.task === task || row.hook?.task === task)) rows.push(row);
            }
          }
          link = segment.previous;
        }
        return rows;
      },
      allReceipts() {
        const rows = [];
        const locations = new Map();
        let next = head;
        while (next.through) {
          for (const pointer of next.receipts) {
            const batch = load(pointer);
            rows.push(...batch);
            for (const [key] of batch) locations.set(key, pointer);
          }
          for (const pointer of [...next.projections.tasks, ...next.projections.sessions]) load(pointer);
          const older = next.previous ? load(next.previous) : {};
          requireThat(next.first === (older.through ?? 0) + 1 && (older.through ?? 0) < next.through,
            'Historical checkpoint generations are not contiguous');
          next = older;
        }
        const sorted = rows.sort(([, a], [, b]) => a.revision - b.revision);
        const indexed = [...index.items(roots.receipts)];
        requireThat(sorted.length === (state.history?.through ?? 0)
          && indexed.length === sorted.length && indexed.every(([key, pointer]) => locations.get(key) === pointer)
          && sorted.every(([key, row], i) => row.id === key && row.revision === i + 1),
        'Historical checkpoint has incomplete receipts');
        return sorted;
      },
    };
  }

  function seal(state) {
    if (!existsSync(directory)) mkdirSync(directory, { mode: 0o700 });
    requireThat(lstatSync(directory).isDirectory() && !(lstatSync(directory).mode & 0o077), 'Unsafe history directory');
    const previous = read(state);
    const roots = { ...previous.roots };
    const receipts = Object.entries(state.receipts).sort(([, a], [, b]) => a.revision - b.revision);
    const start = (previous.through ?? 0) + 1;
    requireThat(receipts.length === state.revision - start + 1, 'Checkpoint receipts are incomplete');
    const taskPages = new Map();
    const changes = [];
    const receiptPages = pages(receipts, store).map(({ pointer, batch }) => {
      for (const [key, row] of batch) {
        id(key, 'historical receipt');
        requireThat(row.id === key && row.revision === start + changes.length, 'Historical receipt index is not contiguous');
        changes.push([key, pointer]);
        for (const task of new Set([row.task, row.hook?.task].filter(Boolean))) {
          if (!taskPages.has(task)) taskPages.set(task, new Set());
          taskPages.get(task).add(pointer);
        }
      }
      return pointer;
    });
    if (changes.length) roots.receipts = index.update(roots.receipts, changes);
    if (taskPages.size) roots.taskReceipts = index.update(roots.taskReceipts, [...taskPages].map(([task, pageSet]) => [task, store({
      through: state.revision, pages: [...pageSet], previous: index.lookup(roots.taskReceipts, task) ?? null,
    })]));
    const next = { ...state, receipts: {}, tasks: { ...state.tasks }, sessions: { ...state.sessions } };
    const projections = {};
    const threadTasks = new Map();
    const relationships = Object.fromEntries(['threadChildren', 'scopeTasks', 'successorTasks', 'challengeTasks', 'outputTasks']
      .map(name => [name, new Map()]));
    function relate(map, key, value) {
      if (!key) return;
      const grouped = relationships[map];
      if (!grouped.has(key)) grouped.set(key, new Set());
      grouped.get(key).add(value);
    }
    for (const map of ['tasks', 'sessions']) {
      // Seal the whole projection as it stood at this revision. Only inactive records move out of the working set.
      const rows = [];
      projections[map] = pages(Object.entries(state[map]), store).map(({ pointer, batch }) => {
        for (const [key, value] of batch) {
          const inactive = map === 'tasks' ? terminal.has(value.status) : inactiveSession(value);
          if (!inactive) continue;
          rows.push([key, pointer]);
          if (map === 'tasks') {
            if (value.binding && !value.supersededBy) threadTasks.set(value.binding.thread, key);
            relate('scopeTasks', value.scope, key);
            relate('successorTasks', value.predecessor, key);
            for (const artifact of value.challenged ?? []) relate('challengeTasks', digest(artifact), key);
            const approval = value.acceptance ?? value.inheritedApproval;
            for (const result of new Set([value.result, approval?.result, value.reviewRefresh?.result])) {
              const saved = typeof result === 'string' ? receiptAt(state, result)?.record?.body : result;
              for (const artifact of saved?.outputs ?? []) relate('outputTasks', artifact.path, key);
            }
            relate('outputTasks', value.gate?.review?.snapshot.path, key);
          } else if (value.child) relate('threadChildren', value.rootSession, key);
          delete next[map][key];
        }
        return pointer;
      });
      if (rows.length) roots[map] = index.update(roots[map], rows);
    }
    if (threadTasks.size) roots.threadTasks = index.update(roots.threadTasks, [...threadTasks]);
    for (const [map, groups] of Object.entries(relationships)) {
      if (groups.size) roots[map] = index.update(roots[map], [...groups].map(([key, values]) => [
        key, store({ keys: [...values], previous: index.lookup(roots[map], key) ?? null }),
      ]));
    }
    const pointer = store({ through: state.revision, first: start, previous: state.history?.seal ?? null,
      receipts: receiptPages, projections, roots });
    flushDirectory(directory);
    flushDirectory(folder);
    boundary('history-sealed');
    next.history = { through: state.revision, seal: pointer };
    return next;
  }

  return { view, seal, assertHealthy() { if (failure) throw failure; } };
}
