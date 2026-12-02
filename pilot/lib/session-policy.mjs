import { experienceStages } from './semantic-experience.mjs';

// Session placement never grants launch authority.
const transitions = {
  'feature-intake/cause_unknown': { stage: 'maintenance' },
  'feature-intake/investigation_only': { stage: 'maintenance' },
  'feature-intake/routine_intent': { stage: 'work-scope' },
  'feature-intake/scope_inputs_ready': { stage: 'work-scope' },
  'maintenance/intent_unclear': { stage: 'reconcile-design-code' },
  'connect-components/intent_unclear': { stage: 'reconcile-design-code' },
  'reconcile-design-code/visual_candidate_ready': { stage: 'review-experience' },
  'feature-intake/visual_intent_open': { stage: 'visual-direction' },
  'maintenance/user_facing_triage': { stage: 'feature-intake' },
  'reconcile-design-code/mechanical_design_correction': { stage: 'prepare-design' },
  'reconcile-design-code/aligned_release_pending': { stage: 'verify-release' },
  'connect-components/release_mapping_ready': { stage: 'verify-release', accepted: true },
  'product-framing/brief_for_ux': { stage: 'ux-definition', accepted: true },
  'ux-definition/visual_principles': { stage: 'visual-direction', accepted: true },
  'compare-ux/matched_comparison': { stage: 'select-ux', accepted: false },
  'ux-definition/technical_plan': { stage: 'engineering-contracts', accepted: true },
  'ux-definition/feasibility_question': { stage: 'engineering-contracts', accepted: false },
  'visual-direction/plan_ready': { stage: 'work-scope', accepted: true },
  'visual-direction/plan_needed': { stage: 'engineering-contracts', accepted: true },
  'visual-direction/ordered_review': { stage: 'work-scope', accepted: true },
  'engineering-contracts/plan_and_visual_ready': { stage: 'work-scope', accepted: false },
  'engineering-contracts/visual_proposal_needed': { stage: 'visual-direction', accepted: false },
  'engineering-contracts/ordered_review': { stage: 'work-scope', accepted: false },
  'work-scope/contract_decision_missing': { stage: 'engineering-contracts', accepted: false },
  'work-scope/visual_principle_open': { stage: 'visual-direction', accepted: false },
  'construct-experience/exact_candidate': { stage: 'review-experience', accepted: false },
  'review-experience/design_selected': { stage: 'prepare-design', accepted: true },
  'review-experience/runtime_validation_ready': { stage: 'validate-experience', accepted: true },
  'prepare-design/stabilization_ready': { stage: 'stabilize-system', accepted: true },
  'prepare-design/integration_ready': { stage: 'integrate-experience', accepted: true },
  'validate-experience/integration_evidence': { stage: 'integrate-experience', accepted: true },
  'validate-experience/release_evidence': { stage: 'verify-release', accepted: true },
  'prepare-design/validation_ready': { stage: 'validate-experience', accepted: true },
  'validate-experience/stabilization_evidence': { stage: 'stabilize-system', accepted: true },
  'validate-experience/provisional_join_authorized': { stage: 'integrate-experience', accepted: false },
  'stabilize-system/production_ready': { stage: 'integrate-experience', accepted: true },
  'integrate-experience/provisional_join': { stage: 'validate-experience', accepted: false },
  'integrate-experience/product_evidence_pending': { stage: 'validate-experience', accepted: false },
  'integrate-experience/real_candidate_ready': { stage: 'verify-release', accepted: false },
  'integrate-experience/routine_release_ready': { stage: 'verify-release', accepted: false },
  'validate-experience/revised_evidence_plan': { stage: 'validate-experience', accepted: true },
  'select-ux/visual_assumptions_changed': { stage: 'visual-direction', accepted: true },
};

const labels = {
  'product-framing': 'Product Framing',
  'ux-definition': 'UX Definition',
  'compare-ux': 'Compare UX',
  'select-ux': 'Select UX',
  'visual-direction': 'Visual Direction',
  ...experienceStages,
};

export const semanticStage = stage => Object.hasOwn(labels, stage);
export const stageLabel = stage => labels[stage];
export const decisionStage = stage => ['select-ux', 'visual-direction'].includes(stage);

export function compatibleDestination(task) {
  if (!task?.semantic || task.status !== 'completed' || task.supersededBy) return;
  const policy = transitions[`${task.stage}/${task.next?.code}`];
  if (policy?.stage === task.next?.destination && (!policy.accepted || task.acceptance || task.inheritedApproval)) return policy.stage;
}

export function sessionPolicy(predecessor, successor) {
  const destination = compatibleDestination(predecessor);
  return destination && successor?.semantic && successor.stage === destination
    && successor.predecessor === predecessor.id && successor.scope === predecessor.scope
    && successor.lane === predecessor.lane && successor.track === predecessor.track ? 'same_session' : 'fresh_session';
}

export function ownerStageRequest(wording) {
  const match = /^(i accept and )?start ([a-z -]+)[.!]?$/i.exec(wording);
  if (!match) return null;
  const label = match[2].toLowerCase();
  const stage = Object.keys(labels).find(key => key === label || labels[key].toLowerCase() === label);
  return stage ? { stage, accept: Boolean(match[1]) } : null;
}
