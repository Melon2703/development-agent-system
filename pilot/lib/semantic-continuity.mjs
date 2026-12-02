import { routineIntakeBasis } from './intake-context.mjs';
import { digest, note, requireThat, shape } from './validation.mjs';

export const continuityStages = {
  'connect-components': 'Connect Components',
  'reconcile-design-code': 'Reconcile Design and Code',
  'feature-intake': 'Feature Intake',
  maintenance: 'Maintenance',
};
export const continuityStage = stage => Object.hasOwn(continuityStages, stage);

export const continuitySections = {
  'mapping-record': ['identities_revisions', 'variants_states', 'property_correspondence', 'imports_usage',
    'verification', 'publication', 'deferral_owner'],
  'drift-decision': ['affected_revisions', 'discrepancy', 'approved_intent', 'disposition', 'source_owners',
    'rechecks', 'mapping_dependencies', 'followups'],
  'intake-note': ['intended_change', 'product_context', 'reusable_bindings', 'open_decisions', 'gaps',
    'execution_depth', 'verification_risk', 'evaluation', 'next_disposition'],
  'maintenance-report': ['affected_references', 'observed_evidence', 'findings', 'cause_uncertainty',
    'impact', 'ownership_invalidations', 'fix_checks', 'next_action'],
};

const ready = (task, kind, approval = false) => task.prerequisites.find(item => item.artifact.kind === kind
  && (approval ? item.readiness === 'approved' : item.readiness !== 'draft'))?.artifact;
const mappingPair = ['published-design-component', 'code-counterpart', 'counterpart-verification'];
const linked = (body, refs) => refs.every(ref => ref && body?.inputs?.some(input => digest(input) === digest(ref)));
const current = (body, refs) => refs.every(ref => ref && body?.revisions?.includes(digest(ref)));

function pair(task, read) {
  const [design, code, verification] = mappingPair.map(kind => ready(task, kind));
  const d = read(mappingPair[0]);
  const c = read(mappingPair[1]);
  const v = read(mappingPair[2]);
  return design && code && verification && d?.published === true && c?.productionCounterpart === true
    && d.stable === true && c.stable === true && d.identity && c.identity
    && ['figma', 'local', 'design-system'].includes(d.medium)
    && d.revision === design.revision && c.revision === code.revision
    && linked(v, [design, code]) && v.behavior === 'pass' && v.correspondence === 'pass' && v.check
    && { design, code, verification, figma: d.medium === 'figma', identity: [d.identity, c.identity] };
}

export function currentMapping(task, read) {
  const record = read('mapping-record');
  const exact = pair(task, read);
  return Boolean(ready(task, 'mapping-record', true) && exact && record?.kind === 'mapping-record'
    && record.mapping?.source === 'authorized_capture' && record.mapping.publication === 'verified_published'
    && linked(record, [exact.design, exact.code, exact.verification])
    && current(record.mapping, [exact.design, exact.code, exact.verification])
    && task.prerequisites.find(item => item.artifact.kind === 'mapping-record')?.producer
    && record.mapping.evidence && record.mapping.correspondence && record.mapping.usage);
}

export const continuityChallenges = {
  value_challenged: ['product-brief'],
  behavior_challenged: ['ux-spec', 'selected-ux'],
  principles_challenged: ['visual-brief'],
};

export const continuityAcceptance = (task, route, facts) => task.semantic && (
  task.stage === 'connect-components' && route.on === 'ready' && route.code !== 'optional_mapping_deferred'
  || task.stage === 'maintenance' && route.on === 'ready' && facts.materialDecision === true);

export function continuityBasis(task, read, others = [], owner) {
  if (task.stage === 'connect-components') {
    const scope = ready(task, 'work-scope', true);
    const authority = read('mapping-authority');
    requireThat(scope && ready(task, 'mapping-authority', true)
      && linked(authority, [scope, ...mappingPair.map(kind => ready(task, kind))])
      && ['required', 'optional'].includes(authority.obligation) && authority.owner
      && (!owner || authority.owner === owner) && authority.designOwner && authority.codeOwner,
    'Bind approved mapping authority for the exact scope and pair');
    const paths = mappingPair.slice(0, 2).map(kind => ready(task, kind).path);
    requireThat(!others.some(other => other.id !== task.id && other.stage === task.stage
      && !['completed', 'blocked', 'cancelled', 'declined'].includes(other.status)
      && other.prerequisites.some(item => paths.includes(item.artifact.path))),
    'Assign one mapping owner for each exact affected counterpart');
  }
  if (task.stage === 'reconcile-design-code') {
    const drift = read('drift-evidence');
    requireThat(ready(task, 'work-scope', true) && drift?.discrepancy && linked(drift, [ready(task, 'work-scope', true)]),
      'Bind the observed discrepancy to the exact approved work scope');
  }
}

// Trusted turn-bound observations use the existing private capture transport.
export function continuityCapture(task, input, capturedAt, retain) {
  shape(input, ['classification', 'revisions', 'evidence'],
    ['inspected', 'mapping', 'diagnosis', 'figmaAt', 'changeAt']);
  note(input.classification, 'observed classification');
  requireThat(Array.isArray(input.revisions) && input.revisions.length > 0 && input.revisions.length <= 20
    && new Set(input.revisions).size === input.revisions.length
    && input.revisions.every(value => task.prerequisites.some(item => digest(item.artifact) === value)),
  'Capture exact affected prerequisite revisions');
  if (input.inspected !== undefined) {
    requireThat(Array.isArray(input.inspected) && input.inspected.length <= 12
      && new Set(input.inspected).size === input.inspected.length, 'List the affected surfaces actually inspected');
    input.inspected.forEach(surface => note(surface, 'inspected surface'));
  }
  const beforeCapture = at => Number.isFinite(Date.parse(at)) && Date.parse(at) <= Date.parse(capturedAt);
  let mapping;
  if (input.mapping) {
    requireThat(task.stage === 'connect-components', 'Mapping observations belong to Connect Components');
    const { mapping: m } = input;
    shape(m, ['publication', 'correspondence', 'usage', 'search', 'readbackAt'], ['method']);
    for (const field of ['correspondence', 'usage', 'search']) note(m[field], field);
    requireThat(m.publication === 'verified_published' && beforeCapture(m.readbackAt), 'Observe the published mapping at its exact revisions');
    if (m.method) {
      shape(m.method, ['name', 'version', 'loadedAt', 'suggestionAt', 'contextAt', 'evidence']);
      note(m.method.version, 'original method version');
      requireThat(m.method.name === 'figma-code-connect' && beforeCapture(m.method.loadedAt)
        && Date.parse(m.method.loadedAt) < Math.min(Date.parse(m.method.suggestionAt), Date.parse(m.method.contextAt))
        && Math.max(Date.parse(m.method.suggestionAt), Date.parse(m.method.contextAt)) < Date.parse(m.readbackAt),
      'Apply Code Connect before the exact suggestion and context calls, then verify readback');
    }
    mapping = { ...m, ...(m.method && { method: { ...m.method, evidence: retain(m.method.evidence) } }) };
  }
  let diagnosis;
  if (input.diagnosis) {
    const d = input.diagnosis;
    shape(d, ['firstProbeAt', 'feedback', 'finding', 'fixChecks'], ['cause', 'browserAt', 'cleanup']);
    for (const name of ['finding', 'fixChecks']) note(d[name], name);
    if (d.cause !== undefined) note(d.cause, 'confirmed cause');
    requireThat(task.stage === 'maintenance' && beforeCapture(d.firstProbeAt)
      && (!d.browserAt || beforeCapture(d.browserAt) && Date.parse(d.browserAt) >= Date.parse(d.firstProbeAt) && d.cleanup),
    'Bind the observed diagnostic loop and browser cleanup');
    diagnosis = { ...d, feedback: retain(d.feedback), ...(d.cleanup && { cleanup: retain(d.cleanup) }) };
  }
  if (input.figmaAt || input.changeAt) requireThat(task.stage === 'reconcile-design-code'
    && beforeCapture(input.figmaAt) && (!input.changeAt || beforeCapture(input.changeAt)
      && Date.parse(input.figmaAt) <= Date.parse(input.changeAt)), 'Bind the ordered scoped Figma operation');
  return { ...input, evidence: retain(input.evidence), mapping, diagnosis };
}

const features = {
  cause_unknown: 'unresolved_failure', routine_intent: 'bounded_routine',
  product_basis_missing: 'product_problem_open', behavior_unsettled: 'behavior_open',
  visual_intent_open: 'visual_principles_open', scope_inputs_ready: 'scope_ready',
  investigation_only: 'investigation_only',
};

export class IntakeFeedback extends Error {}

const intakeChoices = {
  execution_depth: ['routine', 'standard', 'complex'],
  verification_risk: ['targeted', 'independent', 'two_axis'],
  evaluation: ['reasoning', 'static', 'functional', 'diagnosis', 'broader_scope', 'inline'],
};

export function intakeProposal(proposal, route, facts) {
  if (!route) throw new IntakeFeedback('Choose a Feature Intake route shown in your current stage context.');
  if (!route.outputs.includes('intake-note')) return proposal;
  const sections = { ...proposal.sections };
  const derived = { next_disposition: features[route.code],
    ...(route.code === 'routine_intent' && { execution_depth: 'routine', evaluation: 'inline' }),
    ...(route.code === 'cause_unknown' && { evaluation: 'diagnosis' }) };
  for (const [field, value] of Object.entries(derived)) {
    if (Object.hasOwn(sections, field) && sections[field] !== value) {
      throw new IntakeFeedback(`For ${route.code}, omit ${field} or use ${value}. Choose another route if the judgment differs.`);
    }
    sections[field] = value;
  }
  if (['routine_intent', 'scope_inputs_ready'].includes(route.code) && facts.materialDecision !== false) {
    throw new IntakeFeedback(facts.materialDecision === true
      ? 'A material decision is open. Use the applicable route for that decision or hold intake for the relevant evidence.'
      : 'Use stage_facts with materialDecision false only after checking that the approved intent covers the change without reopening a decision.');
  }
  const expected = continuitySections['intake-note'];
  const missing = expected.filter(field => !Object.hasOwn(sections, field));
  if (missing.length) throw new IntakeFeedback(`For ${route.code}, add sections: ${missing.join(', ')}. DAS derives ${Object.keys(derived).join(', ')}.`);
  if (Object.keys(sections).some(field => !expected.includes(field))) {
    throw new IntakeFeedback(`For ${route.code}, use only these intake sections: ${expected.join(', ')}.`);
  }
  for (const [field, values] of Object.entries(intakeChoices)) {
    if (!values.includes(sections[field])) throw new IntakeFeedback(`Set sections.${field} to ${values.join(', ')} according to the actual work.`);
  }
  return { ...proposal, sections };
}

export function continuityResult({ task, route, facts, capture, read, proposal }) {
  const { stage } = task;
  const { code, destination } = route;
  const has = (kind, approved) => ready(task, kind, approved);
  if (destination === 'blocked') return {};
  if (stage === 'feature-intake') {
    const s = proposal.sections;
    requireThat(s?.next_disposition === features[code]
      && ['routine', 'standard', 'complex'].includes(s.execution_depth)
      && ['targeted', 'independent', 'two_axis'].includes(s.verification_risk)
      && ['reasoning', 'static', 'functional', 'diagnosis', 'broader_scope', 'inline'].includes(s.evaluation),
    'Classify the actual intake disposition, execution depth, evidence and review risk separately');
    requireThat(!['routine_intent', 'scope_inputs_ready'].includes(code) || facts.materialDecision === false,
      'Open material decisions must return to their owning stage');
    const defect = task.intakeIssue === 'failure' || read('requested-change')?.issue === 'failure';
    if (code === 'cause_unknown') requireThat(s.evaluation === 'diagnosis' && !read('accepted-finding')?.cause,
      'An unresolved failure requires diagnosis before a fix');
    if (code === 'routine_intent' && !(facts.materialDecision === false && s.execution_depth === 'routine'
      && s.evaluation === 'inline' && routineIntakeBasis(task) && (!defect || read('accepted-finding')?.cause))) {
      throw new IntakeFeedback('Routine intake needs exact approved intent and a bounded check. If the cause of a reported defect is unresolved, use cause_unknown.');
    }
    if (['behavior_unsettled', 'visual_intent_open'].includes(code)) requireThat(has('product-brief', true)
      && (code !== 'visual_intent_open' || has('ux-spec', true)), 'Reuse the exact approved product and UX basis');
    if (code === 'scope_inputs_ready') requireThat((routineIntakeBasis(task) || has('accepted-finding')
      || has('product-brief', true) && has('ux-spec', true) && has('visual-brief', true))
      && (!defect || read('accepted-finding')?.cause),
      'Do not plan an implementation fix before diagnosing an unresolved failure');
    return { classification: features[code],
      ...(['cause_unknown', 'investigation_only'].includes(code) && { maintenance: {
        areas: code === 'cause_unknown' ? ['runtime'] : ['evidence'],
        unresolvedFailure: code === 'cause_unknown', repairAuthority: false,
      } }) };
  }

  const observed = capture?.continuity;
  requireThat(observed?.classification === code, 'Observe evidence for the exact disposition');
  if (stage === 'connect-components') {
    const authority = read('mapping-authority');
    const exact = pair(task, read);
    if (code === 'optional_mapping_deferred') {
      requireThat(authority.obligation === 'optional' && authority.deferralOwner
        && proposal.sections.publication === 'deferred' && current(observed, [task.input]),
      'Only predeclared optional work can be deferred with an explicit owner');
      return { mapping: { publication: 'deferred', owner: authority.deferralOwner,
        rationale: proposal.sections.deferral_owner, source: capture.source } };
    }
    if (code === 'reconsider_required_mapping') requireThat(authority.obligation === 'required',
      'Only a release-required pair may use this owner reconsideration route');
    if (['release_mapping_ready', 'mapping_only_complete'].includes(code)) {
      requireThat(exact && facts.codeConnect === exact.figma && observed.mapping
        && (!exact.figma || observed.mapping.method)
        && current(observed, [exact.design, exact.code, exact.verification])
        && proposal.sections.publication === 'verified_published'
        && (code === 'release_mapping_ready' ? authority.obligation === 'required' && authority.releaseGate
          : authority.mappingOnly === true), 'Require exact verified publication and the applicable original mapping method');
      return { mapping: { ...observed.mapping, revisions: observed.revisions, evidence: observed.evidence, source: capture.source } };
    }
    const needs = { intent_unclear: 'drift-evidence', stable_asset_defect: 'stable-assets',
      production_defect: 'code-counterpart', contract_defect: 'engineering-contract' }[code];
    if (needs) requireThat(current(observed, [has(needs)]), 'Pin the affected source and its responsible owner');
    return {};
  }

  if (stage === 'reconcile-design-code') {
    const drift = read('drift-evidence');
    requireThat(current(observed, [has('drift-evidence')]) && ['written_intent', 'design', 'runtime',
      'components_tokens', 'mappings'].every(surface => observed.inspected?.includes(surface)),
    'Compare written intent, approved design, runtime, shared revisions and mappings');
    const sources = drift.sources ?? {};
    const exact = (source, kinds, requireApproval = false) => kinds.some(kind => {
      const artifact = has(kind, requireApproval);
      return artifact && digest(artifact) === sources[source] && current(observed, [artifact]);
    });
    requireThat(Array.isArray(drift.inputs) && drift.inputs.length && drift.inputs.every(ref =>
      task.prerequisites.some(item => digest(item.artifact) === digest(ref)))
      && exact('intent', ['product-brief', 'ux-spec', 'selected-ux', 'intent-basis'], true)
      && exact('design', ['approved-design', 'design-selection'], true)
      && exact('runtime', ['production-build', 'behavior-build', 'runtime-evidence', 'runtime-approval'])
      && (!sources.system || exact('system', ['foundation-set', 'component-set', 'stable-assets', 'system-release']))
      && (!sources.mapping || exact('mapping', ['mapping-record'])),
    'Compare the exact approved intent and design against the current runtime and applicable shared assets and mappings');
    const needs = {
      value_challenged: ['product-brief'], behavior_challenged: ['ux-spec'], principles_challenged: ['visual-brief'],
      visual_candidate_ready: ['experience-candidate'], visual_candidate_needed: ['selected-ux', 'work-scope'],
      stable_asset_defect: ['stable-assets'], foundations_defect: ['foundation-set'],
      components_defect: ['foundation-set', 'component-set'], independent_build_defect: ['behavior-build', 'engineering-contract'],
      production_defect: ['production-build', 'work-scope'], aligned_release_pending: ['production-build'],
    }[code];
    if (needs) requireThat(current(observed, needs.map(kind => has(kind))),
      'Locate the finding on the exact references owned by its destination');
    if (code === 'mechanical_design_correction') {
      const approved = has('approved-design', true) ?? has('design-selection', true);
      requireThat(facts.materialDecision === false && drift.mechanicalApproval === (approved && digest(approved))
        && current(observed, [approved]), 'A mechanical correction must fit the exact existing approval');
    }
    if (code === 'mapping_defect') {
      const exact = pair(task, read);
      requireThat(exact && current(observed, [exact.design, exact.code, exact.verification]),
        'Mapping-only drift requires the verified exact stable pair');
    }
    if (code === 'aligned_release_pending') requireThat(drift.releaseGate && facts.materialDecision === false,
      'Alignment must have a pending release gate and settled intent');
    if (code === 'maintenance_complete') requireThat(facts.materialDecision === false && drift.maintenanceChecks?.length,
      'Close alignment only after scoped maintenance checks');
  }

  if (stage === 'maintenance') {
    requireThat(capture.source === 'authorized_capture', 'Diagnosis requires actual observed scoped evidence');
    const input = read(task.input.kind)?.maintenance ?? read(task.input.kind);
    const areas = input?.areas;
    requireThat(Array.isArray(areas) && areas.length && areas.every(area => observed.inspected?.includes(area))
      && current(observed, [task.input]), 'Inspect all affected areas in the diagnostic assignment');
    requireThat(typeof facts.unresolvedFailure === 'boolean' && typeof facts.devtools === 'boolean'
      && (!input.unresolvedFailure || facts.unresolvedFailure) && (!input.browserRequired || facts.devtools),
    'Resolve original diagnosis and browser method applicability before the procedure');
    if (facts.unresolvedFailure || facts.devtools) requireThat(observed.diagnosis
      && (!facts.devtools || observed.diagnosis.browserAt && observed.diagnosis.cleanup && capture.runtime?.browser),
    'Require observed diagnostic feedback and applicable browser observations');
    if (Object.hasOwn(continuityChallenges, code)) requireThat(facts.materialDecision === true,
      'Material maintenance conclusions require exact owner confirmation before applying the finding');
    if (code === 'verified_closeout') requireThat(facts.materialDecision === false
      && (!input.documentationFix || input.documentationAuthority && observed.inspected.includes('documentation')),
    'Close verified routine work within its exact documentation authority and without an open material issue');
    if (code === 'repair_outside_scope') requireThat(input.repairAuthority === false
      && (!facts.unresolvedFailure || observed.diagnosis.cause)
      && proposal.sections.next_action !== 'none', 'Close diagnosis with a proposed repair and no repair dispatch');
    const needs = {
      value_challenged: ['product-brief'], behavior_challenged: ['ux-spec'], principles_challenged: ['visual-brief'],
      stable_asset_defect: ['stable-assets'], unit_defect: ['engineering-contract'],
      local_defect: ['production-build'], intent_unclear: ['drift-evidence'],
    }[code];
    if (needs) requireThat(current(observed, needs.map(kind => has(kind))), 'Identify the exact affected owner and source');
    if (code === 'mapping_gap') {
      const exact = pair(task, read);
      requireThat(exact && current(observed, [exact.design, exact.code, exact.verification]),
        'A mapping gap needs eligible verified stable counterparts');
    }
    if (['unit_defect', 'local_defect', 'repair_scope_needed'].includes(code) && facts.unresolvedFailure)
      requireThat(observed.diagnosis.cause, 'Require a confirmed cause before proposing a specific code repair');
    if (code === 'repair_scope_needed') requireThat(input.repairAuthority === false && input.findingType === 'technical',
      'A bounded technical repair needs its own scope');
    if (code === 'user_facing_triage') requireThat(input.findingType === 'user_facing', 'Re-enter intake for a user-facing decision');
  }

  const challenged = continuityChallenges[code]?.filter(kind => current(observed, [has(kind, true)]));
  return { ...(challenged?.length && { challenged }), ...(observed.diagnosis && { diagnosis: observed.diagnosis }) };
}
