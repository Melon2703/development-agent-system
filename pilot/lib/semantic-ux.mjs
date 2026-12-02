import { digest, requireThat } from './validation.mjs';

const headings = {
  flows: 'Flows', actions: 'Actions', states: 'States', permissions: 'Permissions',
  validation: 'Validation', recovery: 'Recovery', responsive: 'Responsive behavior',
  keyboard: 'Keyboard interaction', accessibility: 'Accessibility',
};

function section(title, text) {
  return `## ${title}\n\n${text.trim()}`;
}

export function uxOutcome(task, proposal, retain) {
  if (proposal.outcome === 'ux_issue') {
    const feasibility = proposal.issue === 'feasibility_question';
    requireThat(feasibility === Boolean(proposal.draft), 'Feasibility needs exactly one relevant draft or hypothesis');
    return {
      outcome: 'route', route: proposal.issue,
      outputs: feasibility ? [retain(`# Draft UX for feasibility assessment\n\n${proposal.draft.trim()}`, 'ux-spec')] : [],
      reason: proposal.reason.trim(),
      handoff: proposal.reason.trim(),
      evidence: [retain(proposal.reason.trim(), 'evidence')],
      guidance: feasibility
        ? 'Explain the feasibility question and show the exact draft. The assessment needs separate owner authorization. Treat the draft as unapproved.'
        : proposal.issue === 'value_challenged'
          ? 'Explain the evidence challenging product value or target. Reassessment needs a separate authorized Product Framing assignment.'
          : 'Explain the missing decision or why no direction is acceptable. The task is blocked; leave the decision with the owner.',
    };
  }

  requireThat(proposal.outcome === 'ux_ready', 'Use a UX Definition outcome');
  const existing = task.track === 'existing';
  requireThat(existing ? !proposal.next_need && proposal.existing_change : proposal.next_need && !proposal.existing_change,
    'Resolve the applicable immediate next need with the owner');
  requireThat(!proposal.selection || proposal.hypotheses.length === 0,
    'Keep settled facets in invariant behavior while material alternatives remain open');
  const invariant = Object.entries(headings).map(([key, title]) => section(title, proposal.invariant[key]));
  const domain = proposal.domain_model && [
    section('Domain glossary', proposal.domain_model.glossary),
    ...(proposal.domain_model.decisions ? [section('Domain decisions and rationale', proposal.domain_model.decisions)] : []),
  ].join('\n\n');
  const spec = ['# UX specification', '## Approved invariant behavior after acceptance', ...invariant,
    ...(domain ? [domain] : []),
    ...(existing ? [section('Existing-product change', proposal.existing_change)] : []),
    ...(proposal.hypotheses.length ? [section('Unresolved hypotheses', proposal.hypotheses.map(item => `- ${item.trim()}`).join('\n'))] : []),
  ].join('\n\n');
  const basis = retain(spec, 'ux-spec');
  const selected = proposal.selection && ['# Selected UX', section('Direction', proposal.selection.direction),
    section('Rationale', proposal.selection.rationale)].join('\n\n');
  const outputs = [basis, ...(selected ? [{ ...retain(selected, 'selected-ux'), basis: digest(basis) }] : [])];
  const route = existing ? 'existing_product' : proposal.next_need;
  const handoff = {
    existing_product: 'Carry the approved UX basis into a separately authorized Feature Intake assignment.',
    technical_plan: 'Plan against approved invariant behavior. Hold any contract dependent on an unselected hypothesis.',
    visual_principles: 'Use the approved invariant UX basis for Visual Direction. Keep unresolved hypotheses provisional.',
  }[route];
  return {
    outcome: 'ready', route, outputs, handoff, selection: selected ? 'settled' : 'unresolved',
    ...(domain && { domain }),
    ...(existing && { evidence: [retain(proposal.existing_change.trim(), 'evidence')] }),
    display: `${[spec, selected].filter(Boolean).join('\n\n---\n\n')}\n\nProposed next step: ${handoff}\n\nDo you accept this exact UX result?`,
  };
}

export function uxHandoff(task, result) {
  const route = task.next.code;
  const [spec] = result.outputs;
  const approved = (artifact, producer) => ({ artifact, readiness: 'approved', ...(producer && { producer }) });
  const basis = spec && { artifact: spec, readiness: task.acceptance ? 'approved' : 'draft', producer: task.id };
  const brief = { ...approved(task.input, task.predecessor), ...(task.inputEvidence && { evidence: task.inputEvidence }) };
  const cases = {
    visual_principles: { mode: 'principles', prerequisites: [brief, basis] },
    technical_plan: { mode: 'planning', prerequisites: [brief, basis], use: 'approved_invariants_only' },
    existing_product: { mode: 'intake', prerequisites: [{
      artifact: { ...result.evidence[0], kind: 'upstream-decision' }, readiness: 'ready',
    }, brief, basis] },
    value_challenged: { prerequisites: [brief], evidence: result.evidence, question: result.reason },
    feasibility_question: { mode: 'assessment', prerequisites: [{
      artifact: { ...result.evidence[0], kind: 'feasibility-question' }, readiness: 'ready',
    }, basis], question: result.reason, use: 'draft_assessment_only' },
  };
  return {
    recommendation: task.next.destination, handoff: task.next.handoff, launch: 'separate_grant', execution: 'proposal-only',
    source: { task: task.id, result: task.result, ...(task.acceptance && { acceptance: task.acceptance.event }) },
    ...cases[route],
  };
}
