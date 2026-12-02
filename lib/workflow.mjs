import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import path from 'node:path';
import { assert, generated, hash, info, inventory, json, RECEIPT, SKILLS, text, writeJSON } from './core.mjs';

const BEGIN = '<!-- development-agent-system:begin -->';
const END = '<!-- development-agent-system:end -->';
const normalize = value => value.replaceAll('\r\n', '\n');
const versionPattern = /^\d+\.\d+\.\d+$/;
const links = /\[[^\]\n]+\]\(([^)\s]+)\)/g;

function digest(workflow, legacy = false) {
  const result = createHash('sha256');
  for (const { relative, file, stat } of inventory(workflow, { skip: generated })) {
    result.update((stat.isDirectory() ? 'D' : 'F') + relative + '\0');
    if (stat.isFile()) {
      const bytes = fs.readFileSync(file);
      const normalized = /\.(md|json|py)$/.test(file) || relative === 'VERSION' || (!legacy && file.endsWith('.txt'));
      result.update(Buffer.from(hash(normalized ? normalize(bytes.toString('utf8')) : bytes), 'hex'));
    }
  }
  return result.digest('hex');
}

function block(agents) {
  if (!agents.includes(BEGIN) && !agents.includes(END)) return null;
  const match = agents.match(new RegExp(`^${BEGIN}\\r?$[\\s\\S]*?^${END}(?=\\r?$)`, 'm'));
  assert(match && agents.split(BEGIN).length === 2 && agents.split(END).length === 2,
    'Malformed or duplicate managed AGENTS.md routing block.');
  return match;
}

export function inspectWorkflow(root) {
  const receiptFile = path.join(root, RECEIPT);
  const agentsFile = path.join(root, 'AGENTS.md');
  const workflow = path.join(root, 'workflow');
  assert(!info(path.join(root, 'AGENTS.override.md')), 'Root AGENTS.override.md takes precedence in Codex. Reconcile it first.');
  const agentsStat = info(agentsFile);
  const agents = agentsStat ? text(agentsFile) : '';
  assert(!agentsStat || fs.readFileSync(agentsFile).equals(Buffer.from(agents)), 'AGENTS.md must contain valid UTF-8.');
  const match = block(agents);
  const remainder = match ? agents.slice(0, match.index) + agents.slice(match.index + match[0].length) : agents;
  assert(!/workflow\/readme\.md/i.test(remainder), 'AGENTS.md already routes to the workflow outside the managed block.');
  if (!info(receiptFile)) {
    assert(!info(workflow) && !match, 'Unmanaged workflow or routing block already exists. Reconcile it first.');
    return { agents, mode: agentsStat?.mode };
  }
  const receipt = json(receiptFile);
  const { version, workflow_sha256: tree, agents_sha256: instructions, skills } = receipt;
  assert(skills === undefined || skills === false, 'Invalid managed skill mode in the workflow receipt.');
  assert(info(workflow)?.isDirectory() && versionPattern.test(version) && text(path.join(workflow, 'VERSION')).trim() === version,
    'Installed workflow version differs from its receipt.');
  assert(tree === digest(workflow, version.startsWith('1.')), 'Installed workflow has local changes. Preserve and reconcile them first.');
  assert(match && instructions === hash(normalize(match[0])), 'Managed AGENTS.md block has local changes. Reconcile them first.');
  return { agents, mode: agentsStat.mode, receipt };
}

function section(doc, name) {
  const match = doc.split(new RegExp(`^## ${name}\\s*$`, 'm'))[1]?.split(/^## /m)[0].trim();
  assert(match, `Missing section ${name}`);
  return match;
}

export function verifyStructure(workflow, seed = path.join(workflow, 'integrations/selected-skills-lock.json')) {
  const docs = new Map(inventory(workflow, { skip: generated }).filter(({ relative }) => relative.endsWith('.md'))
    .map(({ relative, file }) => [relative, normalize(text(file)).replace(/^```[^\n]*\n[\s\S]*?^```[ \t]*$/gm, '')]));
  const stages = new Map([...docs].filter(([name]) => /^stages\/[^/]+\.md$/.test(name)));
  const targets = new Map();
  const produced = new Set();
  const inputs = new Map();
  const names = doc => [...doc.matchAll(links)].map(match => match[1]);
  const slug = title => title.trim().toLowerCase().replace(/[^\p{L}\p{N}_ -]/gu, '').replaceAll(' ', '-');
  const skillPrefix = `../${SKILLS}/`;
  let profile;
  for (const [file, doc] of docs) {
    for (const link of names(doc).filter(value => !/^(https?:|mailto:)/.test(value))) {
      const [location, anchor] = link.split('#');
      const prefix = file === 'setup/agents.md' ? '' : path.posix.dirname(file);
      const relativeLink = file === 'setup/agents.md' ? location.replace(/^workflow\//, '') : location;
      const target = location ? path.posix.normalize(path.posix.join(prefix, decodeURIComponent(relativeLink))) : file;
      if (target.startsWith(skillPrefix)) {
        const [, name] = target.slice(skillPrefix.length).match(/^([a-z][a-z0-9-]+)\/SKILL\.md$/) ?? [];
        assert(name && link === path.posix.relative(prefix || '.', target),
          `Invalid managed skill link: ${file} → ${link}`);
        if (!profile) {
          const manifest = json(path.join(workflow, 'integrations/managed-skills.json'));
          profile = { providers: Object.entries(manifest.providers), pins: json(seed).skills };
        }
        const matches = profile.providers.filter(([, provider]) => Object.hasOwn(provider.skills, name));
        const [provider, spec] = matches[0] ?? [];
        const pin = profile.pins?.[name];
        assert(matches.length === 1 && pin?.source === provider && pin.skillPath === `${spec.skills[name].path}/SKILL.md`,
          `Managed skill link is outside the reviewed profile: ${file} → ${link}`);
        continue;
      }
      assert(docs.has(target), `Broken workflow link: ${file} → ${link}`);
      if (anchor) {
        const anchors = new Set();
        for (const [, title] of docs.get(target).matchAll(/^#{1,6} (.+)$/gm)) {
          const base = slug(title);
          let candidate = base;
          for (let suffix = 1; anchors.has(candidate); suffix++) candidate = `${base}-${suffix}`;
          anchors.add(candidate);
        }
        assert(anchors.has(decodeURIComponent(anchor)), `Broken anchor: ${file} → ${link}`);
      }
    }
  }
  assert(names(docs.get('setup/agents.md')).includes('workflow/README.md'), 'Managed AGENTS.md must link the workflow router.');
  const index = new Set(names(section(docs.get('README.md'), 'Stage index')));
  assert(index.size === stages.size && [...stages.keys()].every(file => index.has(file)), 'Stage index differs from stage files.');
  const policies = new Set(names(section(docs.get('README.md'), 'Shared policies')));
  assert([...docs.keys()].filter(file => file.startsWith('policies/')).every(file => policies.has(file)), 'A shared policy is missing from the router.');
  for (const [file, doc] of stages) {
    assert(doc.match(/^\*\*ID\*\* `([a-z-]+)` · \*\*Owner\*\* .+$/m)?.[1] === path.posix.basename(file, '.md'), `Invalid stage ID or owner: ${file}`);
    for (const heading of ['Procedure', 'Acceptance and approval', 'Stop and parallel work']) section(doc, heading);
    assert(names(section(doc, 'Preconditions and policies')).some(link => link.startsWith('../policies/')), `Missing policy link: ${file}`);
    const artifacts = [...section(doc, 'Outputs').matchAll(/^- `([a-z-]+)`/gm)].map(match => match[1]);
    assert(artifacts.length, `Missing output ID: ${file}`);
    for (const item of artifacts) produced.add(item);
    inputs.set(file, [...section(doc, 'Inputs').matchAll(/`([a-z]+(?:-[a-z]+)+)`/g)].map(match => match[1]));
    const rows = section(doc, 'Routing').split('\n').filter(line => line.startsWith('|')).slice(2);
    assert(rows.length, `Missing routes: ${file}`);
    targets.set(file, rows.flatMap(row => {
      const next = names(row).map(link => link.startsWith('../README.md#') ? link.slice(13) : `stages/${link}`)
        .filter(link => stages.has(link) || ['blocked', 'complete'].includes(link));
      assert(next.length, `Route has no destination: ${file} ${row}`);
      return next;
    }));
  }
  for (const [file, artifacts] of inputs) {
    for (const item of artifacts) assert(produced.has(item) || ['design-first', 'figma-first', 'runtime-first', 'code-only', 'maintenance-only'].includes(item), `Unknown input ${item} in ${file}`);
  }
  const entries = names(section(docs.get('README.md'), 'Start here')).filter(file => stages.has(file));
  for (const id of ['product-framing', 'feature-intake', 'maintenance']) assert(entries.includes(`stages/${id}.md`), `Missing entry point: ${id}`);
  function reachable(start, graph) {
    const visited = new Set(start);
    for (const item of visited) for (const target of graph.get(item) ?? []) visited.add(target);
    return visited;
  }
  const forward = reachable(entries, targets);
  assert([...stages.keys()].every(file => forward.has(file) && reachable([file], targets).has('complete')), 'Unreachable stage or missing path to completion.');
}

export function prepareWorkflow(source, current, staging, version, withoutSkills = false) {
  if (current.receipt) {
    const next = version.split('.').map(Number);
    const old = current.receipt.version.split('.').map(Number);
    const first = next.findIndex((value, index) => value !== old[index]);
    const migrateTo3 = version === '3.0.0' && ['2.2.2', '2.3.0'].includes(current.receipt.version);
    assert(old[0] === next[0] || (old[0] === 1 && next[0] === 2) || migrateTo3,
      'Workflow versions require an explicit schema migration.');
    assert(first < 0 || next[first] > old[first], `Refusing to downgrade workflow ${current.receipt.version} to ${version}.`);
  }
  const workflow = path.join(staging, 'workflow');
  fs.cpSync(source, workflow, { recursive: true, filter: file => {
    const relative = path.relative(source, file);
    return !generated(path.basename(file)) && !['tools', 'VERSION'].includes(relative);
  } });
  fs.writeFileSync(path.join(workflow, 'VERSION'), version + '\n');
  verifyStructure(workflow);
  const tree = digest(workflow);
  assert(current.receipt?.version !== version || current.receipt.workflow_sha256 === tree,
    'This toolkit version contains a different workflow. Use a release with a new version.');
  if (current.receipt?.version === version) return [];
  const newline = current.agents.includes('\r\n') ? '\r\n' : '\n';
  const managed = [BEGIN, normalize(text(path.join(workflow, 'setup/agents.md'))).trim().replaceAll('\n', newline), END].join(newline);
  const existing = block(current.agents);
  const nextAgents = existing
    ? current.agents.slice(0, existing.index) + managed + current.agents.slice(existing.index + existing[0].length)
    : current.agents + (current.agents ? newline + (current.agents.endsWith(newline) ? '' : newline) : '') + managed + newline;
  const agents = path.join(staging, 'AGENTS.md');
  const receipt = path.join(staging, RECEIPT);
  fs.writeFileSync(agents, nextAgents);
  if (current.mode !== undefined) fs.chmodSync(agents, current.mode & 0o777);
  writeJSON(receipt, { version, workflow_sha256: tree, agents_sha256: hash(normalize(managed)), ...(withoutSkills && { skills: false }) });
  return [['workflow', workflow], ...(nextAgents === current.agents ? [] : [['AGENTS.md', agents]]), [RECEIPT, receipt]];
}
