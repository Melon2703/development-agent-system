import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const stages = ['product-framing', 'ux-definition'];
const oracle = {
  'product-framing': [[38, 'ux-definition'], [39, 'feature-intake'], [40, 'blocked'],
    [41, 'product-framing'], [42, 'product-framing'], [43, 'complete']],
  'ux-definition': [[41, 'visual-direction'], [42, 'engineering-contracts'], [43, 'feature-intake'],
    [44, 'product-framing'], [45, 'engineering-contracts'], [46, 'blocked'], [47, 'complete']],
};

function readContract(stage) {
  return JSON.parse(readFileSync(new URL(`../pilot/stages/${stage}/contract.json`, import.meta.url)));
}

test('pilot contracts each retain every frozen row and its single immediate destination', async () => {
  const { validateContract } = await import('../pilot/lib/contracts.mjs');
  for (const stage of stages) {
    const contract = validateContract(readContract(stage));
    assert.deepEqual(contract.routes.map(({ line, destination }) => [line, destination]), oracle[stage]);
    const lines = readFileSync(new URL(`../workflow/stages/${stage}.md`, import.meta.url), 'utf8').split('\n');
    for (const { line, source } of contract.routes) {
      assert.equal(lines[line - 1], source);
    }
  }
});

test('rejects missing method bindings, unauthorized fields, duplicate outcomes and multi-target routes', async () => {
  const { validateContract } = await import('../pilot/lib/contracts.mjs');
  for (const mutate of [
    value => value.methods.shift(),
    value => (value.approved = true),
    value => (value.routes[1].code = value.routes[0].code),
    value => (value.routes[0].destination = ['ux-definition', 'maintenance']),
    value => (value.routes[0].destination = 'made-up'),
    value => (value.routes[0].source += ' [Maintenance](maintenance.md) |'),
  ]) {
    const value = readContract('product-framing');
    mutate(value);
    assert.throws(() => validateContract(value), /Pilot contract/);
  }
});

test('preparation and conditional operations select direct original method bindings', async () => {
  const { loadContracts, requiredMethods } = await import('../pilot/lib/contracts.mjs');
  const contracts = loadContracts();
  const framing = contracts['product-framing'];
  const ux = contracts['ux-definition'];
  assert.deepEqual(requiredMethods(framing, 'greenfield').map(method => method.path),
    ['../../../.agents/skills/grilling/SKILL.md']);
  assert.deepEqual(requiredMethods(framing, 'existing'), []);
  assert.deepEqual(requiredMethods(ux, 'greenfield'), []);
  assert.deepEqual(requiredMethods(ux, 'existing', { materialDecision: true, materialDomainChange: true })
    .map(method => method.path), ['../../../.agents/skills/grilling/SKILL.md', '../../../.agents/skills/domain-modeling/SKILL.md']);
});

test('M01/M02/M08: the expanded registry pins 22 scoped stage procedures and 250 typed outcomes', async () => {
  const { readdirSync } = await import('node:fs');
  const { loadContracts, validateContract } = await import('../pilot/lib/contracts.mjs');
  const { instructionLocator } = await import('../pilot/lib/execution.mjs');
  const contracts = loadContracts();
  const originals = readdirSync(new URL('../workflow/stages/', import.meta.url))
    .filter(name => name.endsWith('.md')).map(name => name.slice(0, -3)).sort();
  assert.deepEqual(Object.keys(contracts).sort(), originals);
  assert.equal(Object.values(contracts).reduce((count, { routes }) => count + routes.length, 0), 250);
  for (const stage of originals) {
    const contract = contracts[stage];
    const lines = readFileSync(new URL(`../workflow/stages/${stage}.md`, import.meta.url), 'utf8').split('\n');
    const start = lines.indexOf('## Routing');
    const rows = lines.slice(start + 1).filter(line => line.startsWith('|')).slice(2);
    assert.deepEqual(contract.routes.map(route => route.source), rows, stage);
    assert.equal(new Set(contract.routes.map(route => route.code)).size, rows.length, stage);
    const locator = instructionLocator(stage, false, contract.sourceSha256);
    assert.equal(locator.path, `pilot/stages/${stage}/instructions.md`);
    if (contract.version === 2) {
      assert.equal(locator.source.path, `workflow/stages/${stage}.md`);
      const suspect = readContract(stage);
      suspect.routes[0].destination = 'blocked';
      if (contract.routes[0].destination !== 'blocked') assert.throws(() => validateContract(suspect), /reviewed binding/);
    }
  }
  const behavior = readContract('implement-behavior');
  behavior.methods = behavior.methods.filter(method => method.id !== 'tdd');
  assert.throws(() => validateContract(behavior), /reviewed binding/);
  assert.throws(() => instructionLocator('work-scope', false, 'a'.repeat(64)), /differs from the reviewed source/);
});

test('R01/R05/M04/M05: scoped outcomes reject unknown, contradictory and incomplete result facts', async () => {
  const { loadContracts } = await import('../pilot/lib/contracts.mjs');
  const { resultRoute } = await import('../pilot/lib/results.mjs');
  const contracts = loadContracts();
  const artifact = (kind, name) => ({ kind, path: name + '.txt', sha256: 'a'.repeat(64), revision: 'one' });
  const bindings = kinds => kinds.map(kind => ({ artifact: artifact(kind, kind), readiness: 'approved' }));
  const evidence = [artifact('evidence', 'check')];
  const runtime = { mode: 'runtime', track: 'existing', prerequisites: bindings(['work-scope', 'selected-ux']) };
  const candidate = { binding: { thread: 'example', turn: 'turn' }, outcome: 'ready',
    routes: ['exact_candidate'], outputs: [artifact('runtime-evidence', 'runtime')], evidence,
    methods: {}, facts: { figma: false, essentialBoundary: false } };
  assert.equal(resultRoute(candidate, runtime, contracts['construct-experience']).destination, 'review-experience');
  assert.throws(() => resultRoute({ ...candidate, routes: ['exact_candidate', 'local_defect'] },
    runtime, contracts['construct-experience']), /single applicable/);
  assert.throws(() => resultRoute({ ...candidate, facts: { ...candidate.facts, figma: 'unknown' } },
    runtime, contracts['construct-experience']), /unknown workflow fact figma/);
  assert.throws(() => resultRoute({ ...candidate, facts: { ...candidate.facts, figma: true } },
    runtime, contracts['construct-experience']), /Figma candidate/);
  assert.throws(() => resultRoute({ ...candidate, outputs: [artifact('experience-candidate', 'design')] },
    runtime, contracts['construct-experience']), /construction mode/);
  const unit = { mode: 'unit', track: 'existing', prerequisites: bindings(['work-scope', 'engineering-contract', 'behavior-basis']) };
  const behavior = { ...candidate, routes: ['join_required'], outputs: [artifact('behavior-build', 'build')],
    facts: { unresolvedFailure: false, devtools: false, tdd: true, openTddSeam: true, nodeCheck: false },
    methods: { tdd: artifact('evidence', 'tdd') } };
  assert.throws(() => resultRoute(behavior, unit, contracts['implement-behavior']), /Missing method evidence: codebase-design/);
  assert.throws(() => resultRoute(behavior, { ...unit, nativeFacts: { tdd: false } }, contracts['implement-behavior']),
    /conflicting fact tdd/);
  const release = { mode: 'standalone', track: 'greenfield',
    prerequisites: bindings(['work-scope', 'behavior-build', 'validation-record']) };
  const releaseResult = { ...candidate, routes: ['delivery_disposition'], outputs: [artifact('release-evidence', 'release')],
    facts: { twoAxisReview: false, devtools: false, materialRelease: true, validationRequired: true,
      mappingRequired: false, contractInputs: false, independentReview: true, deliveryAuthority: true, userFacing: false,
      nodeCheck: false } };
  assert.throws(() => resultRoute(releaseResult, release, contracts['verify-release']), /two-axis review/);
  assert.throws(() => resultRoute({ ...releaseResult, facts: { ...releaseResult.facts, twoAxisReview: true } },
    release, contracts['verify-release']), /requires a Node check/);
});
