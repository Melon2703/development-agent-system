import { figmaCall, figmaTool } from './native-figma.mjs';
import { IntakeFeedback } from './semantic-continuity.mjs';
import { authorizeFactLookup, denyNativeTool, lookupInstructions, lookupRole } from './native-execution-evidence.mjs';
import { receiptAt, sessionAt, taskAt } from './checkpoint-history.mjs';
import { experienceStage } from './semantic-experience.mjs';
import { fileURLToPath } from 'node:url';
import { ExecutionHold, prepareView } from './execution.mjs';
import { requiredMethods } from './contracts.mjs';
import { recoveryLimit, staleProducer, taskForThread } from './state.mjs';
import { digest, hash, id, requireThat } from './validation.mjs';
import { methodQuestion, shownMethodQuestion } from './native-methods.mjs';
import { openFeatureIntake, openFraming, prepareSemanticSuccessor, reportSemantic, semanticHold, semanticStagePacket } from './native-semantic.mjs';
import { semanticName, successfulProposal, validProposal } from './semantic-protocol.mjs';
import { compatibleDestination, decisionStage, ownerStageRequest, semanticStage, sessionPolicy, stageLabel } from './session-policy.mjs';
import { confirmsGrillingReport, displayedGrillingRound, GrillingFormatError, grillingQuestionIds, isQuestionRound } from './records.mjs';
import { childAssignment, observeChild, pendingChildren, taskChildren } from './native-observations.mjs';

const finished = new Set(['completed', 'cancelled', 'declined']);
const modelLabel = model => /^[a-z\d][a-z\d._-]{0,79}$/i.test(model) ? model : 'unknown';
const pilotCli = fileURLToPath(new URL('../../bin/cli.mjs', import.meta.url));
const prepareGuide = fileURLToPath(new URL('../../workflow/setup/clients.md', import.meta.url));

function select(prompt, stages) {
  const [line, ...rest] = prompt.trimStart().split(/\r?\n/);
  if (!line.startsWith('stage:')) return null;
  const match = /^stage: ([a-z][a-z0-9-]*)$/.exec(line);
  if (!match || !stages.includes(match[1])) return { error: 'Use stage: followed by a workflow stage ID such as product-framing or ux-definition on the first nonblank line.' };
  const target = /^(task|scope): (\S+)$/.exec(rest[0] ?? '');
  if (target) id(target[2], 'stage selection reference');
  const objective = (target ? rest.slice(1) : rest).join('\n').trim();
  requireThat(objective.length <= 4096, 'Stage objective exceeds 4096 characters');
  return { stage: match[1], ...(target && { [target[1]]: target[2] }), ...(objective && { objective }) };
}

function ownerAction(prompt) {
  const text = prompt.trim();
  const [line, ...rest] = text.split(/\r?\n/);
  if (!/^(inputs|launch|accept|handoff|deliver|review|answer|revise|decline|cancel|correct|recover|reconcile|child):/.test(line)) return null;
  const match = /^(inputs|launch|accept|handoff|deliver|review|answer|revise|decline|cancel|correct|recover|reconcile|child): (\S+) (0|[1-9]\d*)(?: (\S+))?$/.exec(line);
  requireThat(match && text.length <= 4096 && Number.isSafeInteger(Number(match[3])), 'Use the exact owner action shown for the current task and revision.');
  id(match[2], 'owner task');
  return { kind: match[1], task: match[2], revision: Number(match[3]), target: match[4],
    body: rest.join('\n').trim(), wording: text };
}

export function ownerGate(task, revision, result) {
  const head = `${task.id} ${revision}`;
  if (task.gate?.kind === 'input_confirmation') return `inputs: ${head} ${task.prepared}`;
  if (task.gate?.review && !task.gate.current) return `review: ${head} ${task.gate.target}`;
  if (task.status === 'waiting_launch') return `launch: ${head} ${task.prepared}`;
  if (task.gate?.kind === 'release_authority') return `handoff: ${head} ${task.gate.target}`;
  if (task.status === 'waiting_acceptance') return `accept: ${head} ${task.gate.target}`;
  if (task.status === 'waiting_input') {
    const answer = isQuestionRound(task.gate.methodStep) ? '<one numbered answer per question>' : '<exact choice or answer>';
    return `answer: ${head} ${task.gate.id}\n${answer}`;
  }
  if (task.status === 'blocked' && task.failure?.correctable) return `correct: ${head}`;
  if (task.status === 'blocked' && result && task.next?.destination === 'blocked'
    && (result.routes[0] === 'evidence_missing' || task.prerequisites)) {
    return `recover: ${head} ${digest(result)}\n<exact evidence reference JSON>`;
  }
  return null;
}

export function ownerPrompt(task) {
  if (task.gate?.kind === 'release_authority') return null;
  if (task.gate?.review) {
    if (!task.semantic) return null;
    if (experienceStage(task.stage)) return task.gate.current
      ? 'Say “I accept” to confirm the exact displayed revision and its stated review question.'
      : 'Say “Check the current revision” to request fresh scoped Figma readback.';
    return task.gate.current ? 'Say “I accept” to accept the exact reviewed comparison for selection.'
      : 'Say “Check the comparison” when ready to request current scoped Figma readback.';
  }
  if (task.gate?.kind === 'input_confirmation') return null;
  if (task.status === 'waiting_launch') return 'Say “Start” or “Начинаем” in a fresh session scoped to this assignment.';
  if (task.status === 'waiting_acceptance') return 'Say “I accept” or “Утверждаю” to accept the validated result.';
  if (task.status === 'waiting_input') {
    return isQuestionRound(task.gate.methodStep) ? 'Answer the questions in your own words.'
      : task.gate.methodStep === 'grilling_confirmation' ? 'Confirm the displayed report in your own words.'
        : 'Answer the pending question in your own words.';
  }
  return null;
}

function matchesSelection(task, selection) {
  return !selection || (selection.stage === task.stage
    && (!selection.task || [task.id, task.revisit].includes(selection.task))
    && (!selection.scope || selection.scope === task.scope));
}

function shortOwnerAction(prompt, state, thread, selection) {
  const command = prompt.trim().toLowerCase();
  const launch = command === 'start' || command === 'начинаем';
  if (!launch && command !== 'i accept' && command !== 'утверждаю') return null;
  const tasks = Object.values(state.tasks).filter(task => matchesSelection(task, selection) && (launch
    ? task.status === 'waiting_launch' && task.gate?.kind === 'launch' && (selection?.scope || selection?.task || task.execution.preparedIn === thread)
    : task.status === 'waiting_acceptance' && task.binding?.thread === thread));
  requireThat(tasks.length === 1, 'The owner action needs one pending target in the current scope.');
  const [task] = tasks;
  if (!launch) {
    const checked = receiptAt(state, task.result)?.executionCheck?.result;
    requireThat(task.gate?.kind !== 'release_authority', 'Use the exact release handoff or delivery command.');
    requireThat(!task.gate?.review || task.semantic && task.gate.current, 'Use the exact revision-bound Figma review or acceptance command.');
    requireThat(checked?.status === 'waiting_acceptance' && checked.check?.exitCode === 0,
      'The pending result needs a passing check.');
  }
  return { kind: launch ? 'launch' : 'accept', task: task.id, revision: state.revision,
    target: launch ? task.prepared : task.gate.target, body: '', wording: prompt };
}

function taskPacket(state, task, contract, facts, methods) {
  return { ...prepareView(task, contract).context, facts, methods, task: task.id, thread: task.binding.thread,
    status: task.status, unresolvedFacts: Object.keys(facts).filter(key => facts[key] === 'unknown'),
    ...(task.reviewRefresh && { figmaReadback: { candidate: task.reviewRefresh.review,
      action: 'Retrieve current scoped Figma evidence after this owner request. Recheck the applicable constraints and submit it through pilot check.' } }),
    recoveryLimit: recoveryLimit(state.config, contract), operations: ['status', 'methods', 'record', 'check'] };
}

function waitingPacket(state, task, message) {
  const question = task.gate?.kind === 'question' ? receiptAt(state, task.gate.id)?.record?.body : null;
  const round = isQuestionRound(task.gate?.methodStep);
  const answered = round ? new Set(task.responses.filter(response => response.request === task.gate.id)
    .flatMap(response => Object.keys(response.roundAnswers ?? {}))) : undefined;
  return { task: task.id, stage: task.stage, status: task.status, blocker: task.blocker, gate: task.gate?.kind ?? null,
    ...(task.gate?.review && { figmaReview: { ...task.gate.review, target: task.gate.target,
      current: task.gate.current, revisedFrom: task.gate.revisedFrom ?? null } }),
    ...(task.gate?.kind === 'question' && { question: task.gate.question ?? question?.question,
      ...(question?.alternatives && { alternatives: question.alternatives }) }),
    ...(round && { pendingQuestions: grillingQuestionIds(question.question).filter(id => !answered.has(id)) }),
    ...(message?.open && { answerMessage: { ref: message.ref, request: message.request },
      answerAction: round ? 'Submit pilot record kind answer with these references and content.roundAnswers mapping each clearly answered question ID to a distinct verbatim quote from the owner message. Ask about remaining or ambiguous answers in ordinary language.'
        : task.gate.methodStep ? 'If the owner clearly confirmed the displayed report, submit pilot record kind answer with these references and choice "Confirm shared understanding". Clarify any ambiguity in ordinary language.'
        : 'If the user answered the pending question, submit pilot record with kind answer, the supplied message and request references, and the structured choice or disposition. Otherwise keep waiting.' }) };
}

function additionalContext(kind, packet) {
  return { hookSpecificOutput: { hookEventName: kind, additionalContext: `DAS pilot ${JSON.stringify(packet)}` } };
}

function applyOwner(get, apply, action, binding, channel, selection, info, verify) {
  const state = get();
  const task = taskAt(state, action.task);
  const session = sessionAt(state, binding.thread);
  // The first prompt can run SessionStart after the owner obtained the launch command.
  // Carry that command over the single startup receipt for this thread only.
  const startup = receiptAt(state, session?.start);
  const afterStartup = action.kind === 'launch' && action.revision + 1 === state.revision
    && session?.startSource === 'startup' && !session.turn && !session.ends && !session.closed
    && startup?.task === binding.thread && startup.revision === state.revision;
  requireThat(task && (action.revision === state.revision || afterStartup),
    'Owner action needs the current exact task and checkpoint revision.');
  const { kind, body, target } = action;
  const owner = { ...channel, via: 'native-owner', actor: state.config.owner, wording: action.wording, binding };
  if (kind === 'inputs') {
    requireThat(task.status === 'waiting_launch' && task.gate.kind === 'input_confirmation'
      && task.execution.preparedIn === binding.thread && matchesSelection(task, selection) && !body
      && target === task.prepared, 'Confirm existing approvals in the exact preparation session.');
    apply(task.id, 'confirm_inputs', { prepared: target }, owner);
    return;
  }
  if (kind === 'launch') {
    requireThat(task.status === 'waiting_launch' && !body && target === task.prepared
      && (action.compatible || !info.startSource || info.startSource === 'startup')
      && matchesSelection(task, selection),
    'Launch requires the exact prepared task and must agree with any explicit selection.');
    const prior = taskForThread(state, binding.thread);
    requireThat(!prior || sessionPolicy(prior, task) === 'same_session',
      'Independent launch requires a manually opened fresh session.');
    const grant = apply(task.id, 'grant', { prepared: target }, owner);
    apply(task.id, 'start', { grant, binding });
    return;
  }
  requireThat(task.binding?.thread === binding.thread, 'Owner action belongs to a different session.');
  if (kind === 'child') {
    id(target, 'observed child');
    const child = childAssignment(state, task, target, body, verify);
    apply(target, 'native_session', child, owner);
    return;
  }
  if (kind === 'reconcile') {
    requireThat(info.hold && !body && target === task.binding.turn && binding.turn !== target
      && !pendingChildren(state, task), 'Reconciliation requires the exact held turn and settled child evidence.');
    apply(task.id, 'reconcile_turn', { previous: task.binding }, owner);
    delete info.hold;
    delete info.delivery;
    return;
  }
  requireThat(!info.hold, 'Reconcile the prior turn before using this gate.');
  if (['accept', 'handoff', 'deliver', 'review', 'correct', 'recover'].includes(kind)) {
    requireThat(!pendingChildren(state, task), 'Related child work needs owner reconciliation.');
  }
  if (kind === 'review') {
    requireThat(!body && task.status === 'waiting_acceptance' && task.gate.review,
      'Figma readback requires a pending candidate.');
    apply(task.id, 'refresh_review', { target }, owner);
  } else if (['accept', 'handoff', 'deliver'].includes(kind)) {
    const release = task.gate?.kind === 'release_authority';
    requireThat(release ? kind !== 'accept' && matchesSelection(task, selection) : kind === 'accept',
      'Use the exact applicable owner action for this scope.');
    requireThat(task.status === 'waiting_acceptance' && target === task.gate.target
      && (!task.semantic || info.reviewDisplay?.shown && info.reviewDisplay.result === task.result),
    'Acceptance requires the exact displayed pending artifact and route.');
    const result = receiptAt(state, task.result).record.body;
    apply(task.id, 'accept', { route: task.gate.route, outputs: result.outputs,
      ...(release ? { target, releaseAction: kind } : task.gate.review ? { target } : {}), ...(body && { rationale: body }) }, owner);
  } else if (kind === 'answer') {
    requireThat(task.status === 'waiting_input' && target === task.gate.id && body, 'Answer requires the exact pending question and response.');
    const proposal = receiptAt(state, target)?.record;
    const [response, rationale] = body.split('\n\nRationale: ');
    const choice = proposal?.kind === 'decision' && !isQuestionRound(proposal.body.methodStep)
      ? (['deferred', 'declined'].includes(response) && !proposal.body.alternatives.includes(response)
        ? { disposition: response } : { choice: response }) : {};
    apply(task.id, 'answer', { request: target, response, ...choice, ...(rationale && { rationale }) }, owner);
  } else if (kind === 'revise') {
    requireThat(task.status === 'waiting_acceptance' && target === task.gate.target && body, 'Revision requires the exact pending artifact and feedback.');
    apply(task.id, 'revise', { target, feedback: body }, owner);
  } else if (kind === 'correct') {
    requireThat(task.status === 'blocked' && !body && !target && task.activity === 'idle', 'Correction requires an idle, correctable held task.');
    apply(task.id, 'retry', { binding: task.binding }, owner);
  } else if (kind === 'recover') {
    requireThat(task.status === 'blocked' && target && body, 'Evidence recovery requires the exact blocked result and evidence.');
    apply(task.id, 'recover_evidence', { blockedResult: target, evidence: JSON.parse(body) }, owner);
  } else {
    requireThat(!target && body, 'Decline or cancellation requires a reason on the next line.');
    apply(task.id, kind, { reason: body }, owner);
  }
}

// The caller holds the checkpoint writer lock and publishes the full batch atomically.
export function nativeFlow({ get, apply, contracts, stages, inspectContext, nextPrompt, verify, semantic, factLookup, read }, input) {
  const started = performance.now();
  const { hook_event_name: kind, session_id: sessionId, turn_id: turn } = input;
  const childEvent = kind.startsWith('Subagent');
  const thread = childEvent ? input.agent_id : sessionId;
  const from = get();
  const original = sessionAt(from, thread);
  const info = { ...original };
  const tool = kind === 'PostToolUse' && semanticName(input.tool_name);
  const figma = input.tool_name === figmaTool && ['PreToolUse', 'PostToolUse'].includes(kind);
  const normalized = { ...input, transcript_path: input.transcript_path ?? null };
  const inputHash = tool || figma ? hash(JSON.stringify([kind, thread, turn, input.cwd, input.tool_name, input.tool_use_id,
    input.tool_input, input.tool_response])) : hash(JSON.stringify(normalized, Object.keys(normalized).sort()));
  const key = figma ? `figma-${digest([kind, thread, input.tool_use_id])}` : tool ? `semantic-${digest([thread, input.tool_use_id])}` : `native-${digest([kind, thread, turn ?? null,
    ['Stop', 'SubagentStop'].includes(kind) ? input.stop_hook_active :
      kind === 'SessionStart' ? [info.turn ?? null, info.ends ?? 0, input.source, input.transcript_path ?? null] :
        kind === 'SessionEnd' ? [info.turn ?? null, info.start ?? null, ...(input.transcript_path ? [input.transcript_path] : [])] : null])}`;
  const receipt = receiptAt(from, key);
  if (receipt) {
    requireThat(receipt.nativeInput === inputHash, 'Conflicting native event replay.');
    return {};
  }
  const binding = { thread, turn };
  const channel = { via: 'native-runtime', actor: 'codex', source: from.config.native, message: key };
  let activeTask;
  let deliveredMethods;
  const bound = () => activeTask ? taskAt(get(), activeTask) : taskForThread(get(), thread);
  if (childEvent) {
    requireThat(!bound(), 'Child event conflicts with a bound root task.');
    const child = observeChild(from, input, key);
    if (factLookup) {
      const root = sessionAt(from, sessionId);
      const lookup = root?.factLookup;
      if (kind === 'SubagentStart' && lookup && input.agent_type === lookupRole && lookup.turn === root.turn && lookup.launch && !lookup.child) {
        child.factLookup = lookup;
        apply(sessionId, 'native_session', { ...root, factLookup: { ...lookup, child: thread } });
      }
      if (kind === 'SubagentStop' && child.factLookup) {
        child.factSummary = child.factRead && input.last_assistant_message?.trim()
          ? hash(input.last_assistant_message.trim()) : null;
      }
    }
    apply(thread, 'native_session', child, undefined, key);
    Object.assign(receiptAt(get(), key), { nativeInput: inputHash, hook: {
      kind, thread, turn, session: sessionId, model: modelLabel(input.model), role: input.agent_type,
      parent: child.parent ?? null, transcript: child.transcriptPath ?? null,
      ...(kind === 'SubagentStop' && { continuation: input.stop_hook_active,
        proposalMessagePresent: Boolean(input.last_assistant_message), parentLocator: input.transcript_path ?? null }),
    } });
    return {};
  }
  requireThat(!original?.child, 'Child observations cannot supply root authority.');
  const currentLocator = !['Stop', 'Interrupt'].includes(kind) || !info.turn || info.turn === turn;
  const locatorChanged = currentLocator && input.transcript_path != null && input.transcript_path !== info.transcriptPath;
  if (locatorChanged) info.transcriptPath = input.transcript_path;
  info.transcriptAvailable = Boolean(info.transcriptPath || info.transcriptAvailable);
  const save = (output = {}, extra = {}) => {
    const task = bound();
    if (kind === 'UserPromptSubmit' && info.factLookup?.turn === turn && info.factLookup.authority === key) {
      const context = output.hookSpecificOutput?.additionalContext;
      output.hookSpecificOutput = { ...output.hookSpecificOutput, hookEventName: kind, additionalContext: [
        context, 'The owner authorized one independent local fact read. Launch the native child with these exact arguments: '
        + JSON.stringify(lookupInstructions(info.factLookup))
        + '. Wait for its report before using the fact. Continue unrelated ready questions.',
      ].filter(Boolean).join('\n') };
    }
    if (task) info.task = task.id;
    const context = output.hookSpecificOutput?.additionalContext;
    if (context) info.deliveryGeneration = (info.deliveryGeneration ?? 0) + 1;
    apply(thread, 'native_session', info, undefined, key);
    Object.assign(receiptAt(get(), key), { nativeInput: inputHash, hook: {
      kind, thread, turn: turn ?? info.turn ?? null, task: task?.id ?? null,
      status: task?.status ?? null, activity: task?.activity ?? null,
      transcript: info.transcriptPath ?? null, hold: info.hold ?? null,
      ...(input.model && { model: modelLabel(input.model) }),
      ...(context && { context: { generation: info.deliveryGeneration, sha256: hash(context),
        effective: semantic ? hash(JSON.stringify(info.delivery ?? null)) : digest(info.delivery), bytes: Buffer.byteLength(context),
        ...((semantic ? deliveredMethods : info.delivery?.methods) && { assignedMethods: (semantic ? deliveredMethods : info.delivery.methods.map(({ id, sha256 }) => ({ id, sha256 }))) }) } }),
      ...(semantic && { processingMs: Math.round(performance.now() - started) }),
      ...extra,
    } });
    return output;
  };

  if (figma) {
    const task = bound();
    const pending = info.figmaDecision;
    const comparing = task?.stage === 'compare-ux' && task.status === 'running' && task.activity === 'active'
      && task.binding.turn === turn;
    const ownerPrompt = pending && receiptAt(from, pending.authority);
    const accepting = pending?.turn === turn && task?.status === 'waiting_acceptance'
      && ownerPrompt?.hook?.kind === 'UserPromptSubmit' && ownerPrompt.hook.turn === turn
      && task.gate.target === pending.action.target && task.result === pending.result;
    const allowed = semantic?.figma && info.turn === turn && info.stoppedTurn !== turn && !info.closed && !info.hold
      && (comparing || accepting) && figmaCall(semantic.figma, input);
    if (kind === 'PreToolUse') return allowed ? {} : denyNativeTool();
    if (!allowed) return {};
    try {
      info.figmaObservation = semantic.observeFigma(task);
      if (accepting) {
        delete info.figmaDecision;
        semantic.attempt(() => applyOwner(get, apply, { ...pending.action, revision: get().revision },
          binding, { ...channel, message: pending.authority }, info.selection, info, verify));
        return save(additionalContext(kind, { guidance: 'The owner approval and the current Figma revision were recorded.' }),
          { figmaObservation: info.figmaObservation });
      }
      return save({}, { figmaObservation: info.figmaObservation });
    } catch {
      delete info.figmaDecision;
      return save(additionalContext(kind, { guidance: 'Figma evidence was held. Ask the owner to check the current revision before accepting.' }));
    }
  }

  function delivery(packet, methods, incremental = false) {
    const prior = info.delivery;
    info.delivery = { stage: packet.stage ?? prior?.stage ?? bound()?.stage ?? null, task: bound()?.id ?? null,
      methods: incremental ? [...(prior?.methods ?? []), ...methods] : methods };
    const originals = [];
    deliveredMethods = methods.map(method => {
      const files = [method, ...method.companions];
      for (const file of files) {
        originals.push({ skill: method.id, path: file.path, text: semantic.readMethod(file) });
      }
      return { id: method.id, sha256: method.sha256, files: files.map(file => file.sha256) };
    });
    return additionalContext(kind, originals.length ? { ...packet, pinnedInstructions: originals } : packet);
  }
  function stageContext(task) {
    const { facts, methods } = inspectContext(task);
    const packet = semanticStagePacket(task, facts, methods, semantic.readText, contracts[task.stage]);
    return delivery(semantic.figma && task.stage === 'compare-ux'
      ? { ...packet, figmaRead: { arguments: semantic.figma.input,
        guidance: 'Invoke the official Figma use_figma tool with these exact read-only arguments before reporting the comparison.' } }
      : packet, methods);
  }
  if (tool) {
    if (!semantic) return {};
    const proposal = input.tool_input;
    const audit = { tool, call: input.tool_use_id, payload: inputHash };
    if (!original || info.closed || info.hold || info.turn !== turn || info.stoppedTurn === turn) return {};
    let packet;
    try {
      packet = semantic.attempt(() => {
        requireThat(successfulProposal(input.tool_response) && validProposal(tool, proposal), 'Unsuccessful semantic proposal');
        if (tool === 'select_stage') {
          const intake = info.intake;
          requireThat((!bound() || finished.has(bound().status) && proposal.stage === 'feature-intake') && intake?.turn === turn && intake.classifiable && info.classifiedTurn !== turn
            && !info.selection, 'This turn has no unclassified product intake');
          if (proposal.stage === 'feature-intake') {
            const task = openFeatureIntake({ get, apply, semantic, binding, objective: proposal.objective ?? semantic.readText(intake.input.path).trim().slice(0, 320), intake,
              focus: proposal.focus, issue: proposal.change_kind });
            activeTask = task.id;
            const { facts, methods } = inspectContext(task);
            return { ...semanticStagePacket(task, facts, methods, semantic.readText, contracts[task.stage]), assignedMethods: methods };
          }
          if (proposal.stage === 'none') return { guidance: 'No Pilot stage selected. For authorized Project Setup, follow workflow/setup/product.md and continue any ready project-local work.' };
          if (proposal.stage !== 'product-framing') return { guidance: 'Clarify the current product scope and obtain the exact prepared inputs and authority.',
            proposedStage: proposal.stage };
          const task = openFraming({ get, apply, semantic, info, binding, objective: proposal.objective ?? semantic.readText(intake.input.path).trim().slice(0, 320), intake });
          const { facts, methods } = inspectContext(task);
          return { ...semanticStagePacket(task, facts, methods, semantic.readText, contracts[task.stage]), assignedMethods: methods };
        }
        requireThat(matchesSelection(bound() ?? {}, info.selection), 'The selected stage is different');
        if (tool === 'get_context' || proposal.outcome === 'stage_result' && bound()?.stage === 'feature-intake')
          inspectContext(bound());
        return reportSemantic({ get, apply, semantic, contracts, info, task: bound(), binding, key, proposal: tool === 'get_context' ? { outcome: 'stage_input', page: 1, ...proposal } : proposal });
      });
    } catch (error) {
      return save(additionalContext(kind, { persistence: 'rejected', guidance: semanticHold,
        ...(tool === 'get_context' && { feedback: 'Use a listed input kind and an available page for the current task.' }),
        ...((error instanceof GrillingFormatError || error instanceof IntakeFeedback) && { feedback: error.message }), ...(error instanceof ExecutionHold && {
        feedback: error.code === 'missing_method' || error.code === 'unverified_method'
          ? 'Restore the reviewed original skill before continuing.'
          : error.code === 'native_method_delivery_missing'
            ? 'Resume through the configured hooks to receive the exact pinned method.'
            : 'Check the assigned method and the exact pending owner exchange.',
      }) }), { semantic: { ...audit, disposition: 'held', ...(tool === 'report_outcome' && validProposal(tool, proposal)
        && { outcome: proposal.outcome }) } });
    }
    if (tool === 'select_stage') info.classifiedTurn = turn;
    const { assignedMethods, held, proposedDisplay, methodFacts, ...context } = packet;
    const confirmation = { ...context, persistence: held ? 'held' : proposedDisplay ? 'pending_display'
      : tool === 'get_context' ? 'read' : 'recorded' };
    const output = assignedMethods ? delivery(confirmation, assignedMethods, methodFacts) : additionalContext(kind, confirmation);
    return save(output, { semantic: { ...audit, disposition: held ? 'held' : proposedDisplay ? 'awaiting_display' : 'recorded', ...(proposal.outcome && { outcome: proposal.outcome }) },
      ...(tool === 'select_stage' && bound() && { intake: info.intake.ref }) });
  }

  if (kind === 'Interrupt') {
    const task = bound();
    const matched = task && !info.closed && info.turn === turn && task.binding.turn === turn
      && task.activity === 'active' && !finished.has(task.status);
    if (matched) {
      apply(task.id, 'end_turn', { binding, disposition: 'interrupted', ...(task.status === 'recovering' && { hold: true }) });
      info.hold = 'interrupted';
      delete info.semanticDisplay;
    }
    if (info.answerMessage?.open && info.answerMessage.turn === turn) {
      info.answerMessage = { ...info.answerMessage, open: false };
    }
    return save({}, { matched: Boolean(matched) });
  }

  if (kind === 'SessionStart' || kind === 'SessionEnd') {
    const task = bound();
    info.closed = kind === 'SessionEnd';
    let restored;
    if (kind === 'SessionEnd') {
      info.endReason = input.reason;
      if (task?.activity === 'active' && !finished.has(task.status) && info.hold !== 'interrupted') {
        info.hold = 'missing_turn_end';
      }
      if (!original?.closed) info.ends = (info.ends ?? 0) + 1;
      if (info.answerMessage) info.answerMessage = { ...info.answerMessage, open: false };
    }
    else {
      requireThat(!task || !['startup', 'fork', 'clear'].includes(input.source),
        'The reported start source cannot resume this task.');
      requireThat(input.source !== 'compact' || !original?.closed, 'A closed session needs a native resume.');
      info.start = key;
      info.startSource = input.source;
      const prior = info.delivery;
      delete info.delivery;
      delete info.endReason;
      if (input.source === 'resume' && task?.activity === 'active' && !finished.has(task.status)) {
        if (info.hold !== 'interrupted') info.hold = 'missing_turn_end';
      }
      if ((input.source === 'compact' || input.source === 'resume' && task?.semantic) && task && !info.hold && !finished.has(task.status)
        && matchesSelection(task, info.selection)) {
        const contract = contracts[task.stage];
        const prepared = task.execution.context;
        const facts = task.nativeFacts ?? prepared.facts;
        const required = requiredMethods(contract, task.track, facts);
        const pins = task.nativeMethods ?? (prior?.task === task.id && digest(prior.facts ?? {}) === digest(facts)
          ? prior.methods : prepared.methods);
        const methods = (pins ?? []).filter(pin => required.some(method => method.id === pin.id));
        if (task.semantic && semantic) {
          if (task.stage === 'feature-intake' && staleProducer(from, task)) {
            return save(additionalContext(kind, { guidance: 'The approved input changed. Resolve the current scope before continuing Feature Intake.' }), { source: input.source });
          }
          const current = inspectContext(task);
          const packet = semanticStagePacket(task, current.facts, current.methods, semantic.readText, contracts[task.stage]);
          if (task.gate?.methodStep) {
            packet.pendingQuestion = receiptAt(from, task.gate.id).record.body.question;
            if (isQuestionRound(task.gate.methodStep)) {
              const answered = new Set(task.responses.filter(item => item.request === task.gate.id)
                .flatMap(item => Object.keys(item.roundAnswers ?? {})));
              packet.pending = grillingQuestionIds(packet.pendingQuestion).filter(label => !answered.has(label));
            }
          }
          return save(delivery(packet, current.methods), { source: input.source });
        }
        const pending = task.status === 'running' ? {} : waitingPacket(from, task, info.answerMessage);
        const result = receiptAt(from, task.result)?.record?.body;
        restored = { ...taskPacket(from, task, contract, facts, methods), ...pending,
          ...(task.gate?.kind === 'acceptance' && result && { pendingArtifacts: result.outputs }),
          ...(methods.length !== required.length && { methodHold: 'Required method locators need review before readiness.' }) };
        info.delivery = restored;
      }
    }
    const closed = kind === 'SessionEnd' && { reason: input.reason, checkpointRevision: from.revision,
      transcriptCoverage: info.transcriptPath ? 'locator_only' : 'missing_locator', auditCompleteness: 'unverified',
      relatedChildren: task ? taskChildren(from, task).map(([child]) => child) : [],
      childPending: Boolean(task && pendingChildren(from, task)) };
    return save(restored ? additionalContext(kind, restored) : {}, { ...closed,
      ...(kind === 'SessionStart' && { source: input.source }) });
  }

  if (kind === 'Stop') {
    let reviewObserved;
    let interviewFeedback;
    if (semantic && info.turn === turn) {
      info.stoppedTurn = turn;
      delete info.figmaDecision;
      delete info.figmaObservation;
      const current = bound();
      const message = input.last_assistant_message?.trim();
      const round = displayedGrillingRound(message);
      if (!info.semanticDisplay && !info.hold && current?.semantic && current.status === 'running'
        && current.activity === 'active' && current.binding.turn === turn && round) {
        try {
          semantic.attempt(() => reportSemantic({ get, apply, semantic, contracts, info, task: current, binding, key,
            proposal: { outcome: 'awaiting_user', round } }));
        } catch (error) {
          interviewFeedback = error instanceof GrillingFormatError ? error.message
            : 'The interview round was not retained. Resolve the applicable method or pending decision, then ask the round again.';
        }
      }
      const display = info.semanticDisplay;
      if (display?.turn === turn) {
        delete info.semanticDisplay;
        const shown = isQuestionRound(display.content.methodStep) ? round : message;
        if (current?.semantic && display.task === current.id && current.status === 'running'
          && shown === display.content.question && !info.hold && !pendingChildren(get(), current)) {
          apply(current.id, 'record_decision', { binding, content: display.content });
        }
      }
      const review = info.reviewDisplay;
      if (review?.turn === turn && current?.result === review.result && !info.hold) {
        const ref = review.display ?? review.brief;
        verify([ref]);
        const text = semantic.readText(ref.path);
        const shown = review.display ? input.last_assistant_message?.trim() === text
          : input.last_assistant_message?.includes(text);
        reviewObserved = Boolean(shown);
        if (shown) info.reviewDisplay = { ...review, shown: true };

      }
    }
    const task = bound();
    const closesAnswer = info.answerMessage?.open && info.answerMessage.turn === turn;
    const methodGate = task?.status === 'waiting_input' && task.gate.methodStep;
    if (closesAnswer && methodGate) delete info.answerMessage;
    else if (closesAnswer) info.answerMessage = { ...info.answerMessage, open: false };
    const decision = methodGate ? receiptAt(get(), task.gate.id) : undefined;
    let observedQuestion = methodGate && !info.closed && !info.hold && info.turn === turn && (task.semantic || !input.stop_hook_active)
      ? methodQuestion(task, get(), input.last_assistant_message) : null;
    let methodHold;
    if (observedQuestion) {
      try {
        verify([task.input, ...decision.record.body.sources]);
      } catch {
        observedQuestion = null;
        methodHold = 'Restore the current sources for the pending Grilling question.';
      }
    }
    if (methodGate && task.activity === 'idle' && observedQuestion && !shownMethodQuestion(from, task, decision)
      && !pendingChildren(from, task)) {
      return save({ systemMessage: ownerPrompt(task) }, { methodQuestion: observedQuestion });
    }
    if (!task || info.closed || info.hold && info.hold !== 'unconfirmed_turn_end'
      || info.turn !== turn || task.binding.turn !== turn || task.activity !== 'active') {
      if (semantic || task || locatorChanged || closesAnswer) return save({}, { matched: false, ...(reviewObserved !== undefined && { reviewObserved }) });
      return {};
    }
    if (info.hold === 'unconfirmed_turn_end') delete info.hold;
    let output = {};
    let stale;
    if (['recovering', 'waiting_acceptance'].includes(task.status)) {
      try {
        inspectContext(task);
      } catch (error) {
        stale = error instanceof ExecutionHold ? `${error.message}. ${error.action}`
          : 'Recheck the exact inputs, artifacts and method pins.';
      }
    }
    if (!stale && !pendingChildren(from, task) && task.status === 'recovering' && !input.stop_hook_active
      && task.attempts < recoveryLimit(from.config, contracts[task.stage])) {
      apply(task.id, 'retry', { binding });
      if (semantic) delete info.stoppedTurn;
      output = { decision: 'block', reason: task.failure.action };
    } else {
      let diagnostic;
      apply(task.id, 'end_turn', { binding, disposition: 'idle', ...(task.status === 'recovering' && { hold: true }) });
      const current = bound();
      if (stale) diagnostic = semantic ? semanticHold : `DAS held the pending gate. ${stale}`;
      else if (current.status === 'blocked') diagnostic = semantic
        ? 'Work is held for the owner to resolve the current blocker.'
        : current.failure?.action ?? 'DAS stopped with a blocker. See pilot native-status.';
      if (diagnostic) output.systemMessage = diagnostic;
    }
    const current = bound();
    const childPending = pendingChildren(get(), current);
    if (childPending) output.systemMessage = 'DAS observed related child work that needs owner reconciliation.';
    const command = !childPending && (!methodGate || observedQuestion) && (ownerPrompt(current)
      ?? ownerGate(current, get().revision + 1, receiptAt(get(), current.result)?.record?.body));
    if (!stale && current.status !== 'running' && command) {
      output.systemMessage = [output.systemMessage, command].filter(Boolean).join('\n');
    }
    if (methodGate && !observedQuestion && !childPending) {
      output.systemMessage = methodHold ?? 'Display the exact recorded Grilling question before requesting an owner answer.';
    }
    if (interviewFeedback) output.systemMessage = interviewFeedback;
    return save(output, { matched: true, continuation: input.stop_hook_active, stale: Boolean(stale),
      ...(reviewObserved !== undefined && { reviewObserved }),
      ...(observedQuestion && { methodQuestion: observedQuestion }) });
  }

  requireThat(!info.closed, 'Session ended. Resume through a native SessionStart before continuing.');
  const oldTask = bound();
  if (oldTask?.activity === 'active' && oldTask.binding.turn !== turn && !finished.has(oldTask.status)) {
    info.hold ??= 'unconfirmed_turn_end';
  }
  const selection = select(input.prompt, stages);
  const wording = input.prompt.trim();
  const named = semantic && ownerStageRequest(wording);
  const namedSuccessor = named && oldTask?.semantic;
  const selectionChoice = info.reviewDisplay?.choice && oldTask?.semantic && oldTask.stage === 'select-ux' && oldTask.status === 'waiting_acceptance'
    && info.reviewDisplay?.result === oldTask.result && wording === `I select ${info.reviewDisplay.choice}`;
  const exactDecline = oldTask?.semantic && ['ux-definition', 'select-ux', 'feature-intake'].includes(oldTask.stage)
    && !finished.has(oldTask.status) && /^i decline further (?:ux )?work[.!]?$/i.test(wording);
  const reviewRequest = oldTask?.semantic && oldTask.gate?.review
    && (experienceStage(oldTask.stage) ? /^check the current revision[.!]?$/i.test(wording)
      : /^check the comparison[.!]?$/i.test(wording));
  const refinement = oldTask?.semantic && ['visual-direction', 'work-scope'].includes(oldTask.stage) && oldTask.status === 'waiting_acceptance'
    && /^please refine: ([\s\S]{1,3600})$/i.exec(wording);
  const localAction = (kind, body = '', target) => ({ kind, task: oldTask.id,
    revision: from.revision, body, wording, ...(target && { target }) });
  const action = ownerAction(input.prompt) ?? (!info.hold && (
    exactDecline ? localAction('decline', wording)
      : reviewRequest ? localAction('review', '', oldTask.gate.target)
        : refinement ? localAction('revise', refinement[1], oldTask.gate.target)
          : namedSuccessor && !named.accept ? null
            : shortOwnerAction(named?.accept || selectionChoice ? 'i accept' : named ? 'start' : input.prompt, from, thread,
              named && !named.accept ? { ...info.selection, stage: named.stage } : info.selection)
  ));
  if (action && (named || selectionChoice)) action.wording = wording;
  if (action?.kind === 'launch' && oldTask?.semantic
    && sessionPolicy(oldTask, taskAt(from, action.task)) === 'same_session') action.compatible = true;
  if (info.hold && !['reconcile', 'child'].includes(action?.kind)) {
    return save({ systemMessage: semantic ? 'The prior turn needs owner reconciliation before work can continue.' : 'DAS held this prompt because the prior turn needs reconciliation. See pilot native-status.' });
  }
  if (action?.kind === 'child') {
    applyOwner(get, apply, action, binding, channel, info.selection, info, verify);
    return save({ systemMessage: 'DAS recorded the owner-declared child assignment and evidence. See pilot native-status.' },
      { childAssignment: action.target });
  }
  info.turn = turn;
  delete info.figmaDecision;
  delete info.figmaObservation;
  delete info.answerMessage;
  const lookup = factLookup && authorizeFactLookup(oldTask, input.prompt, read);
  if (lookup) info.factLookup = { ...lookup, turn, authority: key };
  if (selection?.error) {
    info.selection = null;
    return save({ systemMessage: selection.error });
  }
  if (selection) {
    info.selection = selection;
    info.pendingSelection = !oldTask || finished.has(oldTask.status) || !matchesSelection(oldTask, selection);
  }
  const review = info.reviewDisplay;
  if (semantic && oldTask?.semantic && oldTask.status === 'waiting_acceptance' && !review?.shown
    && review?.result === oldTask.result && matchesSelection(oldTask, info.selection)
    && (!action || ['accept', 'review', 'revise'].includes(action.kind))) {
    inspectContext(oldTask);
    info.reviewDisplay = { ...review, turn };
    return save(additionalContext(kind, {
      guidance: 'Show the exact draft for owner review. Acceptance requires a new owner message after this display.',
      ...(review.display ? { result: semantic.readText(review.display.path) } : { brief: semantic.readText(review.brief.path) }),
    }));
  }
  if (namedSuccessor && named.accept && oldTask.gate?.route
    && contracts[oldTask.stage].routes.find(item => item.code === oldTask.gate.route)?.destination !== named.stage) {
    return save(additionalContext(kind, { guidance: 'The named stage differs from the pending disposition. Clarify before accepting or launching.' }));
  }
  if (action?.kind === 'accept' && semantic?.figma && oldTask?.semantic
    && (oldTask.gate?.review || oldTask.stage === 'select-ux')) {
    requireThat(!namedSuccessor && oldTask.status === 'waiting_acceptance'
      && action.task === oldTask.id && action.revision === from.revision
      && action.target === oldTask.gate.target && info.reviewDisplay?.shown
      && info.reviewDisplay.result === oldTask.result && (oldTask.gate.current || oldTask.stage === 'select-ux'),
    'Confirm only the exact current displayed Figma result. Start successor work separately.');
    info.figmaDecision = { turn, action, result: oldTask.result, authority: key };
    return save(additionalContext(kind, { figmaRead: { arguments: semantic.figma.input,
      guidance: 'Read the current scoped Figma nodes with these exact arguments. Only the hook can record this owner approval.' } }));
  }
  if (action) {
    if (semantic && oldTask?.semantic && action.kind === 'accept'
      && (oldTask.gate?.review || oldTask.stage === 'select-ux')) {
      try {
        semantic.attempt(() => applyOwner(get, apply, action, binding, channel, info.selection, info, verify));
      } catch {
        return save(additionalContext(kind, { guidance: 'Acceptance is held. Confirm the exact displayed result and obtain current scoped comparison readback where applicable.' }));
      }
    } else applyOwner(get, apply, action, binding, channel, info.selection, info, verify);
  }
  if (action?.kind === 'review' || action?.kind === 'revise') {
    delete info.delivery;
  }
  if (action?.kind === 'launch') {
    activeTask = action.task;
    info.pendingSelection = false;
  }
  if (oldTask?.semantic && taskAt(get(), oldTask.id).status === 'completed' && (action?.kind === 'accept' || namedSuccessor)) {
    const accepted = taskAt(get(), oldTask.id);
    const stage = compatibleDestination(accepted);
    if (stage && (!named || named.stage === stage)) {
      const label = stageLabel(stage);
      if (!named && accepted.stage !== 'product-framing') {
        return save(additionalContext(kind, { proposedSuccessor: stage,
          guidance: `The result is accepted. Say “Start ${label}” to authorize this stage in the current conversation.`,
        }));
      }
      let successor;
      try {
        successor = semantic.attempt(() => {
          const prepared = prepareSemanticSuccessor({ get, semantic, task: accepted, thread });
          if (named && prepared.gate.kind === 'launch') {
            applyOwner(get, apply, { kind: 'launch', compatible: true, task: prepared.id,
              revision: get().revision, target: prepared.prepared, body: '', wording }, binding, channel, selection, info, verify);
          }
          return taskAt(get(), prepared.id);
        });
      } catch {
        return save(additionalContext(kind, { guidance: `${label} is held until its current prerequisites can be verified.` }));
      }
      if (successor.status === 'running') {
        activeTask = successor.id;
        info.selection = null;
            info.pendingSelection = false;
        return save(stageContext(bound()));
      }
      return save(additionalContext(kind, {
        guidance: successor.gate.kind === 'input_confirmation' ? `${label} needs exact input confirmation before launch.`
          : `The owner can say “Start ${label}” to authorize the prepared stage in this conversation.`,
      }));
    }
  }
  if (action?.kind === 'inputs' && semantic) return save({ systemMessage: 'The owner confirmed the input. Independent execution still requires launch authorization.' });
  if (action?.kind === 'inputs') return save({ systemMessage: 'DAS confirmed the exact existing approval bindings. See pilot native-status for the separate fresh-session launch.' });
  if (semantic && (!bound() || finished.has(bound().status)) && !action && !namedSuccessor && input.prompt.trim() && input.prompt.length <= 4096) {
    const known = (selection?.stage === 'feature-intake' || !bound() && selection?.stage === 'product-framing') && !selection.task && !selection.scope && selection.objective;
    if (!info.selection || known) {
      const intake = { ref: key, turn, input: semantic.retain(input.prompt, 'framing-input'), classifiable: !known };
      info.intake = intake;
      if (known) {
        apply(thread, 'native_session', info);
        const open = selection.stage === 'product-framing' ? openFraming : openFeatureIntake;
        const task = open({ get, apply, semantic, info, binding, objective: selection.objective, intake });
        activeTask = task.id;
        return save(stageContext(task), { intake: key });
      }
      return save(additionalContext(kind, { guidance: 'Use select_stage for the current ordinary request if it needs stage classification. A new product request can open Product Framing. A request to improve, extend or fix an existing product can open collaborative Feature Intake in this conversation. Wait for the confirmed stage before doing stage work.' }),
        { intake: key });
    }
  }
  let task = bound();
  const chosen = info.selection;
  const mismatch = task && !matchesSelection(task, chosen);
  let packet;
  if (task?.status === 'waiting_input' && !mismatch && !selection && !action
    && (!task.gate.methodStep || shownMethodQuestion(get(), task, receiptAt(get(), task.gate.id))) &&
    input.prompt.trim() && input.prompt.length <= 4096) {
    info.answerMessage = { ref: key, task: task.id, request: task.gate.id, turn, wording: input.prompt, open: true };
  }
  if (task?.semantic && info.answerMessage && (decisionStage(task.stage) && task.gate?.methodStep === 'design_choice'
    || task.stage === 'work-scope' && task.gate?.methodStep === 'ordered_scope'
    || task.stage === 'engineering-contracts' && task.gate?.methodStep === 'tdd_seam')) {
    const request = task.gate.id;
    const alternatives = receiptAt(get(), request).record.body.alternatives;
    const choice = alternatives.find(item => wording === `I choose ${item}`);
    const deferred = task.stage === 'select-ux' && wording === 'I defer selection';
    if (choice || deferred) {
      apply(task.id, 'answer', { request, response: wording, ...(choice ? { choice } : { disposition: 'deferred' }) },
        { ...channel, via: 'native-owner', actor: from.config.owner, wording, binding, message: key });
      delete info.answerMessage;
      apply(task.id, 'resume_turn', { previous: task.binding, turn });
      if (task.gate.methodStep === 'ordered_scope') return save(additionalContext(kind,
        { guidance: 'The owner disposition is recorded against the exact draft. Resolve the missing decisions or revise the assumptions before proposing scope acceptance.' }));
      return save(additionalContext(kind, { guidance: choice ? 'The exact owner choice is recorded. Preserve it and assess the applicable disposition.'
        : 'The owner deferred selection. Record selection_unavailable and preserve the compared alternatives.' }));
    }
  }
  if (task?.semantic && !mismatch && !selection && !action && info.answerMessage
    && task.gate?.methodStep === 'grilling_confirmation' && confirmsGrillingReport(input.prompt)) {
    const { ref, request } = info.answerMessage;
    const answerId = apply(task.id, 'answer', { request, response: input.prompt, choice: 'Confirm shared understanding' },
      { ...channel, via: 'native-owner', actor: from.config.owner, wording: input.prompt, binding, message: ref });
    receiptAt(get(), answerId).answerSubmission = key;
    delete info.answerMessage;
    apply(task.id, 'resume_turn', { previous: task.binding, turn });
    return save(additionalContext(kind, { guidance: task.stage === 'ux-definition'
        ? 'The owner confirmed the displayed shared understanding. Prepare the substantive UX result for exact review.'
        : task.stage === 'product-framing'
          ? 'The owner confirmed the displayed shared understanding. Prepare the substantive product brief for review.'
          : 'The owner confirmed the displayed shared understanding. Prepare the applicable design outcome for exact review.' }));
  }
  if (semantic && task && !task.semantic && !mismatch) {
    return save(additionalContext(kind, { guidance: 'This assignment was prepared with operator execution. Ask the owner to resume through its prepared path.' }));
  }
  if (task?.status === 'running' && !mismatch) {
    if (pendingChildren(get(), task)) {
      return save({ systemMessage: 'DAS held this turn pending owner reconciliation of related child work.' });
    }
    if (task.binding.turn !== turn) {
      apply(task.id, 'resume_turn', { previous: task.binding, turn });
      task = bound();
    }
    const { methods, facts } = inspectContext(task);
    if (task.semantic) {
      if (info.delivery?.task === task.id && info.delivery.stage === task.stage) return save();
      return save(delivery(semanticStagePacket(task, facts, methods, semantic.readText, contracts[task.stage]), methods));
    }
    packet = taskPacket(from, task, contracts[task.stage], facts, methods);
  } else if (task && !mismatch && !finished.has(task.status)) {
    if (task.gate?.kind === 'question') inspectContext(task);
    if (task.semantic) {
      const question = receiptAt(get(), task.gate?.id)?.record?.body.question;
      if (info.answerMessage && isQuestionRound(task.gate?.methodStep)) {
        const answered = new Set(task.responses.filter(item => item.request === task.gate.id)
          .flatMap(item => Object.keys(item.roundAnswers ?? {})));
        return save(additionalContext(kind, { pending: grillingQuestionIds(question).filter(label => !answered.has(label)),
          guidance: 'If the current user message clearly answers the displayed round, use report_outcome interpret_answer with distinct verbatim excerpts. Clarify ambiguity without treating it as approval.',
          ...(task.stage === 'ux-definition' && { deferral: 'When the owner explicitly says the decision is unavailable, report ux_issue decision_unavailable with the exact owner_excerpt. Keep any still-open decision unresolved.' }) }));
      }
      if (info.answerMessage && ['ordered_scope', 'design_choice', 'tdd_seam'].includes(task.gate?.methodStep)) return save(additionalContext(kind,
        { guidance: 'The current owner reply does not explicitly choose a displayed option. Ask for clarification.' }));
      if (info.answerMessage && task.gate?.methodStep === 'grilling_confirmation') return save(additionalContext(kind,
        { guidance: 'The owner has not clearly confirmed the summary. Clarify the feedback or ask for explicit confirmation.' }));
      return save();
    }
    packet = waitingPacket(get(), task, info.answerMessage);
    if (task.gate?.methodStep && !shownMethodQuestion(get(), task, receiptAt(get(), task.gate.id))) {
      packet.answerAction = 'Display the exact recorded Grilling question as the final reply. Wait for the owner answer.';
    }
  } else if (semantic && chosen) {
    return save(additionalContext(kind, { guidance: 'The selected assignment requires owner preparation or authorization before work can begin.' }));
  } else if (semantic && !task) {
    return save(additionalContext(kind, { guidance: 'No stage is assigned. Ask for a bounded product request.' }));
  } else if (chosen) {
    packet = { selection: chosen, status: contracts[chosen.stage] ? 'proposal' : 'held',
      action: contracts[chosen.stage] ? 'Prepare exact prerequisites with pilot prepare. Wait for the separate owner launch.'
        : 'This workflow stage has no executable contract.' };
  } else if (!task) {
    packet = {
      status: 'unbound',
      action: 'Use the workflow router to propose a stage from the request. If preparation is in scope, follow “Prepare an assignment in Codex” in the guide and pass one JSON object on stdin to the supplied argv from the product root. Surface any blocker or show the returned ownerAction and wait.',
      prepare: { argv: [process.execPath, pilotCli, 'pilot', 'prepare'], thread, guide: prepareGuide },
    };
  }
  if (task?.status === 'completed' && !mismatch && ['accept', 'handoff', 'deliver'].includes(action?.kind)) {
    packet = { task: task.id, stage: task.stage, status: 'completed', ...nextPrompt(task) };
  } else if (task?.status === 'completed' && task.next && !mismatch && !info.pendingSelection) {
    packet = { task: task.id, stage: task.stage, status: 'completed', ...nextPrompt(task) };
  }
  if (semantic && task?.semantic && task.status === 'declined') {
    return save(additionalContext(kind, { guidance: 'The owner declined further work. The assignment is closed.' }));
  }
  if (semantic && task?.semantic && task.status === 'completed') {
    if (task.stage === 'product-framing' && task.next?.code === 'brief_for_ux') return save();
    const stage = compatibleDestination(task);
    const separate = !stage && semanticStage(task.next.destination);
    return save(additionalContext(kind, { guidance: stage
      ? `The result is recorded. The owner may authorize the next stage by saying “Start ${stageLabel(stage)}”.`
      : semanticStage(task.next.destination)
        ? 'The result is recorded. The proposed successor needs its own exact inputs and owner launch authorization.'
        : 'The assignment reached its terminal disposition.',
      proposedSuccessor: task.next.destination, disposition: task.next.handoff,
      ...(separate && { editableHandoff: `stage: ${task.next.destination}\nscope: ${task.scope}\n${task.next.handoff === 'same_stage_feedback'
        ? task.objective : receiptAt(from, task.result).record.body.handoff.slice(0, 1200)}\nSource assignment: ${task.id}.` }) }));
  }
  const prior = info.delivery;
  const previous = packet?.task === prior?.task && packet?.status === prior?.status ? prior : undefined;
  const delta = packet && (!previous || digest(previous) !== digest(packet))
    ? Object.fromEntries(Object.entries(packet).filter(([name, value]) => !previous || !Object.hasOwn(previous, name)
      || digest(value) !== digest(previous[name]))) : null;
  if (packet) info.delivery = packet;
  else delete info.delivery;
  if (!delta || !Object.keys(delta).length) {
    if (action?.kind === 'correct') return save({ systemMessage: 'Owner authorized a new same-task correction cycle.' });
    if (action?.kind === 'recover') return save({ systemMessage: 'Owner supplied exact evidence. The same task can continue.' });
    return save();
  }
  const command = task && !mismatch && !pendingChildren(get(), task)
    && (!task.gate?.methodStep || shownMethodQuestion(get(), task, receiptAt(get(), task.gate.id)))
    && (ownerPrompt(task) ?? ownerGate(task, get().revision + 1, receiptAt(get(), task.result)?.record?.body));
  const context = { ...delta, ...(command && { ownerPrompt: command }) };
  return save(additionalContext(kind, context), { ...(selection && { selection: {
    stage: selection.stage, task: selection.task ?? null, scope: selection.scope ?? null } }) });
}
