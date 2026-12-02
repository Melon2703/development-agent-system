import * as fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { assert, hash, info, inventory, json, LOCK, output, run, SKILLS, text, writeJSON } from './core.mjs';

const NATIVE_LOCK = 'skills-lock.json';
const skillName = /^[a-z][a-z0-9-]+$/;
const revision = /^[0-9a-f]{40}$/;
const providerName = /^[a-z\d][\w.-]*\/[a-z\d][\w.-]*$/i;
const skillCLI = fileURLToPath(import.meta.resolve('skills/bin/cli.mjs'));

function native(root, ...args) {
  return output(run(process.execPath, [skillCLI, ...args], root), `Vercel Skills ${args[0]}`);
}

function entries(file) {
  const value = json(file);
  assert(value.version === 2 && value.skills && Object.keys(value.skills).length > 0,
    `Expected a nonempty Vercel Skills v2 lock: ${file}`);
  for (const [name, entry] of Object.entries(value.skills)) {
    assert(skillName.test(name) && entry?.sourceType === 'github' && providerName.test(entry.source) &&
      revision.test(entry.commit) && /^[0-9a-f]{64}$/.test(entry.computedHash) && entry.installMode === 'copy' &&
      Object.keys(entry).every(key => ['source', 'sourceType', 'commit', 'computedHash', 'installMode', 'ref', 'skillPath'].includes(key)) &&
      /^(?:[\w-]+\/)*SKILL\.md$/.test(entry.skillPath) && (!entry.ref || entry.ref === entry.commit),
    `Unsupported managed lock entry ${name}. Use a verified lock with exact Git commits.`);
  }
  return value.skills;
}

function inspectFolders(root, names, owned = names) {
  for (const name of ['.agents', SKILLS]) {
    const folder = info(path.join(root, name));
    assert(!folder || folder.isDirectory(), `Expected an ordinary directory: ${name}`);
  }
  for (const name of names) {
    const folder = path.join(root, SKILLS, name);
    if (!info(folder)) continue;
    assert(owned.includes(name), `Unmanaged skill already exists: ${name}`);
    inventory(folder);
  }
  const nativeFile = path.join(root, NATIVE_LOCK);
  if (info(nativeFile)) {
    const overlap = names.filter(name => Object.hasOwn(json(nativeFile).skills ?? {}, name));
    assert(!overlap.length, `The existing skills-lock.json also owns: ${overlap.join(', ')}`);
  }
}

function checkIntegrity(dir, names, allowMissing = false) {
  const statuses = new Map(JSON.parse(native(dir, 'list', '--json')).map(skill => [skill.name, skill.status]));
  for (const name of names) {
    assert(statuses.get(name) === 'tracked' || (allowMissing && !info(path.join(dir, SKILLS, name))),
      `Skill ${name} is missing or differs from its managed lock. Reconcile local changes first.`);
  }
}

// Verify ownership and local edits without passing unrelated product files or configuration to Skills CLI.
function checkLocal(root, names, lockFile, staging, allowMissing = true) {
  if (!names.length) return;
  const copy = fs.mkdtempSync(path.join(staging, 'inspect-'));
  const directory = path.join(copy, SKILLS);
  fs.mkdirSync(directory, { recursive: true });
  fs.copyFileSync(lockFile, path.join(copy, NATIVE_LOCK));
  for (const name of names) {
    const folder = path.join(root, SKILLS, name);
    if (info(folder)) fs.cpSync(folder, path.join(directory, name), { recursive: true });
  }
  try {
    checkIntegrity(copy, names, allowMissing);
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
}

function checkProfile(actual, reviewed, specifications) {
  assert(Object.keys(actual).length === specifications.size, 'Skill set differs from the workflow’s reviewed profile. Run a full update.');
  for (const [name, spec] of specifications) {
    const entry = actual[name];
    const pin = reviewed[name];
    assert(entry && pin && entry.source === spec.provider && entry.skillPath === `${spec.path}/SKILL.md` &&
      entry.source === pin.source && entry.commit === pin.commit &&
      entry.skillPath === pin.skillPath && entry.computedHash === pin.computedHash,
    `Skill ${name} differs from the workflow’s reviewed profile. Run a full update.`);
    assert((spec.skills ?? []).every(dependency => Object.hasOwn(actual, dependency)), `Missing dependency for skill ${name}`);
  }
}

function compatible(folder, name, selection, spec) {
  const allowed = spec?.executables ?? {};
  const files = new Map(inventory(folder).filter(({ stat }) => stat.isFile()).map(item => [item.relative, item]));
  for (const file of ['SKILL.md', ...(spec?.files ?? []), ...Object.keys(allowed)]) {
    assert(files.has(file), `${name} is missing its companion ${file}`);
  }
  for (const [relative, { file, stat }] of files) {
    const content = fs.readFileSync(file);
    if (Object.hasOwn(allowed, relative)) {
      assert(hash(content) === allowed[relative], `Executable companion changed and needs review: ${name}/${relative}`);
      continue;
    }
    assert((relative.endsWith('.md') || relative === 'agents/openai.yaml') && !content.includes(0) &&
      !(stat.mode & 0o111) && !content.subarray(0, 2).equals(Buffer.from('#!')), `Unreviewed companion: ${name}/${relative}`);
    const prose = content.toString().replaceAll('\r\n', '\n');
    if (relative === 'SKILL.md') {
      const headers = prose.match(/^---\n([\s\S]*?)\n---/);
      assert(headers?.[1].split('\n').some(line => line === `name: ${name}`) && /^description:\s*\S/m.test(headers[1]) &&
        !/^(allowed-tools|dependencies|compatibility|disable-model-invocation):/m.test(headers[1]), `Incompatible skill metadata: ${name}`);
    }
    if (relative === 'agents/openai.yaml') {
      assert(prose.split('\n').filter(line => /^\S/.test(line)).every(line => line === 'interface:'),
        `New client requirements in ${name}/${relative}`);
    }
    const instructions = prose.replace(/^```[^\n]*\n[\s\S]*?^```[ \t]*$/gm, '');
    for (const [, companion] of instructions.matchAll(/\]\(([^)\s:#]+\.(?:md|sh|yaml))(?:#[^)]*)?\)/g)) {
      assert(files.has(path.posix.normalize(path.posix.join(path.posix.dirname(relative), companion))), `Missing companion link: ${name}/${companion}`);
    }
    for (const [, called] of instructions.matchAll(/(?:call|invoke|run)\s+(?:(?:the\s+)?Skill(?:\s+tool)?(?:\s+with)?\s+)["'`]([a-z][a-z\d-]+)["'`]/gi)) {
      assert(selection.includes(called) && (!spec || spec.skills?.includes(called)), `Unapproved companion skill: ${name} → ${called}`);
    }
  }
}

export async function prepareSkills(root, staging, integration, action) {
  const manifest = json(path.join(integration, 'managed-skills.json'));
  const specifications = new Map(Object.entries(manifest.providers)
    .flatMap(([provider, config]) => Object.entries(config.skills).map(([name, spec]) => [name, { ...spec, provider }])));
  const lockFile = path.join(root, LOCK);
  const oldBytes = info(lockFile) ? text(lockFile) : null;
  const old = oldBytes ? entries(lockFile) : {};
  const owned = Object.keys(old);
  const seed = path.join(integration, 'selected-skills-lock.json');
  // Candidate preparation uses the proposed manifest against upstream. The released seed
  // can still refer to the previous path or selection until the candidate is accepted.
  const reviewed = action === 'candidate' ? null : entries(seed);
  if (reviewed) checkProfile(reviewed, reviewed, specifications);
  const selected = [...specifications.keys()];
  if (['restore', 'validate'].includes(action)) checkProfile(old, reviewed, specifications);
  assert(selected.length, 'No managed skill lock exists. Use init or adopt first.');
  const affected = [...new Set([...owned, ...selected])];
  inspectFolders(root, affected, owned);
  checkLocal(root, owned, lockFile, staging);
  const verifyOwned = () => checkLocal(root, owned, lockFile, staging, false);
  const installed = selected.every(name => info(path.join(root, SKILLS, name)));
  if (action === 'validate' || (installed && (action === 'restore' || (action === 'seed' && oldBytes === text(seed))))) {
    return { changes: [], verify: verifyOwned };
  }
  const work = path.join(staging, 'skills');
  fs.mkdirSync(work);
  const candidate = path.join(work, NATIVE_LOCK);
  if (action === 'candidate') {
    for (const [provider, { skills, license }] of Object.entries(manifest.providers)) {
      assert(providerName.test(provider), `Invalid provider: ${provider}`);
      const remote = `https://github.com/${provider}`;
      const commit = output(run('git', ['ls-remote', remote + '.git', 'HEAD'], work), `Resolve ${provider}`).split('\t')[0];
      assert(revision.test(commit), `Cannot resolve ${provider} HEAD.`);
      const response = await fetch(`https://raw.githubusercontent.com/${provider}/${commit}/LICENSE`, { signal: AbortSignal.timeout(45000) });
      assert(response.ok && await response.text() === text(path.join(integration, license)),
        `Cannot confirm the reviewed license of ${provider} at ${commit}.`);
      native(work, 'add', `${remote}/tree/${commit}`, '--skill', ...Object.keys(skills), '--agent', 'codex', '--yes', '--copy');
      const resolved = entries(candidate);
      assert(Object.keys(skills).every(name => resolved[name]?.commit === commit), `Selected skills missing, renamed or resolved unexpectedly in ${provider}.`);
    }
  } else {
    fs.copyFileSync(action === 'restore' ? lockFile : seed, candidate);
    native(work, 'install', '--agent', 'codex', '--frozen-lockfile');
  }
  const resolved = entries(candidate);
  checkProfile(resolved, action === 'candidate' ? resolved : reviewed, specifications);
  checkIntegrity(work, selected);
  for (const name of selected) {
    const spec = specifications.get(name);
    compatible(path.join(work, SKILLS, name), name, selected, spec);
    if ([path.join(os.homedir(), '.agents/skills'), path.join(root, '.codex/skills')].some(dir => info(path.join(dir, name, 'SKILL.md')))) {
      console.warn(`Possible duplicate skill ${name}. Select the managed project copy explicitly.`);
    }
  }
  assert((info(lockFile) ? text(lockFile) : null) === oldBytes, 'The managed skill lock changed during preparation.');
  inspectFolders(root, affected, owned);
  checkLocal(root, owned, lockFile, staging);
  const changes = affected.flatMap(name => {
    const target = `${SKILLS}/${name}`;
    if (!resolved[name]) return info(path.join(root, target)) ? [[target, null]] : [];
    return old[name]?.computedHash === resolved[name].computedHash && info(path.join(root, target))
      ? [] : [[target, path.join(work, target)]];
  });
  if (text(candidate) !== oldBytes) changes.push([LOCK, candidate]);
  return { changes, verify: () => checkLocal(root, selected, lockFile, staging, false) };
}
