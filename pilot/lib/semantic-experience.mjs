import { taskAt, activeTasks } from './checkpoint-history.mjs';
import { continuityBasis, continuityResult, continuitySections, continuityStage, continuityStages } from './semantic-continuity.mjs';
import { productionBasis, productionResult, productionSections, productionStage, productionStages } from './semantic-production.mjs';
import { deliverableBasis, deliverableResult, deliverableStage, preparationSections, validationSections } from './semantic-deliverables.mjs';
import { readFileSync } from 'node:fs';
import { digest, requireThat, shape } from './validation.mjs';

const media = new Set(['references', 'static', 'functional', 'figma_static', 'figma_functional']);

export function visualMedium(value) {
  const chosen = value.trim().toLowerCase();
  const revised = new Map([['matched static study', 'static'], ['static study', 'static'],
    ['figma static', 'figma_static'], ['figma functional', 'figma_functional']]).get(chosen) ?? chosen;
  requireThat(media.has(revised), 'Use an exact supported visual evidence medium');
  return revised;
}

export const experienceStages = {
  'work-scope': 'Work Scope',
  'engineering-contracts': 'Engineering Contracts',
  'visual-exploration': 'Visual Exploration',
  foundations: 'Foundations',
  components: 'Components',
  'construct-experience': 'Construct Experience',
  'review-experience': 'Review Experience',
  'prepare-design': 'Prepare Design',
  'validate-experience': 'Validate Experience',
  ...productionStages,
  ...continuityStages,
};

export const experienceStage = stage => Object.hasOwn(experienceStages, stage);

const sections = {
  ...productionSections,
  ...continuitySections,
  'work-scope': ['boundary', 'journey', 'screens_states_behavior', 'constraints', 'exclusions_simplifications',
    'execution_route', 'hypotheses_evaluation', 'deliverables', 'system_coverage', 'contracts_fixtures',
    'lanes_ownership', 'dependencies_evidence_producers', 'verification', 'code_review', 'browser_testing',
    'acceptance_release'],
  'engineering-plan': ['architecture_deployment', 'ownership', 'data_interfaces', 'integration', 'risks',
    'minimum_harness', 'checks_fixtures_entrypoints', 'independent_units', 'deferred_decisions'],
  'engineering-contract': ['ownership', 'inputs_outputs', 'invariants', 'errors', 'state_changes', 'authorization',
    'persistence', 'compatibility', 'retry_migration_rollback', 'checks_acceptance_examples', 'ux_dependencies'],
  'feasibility-note': ['question', 'constraints', 'investigation', 'implications', 'limitations'],
  'visual-question': ['question', 'origin', 'surface', 'fixed_constraints', 'criteria', 'medium', 'rationale'],
  'visual-study': ['alternatives', 'fixed_constraints', 'changed_assumptions', 'comparison_conditions',
    'recommendation', 'disposition', 'limitations'],
  'foundation-set': ['asset_revisions', 'coverage', 'representative_usage', 'search_reuse', 'gaps', 'provisional_scope'],
  'component-set': ['asset_revisions', 'state_coverage', 'representative_usage', 'search_reuse_extensions',
    'responsive_behavior', 'gaps', 'provisional_scope'],
  'runtime-evidence': ['launch_review_steps', 'interactions_states', 'fixtures_data', 'observations', 'limitations'],
  'experience-candidate': ['design_references', 'states', 'responsive_behavior', 'runtime_use', 'system_gaps', 'review_path'],
  'runtime-approval': ['review_path', 'accepted_behavior', 'visual_responsive_coverage', 'accessibility',
    'scope_and_limitations', 'reproduction'],
  'approved-design': preparationSections,
  'validation-record': validationSections,
  'design-selection': ['choice', 'accepted_visual_behavior', 'responsive_accessibility', 'limitations'],
};

function bound(task, kind, readiness = 'ready') {
  const levels = ['draft', 'ready', 'approved'];
  return task.prerequisites.some(item => item.artifact.kind === kind
    && levels.indexOf(item.readiness) >= levels.indexOf(readiness));
}

const hasAll = (task, needs) => needs.every(need => Array.isArray(need) ? bound(task, ...need) : bound(task, need));

const scopeRoutes = {
  routine_scope: { modes: ['routine'], delivery: ['routine'] },
  comparison_needed: { needs: [['ux-spec', 'approved']], absent: ['selected-ux', 'ux-comparison'] },
  comparison_ready: { needs: [['ux-spec', 'approved'], 'ux-comparison'], absent: ['selected-ux'] },
  runtime_build_needed: { delivery: ['runtime_first'], needs: [['selected-ux', 'approved']], absent: ['runtime-evidence', 'runtime-approval'] },
  runtime_review_needed: { delivery: ['runtime_first'], needs: [['selected-ux', 'approved'], 'runtime-evidence'], absent: ['runtime-approval'] },
  behavior_reassessment: { delivery: ['runtime_first'], needs: [['selected-ux', 'approved'], ['runtime-approval', 'approved']] },
  foundations_needed: { delivery: ['design_first'], needs: [['selected-ux', 'approved'], ['visual-brief', 'approved']], absent: ['foundation-set'] },
  components_needed: { delivery: ['design_first'], needs: [['selected-ux', 'approved'], ['visual-brief', 'approved'], 'foundation-set'], absent: ['component-set'] },
  assembly_needed: { delivery: ['design_first'], needs: [['selected-ux', 'approved'], ['visual-brief', 'approved'], 'foundation-set', 'component-set'] },
  stabilization_ready: { needs: [['validation-record', 'approved']] },
  independent_unit_ready: { needs: ['engineering-contract'], facts: ['independentUnit', 'contractInputs'] },
  code_only_integration: { modes: ['code_only'], delivery: ['code_only'], falseFacts: ['independentUnit'] },
  mapping_only: { delivery: ['maintenance_only'], needs: ['published-design-component', 'code-counterpart', 'counterpart-verification'] },
  reconciliation: { delivery: ['maintenance_only'], needs: ['drift-evidence'] },
  shared_maintenance: { delivery: ['maintenance_only'], needs: ['stable-assets'] },
  behavior_reopened: { needs: [['product-brief', 'approved']] },
};

const engineeringRoutes = {
  plan_and_visual_ready: { modes: ['planning'], track: 'greenfield', needs: [['visual-brief', 'approved']] },
  visual_proposal_needed: { modes: ['planning'], track: 'greenfield', absent: [['visual-brief', 'approved']] },
  ordered_review: { modes: ['planning'], track: 'greenfield', needs: [['visual-brief', 'draft'], 'ordered-review-evidence'] },
  independent_unit_ready: { modes: ['planning', 'selected_contract', 'code_only'], needs: [['work-scope', 'approved']] },
  integration_contract_ready: { modes: ['planning', 'selected_contract'], needs: [['work-scope', 'approved'], ['selected-ux', 'approved']] },
  comparison_ready: { modes: ['planning'], needs: ['ux-comparison'], absent: [['selected-ux', 'approved']] },
  behavior_reasoning_needed: { modes: ['planning'], absent: ['ux-comparison', ['selected-ux', 'approved']] },
  feasibility_disposition: { modes: ['assessment'] },
  scope_changed: { track: 'existing' },
};

function routeConditions(task, proposal, facts, policy) {
  const { modes, track, needs = [], absent = [], delivery, facts: required = [], falseFacts = [] } = policy ?? {};
  requireThat(!modes || modes.includes(task.mode), 'Outcome conflicts with the assigned mode');
  requireThat(!track || task.track === track, 'Outcome conflicts with the product track');
  requireThat(hasAll(task, needs) && absent.every(need => !(Array.isArray(need) ? bound(task, ...need) : bound(task, need))),
    'Outcome conflicts with the exact bound inputs');
  requireThat(!delivery || delivery.includes(proposal.sections?.execution_route), 'Outcome conflicts with the scoped execution route');
  requireThat(required.every(key => facts[key] === true) && falseFacts.every(key => facts[key] === false),
    'Outcome conflicts with the scoped readiness facts');
}

export function experiencePacket(task, contract) {
  const document = readFileSync(new URL(`../../workflow/stages/${task.stage}.md`, import.meta.url), 'utf8');
  const instructions = document.split('## Routing')[0].replaceAll(/\[([^\]]+)\]\([^)]+\)/g, '$1').trim();
  return {
    mode: task.mode,
    instructions: instructions.match(/[\s\S]{1,3800}/g),
    facts: task.nativeFacts ?? task.execution.context.facts,
    outcomes: contract.routes.filter(route => route.on !== 'revise').map(route => ({
      route: route.code, disposition: route.source.split('|')[1].trim(),
      ...(route.outputs.length > 0 && { outputs: route.outputs }),
    })),
    ...(task.stage === 'feature-intake' && { intake: [
      'Classify intent before diagnosis. For an unresolved defect, use cause_unknown and name the reported regression as the starting evidence. No file read or test is required to route it. After the owner starts Maintenance, the diagnosis covers ordinary in-scope reads and tests. Repair is a separate decision. Set materialDecision false in stage_facts if intake itself needs no new owner decision.',
      'When the owner requests an independent local fact check, keep intake open and ask them to say “Authorize fact lookup in path/to/file”. Upon the hook grant, launch the fresh native child using the supplied arguments and wait for its result. A root-context read does not satisfy an independent check. If the grant or child evidence is absent, report that the independent check is still open. Ordinary in-scope file reads do not require a separate file grant.',
      'For an intake-note result, send stage_result with route, summary and sections: intended_change, product_context, reusable_bindings, open_decisions, gaps and verification_risk (targeted, independent or two_axis). Include execution_depth (routine, standard or complex) and evaluation (reasoning, static, functional, diagnosis, broader_scope or inline) when the route does not determine them. DAS sets next_disposition, sets routine depth and inline evaluation for routine_intent, and sets diagnosis evaluation for cause_unknown.',
    ] }),
    ...(task.stage === 'reconcile-design-code' && { finding: 'Supply drift-decision sections for pending findings as well as ready outcomes. Record owners, remaining decisions and rechecks. Keep captures as evidence.' }),
    sections: Object.fromEntries(contract.outputs.map(kind => [kind, sections[kind]])),
    ...(task.stage === 'work-scope' && { releaseScope: 'For an applicable release, include the reviewed release_requirements and exact release_checks identifiers in the scope proposal.' }),
    ...(task.stage === 'engineering-contracts' && { seamAuthority: 'If a TDD seam needs owner confirmation, use design_decision to display exact seam choices after Codebase Design. Bind the confirmed choice in tdd_seam. Implementation still requires its own applicable method evidence and launch.' }),
    ...(task.stage === 'prepare-design' && { preparation: 'Bind fields to the independently checked source and normalized revision. Record required states, responsive behavior, interactions, accessibility, component and variable reuse, and implementation handoff. For Figma apply the scoped authoring and companion rules before operations. Record material drift through the owning decision route.' }),
    ...(task.stage === 'validate-experience' && { validation: 'Use the approved objective and criteria exactly. For findings also supply these sections. Disposition: sufficient, inconclusive, product_failed, ux_failed, visual_failed, or technical_failure. Include next_plan for inconclusive and residual_risk_owner for sufficient evidence. Distinguish actual sources, scripted checks and AI critique. State missing user evidence and limits. Human acceptance is specific to the approved use.' }),
    submission: 'Use stage_result with the applicable route and summary. Supply the listed substantive sections for an output. Use stage_facts only for workflow decisions listed under facts, with the exact key names. Record substantive findings in the result. Never report unobserved checks or independent work.',
  };
}

export function experienceFacts(task, proposal, facts) {
  const next = { ...facts, ...proposal.facts };
  requireThat(Object.keys(proposal.facts).every(key => Object.hasOwn(facts, key) && key !== 'nativeRequired')
    && Object.keys(proposal.facts).some(key => facts[key] !== proposal.facts[key])
    && Object.keys(facts).every(key => facts[key] === 'unknown' || facts[key] === next[key]),
  'Resolve only unknown facts applicable to this assignment');
  if (task.stage === 'engineering-contracts') requireThat(next.publicInterface !== true || next.interfaceDesign === true,
    'A material public interface requires Codebase Design before API and Interface Design');
  return next;
}

export function experienceResult({ task, contract, proposal, facts, semantic, evidence = [], observation, capture, decisions = [] }) {
  const route = contract.routes.find(item => item.code === proposal.route && item.on !== 'revise');
  requireThat(route, 'Use an applicable outcome for this stage');
  const ready = ['accept', 'ready'].includes(route.on);
  const stage = task.stage;
  requireThat(!proposal.draft || stage === 'work-scope' && task.mode === 'ordered' && route.on === 'accept'
    && task.prerequisites.some(item => item.artifact.kind === 'ordered-review-evidence'),
  'Draft scope is limited to an ordered review with exact current proposals and evidence');
  if (!proposal.draft) experiencePrerequisiteResult(task, route, proposal, facts, semantic.readText);
  if (stage === 'work-scope') {
    if (!proposal.draft) routeConditions(task, proposal, facts, scopeRoutes[route.code]);
    if (ready) {
      requireThat(['routine', 'runtime_first', 'design_first', 'code_only', 'maintenance_only'].includes(proposal.sections?.execution_route),
        'Select the applicable execution route');
      requireThat(proposal.draft || facts.contractInputs !== true || hasAll(task, ['engineering-contract']) || route.code === 'comparison_needed'
        || route.code === 'comparison_ready', 'Required contracts must be ready before dependent work');
      if (['validation_ready', 'stabilization_ready', 'integration_ready'].includes(route.code)) {
        requireThat(bound(task, 'runtime-approval', 'approved') || bound(task, 'approved-design', 'approved'),
          'Bind the exact reusable approved reference');
      }
      if (route.code === 'stabilization_ready') {
        requireThat(bound(task, 'foundation-set') || bound(task, 'component-set'),
          'Bind the affected checked system assets for stabilization');
      }
      if (route.code === 'integration_ready') {
        requireThat(bound(task, 'selected-ux', 'approved') && facts.productionCoverage && (!facts.validationRequired || bound(task, 'validation-record', 'approved')),
          'Integration needs applicable production coverage and accepted validation');
      }
    }
  }
  if (stage === 'engineering-contracts') {
    routeConditions(task, proposal, facts, engineeringRoutes[route.code]);
    if (task.mode === 'assessment') requireThat(!ready || route.code === 'feasibility_disposition', 'Assessment cannot issue an implementation contract');
    if (route.code === 'integration_contract_ready') requireThat(bound(task, 'approved-design', 'approved')
      || bound(task, 'runtime-approval', 'approved'), 'Bind the exact approved reference for UI integration');
    if (route.outputs.includes('engineering-contract')) {
      requireThat(['invariant', 'selected'].includes(proposal.sections?.ux_dependencies)
        && (proposal.sections.ux_dependencies !== 'selected' || bound(task, 'selected-ux', 'approved')),
      'A UX-dependent contract requires exact approved selection');
    }
  }
  const kind = stage === 'construct-experience' && route.code === 'exact_candidate'
    ? task.mode === 'runtime' ? 'runtime-evidence' : 'experience-candidate'
    : route.outputs[0];
  const validationFinding = stage === 'validate-experience' && !kind
    && ['assumption_failed', 'interaction_failed', 'expression_failed_candidate_ready', 'expression_failed_rebuild'].includes(route.code);
  const driftFinding = stage === 'reconcile-design-code' && !kind && route.destination !== 'blocked';
  const expectedSections = driftFinding ? continuitySections['drift-decision'] : validationFinding ? validationSections : sections[kind];
  const optionalSections = kind === 'validation-record' ? ['next_plan', 'residual_risk_owner'] : [];
  requireThat(expectedSections ? proposal.sections && expectedSections.every(key => Object.hasOwn(proposal.sections, key))
    && Object.keys(proposal.sections).every(key => expectedSections.includes(key) || optionalSections.includes(key)) : !proposal.sections,
  'Provide the substantive sections for the applicable output');
  if (kind === 'visual-question') requireThat(proposal.sections.origin === stage
    && media.has(proposal.sections.medium),
  'Record the actual originating gate and an adequate explicit medium');
  const inputs = task.prerequisites.map(({ artifact }) => artifact);
  requireThat((!proposal.release_requirements && !proposal.release_checks) || kind === 'work-scope',
    'Release checks and requirements belong to approved Work Scope');
  if (kind === 'work-scope') {
    const requirements = proposal.requirements;
    requireThat(requirements && !(requirements.runtimeOnly && (requirements.separateDesign || requirements.handoff
      || requirements.sharedSystem || proposal.sections.execution_route !== 'runtime_first')),
    'Declare the scoped deliverable and evidence obligations');
    requireThat(Boolean(proposal.comparison) === ['comparison_needed', 'comparison_ready'].includes(route.code),
      'Record scoped comparison conditions when the UX selection is deferred');
  } else requireThat(!proposal.requirements && !proposal.comparison, 'Scope requirements belong to Work Scope');
  const { challenged: impacted, ...production } = productionStage(stage) ? productionResult({ task, route, facts, capture,
    read: name => experienceArtifact(task, name, semantic.readText) }) : {};
  const { finding, challenged, ...deliverable } = deliverableStage(stage)
    ? deliverableResult({ task, route, proposal, facts, semantic, observation,
      read: name => experienceArtifact(task, name, semantic.readText) }) : {};
  const { challenged: continuityImpact, ...continuity } = continuityStage(stage)
    ? continuityResult({ task, route, proposal, facts, capture, read: name => experienceArtifact(task, name, semantic.readText) }) : {};
  const driftRecord = driftFinding && semantic.retain(JSON.stringify({
    kind: 'drift-decision', disposition: 'pending', scope: task.scope, inputs, evidence, sections: proposal.sections, ...continuity,
  }), 'evidence');
  const output = kind && semantic.retain(JSON.stringify({
    version: 1, scope: task.scope, objective: task.objective, kind, sections: proposal.sections, inputs, evidence,
    ...deliverable, ...production, ...continuity,
    ...(proposal.release_requirements && { releaseRequirements: proposal.release_requirements }),
    ...(proposal.release_checks && { releaseChecks: proposal.release_checks }),
    ...(kind === 'engineering-contract' && { requiredDecisions: 'accepted' }),
    ...((observation || kind === 'runtime-approval' && runtimeReference(task, semantic.readText)?.observation)
      && { observation: observation ?? runtimeReference(task, semantic.readText)?.observation }),
    ...(proposal.combined_review && { orderedReview: proposal.combined_review }),
    ...(proposal.tdd_seam && { tddSeam: proposal.tdd_seam, decisions }),
    ...(proposal.draft && { disposition: 'draft' }),
    ...(proposal.requirements && { requirements: proposal.requirements }),
    ...(proposal.comparison && { comparison: { ...proposal.comparison,
      requiresExecution: proposal.comparison.medium.endsWith('functional') } }),
    ...(kind === 'engineering-plan' && { ux: digest(inputs.find(input => input.kind === 'ux-spec') ?? null),
      requiredDecisions: route.code === 'ordered_review' ? 'open' : 'accepted', decisions }),
  }), kind);
  const updatedSets = (production.affectedSets ?? []).map(kind => {
    const prior = task.prerequisites.find(item => item.artifact.kind === kind)?.artifact;
    requireThat(prior, 'Bind the exact affected set being stabilized');
    return semantic.retain(JSON.stringify({ kind, scope: task.scope, inputs, supersedes: prior,
      release: output, stableCoverage: production.stableCoverage, sections: proposal.sections,
      evidence }), kind);
  });
  return { route, ready, output, updatedSets, finding: finding || driftRecord, challenged: challenged ?? impacted ?? continuityImpact };
}

// Retained JSON is interpreted only when its kind and scope are part of the approved basis.
export function experienceArtifact(task, kind, readText) {
  const matches = task.prerequisites.filter(item => item.artifact.kind === kind);
  requireThat(matches.length <= 1, `Bind one exact ${kind} revision`);
  if (!matches.length) return;
  try {
    const data = JSON.parse(readText(matches[0].artifact.path));
    return data.scope === task.scope && data;
  } catch {
    if (kind !== 'visual-question' || !matches[0].producer) return;
    const legacy = readText(matches[0].artifact.path);
    if (!legacy.startsWith('# Visual exploration question')) return;
    const fields = Object.fromEntries([...legacy.matchAll(/^## ([^\n]+)\n\n([\s\S]*?)(?=^## |$(?![\s\S]))/gm)]
      .map(match => [match[1], match[2].trim()]));
    if (!['Question', 'Constraints', 'Surfaces', 'Criteria', 'Medium'].every(field => fields[field])) return;
    return { scope: task.scope, sections: { origin: 'visual-direction', question: fields.Question,
      fixed_constraints: fields.Constraints, surface: fields.Surfaces, criteria: fields.Criteria, medium: visualMedium(fields.Medium) } };
  }
}

export function routineDelegation(task, readText, now = new Date()) {
  const source = task.prerequisites.find(item => item.artifact.kind === 'intent-basis' && item.readiness === 'approved');
  const delegation = experienceArtifact(task, 'intent-basis', readText)?.delegation;
  if (!delegation) return;
  shape(delegation, ['delegate', 'lane', 'objective', 'expires', 'authority'], [], 'Routine standing delegation');
  requireThat(task.stage === 'work-scope' && task.mode === 'routine' && task.inputConfirmation
    && delegation.delegate === 'codex' && delegation.authority === 'routine_scope' && delegation.lane === task.lane
    && delegation.objective === task.objective && Date.parse(delegation.expires) > now.getTime(),
  'Standing delegation must be current and apply to the exact routine assignment');
  return source?.artifact;
}

export function experienceBasis(task, readText, state) {
  const scoped = kind => experienceArtifact(task, kind, readText);
  if (continuityStage(task.stage)) continuityBasis(task, scoped, activeTasks(state), state?.config.owner);
  if (deliverableStage(task.stage)) deliverableBasis(task, scoped);
  if (productionStage(task.stage)) productionBasis(task, scoped, activeTasks(state),
    (prior, kind) => experienceArtifact(prior, kind, readText));
  const scope = scoped('work-scope');
  const delivery = scope?.sections?.execution_route ?? scope?.comparison?.delivery;
  if (['foundations', 'components', 'construct-experience'].includes(task.stage)) {
    requireThat(!['code_only', 'maintenance_only', 'routine'].includes(delivery), 'Construction needs scoped experience work');
    if (task.stage === 'construct-experience') {
      requireThat(task.mode === 'runtime' ? !delivery || delivery === 'runtime_first'
        : delivery !== 'runtime_first' || task.mode === 'runtime_then_design',
      'Construction mode conflicts with the approved scope');
      if (scope?.requirements?.essentialBoundary === true) requireThat(bound(task, 'interface-boundary'),
        'Bind the exact essential interface and permitted fixture boundary');
    } else {
      requireThat(delivery !== 'runtime_first' || task.mode === 'runtime', 'Runtime-first system work needs the approved behavior reference');
    }
  }
  if (['components', 'construct-experience'].includes(task.stage)) {
    const foundation = task.prerequisites.find(item => item.artifact.kind === 'foundation-set')?.artifact;
    const components = scoped('component-set');
    requireThat(!components?.inputs || components.inputs.some(input => input.kind === 'foundation-set'
      && digest(input) === digest(foundation)), 'Use compatible component and foundation revisions');
  }
  if (task.stage === 'review-experience' && task.mode === 'runtime' && bound(task, 'runtime-approval', 'approved')) {
    const approval = scoped('runtime-approval');
    const current = task.prerequisites.find(item => item.artifact.kind === 'runtime-evidence')?.artifact;
    requireThat(approval?.inputs?.some(input => input.kind === 'runtime-evidence' && (!current || digest(input) === digest(current)))
      && approval.inputs.some(input => input.kind === 'selected-ux'
        && digest(input) === digest(task.prerequisites.find(item => item.artifact.kind === 'selected-ux').artifact)),
    'Reuse requires an exact runtime revision and matching accepted UX');
  }
  if (['foundations', 'components'].includes(task.stage) && state) {
    const active = activeTasks(state).filter(prior => prior.id !== task.id && prior.stage === task.stage
      && prior.scope === task.scope && !['completed', 'cancelled', 'declined', 'blocked'].includes(prior.status));
    if (task.stage === 'foundations') requireThat(!active.length, 'Assign one writer for scoped foundation definitions');
    if (task.stage === 'components' && active.length) {
      const writes = scoped('lane-ownership')?.writeTargets;
      const foundation = task.prerequisites.find(item => item.artifact.kind === 'foundation-set')?.artifact;
      requireThat(bound(task, 'lane-ownership', 'approved') && Array.isArray(writes) && writes.length
        && writes.every(value => typeof value === 'string' && value.length > 0), 'Parallel component work needs approved disjoint write targets');
      requireThat(active.every(prior => {
        const priorWrites = experienceArtifact(prior, 'lane-ownership', readText)?.writeTargets;
        const priorFoundation = prior.prerequisites.find(item => item.artifact.kind === 'foundation-set')?.artifact;
        return bound(prior, 'lane-ownership', 'approved') && Array.isArray(priorWrites)
          && digest(priorFoundation) === digest(foundation)
          && writes.every(value => priorWrites.every(other => ![value === other, value.startsWith(other + '/'),
            other.startsWith(value + '/')].some(Boolean)));
      }), 'Parallel component work needs compatible foundations and disjoint approved write scopes');
    }
  }
  if (task.stage === 'visual-exploration') {
    const question = scoped('visual-question');
    const origin = task.prerequisites.find(item => item.artifact.kind === 'visual-question')?.producer;
    const sections = question?.sections;
    requireThat(origin && taskAt(state, origin)?.stage === sections?.origin && taskAt(state, origin).acceptance && sections && media.has(sections.medium),
      'Bind the approved originating gate, visual question, and its exact comparison medium');
    const origins = { early: ['visual-direction'], calibration: ['foundations', 'components'], experience: ['review-experience'] };
    requireThat(origins[task.mode]?.includes(sections.origin), 'Exploration mode conflicts with the originating gate');
  }
}

function runtimeReference(task, readText) {
  return experienceArtifact(task, 'runtime-evidence', readText) ?? experienceArtifact(task, 'runtime-approval', readText);
}

export function experiencePrerequisiteResult(task, route, proposal, facts, readText) {
  const scoped = kind => experienceArtifact(task, kind, readText);
  const present = kind => bound(task, kind);
  const scope = scoped('work-scope');
  if (proposal.combined_review) {
    requireThat(task.stage === 'review-experience' && route.code === 'design_selected', 'Only the applicable exact ordered design review can combine dispositions');
    const proof = scoped('ordered-review-evidence');
    const exact = kind => {
      const item = task.prerequisites.find(item => item.artifact.kind === kind)?.artifact;
      return item && digest(item);
    };
    requireThat(proof?.candidate === exact('experience-candidate') && proof?.workScope === exact('work-scope')
      && proof?.selectedUx === exact('selected-ux') && proof.intendedUse
      && (!proposal.combined_review.includes('handoff') || present('approved-design') && proof.normalized === exact('approved-design')
        && proof.equivalent === true && proof.requiredStates === true)
      && (!proposal.combined_review.includes('evidence') || present('validation-record') && proof.validation === exact('validation-record')
        && proof.evidenceSufficient === true && proof.conditionsCurrent === true && typeof proof.residualRisk === 'string'),
    'Ordered review requires exact prior normalization or validation evidence that already satisfies each requested gate');
  }
  if (task.stage === 'work-scope' && route.on === 'accept' && ['greenfield', 'ordered'].includes(task.mode)) {
    const plan = scoped('engineering-plan');
    const ux = task.prerequisites.find(item => item.artifact.kind === 'ux-spec')?.artifact;
    requireThat(ux && plan?.ux === digest(ux), 'The plan must bind the current approved UX basis');
    requireThat(plan.requiredDecisions === 'accepted' || plan.requiredDecisions === 'open' && bound(task, 'technical-decision', 'approved')
      && scoped('technical-decision')?.plan === digest(task.prerequisites.find(item => item.artifact.kind === 'engineering-plan').artifact),
    'Close the required technical decisions against this exact engineering plan before accepting scope');
  }
  if (task.stage === 'visual-exploration') {
    const origin = scoped('visual-question')?.sections.origin;
    const expected = {
      early_disposition: ['early'], revise_foundations: ['calibration'], component_treatment: ['calibration'],
      retain_foundations: ['calibration'], retain_components: ['calibration'], design_selected: ['experience'],
      inconclusive_candidate_remains: ['experience'],
    }[route.code];
    requireThat(!expected || expected.includes(task.mode), 'Outcome belongs to another visual exploration mode');
    requireThat(route.code !== 'retain_foundations' || origin === 'foundations', 'Return retained coverage to its originating gate');
    requireThat(route.code !== 'retain_components' || origin === 'components', 'Return retained coverage to its originating gate');
    requireThat(!['component_treatment', 'retain_components'].includes(route.code) || present('foundation-set'),
      'The component treatment needs current foundation coverage');
    if (expected && route.code !== 'design_selected') {
      const dispositions = {
        early_disposition: ['selected', 'retained', 'inconclusive'], revise_foundations: ['revise'],
        component_treatment: ['selected'], retain_foundations: ['retained', 'inconclusive'],
        retain_components: ['retained', 'inconclusive'], inconclusive_candidate_remains: ['inconclusive'],
      };
      requireThat(dispositions[route.code].includes(proposal.sections?.disposition), 'Record the applicable owner disposition');
    }
  }
  if (task.stage === 'foundations' && ['components_pending', 'assembly_ready'].includes(route.code)) {
    requireThat(present('component-set') === (route.code === 'assembly_ready'), 'Use the route matching checked component coverage');
  }
  if (task.stage === 'construct-experience') {
    requireThat(!['foundations_fail', 'components_fail'].includes(route.code) || task.mode !== 'runtime',
      'System coverage failures belong to assembly');
    if (route.code === 'exact_candidate' && task.mode === 'runtime') {
      requireThat(scope?.sections?.execution_route === 'runtime_first' || scope?.comparison?.delivery === 'runtime_first',
        'Runtime prototype needs an exact approved runtime-first scope');
      requireThat(!scope.requirements?.essentialBoundary || facts.essentialBoundary === true,
        'Resolve the essential runtime boundary');
    }
  }
  if (task.stage === 'review-experience') {
    const runtimeRoutes = ['foundations_needed', 'components_needed', 'assembly_pending', 'runtime_validation_ready',
      'runtime_production_ready', 'runtime_reference_insufficient'];
    if (runtimeRoutes.includes(route.code)) requireThat(task.mode === 'runtime', 'Use the runtime review mode');
    if (['design_selected', 'exploration_approved', 'foundations_defect', 'components_defect'].includes(route.code)) requireThat(task.mode === 'design', 'Use the assembled design review mode');
    if (['foundations_needed', 'components_needed', 'assembly_pending'].includes(route.code)) {
      requireThat(scope?.requirements?.separateDesign === true, 'The approved scope must still require a separate design deliverable');
      requireThat(present('foundation-set') === (route.code !== 'foundations_needed')
        && present('component-set') === (route.code === 'assembly_pending'), 'Route by current checked coverage');
    }
    if (['runtime_validation_ready', 'runtime_production_ready'].includes(route.code)) {
      const runtime = runtimeReference(task, readText);
      requireThat(scope?.requirements?.runtimeOnly === true && runtime?.observation?.fullScope === true
        && (present('runtime-evidence') || runtime.inputs?.some(input => input.kind === 'work-scope'
          && digest(input) === digest(task.prerequisites.find(item => item.artifact.kind === 'work-scope').artifact)))
        && !scope.requirements.separateDesign && !scope.requirements.handoff && !scope.requirements.sharedSystem,
      'The exact runtime must reproducibly satisfy the approved full experience and all deliverable requirements');
      if (route.code === 'runtime_validation_ready') requireThat(scope.requirements.validation === true,
        'Scope must require pending validation');
      else requireThat((!scope.requirements.essentialBoundary || present('engineering-contract'))
        && (!scope.requirements.validation || bound(task, 'validation-record', 'approved')),
      'Production start requires current contracts and accepted checks when scoped');
    }
    if (route.code === 'stable_asset_defect') requireThat(bound(task, 'stable-assets')
      && (bound(task, 'repair-decision', 'approved') || bound(task, 'accepted-finding')), 'Bind the stable asset and its approved repair scope');
    if (route.code === 'components_defect') requireThat(present('foundation-set'), 'Current foundations must still fit');
  }
}
