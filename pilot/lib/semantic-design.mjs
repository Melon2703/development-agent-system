import { receiptAt, taskAt } from './checkpoint-history.mjs';
import { visualMedium } from './semantic-experience.mjs';
import { comparisonCapture, comparisonScope, designInput } from './design-evidence.mjs';
import { digest, requireThat } from './validation.mjs';

export const designStage = stage => ['compare-ux', 'select-ux', 'visual-direction'].includes(stage);

const titles = {
  visual_impact: 'Visual assumptions', scope_impact: 'Work scope', contract_impact: 'Deferred contracts',
  remaining_questions: 'Remaining questions', expected_difference: 'Expected interaction difference',
};
const heading = key => titles[key] ?? key[0].toUpperCase() + key.slice(1);
const sections = (data, fields) => fields.map(key => `## ${heading(key)}\n\n${data[key].trim()}`);
const md = (title, blocks) => [`# ${title}`, ...blocks].join('\n\n');

function matchingComparison(task, state, readText) {
  const input = designInput(task, 'ux-comparison', 'ready');
  const producer = taskAt(state, input.producer);
  const scope = comparisonScope(task, readText);
  const comparison = JSON.parse(readText(input.artifact.path));
  requireThat(producer?.semantic && producer.stage === 'compare-ux'
    && producer.next?.code === 'matched_comparison'
    && comparison.version === 1 && digest(comparison.scope) === digest(scope),
  'The ready comparison must have a current verified producer on the exact approved UX and scope');
  return { ...comparison, artifact: input.artifact };
}

export function semanticDesignBasis(task, state, readText) {
  if (task.stage === 'compare-ux') return comparisonScope(task, readText);
  if (task.stage === 'select-ux') return matchingComparison(task, state, readText);
  designInput(task, 'product-brief', 'approved');
  designInput(task, 'ux-spec', 'approved');
  const selected = task.prerequisites.find(item => item.artifact.kind === 'selected-ux');
  requireThat(!selected || selected.readiness === 'approved'
    && selected.artifact.basis === digest(designInput(task, 'ux-spec', 'approved').artifact),
  'Visual Direction requires a selection bound to the current approved UX');
}

export function semanticDesignOutcome({ task, state, contract, proposal, binding, semantic, decisionRefs }) {
  const { outcome } = proposal;
  const input = semanticDesignBasis(task, state, semantic.readText);
  const fields = (title, names) => md(title, sections(proposal, names));
  let route = proposal.route;
  let display, output, review;
  let evidence = [];
  if (outcome === 'comparison_ready') {
    requireThat(task.stage === 'compare-ux' && digest(proposal.hypotheses) === digest(input.hypotheses),
      'Report the exact unresolved hypotheses in the current comparison scope');
    route = 'matched_comparison';
    const result = comparisonCapture({ capture: semantic.capture(task, binding), scope: input, task, binding, controls: proposal.controls,
      retain: semantic.retain, readBlob: semantic.captureBlob });
    const alternatives = result.alternatives.map(alt => {
      const observation = proposal.alternatives.find(item => item.label === alt.label)?.observation;
      requireThat(observation, 'Describe the observation for each actual captured alternative');
      return { ...alt, observation };
    });
    requireThat(alternatives.length === proposal.alternatives.length, 'Comparison observations must match the observed alternatives');
    const candidate = {
      version: 1, scope: input, alternatives, capture: result.envelope,
      objective: task.objective, variable: proposal.variable, expectedDifference: proposal.expected_difference,
      conditions: proposal.conditions, controls: proposal.controls, limitations: proposal.limitations,
    };
    output = semantic.retain(JSON.stringify(candidate, null, 2), 'ux-comparison');
    evidence = [result.envelope, ...alternatives.map(item => item.snapshot)];
    review = result.review;
    display = md('UX comparison', [
      ...sections(proposal, ['variable', 'expected_difference', 'conditions', 'limitations']),
      `## Criteria\n\n${input.criteria.map(item => `- ${item}`).join('\n')}`,
      `## Matched controls\n\n${Object.entries(proposal.controls).map(([key, item]) => `- ${heading(key)}: ${item}`).join('\n')}`,
      ...alternatives.map(item => `## ${item.label}\n\n${item.reference}\n\n${item.hypothesis}\n\n${item.observation}`),
      ...(review ? [`## Owner review\n\n${review.brief}\n\n${review.gaps.join('\n')}\n\nRevision: ${review.binding.revision}\n\nSay “Check the comparison” to request current scoped Figma readback.`] : []),
    ]);
  } else if (outcome === 'selection_ready') {
    requireThat(task.stage === 'select-ux' && input.alternatives.some(item => item.label === proposal.choice),
      'Selection must name an exact current alternative');
    const unchanged = ['design_first', 'runtime_build_needed', 'runtime_reusable'];
    if (unchanged.includes(route)) requireThat(proposal.visual_fit && proposal.scope_fit
      && !proposal.deferred_input_supplied
      && input.scope.delivery === (route === 'design_first' ? 'design_first' : 'runtime_first')
      && proposal.runtime_needed === (route === 'runtime_build_needed'),
    'Selection route conflicts with approved delivery order, applicability, or runtime need');
    if (route === 'visual_assumptions_changed') requireThat(!proposal.visual_fit, 'Identify the changed visual assumptions');
    if (route === 'scope_changed') requireThat(!proposal.scope_fit && proposal.visual_fit, 'Identify the approved scope change and resolve visual impacts first');
    if (route === 'deferred_contract_ready') requireThat(proposal.deferred_input_supplied && proposal.scope_fit
      && proposal.visual_fit, 'Bind the missing contract input after resolving other impacts');
    if (task.responses.some(item => item.disposition === 'deferred')) {
      const reply = task.responses.findLast(item => item.choice || item.disposition === 'deferred');
      requireThat(reply.choice === proposal.choice, 'The owner deferred selection; obtain a new exact owner decision');
    }
    if (route === 'runtime_reusable') {
      const candidates = task.prerequisites.filter(({ artifact, readiness }) =>
        artifact.kind === 'runtime-evidence' && readiness === 'ready'
        || artifact.kind === 'runtime-approval' && readiness === 'approved');
      requireThat(candidates.length === 1 && (candidates[0].producer || candidates[0].evidence),
        'Runtime reuse needs one current verified runtime evidence or approval');
      const [runtime] = candidates;
      const coverage = JSON.parse(semantic.readText(runtime.artifact.path));
      requireThat(coverage.comparison === digest(input.artifact) && coverage.scope === digest(input.scope.scope)
        && coverage.alternative === proposal.choice, 'Runtime coverage must match this comparison, scope and choice');
      evidence.push(semantic.retain(JSON.stringify(runtime), 'evidence'));
    }
    if (route === 'deferred_contract_ready') {
      const deferred = designInput(task, 'engineering-contract');
      const contractInput = JSON.parse(semantic.readText(deferred.artifact.path));
      requireThat((deferred.producer || deferred.evidence) && ['ready', 'approved'].includes(deferred.readiness)
        && contractInput.scope === task.scope && contractInput.missingAlternative === proposal.choice,
      'Bind the current deferred contract and identify the exact missing input supplied by the choice');
      evidence.push(semantic.retain(JSON.stringify(deferred), 'evidence'));
    }
    display = md('Selected UX', [
      ...sections(proposal, ['choice', 'behavior', 'evaluation', 'rationale', 'caveats', 'visual_impact', 'scope_impact', 'contract_impact']),
      `## Exact comparison\n\n${input.artifact.sha256}`,
      `## Exploratory alternatives\n\n${input.alternatives.filter(item => item.label !== proposal.choice)
        .map(item => `- ${item.label}: ${item.reference}`).join('\n')}`,
    ]);
    output = { ...semantic.retain(display, 'selected-ux'), basis: digest(input.scope.basis) };
  } else if (outcome === 'visual_ready' || outcome === 'visual_question') {
    const exploration = outcome === 'visual_question';
    requireThat(task.stage === 'visual-direction', 'Use this outcome in Visual Direction');
    if (exploration) route = 'exploration_approved';
    requireThat(exploration || route === 'ordered_review' || (route === 'existing_feature') === (task.track === 'existing'),
      'Visual result must match the current product track');
    if (['plan_ready', 'ordered_review'].includes(route)) {
      const plan = designInput(task, 'engineering-plan');
      const planState = JSON.parse(semantic.readText(plan.artifact.path));
      requireThat(task.track === 'greenfield' && (plan.producer || plan.evidence) && planState.scope === task.scope
        && planState.ux === digest(designInput(task, 'ux-spec', 'approved').artifact),
      'Bind the current initial plan to the approved greenfield UX basis');
      requireThat(route === 'plan_ready' ? ['ready', 'approved'].includes(plan.readiness) && planState.requiredDecisions === 'accepted'
        : plan.readiness === 'ready' && planState.requiredDecisions === 'open',
      'Bind the applicable ready technical proposal and current required decisions');
      evidence.push(semantic.retain(JSON.stringify(plan), 'evidence'));
    }
    display = exploration ? fields('Visual exploration question', ['question', 'constraints', 'surfaces', 'medium', 'criteria', 'reason'])
      : md('Visual brief', [...sections(proposal, ['character', 'surfaces', 'constraints', 'recommendation', 'remaining_questions']),
        ...sections(proposal.principles, Object.keys(proposal.principles))]);
    output = exploration ? semantic.retain(JSON.stringify({
      version: 1, kind: 'visual-question', scope: task.scope,
      sections: { origin: task.stage, question: proposal.question, fixed_constraints: proposal.constraints,
        surface: proposal.surfaces, medium: visualMedium(proposal.medium), criteria: proposal.criteria, rationale: proposal.reason },
    }), 'visual-question') : semantic.retain(display, 'visual-brief');
  } else {
    requireThat(outcome === 'design_issue', 'Use the outcome for the confirmed stage');
    if (route === 'criteria_changed') {
      requireThat(task.stage === 'compare-ux'
        && (proposal.revised_medium && proposal.revised_medium !== input.medium
          || proposal.revised_criteria && digest(proposal.revised_criteria) !== digest(input.criteria)),
      'Identify the changed conditions for the current hypotheses; revised scope needs owner approval');
    }
    if (route === 'comparison_insufficient') requireThat(proposal.conditions_still_fit === true,
      'Use this route only if criteria and medium still fit');
    if (route === 'invariant_behavior_changed') {
      const decision = task.responses.findLast(item => item.choice && item.request
        && receiptAt(state, item.request)?.record?.body.methodStep === 'design_choice');
      requireThat(decision && input.alternatives.some(item => item.label === decision.choice),
        'An invariant change requires an exact observed owner choice among the compared alternatives');
      decisionRefs.push(decision.request);
    }
    evidence.push(semantic.retain(proposal.finding, 'evidence'));
  }

  const disposition = contract.routes.find(item => item.code === route);
  requireThat(disposition && (output ? disposition.outputs.includes(output.kind) : disposition.on === 'result'),
    'The proposed disposition is not available for the confirmed stage');
  const ready = disposition.on === 'ready' || disposition.on === 'accept';
  const facts = task.nativeFacts ?? task.execution.context.facts;
  const handoff = disposition.source.split('|')[1].trim();
  return {
    content: {
      outcome: ready ? 'ready' : 'route', routes: [route], outputs: output ? [output] : [],
      evidence: [...evidence, ...(review ? [review.snapshot] : [])],
      facts: { ...facts, ...(contract.facts.includes('figma') && { figma: Boolean(review) }) },
      ...(outcome === 'selection_ready' && { designImpacts: {
        visualFits: proposal.visual_fit, scopeFits: proposal.scope_fit,
      } }),
      ...(review && { review }), ...(ready ? {} : { reason: proposal.reason.trim() }),
      blockers: disposition.destination === 'blocked' ? [proposal.reason.trim()] : [], handoff,
    },
    review,
    display: display && (disposition.on === 'accept'
      ? `${display}\n\nProposed next step: ${handoff}\n\n${outcome === 'selection_ready'
        ? `Say “I select ${proposal.choice}” to approve this exact choice and its caveats.`
        : `Do you accept this exact ${output.kind === 'visual-question' ? 'exploration question' : 'result'}?`}`
      : display),
  };
}

export function designHandoff(task, result) {
  const { code, destination, handoff, on } = task.next;
  const products = result.outputs.map(artifact => ({
    artifact, producer: task.id, readiness: task.acceptance && on === 'accept' ? 'approved' : 'ready',
  }));
  const modes = { plan_ready: 'greenfield', existing_feature: 'intake', matched_comparison: 'selection', ordered_review: 'ordered',
    exploration_approved: 'early', runtime_build_needed: 'runtime',
    deferred_contract_ready: 'selected_contract', comparison_insufficient: 'comparison',
    visual_assumptions_changed: 'principles' };
  return {
    recommendation: destination, handoff, launch: 'separate_grant', execution: 'proposal-only',
    source: { task: task.id, result: task.result, ...(task.acceptance && { acceptance: task.acceptance.event }) },
    disposition: code, ...(modes[code] && { mode: modes[code] }),
    prerequisites: [...task.prerequisites, ...products],
    evidence: result.evidence,
    ...(code === 'runtime_reusable' && { requiredRecheck: 'Revalidate runtime coverage under the current Work Scope.' }),
  };
}
