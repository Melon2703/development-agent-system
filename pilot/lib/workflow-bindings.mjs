import { receiptAt, taskAt, activeTasks, challengeTasks, outputTasks, scopeTasks } from './checkpoint-history.mjs';
import { routineIntakeBasis } from './intake-context.mjs';
import { experienceStage } from './semantic-experience.mjs';
import { sessionPolicy } from './session-policy.mjs';
import { uxHandoff } from './semantic-ux.mjs';
import { digest, id, ref, requireThat, shape } from './validation.mjs';

const statuses = ['draft', 'ready', 'approved'];
const directInputs = new Set(['maintenance-input', 'requested-change', 'accepted-finding', 'upstream-decision',
  'feasibility-question', 'representative-surface', 'calibration-surface']);
const designConsumers = new Set(['prepare-design', 'integrate-experience', 'stabilize-system',
  'validate-experience', 'verify-release', 'connect-components', 'construct-experience']);

export function assignmentRefs(assignment) {
  return [assignment.input, ...(assignment.inputEvidence ? [assignment.inputEvidence] : []),
    ...(assignment.prerequisites ?? []).flatMap(item =>
    [item.artifact, ...(item.evidence ? [item.evidence] : [])])];
}

function outputs(state, task) {
  return (receiptAt(state, task.result)?.record?.body ?? task.result)?.outputs ?? [];
}

export function challengedInput(state, assignment, origin = assignment.id) {
  const bindings = assignment.prerequisites?.filter(item => item.readiness !== 'draft') ?? [];
  if (!bindings.length) return;
  return challengeTasks(state, bindings).find(task => {
    if (task.id === origin || ['cancelled', 'declined'].includes(task.status)) return false;
    const pending = (task.gate?.review || task.reviewRefresh)
      && receiptAt(state, task.result ?? task.reviewRefresh.result)?.record?.body.challenged;
    const affected = task.challenged ?? (pending && task.prerequisites
      .filter(item => pending.includes(item.artifact.kind)).map(item => item.artifact));
    return affected && bindings.some(item => affected.some(artifact => digest(item.artifact) === digest(artifact)));
  })?.id;
}

export function workflowReadiness(state, assignment, contract) {
  const { mode, prerequisites, input } = assignment;
  requireThat(Object.hasOwn(contract.profiles, mode), 'Select a supported readiness mode for this stage');
  requireThat(Array.isArray(prerequisites) && prerequisites.length > 0 && prerequisites.length <= 20,
    'Bind the scoped prerequisites for the selected mode');
  requireThat(!challengedInput(state, assignment), 'An exact prerequisite has a material challenge; obtain the responsible decision');
  const keys = new Set();
  let needsConfirmation = false;
  const predecessor = taskAt(state, assignment.predecessor);
  const inherited = sessionPolicy(predecessor, assignment) === 'same_session' && predecessor.inputConfirmation;
  const confirmedHere = item => inherited && predecessor.prerequisites?.some(prior => digest(prior) === digest(item));
  for (const item of prerequisites) {
    shape(item, ['artifact', 'readiness'], ['producer', 'evidence']);
    ref(item.artifact);
    requireThat(statuses.includes(item.readiness) && !keys.has(item.artifact.path), 'Invalid or duplicate prerequisite');
    keys.add(item.artifact.path);
    const matching = outputTasks(state, item.artifact.path).filter(prior =>
      [...outputs(state, prior), ...(prior.gate?.review ? [prior.gate.review.snapshot] : []),
        ...(prior.reviewRefresh ? outputs(state, { ...prior, result: prior.reviewRefresh.result }) : [])]
        .some(output => output.path === item.artifact.path));
    const bound = matching.some(prior => prior.id === item.producer);
    requireThat(!matching.length || bound, 'Managed input requires its exact producer binding');
    if (item.producer !== undefined) {
      id(item.producer, 'prerequisite producer');
      const prior = taskAt(state, item.producer);
      requireThat(bound && prior.status === 'completed' && !prior.supersededBy
        && outputs(state, prior).some(output => digest(output) === digest(item.artifact)),
      'Managed prerequisite must be a current exact completed output');
      requireThat(prior.stage !== 'validate-experience' || prior.next?.code !== 'revised_evidence_plan'
        || item.artifact.kind !== 'validation-record' || item.readiness === 'draft' && assignment.stage === 'validate-experience', 'An approved evidence plan is not accepted validation evidence');
      requireThat(item.readiness !== 'approved' || prior.acceptance || prior.inheritedApproval,
        'Required approval is missing for the managed prerequisite');
      if (prior.scope === assignment.scope) {
        requireThat(item.evidence === undefined, 'Same-scope managed prerequisites use checkpoint evidence');
      } else {
        requireThat(prior.acceptance || prior.inheritedApproval, 'Cross-scope use requires exact approval and applicability');
        ref(item.evidence, 'evidence');
        needsConfirmation ||= !confirmedHere(item);
      }
    } else if (item.readiness === 'approved' || item.readiness === 'ready' && !directInputs.has(item.artifact.kind)) {
      ref(item.evidence, 'evidence');
      needsConfirmation ||= item.readiness === 'approved' && !confirmedHere(item);
    } else if (item.evidence !== undefined) ref(item.evidence, 'evidence');
  }
  requireThat(prerequisites.some(item => digest(item.artifact) === digest(input)), 'Primary input must be a bound prerequisite');
  if (contract.gates.includes('exact_release_authority')) {
    const kind = mode === 'production' ? 'production-build' : 'behavior-build';
    const candidates = prerequisites.filter(item => item.artifact.kind === kind);
    requireThat(candidates.length === 1 && digest(candidates[0].artifact) === digest(input),
      'Bind the one exact release build as the primary input');
    requireThat(prerequisites.filter(item => item.artifact.kind === 'work-scope').length === 1,
      'Bind the one exact work scope for the release');
  }
  requireProfile(assignment, contract, assignment.execution?.context.facts ?? assignment.facts ?? {});
  if (assignment.predecessor !== undefined) {
    id(assignment.predecessor, 'handoff producer');
    const prior = taskAt(state, assignment.predecessor);
    requireThat(prior?.status === 'completed' && !prior.supersededBy
      && prior.scope === assignment.scope && prior.track === assignment.track && prior.next,
    'Handoff requires a current resolved producer in the same scope and track');
    if (prior.semantic && prior.stage === 'ux-definition' && prior.next.destination === contract.stage) {
      const handoff = uxHandoff(prior, receiptAt(state, prior.result).record.body);
      requireThat(mode === handoff.mode && handoff.prerequisites.every(expected =>
        prerequisites.some(item => digest(item) === digest(expected))), 'Bind the exact typed UX handoff and its required readiness');
      if (handoff.use === 'approved_invariants_only' || handoff.use === 'draft_assessment_only') {
        requireThat(prerequisites.every(item => item.artifact.kind !== 'selected-ux'),
          'This UX handoff does not authorize consuming a selected direction');
      }
    }
  }
  const designStages = ['prepare-design', 'construct-experience', 'validate-experience',
    'review-experience', 'foundations', 'components'];
  const dependsOnExperience = designStages.includes(contract.stage)
    || contract.stage === 'integrate-experience' && ['design', 'runtime', 'provisional'].includes(mode)
    || contract.stage === 'verify-release' && (assignment.nativeFacts ?? assignment.execution?.context.facts ?? assignment.facts)?.userFacing;
  if (dependsOnExperience || contract.stage === 'implement-behavior') {
    const current = kind => prerequisites.find(item => item.artifact.kind === kind)?.artifact;
    for (const prior of scopeTasks(state, assignment.scope)) {
      if (!prior.semantic || prior.scope !== assignment.scope || prior.supersededBy) continue;
      const route = prior.next?.code;
      const basis = kind => prior.prerequisites?.find(item => item.artifact.kind === kind)?.artifact;
      const binds = kind => current(kind) && basis(kind) && digest(current(kind)) === digest(basis(kind));
      if (dependsOnExperience && prior.stage === 'compare-ux' && (prior.gate?.review || prior.reviewRefresh)
        && !['cancelled', 'declined', 'completed'].includes(prior.status)) {
        requireThat(!binds('ux-spec') && !binds('work-scope'),
          'Scoped Figma design is awaiting current human review');
      }
      if (prior.stage === 'select-ux' && (prior.lane === assignment.lane || binds('ux-spec') || binds('work-scope'))) {
        const recorded = receiptAt(state, prior.result)?.record?.body;
        requireThat(!['scope_changed', 'runtime_reusable'].includes(route) && recorded?.designImpacts?.scopeFits !== false
          || !binds('work-scope'), 'Revalidate Work Scope for this selection before dependent execution');
        requireThat(route !== 'invariant_behavior_changed' || !binds('ux-spec'), 'Obtain approved revised UX invariants');
        if (dependsOnExperience && (route === 'visual_assumptions_changed' || recorded?.designImpacts?.visualFits === false)
          && prior.acceptance && binds('ux-spec')) {
          const latest = taskAt(state, prerequisites.find(item => item.artifact.kind === 'visual-brief')?.producer);
          requireThat(latest?.predecessor === prior.id && latest.acceptance && !latest.supersededBy,
            'Obtain current approved visual principles after the selection');
        }
      }
    }
  }
  if (assignment.semantic && experienceStage(assignment.stage)) {
    const pending = activeTasks(state).filter(task => task.semantic && (task.gate?.review || task.reviewRefresh)
      && !['cancelled', 'declined', 'completed'].includes(task.status) && task.id !== assignment.id);
    requireThat(!pending.some(task => {
      const current = outputs(state, task);
      return prerequisites.some(({ artifact }) => current.some(output => digest(output) === digest(artifact)));
    }), 'Dependent work awaits exact human review');
  }
  requireThat(assignment.semantic || !usesSyntheticEvidence(state, assignment),
    'Synthetic external evidence cannot authorize operational work');
  const designInputs = prerequisites.filter(({ artifact }) =>
    ['design-selection', 'approved-design', 'experience-candidate', 'published-design-component'].includes(artifact.kind));
  const facts = assignment.nativeFacts ?? assignment.execution?.context.facts ?? assignment.facts;
  const designUse = designConsumers.has(contract.stage)
    && (designInputs.length > 0 || ['prepare-design', 'connect-components'].includes(contract.stage) || facts?.designToCode);
  if (designUse) {
    const resolvedIndependent = designInputs.length > 0 && designInputs.every(item => {
      const producer = taskAt(state, item.producer);
      return producer?.lane !== assignment.lane && (producer?.acceptance || producer?.inheritedApproval);
    });
    requireThat(!activeTasks(state).some(prior => prior.id !== assignment.id && prior.scope === assignment.scope
      && (!resolvedIndependent || prior.lane === assignment.lane)
      && (prior.gate?.review || prior.reviewRefresh) && !['cancelled', 'declined', 'completed'].includes(prior.status)),
    'Scoped Figma design is awaiting current human review');
  }
  return { needsConfirmation, ...(!needsConfirmation && inherited && { inherited }) };
}

export function requireProfile(assignment, contract, facts) {
  const requirements = [...contract.profiles[assignment.mode],
    ...Object.entries(contract.conditionalInputs).flatMap(([fact, needs]) => {
      const canCollectEarly = assignment.semantic && (assignment.stage === 'verify-release' && ['validationRequired', 'mappingRequired'].includes(fact)
        || assignment.stage === 'integrate-experience' && ['validationRequired', 'productionCoverage'].includes(fact));
      return facts[fact] === true && !canCollectEarly ? needs : [];
    })];
  for (const alternatives of requirements) requireThat(alternatives.some(({ kind, readiness }) =>
    assignment.prerequisites.some(item => (item.artifact.kind === kind
      || assignment.semantic && item.producer && (assignment.stage === 'maintenance' && kind === 'maintenance-input' && item.artifact.kind === 'intake-note'
        || assignment.stage === 'feature-intake' && kind === 'accepted-finding' && item.artifact.kind === 'maintenance-report')
      || assignment.semantic && assignment.stage === 'work-scope' && ['routine', 'code_only'].includes(assignment.mode)
        && kind === 'intent-basis' && item.artifact.kind === 'work-scope'
        && routineIntakeBasis(assignment) === item.artifact
      || assignment.semantic
      && assignment.stage === 'integrate-experience' && kind === 'provisional-join' && item.artifact.kind === 'provisional-join-authority')
      && statuses.indexOf(item.readiness) >= statuses.indexOf(readiness))),
  `Missing scoped prerequisite for ${assignment.mode}: ${alternatives.map(({ kind, readiness }) => `${kind} (${readiness})`).join(' or ')}`);
}

export function workflowProducers(assignment) {
  return [...new Set([assignment.predecessor, ...(assignment.prerequisites ?? []).map(item => item.producer)].filter(Boolean))];
}

export function usesSyntheticEvidence(state, assignment) {
  const visited = new Set();
  const synthetic = producer => {
    if (visited.has(producer)) return false;
    visited.add(producer);
    const task = taskAt(state, producer);
    return receiptAt(state, task?.result)?.record?.body.captureSource === 'synthetic'
      || Boolean(task && workflowProducers(task).some(synthetic));
  };
  return workflowProducers(assignment).some(synthetic);
}
