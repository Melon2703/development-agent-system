import { createHash } from 'node:crypto';
import { readFileSync, statSync } from 'node:fs';
import { join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LOCK, inventory } from '../../lib/core.mjs';
import { requiredMethods } from './contracts.mjs';
import { digest, hash, requireThat, shape } from './validation.mjs';

const reviewed = JSON.parse(readFileSync(new URL('../../workflow/integrations/selected-skills-lock.json', import.meta.url)));
const stageRoot = new URL('../stages/', import.meta.url);

export class ExecutionHold extends Error {
  constructor(code, evidence, action, reason) {
    super(reason);
    Object.assign(this, { code, evidence, action });
  }

  disposition(scope) {
    return { status: 'blocked', code: this.code, scope, evidence: this.evidence, action: this.action };
  }
}

export function methodFacts(facts = {}, native = false, contract) {
  const expanded = contract?.version === 2;
  const keys = expanded ? [...contract.facts, ...(contract.checks.some(check => ['node_when_applicable', 'node_required'].includes(check)) ? ['nodeCheck'] : [])]
    : ['materialDecision', 'materialDomainChange'];
  shape(facts, [], [...keys, 'nativeRequired'], 'Method triggers');
  requireThat(Object.entries(facts).every(([key, value]) => typeof value === 'boolean'
    || ((native || expanded) && key !== 'nativeRequired' && value === 'unknown')), 'Invalid method triggers');
  return native || expanded ? { ...Object.fromEntries(keys.map(key => [key, 'unknown'])), ...facts } : facts;
}

export function methodLocators(root, contract, track, facts, readLocal) {
  if (facts.nativeRequired) throw new ExecutionHold('denied_capability', contract.stage,
    'Use an authorized client with the required native capability.', 'Required native method invocation is held');
  return requiredMethods(contract, track, facts).map(method => {
    const path = posix.normalize(posix.join('pilot/stages', contract.stage, method.path));
    const folder = posix.dirname(path);
    try {
      const body = readLocal(path);
      const lock = JSON.parse(readLocal(LOCK));
      const pin = reviewed.skills[method.id];
      requireThat(lock.version === reviewed.version && lock.skills && digest(lock.skills[method.id]) === digest(pin),
        'Managed method pin differs from the reviewed original');
      // The reviewed skills@1.9.0 lock frames each normalized file with its path and byte length.
      // Reuse the installer inventory rules, which also reject links and unusual file types.
      const files = inventory(join(root, folder)).filter(entry => entry.stat.isFile());
      requireThat(files.length <= 32, 'Managed method exceeds file limit');
      files.sort((left, right) => Buffer.compare(Buffer.from(left.relative), Buffer.from(right.relative)));
      const tree = createHash('sha256');
      const locators = files.map(({ relative, stat }) => {
        requireThat(!(stat.mode & 0o111), 'Unexpected executable in pilot method');
        const file = `${folder}/${relative}`;
        const bytes = relative === 'SKILL.md' ? body : readLocal(file);
        const normalized = bytes.includes(0) ? bytes : Buffer.from(bytes.toString('latin1').replaceAll('\r\n', '\n'), 'latin1');
        tree.update(relative).update('\0').update(String(normalized.length)).update('\0').update(normalized);
        return { path: file, sha256: hash(bytes), bytes: bytes.length };
      });
      requireThat(tree.digest('hex') === pin.computedHash, 'Managed method differs from the reviewed original');
      const original = locators.find(item => item.path === path);
      requireThat(original, 'Missing managed method body');
      return { id: method.id, ...original, commit: pin.commit, delivery: 'locator',
        companions: locators.filter(item => item !== original && !item.path.endsWith('/agents/openai.yaml')) };
    } catch (error) {
      const missing = error.code === 'ENOENT';
      throw new ExecutionHold(missing ? 'missing_method' : 'unverified_method', path,
        'Restore the reviewed project-local original.',
        missing ? `Required original is missing at ${path}` : `Method at ${path} differs from the reviewed original`);
    }
  });
}

export function instructionLocator(stage, native = false, sourceSha256) {
  const url = new URL(`${stage}/instructions.md`, stageRoot);
  const bytes = readFileSync(url);
  requireThat(bytes.length > 0 && bytes.length <= 32 * 1024 && statSync(url).isFile(), 'Invalid pilot instructions');
  let source;
  if (sourceSha256) {
    const original = new URL(`../../workflow/stages/${stage}.md`, import.meta.url);
    const frozen = readFileSync(original);
    requireThat(hash(frozen) === sourceSha256, 'Frozen workflow stage differs from the reviewed source');
    source = { path: native ? fileURLToPath(original) : `workflow/stages/${stage}.md`, sha256: sourceSha256 };
  }
  return { ...(source && { source }), path: native ? fileURLToPath(url) : `pilot/stages/${stage}/instructions.md`,
    sha256: hash(bytes), bytes: bytes.length, delivery: 'locator' };
}

function approvedReleaseFacts(contract, assignment, supplied, readLocal) {
  const { artifact } = assignment.prerequisites.find(item => item.artifact.kind === 'work-scope');
  let scope;
  try {
    const bytes = readLocal(artifact.path);
    requireThat(hash(bytes) === artifact.sha256, 'Work-scope revision changed');
    const text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    scope = JSON.parse(text);
    // The scope ID and fixed property names use literal ASCII. Reject duplicate keys and escaped aliases.
    const compact = text.replace(/"(?:[^"\\]|\\.)*"|[ \t\r\n]+/g, match => match.startsWith('"') ? match : '');
    requireThat(compact === JSON.stringify(scope), 'Ambiguous release-scope JSON');
    if (assignment.semantic && scope.kind === 'work-scope') {
      requireThat(scope.sections?.execution_route && scope.requirements, 'Use an approved semantic Work Scope');
    } else shape(scope, ['version', 'scope', 'releaseRequirements'], [], 'Approved release scope');
    requireThat(scope.version === contract.releaseScopeVersion && scope.scope === assignment.scope,
      'Approved release scope version or scope differs');
    shape(scope.releaseRequirements, contract.facts, [], 'Release requirements');
    requireThat(Object.values(scope.releaseRequirements).every(value => typeof value === 'boolean'),
      'Release requirements need explicit applicability');
  } catch {
    throw new ExecutionHold('release_scope_unresolved', artifact,
      'Obtain owner approval of the exact work-scope revision with typed release requirements for this scope.',
      'The approved work scope does not establish the release requirements');
  }
  const bound = { ...scope.releaseRequirements, nodeCheck: true };
  for (const [key, value] of Object.entries(bound)) {
    if (typeof supplied[key] === 'boolean' && supplied[key] !== value) {
      throw new ExecutionHold('release_scope_conflict', key,
        'Use the approved scope requirements, or obtain approval for a new work-scope revision.',
        `Preparation conflicts with the approved requirement ${key}`);
    }
  }
  return { ...supplied, ...bound };
}

export function preparedContext(root, contract, assignment, readLocal) {
  const supplied = methodFacts(assignment.facts, assignment.native, contract);
  const facts = contract.releaseScopeVersion ? approvedReleaseFacts(contract, assignment, supplied, readLocal) : supplied;
  return { version: 1, facts, instructions: instructionLocator(contract.stage, assignment.native, contract.sourceSha256),
    methods: methodLocators(root, contract, assignment.track, facts, readLocal) };
}

export function prepareView(task, contract, limit = contract.recoveryLimit) {
  return { status: task.status, task: task.id, prepared: task.prepared,
    context: { ...task.execution.context, ...(task.execution.source && { source: task.execution.source }), stage: task.stage, objective: task.objective, scope: task.scope, lane: task.lane,
      ...(task.revisit && { revisit: task.revisit }),
      input: task.input, track: task.track, depth: task.depth, outputs: contract.outputs,
      ...(contract.version === 2 ? { mode: task.mode, prerequisites: task.prerequisites, checks: contract.checks }
        : { check: contract.check }),
      outcomes: contract.routes.filter(route => ['accept', 'ready', 'result'].includes(route.on)).map(route => route.code),
      gates: contract.gates, operations: ['record_decision', 'check', 'same_task_correction'],
      recoveryLimit: limit } };
}
