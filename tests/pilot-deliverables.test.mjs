import assert from 'node:assert/strict';
import { readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const runtime = process.env.DAS_TEST_INSTALLED_CLI
  ? new URL('../pilot/lib/', pathToFileURL(realpathSync(process.env.DAS_TEST_INSTALLED_CLI)))
  : new URL('../pilot/lib/', import.meta.url);
const { experienceBasis, experienceResult } = await import(new URL('semantic-experience.mjs', runtime));
const { experienceCapture } = await import(new URL('experience-evidence.mjs', runtime));
const { validProposal } = await import(new URL('semantic-protocol.mjs', runtime));
const { loadContracts } = await import(new URL('contracts.mjs', runtime));
const { resultRoute } = await import(new URL('results.mjs', runtime));
const { compatibleDestination } = await import(new URL('session-policy.mjs', runtime));
const { challengedInput, workflowReadiness, assignmentRefs } = await import(new URL('workflow-bindings.mjs', runtime));
const { digest, hash } = await import(new URL('validation.mjs', runtime));
const contracts = loadContracts();

// Ordered expectations and counterexamples transcribed from the stage documents and the destination start criteria.
const prepare = [
  ['validation_ready', 'validate-experience', 'ready', 'assumption-basis'],
  ['stabilization_ready', 'stabilize-system', 'ready', 'validation-record'],
  ['integration_ready', 'integrate-experience', 'ready', 'production-coverage'],
  ['design_only_complete', 'complete', 'ready', 'equivalence'],
  ['normalization_pending', 'prepare-design', 'result', 'equivalence'],
  ['foundations_needed', 'foundations', 'result', 'missing_foundations'],
  ['components_needed', 'components', 'result', 'foundation-set'],
  ['stable_repair_needed', 'stabilize-system', 'result', 'repair-decision'],
  ['visual_decision_needed', 'review-experience', 'result', 'preparation'],
  ['behavior_decision_needed', 'ux-definition', 'result', 'preparation'],
  ['prerequisite_unavailable', 'blocked', 'result'],
];
const validate = [
  ['stabilization_evidence', 'stabilize-system', 'accept', 'foundation-set'],
  ['integration_evidence', 'integrate-experience', 'accept', 'production-coverage'],
  ['release_evidence', 'verify-release', 'accept', 'production-build'],
  ['validation_only_complete', 'complete', 'accept', 'validation'],
  ['assumption_failed', 'product-framing', 'result', 'validation'],
  ['interaction_failed', 'ux-definition', 'result', 'validation'],
  ['expression_failed_candidate_ready', 'review-experience', 'result', 'validation'],
  ['expression_failed_rebuild', 'construct-experience', 'result', 'validation'],
  ['runtime_reference_insufficient', 'work-scope', 'result', 'runtime_eligible'],
  ['provisional_join_authorized', 'integrate-experience', 'result', 'provisional-join-authority'],
  ['revised_evidence_plan', 'validate-experience', 'accept', 'next_plan'],
  ['prerequisite_unavailable', 'blocked', 'result'],
];

function fixture(stage, code, overrides = {}) {
  const corpus = new Map();
  const retain = (text, kind) => {
    const sha256 = hash(text);
    const path = `retained/${kind}-${sha256}.json`;
    corpus.set(path, text);
    return { kind, path, revision: sha256, sha256 };
  };
  const semantic = { retain, readText: path => corpus.get(path) };
  const task = { stage, mode: 'design', scope: 'fixture', objective: 'Verify the task list', track: 'existing',
    prerequisites: [], id: 'stage-task', prepared: 'fixture-prepared' };
  const add = (kind, readiness, data = {}) => {
    const artifact = retain(JSON.stringify({ scope: 'fixture', ...data }), kind);
    if (kind === 'selected-ux') artifact.basis = 'a'.repeat(64);
    const evidence = retain(`Independent owner or verification record for ${kind}.`, 'evidence');
    task.prerequisites.push({ artifact, readiness, evidence });
    return artifact;
  };
  const isPrepare = stage === 'prepare-design';
  const use = overrides.use ?? {
    stabilization_evidence: 'shared_system', integration_evidence: 'integration',
    release_evidence: 'release', provisional_join_authorized: 'shared_system',
  }[code] ?? 'validation_only';
  const requirements = { runtimeOnly: false, separateDesign: true, handoff: false,
    sharedSystem: ['stabilization_ready', 'stabilization_evidence', 'provisional_join_authorized'].includes(code),
    validation: ['validation_ready', 'stabilization_ready'].includes(code), essentialBoundary: false, ...overrides.requirements };
  const delivery = code === 'runtime_reference_insufficient' || overrides.mode === 'runtime' ? 'runtime_first' : 'design_first';
  const scope = add('work-scope', 'approved', { requirements, sections: { execution_route: delivery } });
  const ux = add('selected-ux', 'approved');
  const product = add('product-brief', 'approved');
  const visual = add('visual-brief', 'approved');
  const objective = 'Can people find the next action on the task list?';
  const criteria = 'The approved journey reaches named task status without assistance.';
  const question = overrides.question ?? (code === 'assumption_failed' ? 'product_value' : code === 'interaction_failed' ? 'technical' : 'visual');
  const basis = add('assumption-basis', 'approved', { objective, criteria, use, question,
    requiredSources: overrides.requiredSources ?? ['user'], inputs: [scope, question === 'product_value' ? product : ux] });
  const inputs = [scope, ux, visual];
  const needsFoundation = !isPrepare || ['components_needed', 'stabilization_ready'].includes(code);
  const foundation = needsFoundation && add('foundation-set', 'ready');
  if (code === 'stabilization_ready') add('component-set', 'ready', { inputs: [foundation] });
  const design = isPrepare
    ? add(overrides.mode === 'mechanical' ? 'approved-design' : 'design-selection', 'approved', { inputs,
      ...(overrides.mode === 'mechanical' && { preparation: { intendedUse: 'existing_use' } }) })
    : add('approved-design', 'approved', { inputs });
  task.mode = overrides.mode ?? (isPrepare ? 'normalize'
    : code === 'runtime_reference_insufficient' ? 'runtime' : code === 'release_evidence' ? 'production' : 'design');
  if (code === 'stable_repair_needed') {
    add('stable-assets', 'ready');
    add('repair-decision', 'approved');
  }
  if (code === 'stabilization_ready') add('validation-record', 'approved', { inputs: [scope, ux, basis, design] });
  if (['integration_ready', 'integration_evidence'].includes(code)) add('production-coverage', 'approved');
  const runtimeApproval = task.mode === 'runtime' && add('runtime-approval', 'approved', { inputs, observation: {
    revision: 'observed-runtime', fullScope: overrides.fullScope === true,
  } });
  const build = task.mode === 'production' && add('production-build', 'ready', { inputs });
  if (code === 'provisional_join_authorized' || task.mode === 'provisional') {
    const authorization = add('provisional-join-authority', 'approved', { human: true, libraryOwner: true,
      use: 'validation_only', objective, isolated: true, environment: 'isolated-local', consumer: 'validation-task',
      inputs: [scope, basis, design, foundation] });
    if (task.mode === 'provisional') task.input = add('runtime-evidence', 'ready', {
      inputs: [scope, basis, design, foundation], observation: { revision: 'isolated-build' },
      provisional: { authority: digest(authorization), environment: 'isolated-local', consumer: 'validation-task' },
    });
  }
  task.input ??= build || runtimeApproval || design;
  const disposition = {
    assumption_failed: 'product_failed', interaction_failed: 'technical_failure',
    expression_failed_candidate_ready: 'visual_failed', expression_failed_rebuild: 'visual_failed',
    revised_evidence_plan: 'inconclusive',
  }[code] ?? 'sufficient';
  const gate = (isPrepare ? prepare : validate).find(row => row[0] === code)[2];
  const withFindings = gate === 'accept' || ['product_failed', 'technical_failure', 'visual_failed'].includes(disposition);
  const designSections = Object.fromEntries('design_references bindings_reuse states_responsive interaction_accessibility handoff equivalence limitations'
    .split(' ').map(key => [key, `Scoped detail for ${key}.`]));
  const proposal = { outcome: 'stage_result', route: code, summary: 'Scoped outcome supported by the retained checks.',
    ...(isPrepare && gate === 'ready' && { sections: designSections }),
    ...(!isPrepare && withFindings && { sections: {
      objective, criteria, disposition, findings: 'Observed status and interaction requirements.',
      limitations: 'Scoped evidence from the disposable task list only.', unresolved_risks: 'Only the tested conditions were evaluated.',
      ...(code === 'revised_evidence_plan' ? { next_plan: 'Repeat against a participant using the same design.' }
        : gate === 'accept' && { residual_risk_owner: 'No residual risk within this evaluated use.' }),
    } }),
  };
  const material = code === 'visual_decision_needed' || code === 'behavior_decision_needed';
  const facts = isPrepare ? { figma: false, equivalence: !material, coverageRequired: false }
    : { devtools: false, runtimeRequired: Boolean(build || task.mode === 'provisional') };
  const observation = isPrepare ? { preparation: { change: code === 'visual_decision_needed' ? 'visual'
    : code === 'behavior_decision_needed' ? 'behavior' : 'mechanical',
  source: digest(design), sourceRevision: design.revision, revision: 'normalized-v1',
  intendedUse: task.mode === 'mechanical' ? 'existing_use' : 'selected_scope' } }
    : { validation: [{ source: 'user', tested: digest(task.input), finding: 'Task observed.', limitations: 'Local fixture.' }] };
  return { task, semantic, contract: contracts[stage], proposal, facts, observation, add,
    evidence: [retain('Exact checked input evidence', 'evidence')], requirements };
}

for (const [stage, rows] of [['prepare-design', prepare], ['validate-experience', validate]]) {
  const original = readFileSync(new URL(`../../workflow/stages/${stage}.md`, runtime), 'utf8')
    .split('## Routing')[1].split('\n').filter(line => /^\| (?!Outcome|---)/.test(line));
  assert.equal(original.length, rows.length);
  for (const [index, [code, destination, gate, negative]] of rows.entries()) {
    test(`${stage}/${code} matches the original immediate route and qualifier`, () => {
      const input = fixture(stage, code);
      assert.match(original[index], new RegExp(['blocked', 'complete'].includes(destination) ? '#' + destination : destination + '\\.md'));
      assert.ok(validProposal('report_outcome', input.proposal));
      const result = experienceResult(input);
      assert.equal(result.route.destination, destination);
      const checked = { binding: { thread: 'thread', turn: 'turn' }, outcome: gate === 'result' ? 'route' : 'ready',
        routes: [code], outputs: result.output ? [result.output] : [], evidence: input.evidence, facts: input.facts, methods: {},
        ...(gate === 'result' && { reason: 'Exact scoped disposition.' }) };
      assert.equal(resultRoute(checked, input.task, input.contract).on, gate);
      assert.equal(result.output?.kind, gate === 'result' ? undefined : stage === 'prepare-design' ? 'approved-design' : 'validation-record');
      assert.throws(() => resultRoute({ ...checked, routes: [code, 'prerequisite_unavailable'] }, input.task, input.contract));
      if (!negative) return;
      if (negative === 'runtime_eligible') {
        assert.throws(() => experienceResult(fixture(stage, code, { fullScope: true, requirements: { separateDesign: false, runtimeOnly: true } })), /insufficient runtime-only/);
        return;
      }
      if (negative === 'validation' || negative === 'preparation') delete input.observation[negative];
      else if (negative === 'equivalence') input.facts.equivalence = false;
      else if (negative === 'next_plan') delete input.proposal.sections.next_plan;
      else if (negative === 'missing_foundations') {
        input.task.prerequisites.push({ artifact: { ...input.task.input, kind: 'foundation-set' }, readiness: 'ready' });
      } else input.task.prerequisites = input.task.prerequisites.filter(item => item.artifact.kind !== negative);
      assert.throws(() => experienceResult(input));
    });
  }
}

test('mechanical scope, source, and approved basis must match exactly', () => {
  const input = fixture('prepare-design', 'design_only_complete', { mode: 'mechanical' });
  experienceBasis(input.task, input.semantic.readText);
  assert.equal(experienceResult(input).output.kind, 'approved-design');
  const approved = input.task.prerequisites.find(item => item.artifact.kind === 'approved-design');
  approved.readiness = 'ready';
  assert.throws(() => experienceResult(input), /exact scoped work/);
  approved.readiness = 'approved';
  input.observation.preparation.source = 'a'.repeat(64);
  assert.throws(() => experienceResult(input), /mechanically equivalent/);
  input.observation.preparation.source = digest(approved.artifact);
  input.observation.preparation.intendedUse = 'broader_scope';
  assert.throws(() => experienceResult(input), /accepted use/);
  input.task.prerequisites.find(item => item.artifact.kind === 'visual-brief').artifact.revision = 'different';
  assert.throws(() => experienceResult(input), /same approved scope, UX and visual direction/);
});

test('scripted and AI observations do not satisfy a user requirement or allow success on a different revision', () => {
  const input = fixture('validate-experience', 'validation_only_complete');
  const observation = input.observation.validation[0];
  for (const source of ['scripted', 'synthetic', 'ai_critique', 'technical']) {
    observation.source = source;
    assert.throws(() => experienceResult(input), /Required evidence sources/);
  }
  observation.source = 'user';
  observation.tested = '1'.repeat(64);
  assert.throws(() => experienceResult(input), /exact evaluated revision/);
  observation.tested = digest(input.task.input);
  assert.equal(experienceResult(input).output.kind, 'validation-record');
});

test('runtime-only and provisional paths hold outside their exact scoped uses', () => {
  const requirements = { separateDesign: false, runtimeOnly: true };
  const scenario = { mode: 'runtime', fullScope: true, requirements };
  const input = fixture('validate-experience', 'validation_only_complete', scenario);
  assert.equal(experienceResult(input).ready, true);
  assert.throws(() => experienceResult(fixture('validate-experience', 'validation_only_complete',
    { ...scenario, fullScope: false })), /reproducible full scoped coverage/);
  const provisional = fixture('validate-experience', 'stabilization_evidence', { mode: 'provisional' });
  assert.equal(experienceResult(provisional).route.destination, 'stabilize-system');
  assert.throws(() => experienceResult(fixture('validate-experience', 'release_evidence', { mode: 'provisional' })),
    /Provisional validation cannot authorize/);
  provisional.task.prerequisites.find(item => item.artifact.kind === 'provisional-join-authority').readiness = 'ready';
  assert.throws(() => experienceResult(provisional), /validation-only join authority/);
});

test('trusted capture rejects synthetic observations labelled as users and DevTools without scoped corroboration', () => {
  const { task, semantic } = fixture('validate-experience', 'validation_only_complete');
  const binding = { thread: 'thread', turn: 'turn' };
  const capture = { task: task.id, prepared: task.prepared, ...binding, scope: digest(assignmentRefs(task)),
    source: 'synthetic', capturedAt: new Date().toISOString(), kind: 'validation-record', observations: 'Fixture.', validation: [
      { source: 'user', tested: digest(task.input), finding: 'A user found the action.', limitations: 'Fixture.', snapshot: 'Observation' },
    ] };
  const run = () => experienceCapture({ capture, task, binding, semantic, kind: capture.kind });
  assert.throws(run, /misrepresenting a synthetic observation/);
  capture.validation[0].source = 'synthetic';
  assert.equal(run().validation[0].source, 'synthetic');
  capture.source = 'authorized_capture';
  capture.browserValidation = { tested: digest(task.input), observations: 'Exact browser states.', cleanup: 'Closed owned page.' };
  assert.throws(run, /independently observed evaluated revision/);
  capture.validation[0].source = 'technical';
  assert.ok(run().browserValidation);
});

test('scope challenges hold dependent exact inputs and an evidence plan cannot become accepted validation evidence', () => {
  const { task, contract } = fixture('validate-experience', 'validation_only_complete');
  const challenge = { id: 'prepare-visual-change', challenged: [task.input] };
  assert.equal(challengedInput({ tasks: { [challenge.id]: challenge } }, task), challenge.id);
  assert.equal(challengedInput({ tasks: { [challenge.id]: challenge } }, { ...task, id: challenge.id }), undefined);
  assert.throws(() => workflowReadiness({ tasks: { [challenge.id]: challenge } }, task, contract), /material challenge/);
  const plan = { id: 'prior-plan', stage: 'validate-experience', status: 'completed', scope: task.scope,
    next: { code: 'revised_evidence_plan', destination: 'validate-experience' }, acceptance: {}, semantic: true,
    result: { outputs: [{ ...task.input, path: 'accepted-plan.json', kind: 'validation-record' }] } };
  task.prerequisites.push({ artifact: plan.result.outputs[0], producer: plan.id, readiness: 'approved' });
  assert.throws(() => workflowReadiness({ tasks: { [plan.id]: plan }, receipts: {} }, task, contract), /not accepted validation evidence/);
  assert.equal(compatibleDestination(plan), 'validate-experience');
});


test('reused validation dispositions require current evidence and the same approved conditions', () => {
  const input = fixture('validate-experience', 'validation_only_complete');
  const original = experienceResult(input).output;
  const prior = input.add('validation-record', 'approved', JSON.parse(input.semantic.readText(original.path)));
  input.observation.validationReuse = digest(prior);
  assert.equal(experienceResult(input).output.kind, 'validation-record');
  input.proposal.sections.unresolved_risks = 'A new risk requires reconsideration.';
  assert.throws(() => experienceResult(input), /reused disposition must preserve/);
});
