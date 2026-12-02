import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import path from 'node:path';

export const RECEIPT = '.workflow-install.json';
export const LOCK = '.workflow-skills-lock.json';
export const SKILLS = '.agents/skills';
export const TRANSACTION = '.workflow-transaction';
export const CHECKPOINT_DIRECTORY = '.das-pilot';

export function transactionConflict(staging) {
  return new Error(`Another operation or interrupted recovery owns ${staging}. See Resolve installation conflicts: https://github.com/Melon2703/development-agent-system/blob/main/workflow/setup/product.md#resolve-installation-conflicts`);
}

export function assert(condition, message) {
  if (!condition) throw new Error(message);
}

export function info(file) {
  return fs.lstatSync(file, { throwIfNoEntry: false });
}

export function text(file) {
  assert(info(file)?.isFile(), `Expected a regular file: ${file}`);
  return fs.readFileSync(file, 'utf8');
}

export function json(file) {
  const data = JSON.parse(text(file));
  assert(data && typeof data === 'object' && !Array.isArray(data), `Expected an object: ${file}`);
  return data;
}

export function writeJSON(file, value) {
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n');
}

export function hash(value) {
  return createHash('sha256').update(value).digest('hex');
}

export function run(program, args, cwd) {
  const env = { ...process.env, LC_ALL: 'C', DISABLE_TELEMETRY: '1', GIT_TERMINAL_PROMPT: '0' };
  for (const key of ['GIT_DIR', 'GIT_WORK_TREE', 'GIT_COMMON_DIR', 'GIT_INDEX_FILE', 'GIT_CEILING_DIRECTORIES']) delete env[key];
  const result = spawnSync(program, args, { cwd, env, encoding: 'utf8', timeout: 180000, maxBuffer: 4 * 1024 * 1024 });
  if (result.error) throw result.error;
  return result;
}

export function output(result, operation) {
  assert(result.status === 0, `${operation}: ${(result.stderr || result.stdout || 'failed').trim()}`);
  return result.stdout;
}

export function gitRoot(root) {
  const result = run('git', ['rev-parse', '--show-toplevel'], root);
  if (result.status !== 0 && /not a git repository/.test(result.stderr)) return null;
  return fs.realpathSync(output(result, 'Inspect Git root').trim());
}

export const generated = name => ['.DS_Store', '__pycache__'].includes(name) || name.endsWith('.pyc');

export function inventory(root, { skip = () => false } = {}) {
  const entries = [];
  function visit(dir, prefix) {
    assert(info(dir)?.isDirectory(), `Expected a directory: ${dir}`);
    for (const name of fs.readdirSync(dir).sort()) {
      if (skip(name)) continue;
      const relative = prefix + name;
      const file = path.join(dir, name);
      const stat = info(file);
      assert(!name.startsWith('.') && (stat?.isFile() || stat?.isDirectory()), `Unsafe entry: ${file}`);
      entries.push({ relative, file, stat });
      if (stat.isDirectory()) visit(file, relative + '/');
    }
  }
  visit(root, '');
  return entries;
}

// Prepare on the destination filesystem and replace only explicitly owned paths.
export async function transaction(root, action) {
  const staging = path.join(root, TRANSACTION);
  try {
    fs.mkdirSync(staging, { mode: 0o700 });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    throw transactionConflict(staging);
  }
  let recovery = false;
  try {
    return await action(staging, (changes, verify) => {
      const backups = path.join(staging, 'previous');
      fs.mkdirSync(backups);
      const plan = changes.map(([target, source]) => ({ target, source, existed: Boolean(info(path.join(root, target))) }));
      writeJSON(path.join(staging, 'recovery.json'), plan);
      const started = [];
      const created = [];
      try {
        for (const parent of ['.agents', SKILLS]) {
          if (plan.some(({ target, source }) => source && target.startsWith(parent + '/'))) {
            const dir = path.join(root, parent);
            if (!info(dir)) {
              fs.mkdirSync(dir);
              created.push(dir);
            }
            assert(info(dir)?.isDirectory(), `Expected an ordinary directory: ${dir}`);
          }
        }
        for (const [index, { target, source, existed }] of plan.entries()) {
          const file = path.join(root, target);
          const backup = path.join(backups, String(index));
          if (existed) fs.renameSync(file, backup);
          started.push({ file, backup, source });
          if (source) fs.renameSync(source, file);
        }
        verify();
      } catch (error) {
        try {
          for (const { file, backup, source } of started.reverse()) {
            if (source && info(file)) fs.renameSync(file, source);
            if (info(backup)) fs.renameSync(backup, file);
          }
          for (const dir of created.reverse()) fs.rmdirSync(dir);
        } catch (rollbackError) {
          recovery = true;
          throw new Error(`Recovery needed at ${staging}: ${rollbackError.message}`, { cause: error });
        }
        throw error;
      }
    });
  } finally {
    if (!recovery) fs.rmSync(staging, { recursive: true, force: true });
  }
}
