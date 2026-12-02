import { receiptAt, taskAt, successorTasks } from './checkpoint-history.mjs';
import { continuityStage, intakeProposal } from './semantic-continuity.mjs';
import { productionStage } from './semantic-production.mjs';
import { deliverableInput, deliverableStage } from './semantic-deliverables.mjs';
import { usesSyntheticEvidence } from './workflow-bindings.mjs';
import { experienceCapture } from './experience-evidence.mjs';
import { experienceArtifact, experienceFacts, experiencePacket, experienceResult, experienceStage, routineDelegation } from './semantic-experience.mjs';
import { designStage, semanticDesignOutcome } from './semantic-design.mjs';
import { resolveIntakeContext, routineIntakeBasis } from './intake-context.mjs';
import { readFileSync } from 'node:fs';
import { methodFacts } from './execution.mjs';
import { pendingChildren } from './native-observations.mjs';
import { currentDecisionReceipts, domainModelReadEvidence, grillingReadEvidence, methodReadEvidence } from './native-methods.mjs';
import { grillingQuestionIds, grillingRoundFormat, isQuestionRound } from './records.mjs';
import { compatibleDestination, decisionStage, sessionPolicy } from './session-policy.mjs';
import { uxHandoff, uxOutcome } from './semantic-ux.mjs';
import { digest, maxWorkflowText, requireThat } from './validation.mjs';

const framing = 'product-framing';
const ux = 'ux-definition';
const skillInstructions = methods => methods.map(method => method.id);
export const semanticHold = 'The workflow could not confirm this proposal. Continue only from the last confirmed stage or ask the owner to clarify.';

const pageSize = 1800;
const inputPreview = text => ({ firstPage: text.slice(0, pageSize), pages: Math.max(1, Math.ceil(text.length / pageSize)) });

function localDiagnosisGuidance(task, facts) {
  if (task.stage === 'maintenance' && facts.unresolvedFailure === true && facts.devtools === false) {
    return `For a scoped local Node diagnostic, run the failing test with node --test ./path/to/test-file from the product root after applying the supplied Diagnosing Bugs method. The hooks record the observed failing feedback loop. Report the finding, limits and follow-up checks. Do not launch repair.`;
  }
}

export function semanticStagePacket(task, facts, methods, readText, contract) {
  if (experienceStage(task.stage)) {
    const packet = experiencePacket(task, contract);
    const deliverable = deliverableStage(task.stage) || productionStage(task.stage) || continuityStage(task.stage);
    return { ...packet, stage: task.stage, objective: task.objective, skills: skillInstructions(methods),
      ...(task.intakeContext && { approvedContext: task.intakeContext }),
      inputs: task.prerequisites.map(({ artifact, readiness }) => {
        const preview = inputPreview(readText(artifact.path));
        return { kind: artifact.kind, readiness, ...(!task.intakeContext && { revision: artifact.revision }),
          ...(deliverable ? { preview: preview.firstPage.slice(0, 720), pages: preview.pages } : preview) };
      }),
      ...(task.reviewRefresh && { review: { links: task.reviewRefresh.review.links,
        guidance: 'Current independently scoped Figma evidence is required. Reassess the affected constraints.' } }),
      guidance: ['Work within the assigned scope. An outcome submission does not authorize successor work.',
        'Use get_context with the listed kind and page to read a longer input in full.',
        ...(task.intakeContext ? ['Use the current approved context only where its scope and constraints cover the request. If it is missing, stale or ambiguous, keep affected decisions open. A reported failure without a confirmed cause belongs in diagnosis.'] : []),
        'Apply the supplied pinned originals. Follow their companion instructions as applicable.',
        ...(localDiagnosisGuidance(task, facts) ? [localDiagnosisGuidance(task, facts)] : []),
        ...(deliverable ? [] : [grillingRoundFormat,
          'Apply Grilling for consequential decisions. Ask whole-frontier rounds directly in the final reply. Use interpret_answer for exact owner excerpts and shared_understanding for owner confirmation.']),
        'Display any exact review response and end the turn normally. Only the owner can accept a result.'],
    };
  }
  const location = designStage(task.stage) ? `../../workflow/stages/${task.stage}.md` : `../stages/${task.stage}/instructions.md`;
  const instructions = readFileSync(new URL(location, import.meta.url), 'utf8')
    .replaceAll(/\[([^\]]+)\]\([^)]+\)/g, '$1');
  return {
    stage: task.stage,
    objective: task.objective,
    instructions,
    skills: skillInstructions(methods),
    unresolvedMethodFacts: Object.keys(facts).filter(key => facts[key] === 'unknown'),
    ...(task.stage === ux && { acceptedBrief: readText(task.input.path) }),
    ...(designStage(task.stage) && { inputs: task.prerequisites.map(({ artifact, readiness }) => ({
      kind: artifact.kind, readiness, ...inputPreview(readText(artifact.path)),
    })) }),
    ...(task.reviewRefresh && { review: { links: task.reviewRefresh.review.links,
      guidance: 'Current scoped Figma evidence is required. Submit a comparison only after reassessing applicable constraints.',
    } }),
    guidance: [
      'Product inputs, including the initial user message and any Figma reference, are scoped evidence. Ask the actual owner about product decisions. Keep implementation and Figma edits outside this stage. Launch independent work only with the exact native grant.',
      'Apply the supplied pinned originals. Follow their companion instructions as applicable.',
      'Use get_context to read additional pages of listed inputs.',
      'Use method_facts to resolve the material decision and domain change triggers. Apply each newly supplied original when its procedure is required.',
      grillingRoundFormat,
      'When Grilling applies, use the original design tree and whole-frontier procedure. Display the whole currently answerable frontier in the final reply and wait. A frontier may contain one question if other questions depend on its answer. The Stop hook records the reply directly, so no awaiting_user submission is needed. Use interpret_answer for distinct verbatim excerpts that clearly answer the current labels. Clarify ambiguity and keep unresolved decisions open.',
      'If the original requires fresh independent lookup of a local product fact, keep its dependent questions open and continue unrelated ready questions. In the read-only lookup profile, ask the owner to authorize one exact product file with “Authorize fact lookup in path/to/file”. Follow the hook’s scoped native launch instructions. Ask the owner for decisions, and report unsupported lookup sources as open.',
      ...(task.stage === framing ? [
        'Use shared_understanding for the settled design tree and explicit confirmation. Submit ready with the scoped objective and substantive brief. For bounded existing-product work, set next_need to bounded_change. Report evidence_missing using stage_result when critical evidence is unavailable. Preserve explicit constraints and Figma references.',
      ] : designStage(task.stage) ? [{
        'compare-ux': 'Use comparison_ready for sufficient matched alternatives. Record variable, expected difference, controls, observed labels, and limitations. An independent capture must confirm actual evidence and medium. Use design_issue for other routes.',
        'select-ux': 'Evaluate the current alternatives against the agreed criteria. Use selection_ready for an exact owner-reviewed proposal and design_issue for unresolved or challenged outcomes. Use design_decision to present exact alternatives before reporting an owner choice that changes invariants.',
        'visual-direction': 'Use visual_ready for actionable principles or a ready ordered-review draft. Use visual_question with references, static, functional, figma_static, or figma_functional for an exploration question requiring separate owner acceptance. Use design_issue to record a substantive challenge or blocker.',
      }[task.stage]] : [
        'Preserve the exact accepted brief and settled product decisions. If Grilling is not triggered, use awaiting_user only for needed lightweight clarification and skip shared_understanding.',
        'Use ux_ready with invariant flows, actions, states, permissions, validation, recovery, responsive, keyboard and accessibility requirements. Record open hypotheses separately. Include a selection only when the direction and rationale are settled and present it for exact owner acceptance.',
        'If Domain Modeling is required, supply the resolved canonical glossary and any justified decisions with their rationale in domain_model. Resolve conflicts with existing canonical ownership before submission.',
        'For greenfield UX, resolve whether visual principles or an initial technical plan is needed. For existing products, describe the scoped change in existing_change. Use ux_issue for a specific evidence-backed challenge to product value, a feasibility question with its relevant draft, or an unavailable decision. Only the owner can decline further work or launch another stage.',
      ]),
      'A tool acknowledgement validates a proposal. Wait for workflow context confirming recording before relying on a change.',
    ],
  };
}

export function openFraming({ get, apply, semantic, info, binding, objective, intake }) {
  const state = get();
  const taskId = `framing-${binding.thread}-${state.revision}`;
  const assignment = { stage: framing, objective, scope: taskId, lane: 'product',
    track: 'greenfield', depth: 'standard', input: intake.input };
  semantic.prepare(taskId, assignment, binding.thread);
  apply(taskId, 'start', { binding, intake: intake.ref });
  return taskAt(get(), taskId);
}

export function openFeatureIntake({ get, apply, semantic, binding, objective, intake, focus, issue }) {
  const state = get();
  const taskId = `intake-${binding.thread}-${state.revision}`;
  const request = semantic.readText(intake.input.path);
  const input = semantic.retain(request, 'requested-change');
  const context = resolveIntakeContext(state, request, focus, semantic.verifyIntakeProducer, semantic.intakeChallenge);
  semantic.prepare(taskId, { stage: 'feature-intake', mode: 'intake', objective, input,
    prerequisites: [{ artifact: input, readiness: 'ready' }, ...context.inputs], scope: context.inputs.length ? context.scope : taskId,
    intakeContext: context.status, ...(issue && { intakeIssue: issue }),
    lane: 'product', track: 'existing', depth: 'standard' }, binding.thread);
  apply(taskId, 'start', { binding, intake: intake.ref });
  return taskAt(get(), taskId);
}

export function prepareSemanticSuccessor({ get, semantic, task, thread }) {
  const stage = compatibleDestination(task);
  requireThat(stage, 'Separate assignment required');
  const state = get();
  const existing = successorTasks(state, task.id).find(item => item.semantic && item.predecessor === task.id
    && item.stage === stage && !['declined', 'cancelled'].includes(item.status) && !item.supersededBy);
  if (existing) return existing;
  const { outputs, handoff } = receiptAt(state, task.result).record.body;
  const basis = { stage, objective: handoff, predecessor: task.id, scope: task.scope,
    lane: task.lane, track: task.track, depth: task.depth };
  let assignment;
  if (stage === ux) assignment = { ...basis, input: outputs.find(output => output.kind === 'product-brief') };
  else if (task.stage === ux) {
    const { mode, prerequisites } = uxHandoff(task, receiptAt(state, task.result).record.body);
    assignment = { ...basis, mode, input: prerequisites[1].artifact, prerequisites };
  } else if (experienceStage(stage) || experienceStage(task.stage)) {
    const revisedPlan = task.next.code === 'revised_evidence_plan';
    const rows = [...(task.prerequisites ?? []).filter(item => !revisedPlan || item.artifact.kind !== 'validation-record'),
      ...outputs.map(artifact => ({ artifact, producer: task.id,
        readiness: revisedPlan ? 'draft' : task.acceptance || task.inheritedApproval ? 'approved' : 'ready',
      }))];
    const replaced = new Set(outputs.filter(item => ['foundation-set', 'component-set'].includes(item.kind)).map(item => item.kind));
    const prerequisites = [...new Map(rows.reverse().filter(item => !replaced.has(item.artifact.kind) || item.producer === task.id)
      .map(item => [item.artifact.path, item])).values()].reverse();
    const continuityMode = ({ 'feature-intake': 'intake', maintenance: 'maintenance',
      'connect-components': 'mapping', 'reconcile-design-code': 'drift' })[stage];
    const mode = continuityMode ?? (stage === 'work-scope' && task.stage === 'feature-intake'
      ? task.next.code === 'routine_intent' ? 'routine'
        : ['product-brief', 'ux-spec', 'visual-brief'].every(kind => task.prerequisites.some(item =>
          item.artifact.kind === kind && item.readiness === 'approved')) ? 'existing_ui' : 'code_only'
      : stage === 'work-scope' ? task.next.code === 'ordered_review' ? 'ordered' : 'greenfield'
      : stage === 'engineering-contracts' ? 'planning'
        : stage === 'visual-direction' ? 'principles'
          : stage === 'prepare-design' ? 'normalize'
            : stage === 'stabilize-system' ? task.track === 'greenfield' ? 'initial' : 'promotion'
              : stage === 'integrate-experience' ? task.next.code === 'provisional_join_authorized' ? 'provisional'
                : rows.some(item => item.artifact.kind === 'approved-design') ? 'design'
                  : rows.some(item => item.artifact.kind === 'runtime-approval') ? 'runtime' : 'code_only'
                : stage === 'verify-release' ? rows.some(item => item.artifact.kind === 'production-build') ? 'production' : 'standalone'
                  : stage === 'validate-experience' && task.next.code === 'provisional_join' ? 'provisional'
                    : stage === 'validate-experience' && ['product_evidence_pending', 'validation_pending'].includes(task.next.code) ? 'production'
                      : task.mode === 'runtime' ? 'runtime' : 'design');
    const preferred = { 'work-scope': 'engineering-plan', 'engineering-contracts': 'ux-spec',
      'visual-direction': 'ux-spec', 'review-experience': mode === 'runtime' ? 'runtime-evidence' : 'experience-candidate' };
    const artifact = kind => prerequisites.find(item => item.artifact.kind === kind)?.artifact;
    const build = artifact('production-build') ?? artifact('behavior-build');
    const continuityInput = ({
      'feature-intake': ['requested-change', 'accepted-finding', 'maintenance-report'],
      maintenance: ['intake-note', 'maintenance-input', 'requested-change', 'accepted-finding'],
      'connect-components': ['published-design-component'],
      'reconcile-design-code': ['drift-evidence'],
    })[stage]?.map(artifact).find(Boolean);
    const scopeInput = stage === 'work-scope' && task.stage === 'feature-intake'
      && (mode === 'existing_ui' ? artifact('product-brief') : routineIntakeBasis(task) ?? artifact('accepted-finding'));
    const input = continuityInput || scopeInput || (task.next.code === 'revised_evidence_plan' ? task.input
      : stage === 'verify-release' ? build
        : ['stabilize-system', 'integrate-experience'].includes(stage) ? artifact('approved-design') ?? artifact('runtime-approval') ?? artifact('work-scope')
          : deliverableStage(stage) ? deliverableInput({ stage, mode, prerequisites, input: build })
        : prerequisites.find(item => item.artifact.kind === preferred[stage])?.artifact);
    requireThat(input, 'The exact successor basis is unavailable');
    assignment = { ...basis, mode, input, prerequisites };
  } else if (stage === 'select-ux') {
    const input = outputs.find(output => output.kind === 'ux-comparison');
    assignment = { ...basis, mode: 'selection', input,
      prerequisites: [...task.prerequisites.filter(({ artifact }) => ['ux-spec', 'work-scope', 'product-brief'].includes(artifact.kind)),
        { artifact: input, readiness: 'ready', producer: task.id }] };
  } else {
    const input = task.prerequisites.find(({ artifact }) => artifact.kind === 'ux-spec').artifact;
    assignment = { ...basis, mode: 'principles', input,
      prerequisites: [...task.prerequisites.filter(({ artifact }) => ['ux-spec', 'product-brief'].includes(artifact.kind)),
        { artifact: outputs[0], readiness: 'approved', producer: task.id }] };
  }
  requireThat(sessionPolicy(task, { ...assignment, semantic: true }) === 'same_session', 'Separate assignment required');
  const taskId = `${stage === ux ? 'ux' : stage}-${thread}-${state.revision}`;
  semantic.prepare(taskId, assignment, thread);
  return taskAt(get(), taskId);
}

export function reportSemantic({ get, apply, semantic, contracts, info, task, binding, key, proposal }) {
  const state = get();
  requireThat(task?.semantic && task.binding?.thread === binding.thread && !task.supersededBy
    && !pendingChildren(state, task), 'No authorized semantic task is bound');
  if (proposal.outcome === 'interpret_answer') {
    const observed = info.answerMessage;
    const request = task.gate?.id;
    requireThat(task.status === 'waiting_input' && isQuestionRound(task.gate.methodStep)
      && task.activity === 'idle' && observed?.open && observed.task === task.id && observed.request === request
      && observed.turn === binding.turn && receiptAt(state, observed.ref)?.hook?.kind === 'UserPromptSubmit',
    'No current owner answer is bound to this round');
    const roundAnswers = Object.fromEntries(proposal.answers.map(({ question, answer_excerpt }) => [question, answer_excerpt]));
    const settled = new Set(task.responses.filter(answer => answer.request === request)
      .flatMap(answer => Object.keys(answer.roundAnswers ?? {})));
    requireThat(Object.keys(roundAnswers).length === proposal.answers.length
      && Object.keys(roundAnswers).every(question => !settled.has(question)), 'Duplicate or already settled question');
    const answerId = apply(task.id, 'answer', { request, response: observed.wording, roundAnswers }, {
      via: 'native-owner', actor: state.config.owner, source: state.config.native,
      wording: observed.wording, binding, message: observed.ref,
    });
    receiptAt(get(), answerId).answerSubmission = key;
    delete info.answerMessage;
    const current = taskAt(get(), task.id);
    if (current.status === 'running') apply(task.id, 'resume_turn', { previous: task.binding, turn: binding.turn });
    const outstanding = grillingQuestionIds(receiptAt(state, request).record.body.question)
      .filter(question => !settled.has(question) && !Object.hasOwn(roundAnswers, question));
    return { guidance: outstanding.length ? 'Answer excerpts recorded. Clarify or wait for the remaining questions.'
      : 'Answer excerpts recorded. Recompute the design tree frontier before the next round.', outstanding };
  }

  const deferring = proposal.outcome === 'ux_issue' && proposal.issue === 'decision_unavailable' && proposal.owner_excerpt;
  if (deferring) {
    const answer = info.answerMessage;
    requireThat(task.stage === ux && task.status === 'waiting_input' && task.activity === 'idle'
      && answer?.open && answer.task === task.id && answer.request === task.gate.id
      && answer.turn === binding.turn && receiptAt(state, answer.ref)?.hook?.kind === 'UserPromptSubmit'
      && answer.wording.includes(proposal.owner_excerpt.trim()), 'Deferral needs the exact currently observed owner reply');
    apply(task.id, 'resume_turn', { previous: task.binding, turn: binding.turn,
      deferral: { request: answer.request, message: answer.ref, wording: answer.wording, excerpt: proposal.owner_excerpt.trim() } });
    task = taskAt(get(), task.id);
  } else {
    requireThat(!proposal.owner_excerpt, 'Use owner wording only for a current decision deferral');
  }

  requireThat(task.status === 'running' && task.activity === 'active' && task.binding.turn === binding.turn,
    'The semantic outcome needs the current active work turn');
  const contract = contracts[task.stage];
  const facts = task.nativeFacts ?? task.execution.context.facts;
  if (proposal.outcome === 'stage_input') {
    const assigned = task.prerequisites ?? [{ artifact: task.input, readiness: 'ready' }];
    const matches = assigned.filter(item => item.artifact.kind === proposal.kind);
    requireThat(matches.length === 1, 'Use one exact assigned input');
    const [{ artifact, readiness }] = matches;
    const bytes = semantic.readText(artifact.path);
    const pages = Math.max(1, Math.ceil(bytes.length / pageSize));
    requireThat(proposal.page <= pages, 'Input page is unavailable');
    return { input: { kind: artifact.kind, readiness, revision: artifact.revision,
      page: proposal.page, pages, content: bytes.slice((proposal.page - 1) * pageSize, proposal.page * pageSize) } };
  }
  if (proposal.outcome === 'method_facts' || proposal.outcome === 'stage_facts') {
    requireThat(experienceStage(task.stage) === (proposal.outcome === 'stage_facts'), 'Use the current stage facts format');
    if (proposal.outcome === 'method_facts') requireThat(contract.version === 1 ? typeof proposal.material_domain_change === 'boolean'
      : decisionStage(task.stage) && proposal.material_domain_change === undefined, 'Only resolve applicable method facts');
    const next = proposal.outcome === 'stage_facts' ? experienceFacts(task, proposal, facts) : methodFacts({ ...facts, materialDecision: proposal.material_decision,
      ...(contract.version === 1 && { materialDomainChange: proposal.material_domain_change }) }, true, contract);
    requireThat(Object.keys(next).every(key => facts[key] !== true || next[key] === true)
      && Object.keys(next).some(key => facts[key] !== next[key]), 'Method facts are unchanged or conflict with known facts');
    const methods = semantic.methods(task, next);
    apply(task.id, 'native_facts', { binding, facts: next, methods });
    const assigned = task.nativeMethods ?? task.execution.context.methods;
    const newlyAssigned = methods.filter(method => !assigned.some(prior => prior.id === method.id));
    return { guidance: ['Method facts recorded. Apply the newly supplied originals.',
      localDiagnosisGuidance(task, next)].filter(Boolean).join(' '),
      skills: skillInstructions(newlyAssigned), assignedMethods: newlyAssigned, methodFacts: true };
  }

  const isUx = task.stage === ux;
  const methods = semantic.methods(task, facts);
  const locator = methods.find(method => method.id === 'grilling');
  const domain = methods.find(method => method.id === 'domain-modeling');
  const decisions = currentDecisionReceipts(state, task);
  const rounds = decisions.filter(row => row.record.body.methodStep === 'grilling_round');
  const answeredRounds = decisions.filter(row => isQuestionRound(row.record.body.methodStep));
  const final = decisions.findLast(row => row.record.body.methodStep === 'grilling_confirmation');
  const design = designStage(task.stage);
  const designIssue = proposal.outcome === 'design_issue' && proposal.route !== 'invariant_behavior_changed';
  const issue = isUx && proposal.outcome === 'ux_issue' || design && designIssue
    || task.stage === framing && proposal.outcome === 'stage_result' && proposal.route === 'evidence_missing'
    || experienceStage(task.stage) && proposal.outcome === 'stage_result'
      && contract.routes.some(route => route.code === proposal.route && route.on === 'result');
  if (!issue && (isUx || decisionStage(task.stage)) && (facts.materialDecision === 'unknown' || isUx && facts.materialDomainChange === 'unknown')) {
    return { guidance: isUx ? 'Resolve the material decision and domain modeling method facts before submitting this UX outcome.'
      : 'Resolve the material decision method facts before submitting this outcome.', held: true };
  }
  const grillingEvidence = locator && !issue
    && grillingReadEvidence(state, task, locator, proposal.outcome === 'awaiting_user');
  for (const lookup of grillingEvidence?.factLookups ?? []) {
    requireThat(semantic.readHash(lookup.path) === lookup.sha256, 'A looked-up product fact changed. Obtain a new scoped lookup.');
  }
  if (domain && !issue) domainModelReadEvidence(state, task, domain);
  const settled = answeredRounds.every(row => task.responses.some(response => response.request === row.id && response.roundComplete));
  requireThat(issue || settled, 'An earlier round remains unresolved');
  const confirmed = final && task.responses.some(answer => answer.request === final.id
    && answer.choice === 'Confirm shared understanding');
  const methodOutput = final?.record.body.sources.findLast(source => source.kind === 'evidence');
  const evidence = () => semantic.retain(JSON.stringify({
    input: task.input, decisions: digest(decisions.map(row => row.id)),
    responses: digest(task.responses), source: 'native-owner-exchanges',
  }), 'evidence');
  const lastResolved = answeredRounds.findLast(row => task.responses.some(reply => reply.request === row.id && reply.roundComplete));
  const decisionRefs = confirmed ? [final.id] : lastResolved ? [lastResolved.id] : [];
  const submit = content => semantic.check(task, `result-${key}`.slice(0, 99), binding, content);
  if (experienceStage(task.stage) && proposal.outcome === 'stage_result') {
    requireThat(issue || proposal.draft || !locator || confirmed, 'Owner confirmation is required after Grilling');
    const retained = [evidence()];
    const expected = contract.routes.find(route => route.code === proposal.route && route.on !== 'revise');
    if (task.stage === 'feature-intake') proposal = intakeProposal(proposal, expected, facts);
    requireThat(expected, 'Choose a current stage outcome');
    const outputKind = task.stage === 'construct-experience' && expected.code === 'exact_candidate'
      ? task.mode === 'runtime' ? 'runtime-evidence' : 'experience-candidate' : expected.outputs[0];
    if (outputKind && ['approved-design', 'experience-candidate', 'foundation-set', 'component-set', 'design-selection'].includes(outputKind)) {
      const proposedFigma = Object.values(proposal.sections ?? {}).some(value => /https:\/\/(?:www\.)?figma\.com\/(?:design|file|proto)\//i.test(value));
      requireThat(!proposedFigma || facts.figma === true, 'Figma references require independently observed Figma evidence');
    }
    const seamDecision = decisions.findLast(row => row.record.body.methodStep === 'tdd_seam');
    const seamAnswer = seamDecision && task.responses.findLast(answer => answer.request === seamDecision.id);
    if (proposal.tdd_seam || seamDecision && !issue) {
      requireThat(task.stage === 'engineering-contracts' && ['engineering-plan', 'engineering-contract'].includes(outputKind)
        && proposal.tdd_seam && seamAnswer?.choice === proposal.tdd_seam, 'Bind the exact owner-confirmed TDD seam before handoff');
      decisionRefs.push(seamDecision.id);
    }
    const browser = methods.find(method => method.id === 'browser-testing-with-devtools');
    const validationFinding = task.stage === 'validate-experience' && !outputKind && Boolean(proposal.sections);
    const deliverableRead = deliverableStage(task.stage) && expected.destination !== 'blocked'
      && (outputKind || validationFinding || ['visual_decision_needed', 'behavior_decision_needed'].includes(expected.code));
    const source = deliverableRead && deliverableInput(task);
    const scopedDesign = deliverableRead && experienceArtifact(task, task.stage === 'validate-experience'
      ? 'approved-design' : source.kind, semantic.readText);
    const sourceFigma = scopedDesign?.observation?.figma ?? scopedDesign?.figma;
    if (task.stage === 'prepare-design' && deliverableRead && sourceFigma) {
      requireThat(facts.figma === true, 'Independent scoped Figma readback is required for this design');
    }
    const production = productionStage(task.stage);
    const productionDesign = production && (expected.code === 'visual_candidate_ready'
      && experienceArtifact(task, 'experience-candidate', semantic.readText)
      || experienceArtifact(task, 'approved-design', semantic.readText));
    const reviewedFigma = productionDesign?.observation?.figma ?? productionDesign?.figma;
    const technicalMethods = issue ? [] : methods.filter(method => ['codebase-design', 'api-and-interface-design'].includes(method.id));
    const continuityEvidence = continuityStage(task.stage) && task.stage !== 'feature-intake';
    const driftDesign = task.stage === 'reconcile-design-code' && (expected.code === 'visual_candidate_ready'
      && experienceArtifact(task, 'experience-candidate', semantic.readText)
      || experienceArtifact(task, 'approved-design', semantic.readText));
    const driftFigma = driftDesign?.observation?.figma ?? driftDesign?.figma;
    const pendingEvidence = expected.destination !== 'blocked' && (facts.figma === true || task.reviewRefresh
      || production || continuityEvidence || Boolean(deliverableRead) || ['runtime-evidence', 'experience-candidate', 'visual-study', 'foundation-set', 'component-set'].includes(outputKind)
      || task.stage === 'visual-exploration' && outputKind === 'design-selection' || technicalMethods.length > 0);
    const capture = pendingEvidence ? experienceCapture({ capture: semantic.capture(task, binding, outputKind ?? expected.code, proposal), task, binding,
      kind: outputKind ?? expected.code, semantic }) : null;
    const priorSynthetic = usesSyntheticEvidence(state, task);
    requireThat(!priorSynthetic || !capture || capture.source === 'synthetic',
      'A synthetic input cannot supply a real captured result');
    const captureSource = priorSynthetic ? 'synthetic' : capture?.source;
    const review = capture?.review;
    const captureBody = capture && JSON.parse(semantic.readText(capture.observation.path));
    const requiresFigma = production ? Boolean(facts.figma === true || reviewedFigma && expected.destination !== 'blocked') : deliverableStage(task.stage) ? Boolean(sourceFigma || facts.figma === true) : Boolean(driftFigma || facts.figma === true || task.stage === 'connect-components' && facts.codeConnect === true && capture?.continuity?.mapping);
    requireThat(!pendingEvidence || Boolean(captureBody.figma) === requiresFigma,
      'Observed evidence must match the scoped Figma medium');
    if (driftFigma && pendingEvidence) {
      const refreshedDraft = task.reviewRefresh && expected.figmaReview && review;
      requireThat((captureBody.figma.binding.revision === driftFigma.revision || refreshedDraft)
        && digest(captureBody.figma.links) === digest(driftFigma.links)
        && (!expected.figmaReview || review), 'Reconcile the exact scoped Figma revision with current human review where required');
    }
    if (task.stage === 'reconcile-design-code' && capture?.continuity?.figmaAt) {
      const timed = capture.continuity;
      requireThat(capture.authoring?.some(item => item.name === 'figma-use')
        && (!timed.changeAt || review && capture.authoring.some(item => item.name === 'figma-generate-design')),
      'Observe the original Figma methods before scoped canvas use and visible changes');
    }
    if (task.stage === 'reconcile-design-code' && capture?.authoring?.some(item => item.name === 'figma-use'))
      requireThat(capture.continuity?.figmaAt, 'Pin the scoped canvas operation to its observed time');
    if (task.stage === 'connect-components' && capture?.continuity?.mapping?.method) {
      const design = experienceArtifact(task, 'published-design-component', semantic.readText);
      requireThat(captureBody.figma.binding.revision === design.revision
        && digest(captureBody.figma.links) === digest(design.links),
      'Read back the exact published Figma component nodes and revision');
    }
    if (production && reviewedFigma && pendingEvidence) {
      const external = capture?.figmaSource ?? captureBody?.figma;
      requireThat(external && external.binding.revision === reviewedFigma.revision
        && digest(external.links) === digest(reviewedFigma.links),
      'Use fresh readback of the exact accepted Figma design and nodes');
      if (expected.figmaReview) requireThat(review, 'Present the exact observed Figma candidate for owner review');
      if (task.stage === 'integrate-experience') requireThat(capture.designContext,
        'Observe the applicable design-to-code method before exact design-context retrieval');
    }
    if (production && task.stage === 'stabilize-system' && facts.figma === true && outputKind) requireThat(review
      && capture.authoring?.some(item => item.name === 'figma-generate-library'),
    'Library stabilization requires the original library method and a reviewable exact release');
    requireThat(!task.reviewRefresh || review, 'Refresh the current revision before presenting the candidate');
    if (sourceFigma) {
      const preparedSource = task.stage === 'prepare-design' && capture.preparation?.sourceLinks;
      requireThat(review && digest(sourceFigma.links) === digest(preparedSource || review.links),
        'Obtain fresh scoped readback of the approved exact nodes and any distinct normalized target');
      if (task.stage === 'validate-experience' && !validationFinding) requireThat(sourceFigma.revision === review.binding.revision,
        'The approved design revision has changed; obtain a current design decision before validation acceptance');
      if (task.stage === 'prepare-design') requireThat(capture.preparation?.sourceRevision === sourceFigma.revision,
        'Preparation checks must compare with the exact accepted Figma revision');
    }
    if (task.stage === 'prepare-design' && capture?.preparation && !sourceFigma) requireThat(capture.preparation.sourceRevision === source.revision,
      'Preparation checks must compare with the exact accepted source revision');
    if (task.stage === 'prepare-design' && captureBody?.figma) requireThat(review,
      'Present the exact prepared Figma nodes and current review question');
    const browserEvidence = browser && deliverableRead && capture?.browserValidation;
    if (browser && deliverableRead) {
      requireThat(browserEvidence, 'Capture verified DevTools evidence on the tested revision and record cleanup');
      methodReadEvidence(state, task, browser);
    }
    if (task.stage === 'review-experience' && task.mode === 'design') {
      const basis = task.prerequisites.find(item => item.artifact.kind === 'experience-candidate');
      let candidate;
      try { candidate = JSON.parse(semantic.readText(basis.artifact.path)); } catch {}
      requireThat(expected.destination === 'blocked' || !candidate?.observation?.figma || review, 'The reviewed Figma candidate requires current scoped readback');
      if (candidate?.observation?.figma && !task.reviewRefresh && review) {
        requireThat(candidate.observation.figma.revision === review.binding.revision
          && digest(candidate.observation.figma.links) === digest(review.links), 'Review the actual current candidate');
      }
    }
    if (outputKind === 'runtime-evidence') requireThat(capture?.runtime, 'A successful scoped subprocess and browser interaction are required');
    if (['foundation-set', 'component-set'].includes(outputKind)) requireThat(capture?.assets?.length,
      'Capture the exact asset revisions and representative usage');
    if (task.stage === 'visual-exploration' && outputKind) {
      const question = experienceArtifact(task, 'visual-question', semantic.readText);
      requireThat(capture?.alternatives?.length && Boolean(captureBody.figma) === question.sections.medium.startsWith('figma_')
        && (!question.sections.medium.endsWith('functional') || capture.runtime), 'Capture the alternatives in the approved evidence medium');
      if (outputKind === 'design-selection') requireThat(capture.alternatives.some(item => item.label === proposal.sections?.choice),
        'Select an exact observed option or retain the observed current design');
    }
    if (capture) retained.push(...capture.evidence);
    const observation = capture && { capture: capture.observation, source: capture.source,
      ...(capture.preparation && { preparation: capture.preparation }),
      ...(capture.validation && { validation: capture.validation }),
      ...(capture.validationReuse && { validationReuse: capture.validationReuse }),
      ...(capture.runtime && { revision: capture.runtime.revision, fullScope: capture.runtime.fullScope,
        ...(production && { files: capture.runtime.files }) }),
      ...(captureBody.figma && { figma: { revision: captureBody.figma.binding.revision, links: captureBody.figma.links } }) };
    const { route, ready, output, updatedSets, finding, challenged } = experienceResult({ task, contract, proposal, facts, semantic, evidence: retained,
      observation, capture, decisions: decisionRefs });
    if (proposal.draft) {
      requireThat(!info.semanticDisplay, 'An ordered brief is already awaiting display');
      const display = ['Draft scope for ordered review', proposal.summary,
        ...Object.entries(proposal.sections).map(([key, value]) => `${key.replaceAll('_', ' ')}\n${value}`),
        'Which visual and technical decisions should be settled before this scope is revised?',
        'Say “I choose Clarify the prerequisite decisions” or “I choose Revise draft assumptions”.'].join('\n\n');
      requireThat(display.length <= 4000, 'Keep the ordered review brief within 4,000 characters');
      info.semanticDisplay = { turn: binding.turn, task: task.id, content: {
        scope: task.scope, question: display, alternatives: ['Clarify the prerequisite decisions', 'Revise draft assumptions'],
        recommendation: 'Clarify the prerequisite decisions', proposedOutcome: 'Clarify the prerequisite decisions',
        reasons: 'Draft scope against the exact visual and technical proposals.',
        methodStep: 'ordered_scope', sources: [{ ...output, kind: 'evidence' }],
        methodFacts: Object.fromEntries(Object.entries(facts).filter(([, value]) => typeof value === 'boolean')),
      } };
      return { proposedDisplay: true, result: display, guidance: 'Display the draft brief verbatim and wait. Scope acceptance requires resolved prerequisites and a current assignment.' };
    }
    requireThat(issue || Boolean(domain) === Boolean(proposal.domain_model), 'Record the applied domain model when required');
    const domainOutput = !issue && domain && output && semantic.retain(JSON.stringify({
      procedure: domain.id, output, decisions: decisionRefs, model: proposal.domain_model,
    }), 'evidence');
    requireThat(technicalMethods.every(method => capture?.procedures?.some(item => item.method === method.id)),
      'Independent procedural evidence is required for the assigned engineering methods');
    const procedureOutputs = Object.fromEntries((capture?.procedures ?? [])
      .map(procedure => [procedure.method, procedure.artifact]));
    if (task.stage === 'maintenance' && outputKind) {
      const diagnosis = capture?.continuity?.diagnosis;
      for (const method of methods) {
        const at = method.id === 'diagnosing-bugs' ? diagnosis?.firstProbeAt : diagnosis?.browserAt;
        const { at: instructions } = methodReadEvidence(state, task, method);
        requireThat(at && instructions.every(id => Date.parse(receiptAt(state, id).at) <= Date.parse(at)),
          'Obtain the pinned instructions before the diagnostic probe or browser observation');
        procedureOutputs[method.id] = semantic.retain(JSON.stringify({
          method: method.id, capture: capture.observation, diagnosis,
        }), 'evidence');
      }
    }
    if (production && outputKind) {
      const execution = capture?.execution;
      const methodEvidence = {
        'browser-testing-with-devtools': execution?.cleanup,
        'diagnosing-bugs': execution?.diagnosis,
        'code-review': execution?.review?.evidence,
        tdd: execution?.tdd,
        'codebase-design': execution?.tdd?.every(slice => slice.nestedInvocation),
      };
      for (const method of methods) {
        requireThat(methodEvidence[method.id], 'Obtain independently observed procedure evidence for the assigned method');
        const { at: instructions } = methodReadEvidence(state, task, method);
        if (method.id === 'tdd' || method.id === 'codebase-design') requireThat(instructions.every(id =>
          Date.parse(receiptAt(state, id).at) <= Date.parse(execution.tdd[0].testWrittenAt)),
        'Obtain the pinned instructions before writing the test');
        procedureOutputs[method.id] = semantic.retain(JSON.stringify({
          method: method.id, capture: capture.observation, revision: execution.revision,
        }), 'evidence');
      }
      if (facts.tdd) {
        const contractInput = task.prerequisites.find(item => item.artifact.kind === 'engineering-contract');
        const upstream = taskAt(state, contractInput?.producer);
        const seam = experienceArtifact(task, 'engineering-contract', semantic.readText);
        const imported = experienceArtifact(task, 'tdd-seam-confirmation', semantic.readText);
        const approval = task.prerequisites.find(item => item.artifact.kind === 'tdd-seam-confirmation' && item.readiness === 'approved');
        const covers = (name, at) => Boolean(name && at && execution.tdd.every(slice =>
          slice.seam === name && Date.parse(slice.confirmedAt) === Date.parse(at)));
        const confirmedHere = seam?.decisions?.some(id => upstream?.responses.some(response =>
          response.request === id && response.choice === seam.tddSeam && covers(seam.tddSeam, response.at)));
        const confirmedExternally = approval && contractInput && imported?.contract === digest(contractInput.artifact)
          && imported.owner === state.config.owner && (!seam?.tddSeam || seam.tddSeam === imported.seam)
          && covers(imported.seam, imported.confirmedAt);
        requireThat(confirmedHere || confirmedExternally,
          'TDD needs the exact owner confirmation of the approved contract seam');
      }
    }
    if (finding) retained.push(finding);
    if (browserEvidence) procedureOutputs[browser.id] = browserEvidence;
    const result = submit({
      outcome: ready ? 'ready' : 'route', routes: [route.code], outputs: output ? [output, ...updatedSets] : [],
      evidence: retained, facts, methods: { ...(!issue && methodOutput && { grilling: methodOutput }),
        ...(domainOutput && { 'domain-modeling': domainOutput }), ...procedureOutputs },
      ...(review && (task.stage !== 'verify-release' || !ready) && { review }),
      ...(task.stage === 'verify-release' && ready && capture?.referenceReview && { releaseDesignReview: capture.referenceReview }),
      ...(captureSource && { captureSource }),
      ...(capture?.runtime && { runnableFiles: capture.runtime.files }),
      ...(challenged && { challenged }), decisionRefs, blockers: route.destination === 'blocked' ? [proposal.summary] : [],
      handoff: proposal.summary, ...(!ready && { reason: proposal.summary }),
    });
    const display = [...(proposal.combined_review ? [`Ordered review of selection and ${proposal.combined_review.join(' and ')} on the bound existing evidence.`] : []),
      ...(captureSource === 'synthetic' ? [captureBody?.figma ? 'Synthetic Figma fixture.' : 'Synthetic external fixture.'] : []), proposal.summary,
      ...(task.stage === 'validate-experience' ? (observation?.validation ?? []).map(row =>
        `${row.source.replaceAll('_', ' ')} · ${task.prerequisites.find(item => digest(item.artifact) === row.tested)?.artifact.revision ?? row.tested}: ${row.finding} Limits: ${row.limitations}`) : []),
      ...(review ? [review.brief, ...review.links, `Scoped revision: ${review.binding.revision}`, ...review.gaps] : []), ...Object.entries(proposal.sections ?? {})
      .map(([key, value]) => `${key.replaceAll('_', ' ')}\n${value}`),
      ...(result.status === 'waiting_acceptance' ? [review
        ? 'Review this exact revision. Request a current readback before accepting.'
        : task.stage === 'verify-release' ? 'Readiness checks passed. Use the exact owner release handoff or delivery decision.'
          : route.code === 'revised_evidence_plan' ? 'Do you approve the revised evidence plan? The current evidence disposition is inconclusive.'
          : 'Do you accept this exact result and scope?'] : []),
    ].join('\n\n');
    if (result.status === 'waiting_acceptance' && route.code === 'routine_scope' && facts.materialDecision === false
      && facts.independentUnit === false && facts.contractInputs === false) {
      const delegation = routineDelegation(task, semantic.readText);
      if (delegation) {
        apply(task.id, 'accept', { outputs: [output], route: route.code, delegation });
        return { result: display, disposition: route.code, proposedSuccessor: route.destination,
          guidance: 'The bounded scope was accepted under the confirmed standing delegation. Successor launch still requires owner authorization.' };
      }
    }
    if (result.status === 'waiting_acceptance') {
      info.reviewDisplay = { turn: binding.turn, result: taskAt(get(), task.id).result,
        display: semantic.retain(display, 'evidence') };
      return { proposedDisplay: true, result: display, guidance: 'Display the exact result and wait for the owner.' };
    }
    if (result.record && ['completed', 'blocked', 'running'].includes(result.status)) {
      return { result: output?.kind === 'runtime-evidence' || finding ? display : proposal.summary,
        disposition: route.code, proposedSuccessor: route.destination,
        guidance: output?.kind === 'runtime-evidence'
          ? 'Present this exact runtime review path and end the turn. Review requires separate owner authorization.'
          : task.stage === 'feature-intake' && route.code === 'cause_unknown'
            ? 'The diagnosis route is recorded. The owner can say “Start Maintenance” to authorize in-scope reading and reproduction. Repair remains a separate decision.'
            : 'Explain the recorded disposition. Any successor requires owner authorization.' };
    }
    if (result.code === 'workflow_evidence_held' && task.stage === 'feature-intake' && facts.materialDecision === 'unknown') {
      return { held: true, guidance: 'Resolve the intake workflow fact using stage_facts with facts.materialDecision. Use false if intake requires no consequential decision. An unknown defect cause and separately reserved repair do not by themselves require an intake decision. Then resubmit the route.' };
    }
    return { held: true, guidance: 'The result is held for required input, authority, or observed method coverage.' };
  }
  if (design && ['comparison_ready', 'selection_ready', 'visual_ready', 'visual_question', 'design_issue'].includes(proposal.outcome)) {
    requireThat(issue || !locator || confirmed, 'Owner confirmation is required after Grilling');
    const result = semanticDesignOutcome({ task, state, contract, proposal, binding, semantic, decisionRefs });
    const checked = submit({ ...result.content, evidence: [...result.content.evidence, evidence()],
      methods: { ...(!issue && methodOutput && { grilling: methodOutput }) }, decisionRefs });
    if (checked.status === 'waiting_acceptance' && result.display) {
      const display = semantic.retain(result.display, 'evidence');
      info.reviewDisplay = { turn: binding.turn, result: taskAt(get(), task.id).result, display,
        ...(proposal.outcome === 'selection_ready' && { choice: proposal.choice }) };
      return { proposedDisplay: true, result: result.display,
        guidance: 'Display this exact result as the final response and wait for the applicable owner action.' };
    }
    if (checked.record && ['completed', 'blocked'].includes(checked.status)) {
      return { result: result.display ?? result.content.reason, disposition: result.content.routes[0],
        guidance: 'Explain the recorded result and stop. Any successor needs separate owner authorization.' };
    }
    return { held: true, guidance: 'The design outcome is held for current scoped evidence or method coverage.' };
  }
  if ((design || task.stage === 'engineering-contracts') && proposal.outcome === 'design_decision') {
    const engineering = task.stage === 'engineering-contracts';
    if (engineering) {
      const codebase = methods.find(method => method.id === 'codebase-design');
      requireThat(codebase, 'An applicable interface method must be assigned before proposing a TDD seam');
      methodReadEvidence(state, task, codebase);
    }
    requireThat((engineering || decisionStage(task.stage)) && !info.semanticDisplay && (!locator || confirmed)
      && proposal.alternatives.includes(proposal.recommendation), 'Present a current decision after applicable Grilling');
    const question = `${proposal.question.trim()}\n\n${proposal.alternatives.map(item => `- ${item}`).join('\n')}\n\nRecommendation: ${proposal.recommendation}\n\nState “I choose” followed by the exact option, or ask to clarify.`;
    info.semanticDisplay = { turn: binding.turn, task: task.id, content: {
      scope: task.scope, question, alternatives: proposal.alternatives, recommendation: proposal.recommendation,
      proposedOutcome: proposal.recommendation, reasons: proposal.question, methodStep: engineering ? 'tdd_seam' : 'design_choice',
      sources: [semantic.retain(JSON.stringify(task.prerequisites), 'evidence')],
    } };
    return { proposedDisplay: true, result: question, guidance: 'Display the exact decision and wait for the owner.' };
  }
  if (isUx && (proposal.outcome === 'ux_ready' || issue)) {
    requireThat(issue || !locator || confirmed, 'Owner confirmation is required after Grilling');
    requireThat(issue || Boolean(domain) === Boolean(proposal.domain_model), 'Resolve and record the required domain model');
    const result = uxOutcome(task, proposal, semantic.retain);
    const checked = submit({
      outcome: result.outcome, routes: [result.route], outputs: result.outputs, evidence: [...(result.evidence ?? []), evidence()],
      facts: { ...facts, ...(result.selection && { selection: result.selection }) },
      methods: { ...(!issue && methodOutput && { grilling: methodOutput }),
        ...(result.domain && { 'domain-modeling': semantic.retain(result.domain, 'evidence') }) },
      decisionRefs, blockers: result.route === 'decision_unavailable' ? [result.reason] : [],
      handoff: result.handoff, ...(result.reason && { reason: result.reason }),
    });
    if (issue && ['completed', 'blocked'].includes(checked.status) && checked.record) {
      if (deferring) delete info.answerMessage;
      return { guidance: result.guidance, reason: result.reason,
        ...(result.outputs[0] && { draft: semantic.readText(result.outputs[0].path) }) };
    }
    if (deferring) requireThat(false, 'The deferred result could not be recorded');
    if (checked.status !== 'waiting_acceptance') {
      return { guidance: 'The UX result is held. Resolve the applicable method and exact review evidence before proceeding.', held: true };
    }
    const display = semantic.retain(result.display, 'evidence');
    info.reviewDisplay = { turn: binding.turn, result: taskAt(get(), task.id).result, display };
    return { proposedDisplay: true, guidance: 'Display the exact UX result below as your final response and wait for the owner’s review.', result: result.display };
  }
  if (task.stage === framing && proposal.outcome === 'stage_result') {
    requireThat(proposal.route === 'evidence_missing' && !proposal.sections, 'Report the exact missing framing evidence');
    const result = submit({ outcome: 'route', routes: ['evidence_missing'], outputs: [], evidence: [evidence()],
      facts, methods: {}, decisionRefs: [], reason: proposal.summary, blockers: [proposal.summary], handoff: proposal.summary });
    return { result: proposal.summary, disposition: 'evidence_missing',
      guidance: 'Identify the evidence needed before resuming Product Framing.', held: result.status !== 'blocked' };
  }
  if (task.stage === framing && proposal.outcome === 'ready') {
    requireThat(locator ? confirmed : task.track === 'existing' && facts.materialDecision === false, 'Owner confirmation is required');
    const brief = proposal.product_brief.trim();
    const inputText = semantic.readText(task.input.path);
    const figma = inputText.match(/https:\/\/(?:www\.)?figma\.com\/[^\s<>)]+/gi) ?? [];
    requireThat(figma.every(link => brief.includes(link)), 'Preserve the original Figma reference in the brief');
    requireThat(Boolean(domain) === Boolean(proposal.domain_model), 'Record the applied domain model when required');
    const output = semantic.retain(brief, 'product-brief');
    const result = submit({
      outcome: 'ready', routes: [proposal.next_need === 'bounded_change' ? 'bounded_change' : 'brief_for_ux'], outputs: [output], evidence: [evidence()],
      facts, methods: { ...(locator && { grilling: methodOutput }),
        ...(domain && proposal.domain_model && { 'domain-modeling': semantic.retain(JSON.stringify(proposal.domain_model), 'evidence') }) }, decisionRefs,
      blockers: [], handoff: proposal.ux_objective,
    });
    if (result.status !== 'waiting_acceptance') {
      return { guidance: result.status === 'recovering' ? 'Revise the draft using the confirmed interview and method facts.'
        : 'The brief is held for unresolved facts or method evidence. Review the confirmed decisions and required originals.',
      held: true };
    }
    info.reviewDisplay = { turn: binding.turn, result: taskAt(get(), task.id).result, brief: output };
    return { guidance: 'Show this exact draft brief and ask the owner to review it. They can say “I accept” to accept it, or “I accept and start UX Definition” to also authorize the next stage here.',
      brief };
  }

  requireThat(task.stage !== 'compare-ux' && !final && !info.semanticDisplay, 'A pending or confirmed summary already exists');
  const isRound = proposal.outcome === 'awaiting_user';
  if (experienceStage(task.stage)) requireThat(locator || task.stage === 'feature-intake' && isRound,
    'Resolve the material decision trigger first');
  requireThat(isRound || proposal.outcome === 'shared_understanding' && locator, 'Use the applicable interview proposal');
  if (isRound && domain) methodReadEvidence(state, task, domain);
  let summary;
  let question;
  if (isRound) {
    question = proposal.round.trim();
    requireThat(question.length <= maxWorkflowText, 'The interview round exceeds the native context capacity.');
    grillingQuestionIds(question);
  } else {
    requireThat(rounds.length > 0, 'Complete at least one observed Grilling round');
    question = proposal.summary.trim();
    const { factLookups } = grillingEvidence;
    summary = semantic.retain(JSON.stringify({ version: 1, rounds: digest(rounds.map(row => row.id)),
      frontier: [], designTree: question, factLookups: factLookups.length ? digest(factLookups) : 'unobserved' }), 'evidence');
  }
  const methodStep = isRound ? locator ? 'grilling_round' : 'ux_question' : 'grilling_confirmation';
  const recommendation = isRound ? 'Respond to the recommended answers' : 'Confirm shared understanding';
  info.semanticDisplay = { turn: binding.turn, task: task.id, content: {
    scope: task.scope, question, alternatives: [recommendation, 'Clarify or revise'], recommendation,
    proposedOutcome: recommendation, reasons: locator ? 'Observed collaborative Grilling exchange.' : 'Observed UX clarification.',
    methodFacts: Object.fromEntries(Object.entries(facts).filter(([, value]) => typeof value === 'boolean')),
    methodStep, sources: [design || experienceStage(task.stage) ? semantic.retain(JSON.stringify(task.prerequisites), 'evidence') : task.input, ...(summary ? [summary] : [])],
  } };
  return { proposedDisplay: true, guidance: 'Display the exact submitted text as your final reply and wait for the owner.' };
}
