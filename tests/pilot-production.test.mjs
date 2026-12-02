import assert from 'node:assert/strict';
import { mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const runtime = process.env.DAS_TEST_INSTALLED_CLI
  ? new URL('../pilot/lib/', pathToFileURL(realpathSync(process.env.DAS_TEST_INSTALLED_CLI)))
  : new URL('../pilot/lib/', import.meta.url);
const { productionBasis, productionResult, executionCapture } = await import(new URL('semantic-production.mjs', runtime));
const { resultRoute } = await import(new URL('results.mjs', runtime));
const { loadContracts } = await import(new URL('contracts.mjs', runtime));
const { digest, hash } = await import(new URL('validation.mjs', runtime));
const { experienceCapture } = await import(new URL('experience-evidence.mjs', runtime));
const { assignmentRefs, challengedInput } = await import(new URL('workflow-bindings.mjs', runtime));
const contracts = loadContracts();

// Original row order and destinations are transcribed from the four workflow procedures.
const originalRoutes = {
  'stabilize-system': [
    ['production_ready', 'integrate-experience', 'accept'], ['intent_unclear', 'reconcile-design-code'],
    ['mechanical_design_correction', 'prepare-design'], ['runtime_correction', 'integrate-experience'],
    ['mapping_eligible', 'connect-components', 'accept'], ['revise_foundations', 'foundations'],
    ['revise_components', 'components'], ['repair_decision_needed', 'stabilize-system'],
    ['principles_challenged', 'visual-direction'], ['value_challenged', 'product-framing'],
    ['behavior_challenged', 'ux-definition'], ['system_only_complete', 'complete', 'accept'],
    ['prerequisite_unavailable', 'blocked'],
  ],
  'implement-behavior': [
    ['join_required', 'integrate-experience', 'ready'], ['validation_pending', 'validate-experience', 'ready'],
    ['release_ready', 'verify-release', 'ready'], ['local_defect', 'implement-behavior'],
    ['boundary_decision', 'engineering-contracts'], ['behavior_decision', 'ux-definition'],
    ['value_challenged', 'product-framing'], ['prerequisite_unavailable', 'blocked'],
  ],
  'integrate-experience': [
    ['routine_release_ready', 'verify-release', 'ready'], ['consequential_change', 'feature-intake'],
    ['provisional_join', 'validate-experience', 'ready'], ['product_evidence_pending', 'validate-experience', 'ready'],
    ['real_candidate_ready', 'verify-release', 'ready'], ['behavior_build_pending', 'implement-behavior'],
    ['local_defect', 'integrate-experience'], ['independent_defect', 'implement-behavior'],
    ['boundary_decision', 'engineering-contracts'], ['behavior_challenged', 'ux-definition'],
    ['provisional_coverage_missing', 'components'], ['stable_coverage_missing', 'stabilize-system'],
    ['shared_scope_missing', 'work-scope'], ['intent_unclear', 'reconcile-design-code'], ['prerequisite_unavailable', 'blocked'],
  ],
  'verify-release': [
    ['delivery_disposition', 'complete', 'ready'], ['independent_defect', 'implement-behavior'],
    ['production_defect', 'integrate-experience'], ['architecture_invalid', 'engineering-contracts'],
    ['value_challenged', 'product-framing'], ['behavior_challenged', 'ux-definition'],
    ['principles_open', 'visual-direction'], ['visual_candidate_ready', 'review-experience'],
    ['visual_candidate_needed', 'construct-experience'], ['mechanical_design_discrepancy', 'prepare-design'],
    ['intent_unclear', 'reconcile-design-code'], ['stable_asset_defect', 'stabilize-system'],
    ['foundations_defect', 'foundations'], ['components_defect', 'components'],
    ['product_evidence_pending', 'validate-experience'], ['mapping_pending', 'connect-components'],
    ['gate_unavailable', 'blocked'], ['delivery_unauthorized', 'blocked'],
  ],
};

for (const [stage, expected] of Object.entries(originalRoutes)) {
  for (const [index, [code, destination, on = 'result']] of expected.entries()) {
    test(`${stage}/${code} retains the original immediate route and gate`, () => {
      assert.equal(contracts[stage].routes.length, expected.length);
      const route = contracts[stage].routes[index];
      assert.deepEqual([route.code, route.destination, route.on], [code, destination, on]);
      if (destination === 'blocked') {
        const content = { binding: {}, outcome: 'route', routes: [code], outputs: [],
          evidence: [{ kind: 'evidence', path: 'blocker.txt', sha256: 'a'.repeat(64), revision: 'blocked' }],
          facts: {}, methods: {}, reason: 'The required prerequisite or authority is unavailable.' };
        assert.equal(resultRoute(content, { stage }, contracts[stage]), route);
        content.outputs.push(content.evidence[0]);
        assert.throws(() => resultRoute(content, { stage }, contracts[stage]));
        return;
      }
      const { f, invalidate } = originalScenario(stage, code, on);
      assert.doesNotThrow(() => f.disposition(code));
      invalidate();
      assert.throws(() => f.disposition(code));
    });
  }
}

function fixture(stage, mode, executionRoute = 'design_first') {
  const task = { id: 'fixture', stage, mode, scope: 'fixture', lane: 'main', prerequisites: [] };
  const corpus = new Map();
  const add = (kind, body, readiness = 'approved') => {
    corpus.set(kind, body);
    const sha256 = digest({ kind, body });
    const artifact = { kind, path: kind + '.json', revision: sha256, sha256 };
    task.prerequisites.push({ artifact, readiness });
    return artifact;
  };
  const scope = add('work-scope', { sections: { execution_route: executionRoute }, releaseChecks: ['node'],
    requirements: { sharedSystem: false, validation: false } });
  const read = kind => corpus.get(kind);
  const revision = 'a'.repeat(64);
  const execution = { revision, checks: [{ id: 'node', target: 'affected consumer', status: 'pass' }],
    realDependencies: true, environment: 'isolated', consumer: 'scoped-consumer' };
  const capture = { execution, runtime: { revision }, assets: [{ identity: 'component/button', revision: '7' }] };
  const facts = {};
  return { task, add, read, scope, execution, capture, facts,
    disposition(code) {
      const route = contracts[stage].routes.find(item => item.code === code);
      return productionResult({ task, route, read, capture, facts });
    } };
}

function originalScenario(stage, code, gate) {
  const stabilize = stage === 'stabilize-system';
  const implement = stage === 'implement-behavior';
  const integrate = stage === 'integrate-experience';
  const verify = stage === 'verify-release';
  const mode = stabilize ? code === 'repair_decision_needed' ? 'repair' : 'promotion'
    : implement ? 'unit' : integrate ? code === 'provisional_join' ? 'provisional'
      : ['routine_release_ready', 'consequential_change'].includes(code) ? 'routine' : 'design' : 'production';
  const f = fixture(stage, mode, implement ? 'code_only' : code === 'system_only_complete' ? 'maintenance_only' : 'design_first');
  const { task, add, scope, read, execution, capture, facts } = f;
  const remove = kind => { task.prerequisites = task.prerequisites.filter(row => row.artifact.kind !== kind); };
  const ux = add('selected-ux', {});
  const design = add('approved-design', { inputs: [scope, ux] });
  const contract = add('engineering-contract', { requiredDecisions: 'accepted', inputs: [scope, ux] }, 'ready');
  const foundation = add('foundation-set', {}, 'ready');
  const component = code === 'provisional_coverage_missing' ? undefined : add('component-set', { inputs: [foundation] }, 'ready');
  add('product-brief', {});
  add('visual-brief', {});
  add('intent-basis', {});
  add('drift-evidence', {}, 'ready');
  add('stable-assets', {}, 'ready');
  add('production-coverage', {}, 'ready');
  add('accepted-finding', {}, 'ready');
  add('published-design-component', {}, 'ready');
  add('code-counterpart', {}, 'ready');
  add('counterpart-verification', {}, 'ready');
  const shared = ['stable_coverage_missing', 'provisional_join'].includes(code);
  const question = add('assumption-basis', { use: shared ? 'shared_system' : 'release', objective: 'Check a bounded transition.' });
  if (code === 'provisional_join') {
    add('provisional-join-authority', { use: 'validation_only', human: true, libraryOwner: true, isolated: true,
      objective: read('assumption-basis').objective, environment: execution.environment, consumer: execution.consumer,
      inputs: [scope, question, design, foundation, component, contract] });
  }
  const behavior = code !== 'behavior_build_pending' && code !== 'provisional_join'
    ? add('behavior-build', { inputs: [scope, contract], observation: { revision: execution.revision } }, 'ready') : undefined;
  if (verify) task.input = add('production-build', { inputs: [scope, ux, design, contract],
    observation: { revision: execution.revision } }, 'ready');
  const requirements = read('work-scope').requirements;
  requirements.sharedSystem = shared;
  requirements.validation = code === 'product_evidence_pending';
  facts.validationRequired = requirements.validation;
  facts.mappingRequired = code === 'mapping_pending';
  facts.separateBuild = code === 'behavior_build_pending';
  facts.userFacing = verify;
  facts.contractInputs = verify;
  if (integrate) execution.dependencies = [contract, behavior].filter(Boolean).map(ref => digest(ref));
  if (implement) add('lane-ownership', { joinRequired: code === 'join_required', productEvidencePending: code === 'validation_pending' });
  if (stabilize && gate === 'accept') {
    const owner = add('system-ownership', { library: 'system', owner: 'owner', consumers: ['affected consumer'], inputs: [scope] });
    add('publication-evidence', { owner: 'owner', alreadyStable: true, revisions: { 'component/button': '7' },
      inputs: [scope, owner] }, 'ready');
    execution.search = true;
    execution.testedConditionsChanged = false;
  }
  if (gate === 'result') execution.checks = [{ id: 'finding', target: 'scoped candidate', status: 'fail', classification: code }];
  const specific = {
    repair_decision_needed: () => { task.mode = 'promotion'; },
    revise_components: () => { execution.changed = ['foundation-set']; },
    behavior_build_pending: () => { facts.separateBuild = false; },
    provisional_coverage_missing: () => { add('component-set', {}, 'ready'); },
    stable_coverage_missing: () => { requirements.sharedSystem = false; },
    shared_scope_missing: () => { requirements.sharedSystem = true; },
    product_evidence_pending: () => { requirements.validation = false; facts.validationRequired = false; },
    mapping_pending: () => { facts.mappingRequired = false; },
  }[code];
  const invalidate = specific ?? (gate === 'accept' ? () => remove('publication-evidence')
    : gate === 'ready' ? () => { if (code === 'provisional_join') remove('provisional-join-authority'); else delete capture.runtime; }
      : () => { execution.checks[0].classification = 'unclassified'; });
  return { f, invalidate };
}

test('stabilization requires accepted exact experience evidence and checks the affected consumers', () => {
  const f = fixture('stabilize-system', 'initial');
  const ux = f.add('selected-ux', {});
  const design = f.add('approved-design', { inputs: [f.scope, ux] });
  const evidence = f.add('validation-record', { inputs: [f.scope, design], sections: { disposition: 'sufficient' },
    validationUse: 'shared_system' });
  const owner = f.add('system-ownership', { inputs: [f.scope], library: 'shared', owner: 'owner',
    consumers: ['affected consumer'] });
  const revisions = { 'component/button': '7' };
  const authority = f.add('system-publication-authority', { inputs: [f.scope, owner],
    human: true, libraryOwner: 'owner', revisions });
  f.add('publication-evidence', { inputs: [f.scope, owner, authority], owner: 'owner', revisions }, 'ready');
  f.facts.publication = true;
  f.execution.search = true;
  f.execution.testedConditionsChanged = false;
  productionBasis(f.task, f.read);
  assert.deepEqual(f.disposition('production_ready').stableCoverage, f.capture.assets);
  f.execution.checks[0].target = 'other consumer';
  assert.throws(() => f.disposition('production_ready'), /affected consumers/);
  f.execution.checks[0] = { id: 'consumer-state', target: 'affected consumer', status: 'fail', classification: 'revise_components' };
  f.execution.changed = ['component-set'];
  f.execution.testedConditionsChanged = true;
  const foundations = f.add('foundation-set', {});
  f.add('component-set', { inputs: [foundations] });
  const { challenged } = f.disposition('revise_components');
  assert.deepEqual(challenged, ['validation-record']);
  const state = { tasks: { stabilization: { id: 'stabilization', status: 'completed', challenged: [evidence] } } };
  assert.equal(challengedInput(state, f.task), 'stabilization');
  assert.equal(challengedInput(state, { prerequisites: [{ artifact: design, readiness: 'approved' }] }), undefined);
});

test('approved behavior lane stays independent and a missing execution or Red blocks readiness', () => {
  const f = fixture('implement-behavior', 'unit', 'code_only');
  const behavior = f.add('behavior-basis', {});
  const contract = f.add('engineering-contract', { inputs: [f.scope, behavior], requiredDecisions: 'accepted' }, 'ready');
  f.add('lane-ownership', { inputs: [f.scope, contract], lane: f.task.lane, independent: true,
    writeTargets: ['src/counter'], joinRequired: false, productEvidencePending: false });
  productionBasis(f.task, f.read);
  assert.deepEqual(f.disposition('release_ready'), {});
  f.facts.tdd = true;
  assert.throws(() => f.disposition('release_ready'), /test-first/);
  f.execution.checks[0] = { ...f.execution.checks[0], status: 'fail', classification: 'local_defect' };
  assert.deepEqual(f.disposition('local_defect'), {});
  assert.throws(() => f.disposition('boundary_decision'), /observed failure/);
});

test('TDD evidence requires the actual matching Red assertion and Green test', t => {
  const f = fixture('implement-behavior', 'unit');
  const run = { revision: f.execution.revision, checks: f.execution.checks.map(check => ({ ...check,
    revision: f.execution.revision, evidence: 'fixture report' })), environment: 'fixture' };
  const root = mkdtempSync(join(tmpdir(), 'das-behavior-red-green-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const testCode = `import assert from 'node:assert/strict';
import test from 'node:test';
import { next } from './behavior.mjs';
test('bounded behavior', () => assert.equal(next(1), 2));`;
  const testSha256 = hash(testCode);
  f.capture.runtime.files = [{ sha256: testSha256 }];
  writeFileSync(join(root, 'behavior.mjs'), 'export const next = value => value;');
  writeFileSync(join(root, 'verify.test.mjs'), testCode);
  const runTest = () => spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'verify.test.mjs'], {
    cwd: root, encoding: 'utf8', timeout: 4000, env: { LC_ALL: 'C' },
  });
  const redRun = runTest();
  assert.equal(redRun.status, 1);
  writeFileSync(join(root, 'behavior.mjs'), 'export const next = value => value + 1;');
  const greenRun = runTest();
  assert.equal(greenRun.status, 0);
  const green = { at: '2026-11-29T00:06:00Z', exitCode: greenRun.status, revision: run.revision,
    output: greenRun.stdout, testSha256 };
  const red = { at: '2026-11-29T00:04:00Z', exitCode: redRun.status, revision: 'b'.repeat(64),
    output: redRun.stdout, testSha256 };
  const slice = { test: 'bounded behavior', testSha256, seam: 'public interface', confirmation: 'fixture owner approval',
    confirmedAt: '2026-11-29T00:00:00Z', testWrittenAt: '2026-11-29T00:02:00Z', red, green };
  const capture = slices => executionCapture({ ...run, tdd: { slices } }, value => value, f.capture.runtime, '2026-11-29T00:07:00Z');
  assert.equal(capture([slice]).tdd.length, 1);
  assert.throws(() => capture([{ ...slice, red: undefined }]), /before test writes/);
  assert.throws(() => capture([{ ...slice, red: { ...red, output: 'Synthetic success message.' } }]), /assertion failure/);
  assert.throws(() => capture([{ ...slice, red: { ...red, revision: green.revision } }]), /distinct revisions/);
});

test('only an exact dual-authorized provisional integration can produce bounded validation evidence', () => {
  const f = fixture('integrate-experience', 'provisional');
  f.read('work-scope').requirements.sharedSystem = true;
  f.add('selected-ux', {});
  const design = f.add('approved-design', {});
  const foundation = f.add('foundation-set', {}, 'ready');
  const component = f.add('component-set', {}, 'ready');
  const question = f.add('assumption-basis', { use: 'shared_system', objective: 'Check one status transition.' });
  const authorization = { human: true, libraryOwner: true, isolated: true, use: 'validation_only',
    objective: 'Check one status transition.', environment: f.execution.environment, consumer: f.execution.consumer,
    inputs: [f.scope, question, design, foundation, component] };
  const authority = f.add('provisional-join-authority', authorization);
  assert.equal(f.disposition('provisional_join').provisional.authority, digest(authority));
  authorization.libraryOwner = false;
  assert.throws(() => f.disposition('provisional_join'), /dual-authorized/);
  assert.throws(() => f.disposition('real_candidate_ready'), /dual-authorized/);
});

test('standalone verification binds the exact candidate and classification', () => {
  const f = fixture('verify-release', 'standalone', 'code_only');
  f.task.input = f.add('behavior-build', { inputs: [f.scope], observation: { revision: f.execution.revision } }, 'ready');
  assert.deepEqual(f.disposition('delivery_disposition'), {});
  f.execution.revision = 'c'.repeat(64);
  assert.throws(() => f.disposition('delivery_disposition'), /exact candidate checks/);
  f.execution.revision = f.capture.runtime.revision;
  f.execution.checks[0] = { id: 'node', status: 'fail', classification: 'independent_defect' };
  assert.deepEqual(f.disposition('independent_defect'), {});
  assert.throws(() => f.disposition('architecture_invalid'), /exact inputs/);
});

test('runtime-only integration requires reproducible full-scope eligibility', () => {
  const f = fixture('integrate-experience', 'runtime', 'runtime_first');
  const selected = f.add('selected-ux', {});
  const runtime = { inputs: [f.scope, selected], observation: { revision: f.execution.revision, fullScope: true } };
  f.add('runtime-approval', runtime);
  f.read('work-scope').requirements.runtimeOnly = true;
  productionBasis(f.task, f.read);
  assert.deepEqual(f.disposition('real_candidate_ready'), {});
  runtime.observation.fullScope = false;
  assert.throws(() => productionBasis(f.task, f.read), /full explicitly scoped coverage/);
  runtime.observation.fullScope = true;
  f.read('work-scope').requirements.handoff = true;
  assert.throws(() => productionBasis(f.task, f.read), /full explicitly scoped coverage/);
});

test('a passing join with mismatched dependencies or a fixture stays open', () => {
  const f = fixture('integrate-experience', 'design');
  const selected = f.add('selected-ux', {});
  f.add('approved-design', { inputs: [f.scope, selected] });
  const contract = f.add('engineering-contract', { inputs: [f.scope, selected], requiredDecisions: 'accepted' }, 'ready');
  const behavior = f.add('behavior-build', { inputs: [f.scope, contract] }, 'ready');
  f.facts.separateBuild = true;
  f.execution.dependencies = [digest(contract), digest(behavior)];
  productionBasis(f.task, f.read);
  assert.deepEqual(f.disposition('real_candidate_ready'), {});
  f.execution.dependencies.pop();
  assert.throws(() => f.disposition('real_candidate_ready'), /exact bound revision/);
  f.execution.dependencies.push(digest(behavior));
  f.execution.realDependencies = false;
  assert.throws(() => f.disposition('real_candidate_ready'), /real dependencies/);
});

test('two different visual discrepancies retain different owning decision boundaries', () => {
  const f = fixture('verify-release', 'production');
  const ux = f.add('selected-ux', {});
  const design = f.add('approved-design', { inputs: [f.scope, ux] });
  f.add('drift-evidence', {}, 'ready');
  f.task.input = f.add('production-build', { inputs: [f.scope, ux, design], observation: { revision: f.execution.revision } }, 'ready');
  f.facts.userFacing = true;
  const observed = { id: 'drift', target: 'approved design', status: 'fail' };
  f.execution.checks = [{ ...observed, classification: 'mechanical_design_discrepancy' }];
  assert.deepEqual(f.disposition('mechanical_design_discrepancy'), {});
  assert.throws(() => f.disposition('intent_unclear'), /observed failure/);
  f.execution.checks = [{ ...observed, classification: 'intent_unclear' }];
  assert.deepEqual(f.disposition('intent_unclear'), {});
  assert.throws(() => f.disposition('mechanical_design_discrepancy'), /observed failure/);
});

test('approved independent scopes cannot overlap another active writer', () => {
  const f = fixture('implement-behavior', 'unit', 'code_only');
  const behavior = f.add('behavior-basis', {});
  const contract = f.add('engineering-contract', { inputs: [f.scope, behavior], requiredDecisions: 'accepted' }, 'ready');
  const ownership = { inputs: [f.scope, contract], lane: f.task.lane, independent: true, writeTargets: ['src/unit'] };
  f.add('lane-ownership', ownership);
  const other = { id: 'other', stage: 'integrate-experience', status: 'running', prerequisites: f.task.prerequisites };
  assert.throws(() => productionBasis(f.task, f.read, [other], () => ({ writeTargets: ['src/unit/deeper'] })), /disjoint/);
  productionBasis(f.task, f.read, [other], () => ({ writeTargets: ['src/other'] }));
});

test('synthetic design-to-code protocol binds original method ordering and exact design revision', () => {
  const f = fixture('integrate-experience', 'design');
  f.task.input = f.scope;
  f.task.prepared = 'fixture-prepared';
  const binding = { turn: 'fixture-turn', thread: 'fixture-session' };
  const scope = digest(assignmentRefs(f.task));
  const capturedAt = '2026-11-29T00:06:00.000Z';
  const links = ['https://www.figma.com/design/Synthetic1/ScopedFixture?node-id=4-12'];
  const readback = { binding: { type: 'native_revision', revision: 'fixture-v1', scope, capture: 'synthetic' },
    links, snapshot: 'Synthetic exact-node snapshot.', brief: 'Synthetic protocol test.', gaps: [],
    operation: 'read_only', reviewable: false, methods: [{ name: 'figma-design-to-code', evidence: 'Synthetic scoped method trace.' }] };
  const designContext = { revision: 'fixture-v1', links, methodAt: '2026-11-29T00:00:00.000Z',
    contextAt: '2026-11-29T00:01:00.000Z', firstEditAt: '2026-11-29T00:02:00.000Z',
    context: 'Synthetic component context.', screenshot: 'Synthetic screenshot snapshot.' };
  const retain = (text, kind) => ({ kind, path: `retained/${hash(text)}`, sha256: hash(text), revision: hash(text) });
  const envelope = { task: f.task.id, prepared: f.task.prepared, ...binding, scope, capturedAt,
    kind: 'production-build', source: 'synthetic', observations: 'Synthetic method and revision protocol only.',
    figma: readback, designContext };
  const capture = settings => experienceCapture({ capture: { ...envelope, ...settings }, task: f.task, binding,
    kind: envelope.kind, semantic: { retain }, now: new Date(capturedAt) });
  assert.equal(capture({}).designContext.revision, 'fixture-v1');
  assert.throws(() => capture({ designContext: { ...designContext, revision: 'fixture-v2' } }), /design context/);
  assert.throws(() => capture({ designContext: { ...designContext, methodAt: designContext.firstEditAt } }), /before editing/);
  assert.throws(() => capture({ runtime: {} }), /Synthetic capture cannot establish executed runtime evidence/);
});

test('Verify Release rejects missing, stale, proposed and synthetic release-required mapping evidence', () => {
  const { f } = originalScenario('verify-release', 'delivery_disposition', 'ready');
  const pairKinds = ['published-design-component', 'code-counterpart', 'counterpart-verification'];
  f.task.prerequisites = f.task.prerequisites.filter(item => !pairKinds.includes(item.artifact.kind));
  const design = f.add('published-design-component', { published: true, stable: true, medium: 'figma', identity: 'design/Button' });
  const code = f.add('code-counterpart', { productionCounterpart: true, stable: true, identity: 'code/Button' });
  f.read('published-design-component').revision = design.revision;
  f.read('code-counterpart').revision = code.revision;
  const verification = f.add('counterpart-verification', { inputs: [design, code], behavior: 'pass', correspondence: 'pass', check: 'Exact state checks' });
  f.facts.mappingRequired = true;
  assert.throws(() => f.disposition('delivery_disposition'), /release-required mapping/);
  f.add('mapping-record', { kind: 'mapping-record', inputs: [design, code, verification],
    mapping: { source: 'authorized_capture', publication: 'proposed', revisions: [design, code, verification].map(ref => digest(ref)),
      evidence: 'Readback', correspondence: 'Bound variants', usage: 'Exact import and use' } });
  f.task.prerequisites.at(-1).producer = 'mapping-producer';
  const publication = f.read('mapping-record').mapping;
  assert.throws(() => f.disposition('delivery_disposition'), /release-required mapping/);
  publication.publication = 'verified_published';
  publication.source = 'synthetic';
  assert.throws(() => f.disposition('delivery_disposition'), /release-required mapping/);
  publication.source = 'authorized_capture';
  assert.doesNotThrow(() => f.disposition('delivery_disposition'));
  publication.revisions[1] = 'f'.repeat(64);
  assert.throws(() => f.disposition('delivery_disposition'), /release-required mapping/);
});
