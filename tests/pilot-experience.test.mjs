import assert from 'node:assert/strict';
import { readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const runtime = process.env.DAS_TEST_INSTALLED_CLI
  ? new URL('../pilot/lib/', pathToFileURL(realpathSync(process.env.DAS_TEST_INSTALLED_CLI)))
  : new URL('../pilot/lib/', import.meta.url);
const { experiencePacket, experienceResult, experienceFacts } = await import(new URL('semantic-experience.mjs', runtime));
const { experienceCapture } = await import(new URL('experience-evidence.mjs', runtime));
const { validProposal } = await import(new URL('semantic-protocol.mjs', runtime));
const { resultRoute } = await import(new URL('results.mjs', runtime));
const { loadContracts } = await import(new URL('contracts.mjs', runtime));
const { digest, hash } = await import(new URL('validation.mjs', runtime));
const contracts = loadContracts();
const rows = JSON.parse(readFileSync(new URL('./fixtures/experience-routes.json', import.meta.url)));
const requirements = { runtimeOnly: false, separateDesign: false, handoff: false, sharedSystem: false,
  validation: false, essentialBoundary: false };
const profiles = {
  'work-scope': { greenfield: 'product-brief! ux-spec! visual-brief! engineering-plan' },
  'engineering-contracts': {
    planning: 'product-brief! ux-spec!', selected_contract: 'product-brief! ux-spec! selected-ux!',
    code_only: 'technical-objective! behavior-basis!', assessment: 'feasibility-question ux-hypothesis?',
  },
  'visual-exploration': {
    early: 'visual-question! representative-surface', calibration: 'visual-question! calibration-surface',
    experience: 'visual-question! experience-candidate',
  },
  foundations: { design: 'work-scope! selected-ux! visual-brief!', runtime: 'work-scope! selected-ux! visual-brief! runtime-approval!' },
  components: { design: 'work-scope! selected-ux! foundation-set' },
  'construct-experience': { runtime: 'work-scope! selected-ux!', design: 'work-scope! selected-ux! visual-brief! foundation-set component-set' },
  'review-experience': { design: 'work-scope! selected-ux! experience-candidate', runtime: 'work-scope! selected-ux! runtime-evidence' },
};

function fixture(stage, [code, , , mode, output, extra, qualifier]) {
  const corpus = new Map();
  const retain = (text, kind) => {
    const sha256 = hash(text);
    const path = `retained/${kind}-${sha256}.json`;
    corpus.set(path, text);
    return { kind, path, revision: sha256, sha256 };
  };
  const semantic = { retain, readText: path => corpus.get(path) };
  const runtimeOnly = ['runtime_production_ready', 'runtime_validation_ready'].includes(code);
  const inputData = {
    'engineering-plan': { requiredDecisions: 'accepted' },
    'visual-question': { sections: { origin: mode === 'early' ? 'visual-direction'
      : mode === 'experience' ? 'review-experience' : code === 'retain_components' ? 'components' : 'foundations' } },
    'work-scope': { sections: { execution_route: mode === 'runtime' ? 'runtime_first' : 'design_first' },
      requirements: { ...requirements, runtimeOnly, separateDesign: !runtimeOnly, validation: code === 'runtime_validation_ready', essentialBoundary: code === 'runtime_production_ready' } },
    'runtime-evidence': { observation: { fullScope: true } },
  };
  const prerequisites = [...new Set((`${profiles[stage][mode] ?? ''} ${extra}`).trim().split(/\s+/).filter(Boolean))].map(value => {
    const kind = value.replace(/[!?]$/, '');
    const artifact = retain(JSON.stringify({ scope: 'fixture', kind, ...inputData[kind] }), kind);
    if (kind === 'selected-ux') artifact.basis = 'a'.repeat(64);
    return { readiness: value.endsWith('!') ? 'approved' : value.endsWith('?') ? 'draft' : 'ready', artifact };
  });
  const plan = prerequisites.find(item => item.artifact.kind === 'engineering-plan');
  if (plan) {
    const ux = prerequisites.find(item => item.artifact.kind === 'ux-spec');
    plan.artifact = retain(JSON.stringify({ scope: 'fixture', requiredDecisions: 'accepted', ux: digest(ux.artifact) }), 'engineering-plan');
  }
  const contract = contracts[stage];
  const facts = Object.fromEntries(contract.facts.map(key => [key, false]));
  if (stage === 'work-scope' && code === 'independent_unit_ready') Object.assign(facts, { independentUnit: true, contractInputs: true });
  if (stage === 'work-scope' && code === 'integration_ready') facts.productionCoverage = true;
  const track = mode === 'code_only' || code === 'scope_changed' ? 'existing' : 'greenfield';
  const task = { stage, mode, scope: 'fixture', objective: 'Check the exact scoped route.', track, prerequisites, input: prerequisites[0]?.artifact, nativeFacts: facts };
  const packet = experiencePacket(task, contract);
  const fields = output ? Object.fromEntries(packet.sections[output].map(field => [field, `Observed scoped ${field} for this case.`])) : undefined;
  if (output === 'work-scope') fields.execution_route = qualifier;
  if (output === 'engineering-contract') fields.ux_dependencies = mode === 'selected_contract' ? 'selected' : 'invariant';
  if (output === 'visual-question') Object.assign(fields, { origin: stage, medium: 'static' });
  if (output === 'visual-study') fields.disposition = qualifier;
  const proposal = { outcome: 'stage_result', route: code, summary: 'The scoped observation supports this disposition.',
    ...(fields && { sections: fields }), ...(output === 'work-scope' && { requirements }) };
  if (['comparison_ready', 'comparison_needed'].includes(code) && stage === 'work-scope') {
    proposal.comparison = { delivery: 'design_first', medium: 'static', hypotheses: ['Inline', 'Drawer'], criteria: ['Findability'] };
  }
  const evidence = [retain('Scoped observation', 'evidence')];
  return { task, semantic, proposal, facts, contract, evidence };
}

test('seven stage route fixture covers all 86 independently transcribed methodology rows', () => {
  assert.deepEqual(Object.values(rows).map(routes => routes.length), [24, 12, 11, 8, 7, 8, 16]);
  assert.equal(Object.values(rows).flat().length, 86);
});

for (const [stage, routes] of Object.entries(rows)) {
  const source = readFileSync(new URL(`../../workflow/stages/${stage}.md`, runtime), 'utf8');
  const original = source.split('## Routing')[1].split('\n').filter(line => /^\| (?!Outcome|---)/.test(line));
  assert.equal(original.length, routes.length);
  for (const [index, row] of routes.entries()) {
    const [code, gate, destination, , output] = row;
    test(`${stage}/${code} matches original route and gate`, () => {
      const { task, semantic, proposal, facts, contract, evidence } = fixture(stage, row);
      assert.ok(original[index].includes(destination === 'blocked' ? '../README.md#blocked' : `(${destination}.md)`));
      assert.deepEqual(contract.routes.filter(route => route.code === code).map(({ on, destination }) => [on, destination]), [[gate, destination]]);
      assert.ok(validProposal('report_outcome', proposal));
      if (gate === 'revise') {
        assert.throws(() => experienceResult({ task, contract, proposal, facts, semantic, evidence }), /applicable outcome/);
        return;
      }
      const result = experienceResult({ task, contract, proposal, facts, semantic, evidence });
      assert.equal(result.route.destination, destination);
      assert.equal(result.output?.kind ?? '', output);
      const data = { binding: { thread: 'thread', turn: 'turn' }, outcome: result.ready ? 'ready' : 'route',
        routes: [code], outputs: result.output ? [result.output] : [], facts, methods: {}, evidence,
        ...(!result.ready && { reason: proposal.summary }) };
      assert.equal(resultRoute(data, task, contract).on, gate);
      assert.throws(() => resultRoute({ ...data, routes: [code, 'prerequisite_unavailable'] }, task, contract), /single/);
      if (result.ready) {
        assert.throws(() => experienceResult({ task, contract, proposal: { ...proposal, sections: {} }, facts, semantic, evidence }), /./);
        const missing = { ...task, prerequisites: [] };
        assert.throws(() => resultRoute(data, missing, contract), /prerequisite/);
      }
    });
  }
}

test('new stages only resolve applicable unknowns and enforce interface method ordering', () => {
  const task = { stage: 'engineering-contracts' };
  const facts = { publicInterface: 'unknown', interfaceDesign: 'unknown' };
  assert.throws(() => experienceFacts(task, { facts: { publicInterface: true } }, facts), /Codebase Design/);
  assert.deepEqual(experienceFacts(task, { facts: { publicInterface: true, interfaceDesign: true } }, facts),
    { publicInterface: true, interfaceDesign: true });
  assert.throws(() => experienceFacts(task, { facts: { interfaceDesign: false } }, { ...facts, interfaceDesign: true }), /unknown/);
});

test('external evidence cannot be submitted via model proposal and synthetic runtime cannot pass', () => {
  const testCase = fixture('construct-experience', rows['construct-experience'][0]);
  assert.equal(validProposal('report_outcome', { ...testCase.proposal, runtime: { exitCode: 0 } }), false);
  const task = { ...testCase.task, id: 'candidate', prepared: 'prepared', input: testCase.task.prerequisites[0].artifact };
  assert.throws(() => experienceCapture({
    capture: { task: task.id, prepared: task.prepared, thread: 'session', turn: 'turn', kind: 'runtime-evidence',
      scope: digest([task.input, ...task.prerequisites.map(item => item.artifact)]),
      source: 'synthetic', capturedAt: new Date().toISOString(), observations: 'Fixture only', runtime: {} },
    task, binding: { thread: 'session', turn: 'turn' }, kind: 'runtime-evidence', semantic: testCase.semantic,
  }), /Synthetic capture/);
});

test('route qualifiers hold unresolved technical, UX and runtime scope obligations', () => {
  const scope = fixture('work-scope', rows['work-scope'].find(row => row[0] === 'foundations_needed'));
  const index = scope.task.prerequisites.findIndex(item => item.artifact.kind === 'engineering-plan');
  const { artifact } = scope.task.prerequisites[index];
  const pending = JSON.parse(scope.semantic.readText(artifact.path));
  scope.task.prerequisites[index].artifact = scope.semantic.retain(JSON.stringify({ ...pending, requiredDecisions: 'open' }), 'engineering-plan');
  assert.throws(() => experienceResult(scope), /Close the required technical decisions/);

  const contract = fixture('engineering-contracts', rows['engineering-contracts'].find(row => row[0] === 'independent_unit_ready'));
  contract.task.prerequisites = contract.task.prerequisites.filter(item => item.artifact.kind !== 'selected-ux');
  assert.throws(() => experienceResult(contract), /exact approved selection/);

  const review = fixture('review-experience', rows['review-experience'].find(row => row[0] === 'runtime_production_ready'));
  review.task.prerequisites = review.task.prerequisites.filter(item => item.artifact.kind !== 'engineering-contract');
  assert.throws(() => experienceResult(review), /Production start/);

  const design = fixture('review-experience', rows['review-experience'].find(row => row[0] === 'design_selected'));
  design.proposal.combined_review = ['handoff', 'evidence'];
  assert.throws(() => experienceResult(design), /prior normalization or validation evidence/);
});

test('a runnable file binding is part of recorded result freshness checks', async () => {
  const { recordedResult } = await import(new URL('record-evidence.mjs', runtime));
  const input = fixture('construct-experience', rows['construct-experience'][0]);
  const { task, semantic, facts, contract, evidence } = input;
  task.semantic = true;
  const output = experienceResult(input).output;
  const runnable = semantic.retain('const actualRuntime = true;', 'runnable-file');
  const body = { outcome: 'ready', routes: ['exact_candidate'], outputs: [output], evidence, facts,
    methods: {}, captureSource: 'authorized_capture', runnableFiles: [runnable],
    decisionRefs: [], blockers: [], handoff: 'Review the exact runnable candidate.' };
  const checked = recordedResult({ config: { execution: true } }, task, {
    binding: { thread: 'session', turn: 'turn' }, content: body,
  }, contract, true);
  assert.ok(checked.refs.some(item => digest(item) === digest(runnable)));
  assert.throws(() => recordedResult({ config: { execution: true } }, task, {
    binding: { thread: 'session', turn: 'turn' }, content: { ...body, captureSource: 'synthetic' },
  }, contract, true), /Runtime identities require authorized capture/);
});
