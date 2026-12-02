import assert from 'node:assert/strict';
import { readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const runtime = process.env.DAS_TEST_INSTALLED_CLI
  ? new URL('../pilot/lib/', pathToFileURL(realpathSync(process.env.DAS_TEST_INSTALLED_CLI)))
  : new URL('../pilot/lib/', import.meta.url);
const { continuityAcceptance, continuityBasis, continuityCapture, continuityResult, currentMapping } =
  await import(new URL('semantic-continuity.mjs', runtime));
const { experienceResult, experienceStage } = await import(new URL('semantic-experience.mjs', runtime));
const { digest } = await import(new URL('validation.mjs', runtime));
const { loadContracts } = await import(new URL('contracts.mjs', runtime));
const { resultRoute } = await import(new URL('results.mjs', runtime));
const { semanticStage, sessionPolicy } = await import(new URL('session-policy.mjs', runtime));
const contracts = loadContracts();

const originals = {
  'connect-components': [
    ['release_mapping_ready', 'verify-release', 'ready', 'mapping-record'],
    ['mapping_only_complete', 'complete', 'ready', 'mapping-record'],
    ['intent_unclear', 'reconcile-design-code'], ['stable_asset_defect', 'stabilize-system'],
    ['production_defect', 'integrate-experience'], ['contract_defect', 'engineering-contracts'],
    ['optional_mapping_deferred', 'complete', 'ready', 'mapping-record'], ['reconsider_required_mapping', 'work-scope', 'accept'],
    ['pair_unavailable', 'blocked'],
  ],
  'reconcile-design-code': [
    ['value_challenged', 'product-framing'], ['behavior_challenged', 'ux-definition'], ['principles_challenged', 'visual-direction'],
    ['visual_candidate_ready', 'review-experience'], ['visual_candidate_needed', 'construct-experience'],
    ['mechanical_design_correction', 'prepare-design', 'ready', 'drift-decision'], ['stable_asset_defect', 'stabilize-system'],
    ['foundations_defect', 'foundations'], ['components_defect', 'components'],
    ['independent_build_defect', 'implement-behavior'], ['production_defect', 'integrate-experience'], ['mapping_defect', 'connect-components'],
    ['aligned_release_pending', 'verify-release', 'ready', 'drift-decision'], ['maintenance_complete', 'complete', 'ready', 'drift-decision'],
    ['prerequisite_unavailable', 'blocked'],
  ],
  'feature-intake': [
    ['cause_unknown', 'maintenance', 'ready', 'intake-note'], ['routine_intent', 'work-scope', 'ready', 'intake-note'],
    ['product_basis_missing', 'product-framing', 'ready', 'intake-note'], ['behavior_unsettled', 'ux-definition', 'ready', 'intake-note'],
    ['visual_intent_open', 'visual-direction', 'ready', 'intake-note'], ['scope_inputs_ready', 'work-scope', 'ready', 'intake-note'],
    ['investigation_only', 'maintenance', 'ready', 'intake-note'], ['prerequisite_unavailable', 'blocked'], ['declined', 'complete', 'decline'],
  ],
  maintenance: [
    ['verified_closeout', 'complete'], ['repair_outside_scope', 'complete'], ['value_challenged', 'product-framing'],
    ['behavior_challenged', 'ux-definition'], ['principles_challenged', 'visual-direction'], ['stable_asset_defect', 'stabilize-system'],
    ['unit_defect', 'implement-behavior'], ['local_defect', 'integrate-experience'], ['mapping_gap', 'connect-components'],
    ['intent_unclear', 'reconcile-design-code'], ['repair_scope_needed', 'work-scope'], ['user_facing_triage', 'feature-intake'],
    ['prerequisite_unavailable', 'blocked'],
  ].map(([code, destination]) => destination === 'blocked' ? [code, destination] : [code, destination, 'ready', 'maintenance-report']),
};

const fields = {
  cause_unknown: 'unresolved_failure', routine_intent: 'bounded_routine', product_basis_missing: 'product_problem_open',
  behavior_unsettled: 'behavior_open', visual_intent_open: 'visual_principles_open', scope_inputs_ready: 'scope_ready',
  investigation_only: 'investigation_only',
};
const modes = { 'connect-components': 'mapping', 'reconcile-design-code': 'drift', 'feature-intake': 'intake', maintenance: 'maintenance' };

function fixture(stage, code) {
  const task = { stage, mode: modes[stage], semantic: true, scope: 'checkout', lane: 'product', track: 'existing', prerequisites: [] };
  const records = new Map();
  function add(kind, body, readiness = 'ready') {
    const entry = { kind, scope: task.scope, ...body };
    const path = kind + '.json';
    const sha256 = digest(entry);
    const artifact = { kind, path, sha256, revision: body?.revision ?? sha256 };
    task.prerequisites.push({ artifact, readiness });
    records.set(kind, entry);
    return artifact;
  }
  const scope = add('work-scope', {}, 'approved');
  const design = add('published-design-component', { identity: 'design/button', revision: 'published-7', medium: 'figma', published: true, stable: true });
  const counterpart = add('code-counterpart', { identity: 'code/Button', revision: 'build-8', productionCounterpart: true, stable: true });
  const check = add('counterpart-verification', { inputs: [design, counterpart], behavior: 'pass', correspondence: 'pass', check: 'State checks passed.' });
  add('mapping-authority', { inputs: [scope, design, counterpart, check], obligation: code === 'optional_mapping_deferred' ? 'optional' : 'required',
    owner: 'Owner', designOwner: 'Design owner', codeOwner: 'Engineering owner', deferralOwner: 'Mapping owner',
    releaseGate: 'candidate', mappingOnly: true }, 'approved');
  for (const type of ['product-brief', 'ux-spec', 'selected-ux', 'visual-brief', 'intent-basis', 'stable-assets',
    'engineering-contract', 'behavior-build', 'production-build', 'component-set', 'foundation-set', 'experience-candidate']) add(type, {}, 'approved');
  const approval = add('approved-design', {}, 'approved');
  const drift = add('drift-evidence', { inputs: [scope, approval], discrepancy: 'The visible and running states differ.',
    mechanicalApproval: digest(approval), releaseGate: 'candidate', maintenanceChecks: ['alignment'],
    sources: { intent: digest(task.prerequisites.find(item => item.artifact.kind === 'ux-spec').artifact),
      design: digest(approval), runtime: digest(task.prerequisites.find(item => item.artifact.kind === 'production-build').artifact) } });
  const change = add('requested-change', { issue: code === 'cause_unknown' ? 'failure' : 'request' });
  const consent = add('maintenance-input', { areas: ['runtime', 'documentation'], documentationAuthority: true, documentationFix: code === 'verified_closeout',
    repairAuthority: false, findingType: code === 'user_facing_triage' ? 'user_facing' : 'technical' });
  task.input = ({ 'connect-components': design, 'reconcile-design-code': drift, 'feature-intake': change, maintenance: consent })[stage];
  const capture = { source: 'authorized_capture', runtime: { browser: {} }, continuity: {
    classification: code, revisions: task.prerequisites.map(item => digest(item.artifact)),
    inspected: ['written_intent', 'design', 'runtime', 'components_tokens', 'mappings', 'documentation'],
    evidence: 'Observed the scoped surface.',
    mapping: { publication: 'verified_published', correspondence: 'Compare disabled and loading states.',
      usage: 'Import the production Button and pass disabled.', method: { name: 'figma-code-connect' } },
    diagnosis: { cause: 'Confirmed mismatch in disabled state.', browserAt: '2026-11-30T15:00:00.000Z', cleanup: 'Owned page closed.' },
  } };
  const facts = { materialDecision: stage === 'maintenance' && ['value_challenged', 'behavior_challenged', 'principles_challenged'].includes(code), codeConnect: true, figma: false, unresolvedFailure: true, devtools: true };
  const sections = { next_disposition: fields[code], execution_depth: code === 'routine_intent' ? 'routine' : 'standard',
    verification_risk: 'targeted', evaluation: code === 'routine_intent' ? 'inline' : code === 'cause_unknown' ? 'diagnosis' : 'reasoning',
    next_action: 'Repair the exact disabled state under a separately approved assignment.',
    publication: code === 'optional_mapping_deferred' ? 'deferred' : 'verified_published' };
  return { task, facts, add, records, capture, proposal: { sections }, read: name => records.get(name) };
}

const counterexample = {
  release_mapping_ready: ({ records }) => { records.get('mapping-authority').releaseGate = null; },
  mapping_only_complete: ({ records }) => { records.get('mapping-authority').mappingOnly = false; },
  optional_mapping_deferred: ({ records }) => { records.get('mapping-authority').obligation = 'required'; },
  reconsider_required_mapping: ({ records }) => { records.get('mapping-authority').obligation = 'optional'; },
  mechanical_design_correction: ({ records }) => { records.get('drift-evidence').mechanicalApproval = 'older-approval'; },
  aligned_release_pending: ({ records }) => { records.get('drift-evidence').releaseGate = null; },
  maintenance_complete: ({ records }) => { records.get('drift-evidence').maintenanceChecks = []; },
  mapping_defect: ({ records }) => { records.get('code-counterpart').stable = false; },
  mapping_gap: ({ records }) => { records.get('counterpart-verification').correspondence = 'fail'; },
  routine_intent: ({ facts }) => { facts.materialDecision = true; },
  cause_unknown: ({ records }) => { records.set('accepted-finding', { cause: 'Verified known cause.' }); },
  behavior_unsettled: ({ task }) => { task.prerequisites.find(item => item.artifact.kind === 'product-brief').readiness = 'draft'; },
  visual_intent_open: ({ task }) => { task.prerequisites.find(item => item.artifact.kind === 'ux-spec').readiness = 'draft'; },
  scope_inputs_ready: ({ records }) => { records.get('requested-change').issue = 'failure'; },
  product_basis_missing: ({ proposal }) => { proposal.sections.execution_depth = 'unrestricted'; },
  investigation_only: ({ proposal }) => { proposal.sections.verification_risk = 'unassessed'; },
  verified_closeout: ({ records }) => { records.get('maintenance-input').documentationAuthority = false; },
  repair_outside_scope: ({ records }) => { records.get('maintenance-input').repairAuthority = true; },
  repair_scope_needed: ({ records }) => { records.get('maintenance-input').findingType = 'user_facing'; },
  user_facing_triage: ({ records }) => { records.get('maintenance-input').findingType = 'technical'; },
};

for (const [stage, rows] of Object.entries(originals)) {
  const original = readFileSync(new URL(`../workflow/stages/${stage}.md`, import.meta.url), 'utf8').split('\n');
  rows.forEach(([code, destination, on = 'result', output], index) => {
    test(`${stage}/${code} matches frozen row and holds a disqualifying variation`, () => {
      const contract = contracts[stage];
      assert.equal(contract.routes.length, rows.length);
      const route = contract.routes[index];
      assert.deepEqual([route.code, route.destination, route.on, route.outputs], [code, destination, on, output ? [output] : []]);
      assert.equal(route.source, original[route.line - 1]);
      if (destination === 'blocked' || on === 'decline') {
        const f = fixture(stage, code);
        const evidence = { kind: 'evidence', path: 'blocked.txt', revision: 'fixture', sha256: 'a'.repeat(64) };
        const result = { binding: {}, outcome: 'route', routes: [code], outputs: [],
          evidence: [evidence], facts: {}, methods: {}, reason: 'A required input is unavailable.' };
        if (on === 'decline') {
          assert.throws(() => resultRoute(result, f.task, contract), /incorrectly gated/);
          assert.equal(route.handoff, 'decline');
        } else {
          assert.equal(resultRoute(result, f.task, contract), route);
          assert.throws(() => resultRoute({ ...result, reason: '' }, f.task, contract), /route reason/);
        }
        return;
      }
      const f = fixture(stage, code);
      continuityBasis(f.task, f.read);
      const before = structuredClone(f.task);
      assert.doesNotThrow(() => continuityResult({ ...f, route }));
      assert.deepEqual(f.task, before);
      const fallback = ({ capture }) => { capture.continuity.revisions = [digest(f.task.input)]; };
      (counterexample[code] ?? fallback)(f);
      assert.throws(() => continuityResult({ ...f, route }));
    });
  });
}

test('whole catalog retains 22 semantic entries and 250 frozen route rows', () => {
  const entries = Object.entries(contracts);
  assert.equal(entries.length, 22);
  assert.equal(entries.flatMap(([, contract]) => contract.routes).length, 250);
  for (const [stage, contract] of entries) {
    assert(semanticStage(stage));
    if (!['product-framing', 'ux-definition', 'compare-ux', 'select-ux', 'visual-direction'].includes(stage)) assert(experienceStage(stage));
    const original = readFileSync(new URL(`../workflow/stages/${stage}.md`, import.meta.url), 'utf8').split('\n');
    for (const route of contract.routes) assert.equal(route.source, original[route.line - 1]);
  }
});

test('publication provenance, exact counterpart revision and mapping-owner acceptance gate release readiness', () => {
  const f = fixture('connect-components', 'release_mapping_ready');
  const route = contracts[f.task.stage].routes[0];
  const proof = continuityResult({ ...f, route });
  assert(continuityAcceptance(f.task, route, f.facts));
  f.add('mapping-record', { kind: 'mapping-record', mapping: proof.mapping, inputs: f.task.prerequisites.map(item => item.artifact) }, 'approved');
  f.task.prerequisites.at(-1).producer = 'published-pair';
  assert(currentMapping(f.task, f.read));
  proof.mapping.source = 'synthetic';
  assert(!currentMapping(f.task, f.read));
  proof.mapping.source = 'authorized_capture';
  f.records.get('code-counterpart').revision = 'stale';
  assert(!currentMapping(f.task, f.read));
  f.records.get('code-counterpart').revision = 'build-8';
  f.task.prerequisites.at(-1).readiness = 'ready';
  assert(!currentMapping(f.task, f.read));
});

test('mapping and diagnosis captures report method order and cleanup explicitly', () => {
  const f = fixture('connect-components', 'release_mapping_ready');
  const { continuity } = f.capture;
  const earlier = '2026-11-30T13:00:00.000Z';
  const context = '2026-11-30T13:01:00.000Z';
  const readbackAt = '2026-11-30T13:02:00.000Z';
  const method = { name: 'figma-code-connect', version: 'synthetic-reviewed', loadedAt: earlier,
    suggestionAt: context, contextAt: context, evidence: 'Synthetic records for ordered original Code Connect procedure.' };
  const capturedAt = '2026-11-30T13:03:00.000Z';
  const mapping = { ...continuity.mapping, search: 'Inspected the exact existing canonical mapping.', readbackAt, method };
  delete continuity.diagnosis;
  continuity.revisions = continuity.revisions.slice(0, 3);
  assert(continuityCapture(f.task, { ...continuity, mapping }, capturedAt, input => input).mapping);
  method.loadedAt = readbackAt;
  assert.throws(() => continuityCapture(f.task, { ...continuity, mapping }, capturedAt, input => input), /Code Connect/);
});

test('a drift correction can preserve approval while material change challenges only the affected binding', () => {
  const mechanical = fixture('reconcile-design-code', 'mechanical_design_correction');
  assert.equal(continuityResult({ ...mechanical, route: contracts['reconcile-design-code'].routes[5] }).challenged, undefined);
  const material = fixture('maintenance', 'behavior_challenged');
  material.facts.materialDecision = true;
  assert.deepEqual(continuityResult({ ...material, route: contracts.maintenance.routes[3] }).challenged, ['ux-spec', 'selected-ux']);
  assert(continuityAcceptance(material.task, contracts.maintenance.routes[3], material.facts));
});

test('compatible triage can continue in the same session and keeps independent repair separate', () => {
  const task = { id: 'feature', semantic: true, stage: 'feature-intake', scope: 'checkout', lane: 'product', track: 'existing',
    status: 'completed', next: { code: 'cause_unknown', destination: 'maintenance' } };
  const successor = { ...task, stage: 'maintenance', predecessor: task.id };
  assert.equal(sessionPolicy(task, successor), 'same_session');
  assert.equal(sessionPolicy(task, { ...successor, lane: 'diagnosis' }), 'fresh_session');
  assert.equal(sessionPolicy(task, { ...successor, stage: 'implement-behavior' }), 'fresh_session');
});
