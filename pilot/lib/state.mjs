import { archivedThreadTask, canRollover, copyHistory, receiptAt, receiptLimit, sessionAt, taskAt, activeTasks, outputTasks, successorTasks } from './checkpoint-history.mjs';
import { experienceStage } from './semantic-experience.mjs';
import { continuityAcceptance } from './semantic-continuity.mjs';
import { semanticStage } from './session-policy.mjs';
import { observationFiles, recordedResult } from './record-evidence.mjs';
import { ExecutionHold } from './execution.mjs';
import { sameReview } from './figma-review.mjs';
import { challengedInput, assignmentRefs, workflowProducers, workflowReadiness } from './workflow-bindings.mjs';
import { pilotStages } from './contracts.mjs';
import { assertCurrent, resultRoute, routeFor, validateResult } from './results.mjs';
import { assertDecisionSources, confirmsGrillingReport, decisionResponse, decisionSources, grillingQuestionIds, recordEntry } from './records.mjs';
import { shownMethodQuestion } from './native-methods.mjs';
import { isAbsolute, resolve as resolvePath } from 'node:path';
import { sessionPolicy } from './session-policy.mjs';
import { digest, id, note, ref, requireThat, sha, shape } from './validation.mjs';

const terminal = new Set(['completed', 'declined', 'cancelled']);
const depth = ['routine', 'standard', 'major'];
const authorities = {
  execution_failed: 'fixture-runtime', record_decision: 'agent', record_result: 'agent', fixture_observe: 'fixture-runtime',
  prepare: 'agent', wait: 'agent', result: 'agent', check_failed: 'agent', retry: 'agent',
  grant: 'fixture-owner', answer: 'fixture-owner', accept: 'fixture-owner', revise: 'fixture-owner',
  decline: 'fixture-owner', cancel: 'fixture-owner', recover_evidence: 'fixture-owner',
  start: 'fixture-runtime', end_turn: 'fixture-runtime', resume_turn: 'fixture-runtime',
  native_session: 'native-runtime', native_method_read: 'native-runtime', native_tool_observe: 'native-runtime', native_check_observe: 'native-check', native_facts: 'agent',
  reconcile_turn: 'native-owner', confirm_inputs: 'fixture-owner', refresh_review: 'fixture-owner',
};
const legal = {
  waiting_launch: ['confirm_inputs', 'grant', 'start', 'cancel', 'decline'],
  running: ['native_method_read', 'native_tool_observe', 'execution_failed', 'record_decision', 'record_result', 'fixture_observe', 'native_check_observe', 'native_facts', 'wait', 'result', 'check_failed', 'cancel', 'decline'],
  waiting_input: ['answer', 'cancel', 'decline'],
  waiting_acceptance: ['refresh_review', 'accept', 'revise', 'decline', 'cancel'],
  recovering: ['retry', 'cancel', 'decline'],
  blocked: ['recover_evidence', 'cancel', 'decline'],
};

export function createState(config) {
  shape(config, ['enabled', 'project', 'mode', 'owner', 'candidate'], ['fixture', 'recording', 'execution', 'native', 'semantic']);
  requireThat(config.recording === undefined || config.recording === true, 'Invalid recording configuration');
  if (config.execution !== undefined) {
    shape(config.execution, config.native ? ['runner', 'path'] : ['runner'], [], 'Execution policy');
    sha(config.execution.runner);
    requireThat(config.recording === true, 'Execution requires recording');
  }
  requireThat(config.enabled === true, 'Pilot must be explicitly enabled');
  requireThat(['candidate', 'fixture'].includes(config.mode), 'Unknown pilot mode');
  id(config.project, 'project');
  id(config.owner, 'owner');
  sha(config.candidate);
  if (config.mode === 'fixture') id(config.fixture, 'fixture namespace');
  else requireThat(!Object.hasOwn(config, 'fixture'), 'Fixture namespace cannot enter candidate mode');
  if (config.native !== undefined) {
    requireThat(config.native === 'codex-0.172.0' && config.mode === 'candidate' && config.execution,
      'Native execution requires a fresh Codex 0.172.0 candidate checkpoint');
    requireThat(typeof config.execution.path === 'string' && config.execution.path.startsWith('/')
      && config.execution.path.length <= 4096, 'Use an absolute owner-pinned runner path');
  }
  if (config.semantic !== undefined) {
    shape(config.semantic, ['product']);
    const { product } = config.semantic;
    requireThat(config.native && typeof product === 'string' && product.length <= 4096
      && isAbsolute(product) && resolvePath(product) === product, 'Use a canonical product binding for semantic execution');
  }
  return { version: config.native ? 2 : 1, config: structuredClone(config), revision: 0, tasks: {}, receipts: {},
    ...(config.native && { sessions: {} }) };
}

export function taskForThread(state, thread) {
  const info = sessionAt(state, thread);
  const current = taskAt(state, info?.task);
  if (current?.binding?.thread === thread) return current;
  return Object.values(state.tasks).findLast(task => task.binding?.thread === thread)
    ?? taskAt(state, archivedThreadTask(state, thread));
}

export function inspect(state, thread, intent, observed) {
  if (thread !== null) id(thread, 'thread');
  const task = taskForThread(state, thread);
  if (intent === undefined) return task ? structuredClone(task) : null;

  shape(intent, ['kind'], ['entry', 'stage']);
  const proposal = task?.gate?.kind === 'question' ? receiptAt(state, task.gate.id)?.record : null;
  const gate = proposal?.kind === 'decision' ? { ...task.gate, question: proposal.body.question } : task?.gate;
  const base = task ? { task: task.id, status: task.status, activity: task.activity, gate,
    blocker: task.blocker, next: task.next } : { task: null };
  if (task && staleProducer(state, task) && intent.kind !== 'new_task') {
    return { ...base, action: 'hold', producer: staleProducer(state, task), blocker: 'Accepted upstream revision was superseded.' };
  }
  if (task && observed && (!terminal.has(task.status) || (state.config.recording && task.acceptance))) {
    const stale = taskArtifacts(task, state).find(artifact => observed[artifact.path] !== artifact.sha256);
    if (stale) {
      base.blocker = `Missing or stale ${stale.kind} at ${stale.path}`;
      base.producer = artifactProducer(task, state, stale);
      if (intent.kind !== 'new_task') return structuredClone({ ...base, action: 'hold' });
    }
  }
  if (intent.kind === 'new_task') {
    const entries = { greenfield: 'product-framing', feature: 'feature-intake', defect: 'maintenance', drift: 'maintenance' };
    const stage = Object.hasOwn(entries, intent.entry) ? entries[intent.entry] : null;
    return structuredClone({ ...base, action: stage ? 'propose' : 'clarify', stage });
  }
  if (intent.kind === 'assigned') {
    return structuredClone({ ...base, action: pilotStages.includes(intent.stage) && intent.stage === task?.stage
      && task.status === 'running' && task.activity === 'active' ? 'continue' : 'hold' });
  }
  if (!task) return { ...base, action: 'clarify' };
  if (intent.kind === 'answer_question' && task.status === 'waiting_input') {
    return structuredClone({ ...base, action: 'await_bound_owner_response' });
  }
  if (['cancel', 'request_revision'].includes(intent.kind)) {
    return structuredClone({ ...base, action: 'await_bound_owner_control' });
  }
  if (intent.kind === 'continue') {
    return structuredClone({ ...base, action: task.status === 'running' && task.activity === 'active' ? 'continue' : 'hold' });
  }
  return structuredClone({ ...base, action: 'clarify' });
}

function authenticate(config, type, channel) {
  const via = authorities[type];
  requireThat(Object.hasOwn(authorities, type), 'Unknown pilot event type');
  if (config.native && channel?.via?.startsWith('native-')) {
    const permitted = {
      'native-owner': via === 'fixture-owner' || ['retry', 'reconcile_turn', 'native_session'].includes(type),
      'native-runtime': ['native_session', 'native_method_read', 'native_tool_observe', 'start', 'end_turn', 'resume_turn', 'retry'].includes(type)
        || config.semantic && ['prepare', 'record_decision', 'native_facts', 'accept'].includes(type),
      'native-check': ['native_check_observe', 'execution_failed'].includes(type),
    };
    requireThat(permitted[channel.via], 'Wrong native authority for event');
    shape(channel, ['via', 'source', 'actor'], channel.via === 'native-owner' ? ['wording', 'binding', 'message'] : []);
    requireThat(channel.actor === (channel.via === 'native-owner' ? config.owner : 'codex')
      && channel.source === (channel.via === 'native-check' ? 'pinned-node-runner' : config.native), 'Invalid native provenance');
    if (channel.via === 'native-owner') {
      note(channel.wording, 'native owner wording');
      shape(channel.binding, ['thread', 'turn']);
      id(channel.binding.thread, 'owner thread');
      id(channel.binding.turn, 'owner turn');
      if (channel.message !== undefined) id(channel.message, 'native message');
    }
    return;
  }
  requireThat(channel?.via === via, `Event requires ${via} channel`);
  requireThat(!via.startsWith('native-'), 'Native events require the native integration');
  requireThat(!(config.native && type === 'retry'), 'Native correction requires Stop or an exact owner action');
  if (via === 'agent') {
    shape(channel, ['via']);
    return;
  }
  requireThat(config.mode === 'fixture', 'Native owner and runtime surfaces are held in candidate mode');
  shape(channel, ['via', 'fixture', 'actor', 'source']);
  requireThat(channel.fixture === config.fixture && channel.source === 'offline-driver', 'Wrong fixture or source');
  id(channel.actor, 'fixture actor');
  if (via === 'fixture-owner') requireThat(channel.actor === config.owner, 'Wrong owner actor');
}

function prepare(state, event, contracts, observed) {
  const data = event.data;
  const contract = Object.hasOwn(contracts, data?.stage) ? contracts[data.stage] : null;
  requireThat(contract, 'Stage is outside the pilot workflow');
  shape(data, ['stage', 'objective', 'scope', 'track', 'depth', 'input', 'lane'],
    ['predecessor', ...(state.config.execution ? ['execution'] : []), ...(state.config.native ? ['revisit', 'selectedOverride', ...(state.config.semantic ? ['semantic'] : [])] : []),
      ...(contract.version === 2 ? ['mode', 'prerequisites'] : []),
      ...(data.semantic && data.stage === 'feature-intake' ? ['intakeContext', 'intakeIssue'] : []),
      ...(state.config.native && contract.stage === 'ux-definition' ? ['inputEvidence'] : [])]);
  if (data.semantic !== undefined) {
    requireThat(data.semantic === true && event.mode === 'candidate' && semanticStage(data.stage), 'Unsupported semantic task');
  }
  if (state.config.execution) {
    shape(data.execution, ['context'], ['source', ...(state.config.native ? ['preparedIn'] : [])], 'Prepared execution');
    if (data.execution.preparedIn !== undefined) id(data.execution.preparedIn, 'preparation session');
    shape(data.execution.context, ['version', 'facts', 'instructions', 'methods'], [], 'Prepared execution context');
    requireThat(data.execution.context.version === 1 && Array.isArray(data.execution.context.methods), 'Invalid execution context');
  }
  requireThat(taskAt(state, event.task) === undefined, 'Task already exists');
  note(data.objective, 'objective');
  id(data.scope, 'scope');
  id(data.lane, 'lane');
  if (data.intakeContext !== undefined)
    requireThat(['current', 'unavailable', 'stale', 'ambiguous'].includes(data.intakeContext), 'Invalid intake context');
  if (data.intakeIssue !== undefined) requireThat(['request', 'failure'].includes(data.intakeIssue), 'Invalid intake issue');
  requireThat(['greenfield', 'existing'].includes(data.track) && depth.includes(data.depth), 'Invalid work track or depth');
  ref(data.input, contract.input?.kind);
  const readiness = contract.version === 2 && workflowReadiness(state, data, contract);
  assertCurrent(assignmentRefs(data), observed);
  if (contract.version === 2) {
    for (const producer of workflowProducers(data)) {
      requireThat(!staleProducer(state, taskAt(state, producer)), 'The producer has a superseded input');
      assertCurrent(taskArtifacts(taskAt(state, producer), state), observed);
    }
  }
  // Collaborative intake may inspect settled intent while a different assignment still awaits launch.
  // That assignment and any intake successor retain the normal lane checks and launch authority.
  requireThat(!activeTasks(state).some(task => !terminal.has(task.status)
    && task.scope === data.scope && task.lane === data.lane
    && !(data.semantic && data.stage === 'feature-intake' && data.intakeContext === 'current'
      && task.status === 'waiting_launch' && !task.grant)), 'Conflicting active lane');
  if (data.selectedOverride !== undefined) {
    const selection = sessionAt(state, data.execution?.preparedIn)?.selection;
    requireThat(data.selectedOverride === true && selection?.stage === data.stage
      && (!selection.task || [event.task, data.revisit].includes(selection.task))
      && (!selection.scope || selection.scope === data.scope), 'Override requires the explicit current owner stage selection');
  }
  if (data.revisit !== undefined) {
    id(data.revisit, 'revisited task');
    const previous = taskAt(state, data.revisit);
    requireThat((previous?.acceptance || previous?.inheritedApproval) && !previous.supersededBy && previous.stage === data.stage
      && previous.scope === data.scope && previous.track === data.track && previous.lane === data.lane
      && previous.predecessor === data.predecessor, 'Revisit requires the current accepted iteration in the same scope, lane and producer');
  }
  const existingApproval = contract.stage === 'ux-definition' && Object.hasOwn(data, 'inputEvidence');
  if (existingApproval) {
    requireThat(!Object.hasOwn(data, 'predecessor'), 'Choose a managed producer or existing approval evidence');
    ref(data.inputEvidence, 'evidence');
    requireThat(!outputTasks(state, data.input.path).some(prior => currentResult(state, prior)?.outputs
      ?.some(output => output.path === data.input.path)), 'Managed product brief requires its exact producer');
  } else if (contract.input?.readiness === 'approved') {
    id(data.predecessor, 'approved input producer');
    const prior = taskAt(state, data.predecessor);
    requireThat(prior?.status === 'completed' && !prior.supersededBy && (prior.next?.destination === data.stage || data.selectedOverride)
      && prior.scope === data.scope && prior.track === data.track && prior.acceptance
      && (state.config.recording ? currentResult(state, prior).outputs : prior.acceptance.outputs)
        .some(output => digest(output) === digest(data.input)),
    'Approved input must match the current producer, scope and exact artifact');
    if (state.config.recording) assertCurrent(taskArtifacts(prior, state), observed);
    requireThat(!successorTasks(state, prior.id).some(task => task.predecessor === prior.id
      && !['declined', 'cancelled'].includes(task.status)
      && (!data.revisit || (!terminal.has(task.status) || (!task.supersededBy && task.id !== data.revisit)))),
    'Producer already has a UX successor');
  } else if (contract.version === 1) {
    requireThat(!Object.hasOwn(data, 'predecessor'), 'Framing input does not use a pilot predecessor');
  }
  const prepared = digest({ ...data, task: event.task, config: state.config, contract: contract.sha256 });
  return { ...structuredClone(data), id: event.task, contract: contract.sha256, prepared,
    ...(readiness?.inherited && { inputConfirmation: { ...readiness.inherited, inheritedFrom: data.predecessor } }),
    status: 'waiting_launch', activity: 'unbound', binding: null, grant: null,
    gate: { kind: readiness?.needsConfirmation || existingApproval ? 'input_confirmation' : 'launch', target: prepared }, blocker: null, next: null,
    result: null, acceptance: null, attempts: 0, responses: [] };
}

function session(data, task, allowEnded = false) {
  shape(data, ['thread', 'turn']);
  id(data.thread, 'thread');
  id(data.turn, 'turn');
  requireThat(task.binding?.thread === data.thread && task.binding?.turn === data.turn, 'Wrong task/thread/turn binding');
  requireThat(allowEnded || task.activity === 'active', 'Current turn is not active');
}

function provenance(event, channel) {
  return { event: event.id, revision: event.expectedRevision, actor: channel.actor, source: channel.source,
    ...(channel.fixture && { fixture: channel.fixture }),
    ...(channel.wording && { wording: channel.wording, binding: channel.binding }),
    ...(channel.message && { message: channel.message }) };
}

export function recoveryLimit(config, contract) {
  return config.native ? Math.min(1, contract.recoveryLimit) : contract.recoveryLimit;
}

export function staleProducer(state, task, origin = task.id) {
  const challenge = challengedInput(state, task, origin);
  if (challenge) return challenge;
  for (const producerId of workflowProducers(task)) {
    const producer = taskAt(state, producerId);
    const bindings = task.prerequisites?.filter(item => item.producer === producerId).map(item => item.artifact) ?? [task.input];
    if (producer.supersededBy) {
      const current = taskAt(state, producer.supersededBy);
      if (!bindings.length || bindings.some(binding => !currentResult(state, current).outputs.some(output =>
        digest(output) === digest(binding)))) return producer.id;
    }
    const stale = staleProducer(state, producer, origin);
    if (stale) return stale;
  }
  return null;
}

function resolve(task, route) {
  task.next = { ...route, execution: 'proposal-only' };
}

function currentResult(state, task) {
  if (typeof task.result !== 'string') return task.result;
  return receiptAt(state, task.result).record.body;
}

function applyEvent(state, task, event, channel, contract, observed, at) {
  const { type, data } = event;
  const ownerCorrection = type === 'retry' && task.status === 'blocked'
    && channel.via === 'native-owner' && task.failure?.correctable;
  requireThat(type === 'end_turn' || (!terminal.has(task.status)
    && (['resume_turn', 'reconcile_turn'].includes(type) || ownerCorrection || legal[task.status].includes(type))), 'Illegal pilot task transition');

  switch (type) {
    case 'confirm_inputs':
      shape(data, ['prepared']);
      requireThat(task.gate.kind === 'input_confirmation' && data.prepared === task.prepared,
        'Existing approval evidence confirmation must bind the exact prepared assignment');
      assertCurrent(taskArtifacts(task, state), observed);
      task.inputConfirmation = { ...provenance(event, channel), target: task.prepared };
      task.gate = { kind: 'launch', target: task.prepared };
      break;
    case 'grant':
      shape(data, ['prepared']);
      requireThat(task.gate.kind === 'launch' && task.grant === null && data.prepared === task.prepared, 'Grant already reserved or prepared digest mismatch');
      assertCurrent(assignmentRefs(task), observed);
      task.grant = { ...provenance(event, channel), target: data.prepared, status: 'reserved' };
      break;
    case 'start': {
      shape(data, ['binding'], ['grant', ...(task.semantic ? ['intake'] : [])]);
      shape(data.binding, ['thread', 'turn']);
      id(data.binding.thread, 'thread');
      id(data.binding.turn, 'turn');
      const prior = taskForThread(state, data.binding.thread);
      if (data.intake !== undefined) {
        requireThat(task.semantic && (task.stage === 'product-framing' || task.stage === 'feature-intake'
          && task.mode === 'intake' && task.input.kind === 'requested-change'
          && task.prerequisites.every(({ artifact, producer, readiness }) => digest(artifact) === digest(task.input)
            || task.intakeContext === 'current' && producer && readiness === 'approved'
            && taskAt(state, producer)?.scope === task.scope))
          && (!prior || task.stage === 'feature-intake' && terminal.has(prior.status)) && !task.grant && !data.grant
          && task.gate.kind === 'launch' && task.execution.preparedIn === data.binding.thread
          && data.intake === sessionAt(state, data.binding.thread)?.intake?.ref, 'Bound product intake required');
        task.intake = data.intake;
      } else {
        requireThat(task.grant?.status === 'reserved' && task.grant.event === data.grant, 'Exact reserved grant required');
        requireThat(!prior || sessionPolicy(prior, task) === 'same_session', 'Fresh thread required');
        task.grant.status = 'consumed';
      }
      assertCurrent(assignmentRefs(task), observed);
      task.binding = structuredClone(data.binding);
      task.usedTurns = [data.binding.turn];
      task.activity = 'active';
      task.status = 'running';
      task.gate = null;
      break;
    }
    case 'end_turn':
      shape(data, ['binding', 'disposition'], channel.via === 'native-runtime' ? ['hold'] : []);
      session(data.binding, task);
      requireThat(['idle', 'interrupted'].includes(data.disposition), 'Invalid turn disposition');
      if (data.hold === true && task.status === 'recovering') task.status = 'blocked';
      task.activity = data.disposition;
      break;
    case 'resume_turn':
      shape(data, ['previous', 'turn'], task.semantic && task.stage === 'ux-definition' && channel.via === 'native-runtime' ? ['deferral'] : []);
      session(data.previous, task, true);
      id(data.turn, 'turn');
      const deferral = data.deferral;
      if (deferral) {
        shape(deferral, ['request', 'message', 'wording', 'excerpt']);
        const observedReply = receiptAt(state, deferral.message);
        const answer = sessionAt(state, task.binding.thread)?.answerMessage;
        requireThat(task.status === 'waiting_input' && task.activity === 'idle'
          && task.gate.id === deferral.request && observedReply?.hook?.turn === data.turn
          && observedReply.hook.kind === 'UserPromptSubmit' && observedReply.hook.task === task.id
          && answer?.open && answer.ref === deferral.message && answer.wording === deferral.wording,
        'Deferral must bind the current pending question and observed owner message');
        note(deferral.excerpt, 'owner deferral excerpt');
        requireThat(deferral.wording.includes(deferral.excerpt), 'Deferral requires verbatim owner wording');
        task.unresolvedDecision = structuredClone(deferral);
        task.status = 'running';
        task.gate = null;
      }
      requireThat(task.status === 'running' && ['idle', 'interrupted'].includes(task.activity)
        && !task.usedTurns.includes(data.turn), 'Resume requires an unblocked same task and a fresh turn');
      assertCurrent(assignmentRefs(task), observed);
      task.binding.turn = data.turn;
      task.usedTurns.push(data.turn);
      task.activity = 'active';
      break;
    case 'reconcile_turn':
      shape(data, ['previous']);
      session(data.previous, task, true);
      requireThat(sessionAt(state, task.binding.thread)?.hold, 'No continuity hold for this turn');
      if (task.status === 'recovering') task.status = 'blocked';
      task.activity = 'idle';
      break;
    case 'record_decision': {
      session(data.binding, task);
      assertDecisionSources(data.content, task, observed);
      task.status = 'waiting_input';
      task.gate = { kind: 'question', id: event.id,
        ...(data.content.methodStep && { methodStep: data.content.methodStep }) };
      return recordEntry(state, task, event, channel, at, 'decision', data.content);
    }
    case 'wait':
      shape(data, ['binding', 'question']);
      session(data.binding, task);
      note(data.question, 'pending question');
      task.status = 'waiting_input';
      task.gate = { kind: 'question', id: event.id, question: data.question };
      break;
    case 'answer': {
      requireThat(data.request === task.gate.id, 'Wrong pending owner question');
      const decision = receiptAt(state, task.gate.id);
      const proposal = decision?.record;
      let roundAnswers;
      let roundComplete;
      if (proposal?.kind === 'decision') {
        if (state.config.native && proposal.body.methodStep && !shownMethodQuestion(state, task, decision)) {
          throw new ExecutionHold('native_method_question_not_displayed', task.gate.id,
            'Display the exact recorded Grilling question and wait for the owner answer.',
            'The pending question has no matching display receipt');
        }
        roundAnswers = decisionResponse(data, proposal.body);
        if (state.config.native && proposal.body.methodStep && Object.hasOwn(data, 'roundAnswers')) {
          requireThat(channel.via === 'native-owner' && channel.wording === data.response && channel.message,
            'Grilling quotes must be bound to an observed owner reply');
        }
        if (state.config.native && proposal.body.methodStep === 'grilling_confirmation' && channel.wording === data.response) {
          if (data.choice !== 'Confirm shared understanding' || !confirmsGrillingReport(data.response)) {
            throw new ExecutionHold('native_method_confirmation_ambiguous', task.gate.id,
              'Ask the owner whether they confirm the displayed report.', 'The owner reply does not clearly confirm the report');
          }
        }
        if (roundAnswers) {
          const answered = new Set(task.responses.filter(response => response.request === data.request)
            .flatMap(response => Object.keys(response.roundAnswers ?? {})));
          roundComplete = grillingQuestionIds(proposal.body.question).every(id => answered.has(id) || Object.hasOwn(roundAnswers, id));
        }
        assertDecisionSources(proposal.body, task, observed);
      } else {
        shape(data, ['request', 'response'], ['rationale']);
      }
      note(data.response, 'owner response');
      if (Object.hasOwn(data, 'rationale')) note(data.rationale, 'owner rationale');
      assertCurrent(assignmentRefs(task), observed);
      task.responses.push({ ...structuredClone(data), ...(roundAnswers && { roundAnswers, roundComplete }),
        ...provenance(event, channel), ...(proposal ? { at } : {}) });
      if (roundComplete === false) break;
      task.status = 'running';
      task.gate = null;
      break;
    }
    case 'native_facts':
      requireThat(state.config.native, 'Native task facts require native configuration');
      shape(data, ['binding', 'facts'], ['methods']);
      session(data.binding, task);
      task.nativeFacts = data.facts;
      if (data.methods !== undefined) task.nativeMethods = data.methods;
      break;
    case 'native_tool_observe':
    case 'native_method_read':
      session(data.binding, task);
      requireThat(data.prepared === task.prepared, 'Native method read belongs to a different assignment');
      break;
    case 'native_check_observe':
    case 'fixture_observe': {
      session(data.binding, task);
      assertCurrent([task.input, ...observationFiles(data, contract, type === 'native_check_observe')], observed);
      const { binding, ...body } = data;
      return recordEntry(state, task, event, channel, at, 'observation', body);
    }
    case 'record_result':
    case 'result': {
      if (contract.version === 2) workflowReadiness(state, task, contract);
      session(data.binding, task);
      const managed = type === 'record_result' ? recordedResult(state, task, data, contract) : null;
      const result = managed?.result ?? data;
      if (managed) assertCurrent(managed.refs, observed);
      const route = validateResult(result, task, contract, observed);
      delete task.failure;
      task.next = null;
      task.result = managed ? event.id : structuredClone(data);
      if (result.review) {
        const refresh = task.reviewRefresh;
        const current = Boolean(refresh && sameReview(refresh.review, result.review));
        if (refresh) requireThat(result.review.capturedAt > refresh.at, 'Figma readback must be captured after the owner requested it');
        task.status = 'waiting_acceptance';
        task.gate = { kind: 'acceptance', target: digest({ event: event.id, route: route.code,
          outputs: result.outputs, review: result.review }), route: route.code, review: result.review, current };
        if (refresh && !current) task.gate.revisedFrom = refresh.target;
        delete task.reviewRefresh;
      } else if (route.code === 'delivery_disposition' && contract.gates.includes('exact_release_authority')) {
        requireThat(state.config.execution && managed, 'Release requires a recorded passing scoped check');
        task.status = 'waiting_acceptance';
        task.gate = { kind: 'release_authority', route: route.code, material: result.facts.materialRelease,
          ...(data.content.releaseDesignReview && { releaseDesignReview: data.content.releaseDesignReview }),
          target: digest({ task: task.id, scope: task.scope, prepared: task.prepared, contract: task.contract,
            candidate: state.config.candidate, build: task.input, result: event.id, content: data.content }) };
      } else if (route.on === 'accept' || continuityAcceptance(task, route, result.facts)) {
        task.status = 'waiting_acceptance';
        task.gate = { kind: 'acceptance', target: digest(result.outputs), route: route.code };
      } else {
        resolve(task, route);
        if (route.handoff === 'same_stage_feedback') {
          task.result = null;
          if (managed) return recordEntry(state, task, event, channel, at, 'result', data.content);
          break;
        }
        task.status = route.destination === 'blocked' ? 'blocked' : 'completed';
        if (managed && data.content.challenged?.length) {
          task.challenged = task.prerequisites.filter(item => data.content.challenged.includes(item.artifact.kind)).map(item => item.artifact);
        }
        task.blocker = task.status === 'blocked' ? result.reason : null;
        if (task.stage === 'prepare-design' && route.on === 'ready') {
          task.inheritedApproval = { inputs: task.prerequisites.filter(item => item.readiness === 'approved')
            .map(item => item.artifact), result: task.result, scope: task.scope };
        }
      }
      if (managed) return recordEntry(state, task, event, channel, at, 'result', data.content);
      break;
    }
    case 'refresh_review':
      shape(data, ['target']);
      requireThat(task.gate.review && data.target === task.gate.target, 'Review refresh requires the exact pending Figma candidate');
      task.reviewRefresh = { ...task.gate, result: task.result, at, ...provenance(event, channel) };
      task.status = 'running';
      task.gate = null;
      task.result = null;
      break;
    case 'accept': {
      const release = contract.gates.includes('exact_release_authority') && task.gate.route === 'delivery_disposition';
      shape(data, ['outputs', 'route', ...(release ? ['target', 'releaseAction'] : [])],
        ['rationale', ...(task.gate.review ? ['target'] : []), ...(task.semantic ? ['readback'] : []),
          ...(channel.via === 'native-runtime' ? ['delegation'] : [])]);
      if (data.readback) {
        ref(data.readback, 'evidence');
        assertCurrent([data.readback], observed);
      }
      if (task.semantic && (['compare-ux', 'select-ux'].includes(task.stage) || experienceStage(task.stage))) {
        const comparison = task.prerequisites.find(item => item.artifact.kind === 'ux-comparison');
        const producer = taskAt(state, comparison?.producer);
        requireThat(!(task.gate.review || task.gate.releaseDesignReview || currentResult(state, producer ?? {})?.review) || data.readback,
          'Current independently observed Figma readback is required at acceptance');
      }
      if (Object.hasOwn(data, 'rationale')) note(data.rationale, 'owner rationale');
      requireThat(task.activity !== 'interrupted', 'Interrupted turn requires reconciliation');
      const pending = currentResult(state, task);
      if (channel.via === 'native-runtime') {
        requireThat(task.semantic && task.stage === 'work-scope' && task.mode === 'routine' && task.inputConfirmation
          && data.route === 'routine_scope' && data.delegation && pending.facts.materialDecision === false
          && pending.facts.contractInputs === false && pending.facts.independentUnit === false
          && task.prerequisites.some(item => item.readiness === 'approved' && item.artifact.kind === 'intent-basis'
            && digest(item.artifact) === digest(data.delegation)), 'Standing delegation does not authorize this scope');
      }
      if (release) {
        requireThat(task.gate.kind === 'release_authority' && ['handoff', 'deliver'].includes(data.releaseAction)
          && channel.via === 'native-owner' && channel.binding.thread === task.binding.thread
          && channel.wording.split(/\r?\n/, 1)[0] === `${data.releaseAction}: ${task.id} ${state.revision} ${task.gate.target}`,
        'Release requires an exact owner handoff or delivery decision');
        const { result } = recordedResult(state, task, { binding: task.binding, content: pending }, contract);
        requireThat(resultRoute(result, task, contract).code === task.gate.route, 'Release checks or disposition changed');
      }
      const exact = release ? data.target === task.gate.target && digest(data.outputs) === digest(pending.outputs)
        : task.gate.review ? task.gate.current && data.target === task.gate.target
        && digest(data.outputs) === digest(pending.outputs) : digest(data.outputs) === task.gate.target;
      requireThat(exact && data.route === task.gate.route,
        'Acceptance requires exact current outputs and scope');
      assertCurrent(taskArtifacts(task, state), observed);
      const { outputs, ...acceptance } = data;
      const reviewed = task.semantic && experienceStage(task.stage) && task.gate.review
        && contract.routes.find(route => route.code === task.gate.route).on !== 'accept';
      task[reviewed ? 'reviewAcknowledgement' : 'acceptance'] = {
        ...structuredClone(acceptance), ...provenance(event, channel),
        ...(state.config.recording ? { at, result: task.result, target: task.gate.target } : { outputs: structuredClone(outputs) }),
      };
      const route = contract.routes.find(item => item.code === task.gate.route);
      if (reviewed && task.stage === 'prepare-design' && route.on === 'ready') {
        task.inheritedApproval = { inputs: task.prerequisites.filter(item => item.readiness === 'approved')
          .map(item => item.artifact), result: task.result, scope: task.scope };
      }
      if (pending.challenged?.length) {
        task.challenged = task.prerequisites.filter(item => pending.challenged.includes(item.artifact.kind)).map(item => item.artifact);
      }
      resolve(task, route);
      task.status = 'completed';
      task.gate = null;
      break;
    }
    case 'revise':
      shape(data, ['target', 'feedback']);
      requireThat(data.target === task.gate.target, 'Revision requires the exact pending artifact');
      note(data.feedback, 'revision feedback');
      task.responses.push({ ...structuredClone(data), ...provenance(event, channel) });
      const feedback = contract.routes.find(item => item.on === 'revise');
      if (feedback) resolve(task, feedback);
      if (task.gate.review) task.reviewRefresh = { ...task.gate, result: task.result, at, ...provenance(event, channel) };
      task.status = 'running';
      task.gate = null;
      task.result = null;
      break;
    case 'decline':
    case 'cancel':
      shape(data, ['reason']);
      note(data.reason, 'disposition reason');
      task.responses.push({ reason: data.reason, disposition: type, ...provenance(event, channel) });
      task.status = type === 'decline' ? 'declined' : 'cancelled';
      task.gate = null;
      task.next = null;
      const declined = contract.routes.find(item => item.on === 'decline');
      if (type === 'decline' && declined) resolve(task, declined);
      if (task.grant?.status === 'reserved') task.grant.status = 'revoked';
      break;
    case 'execution_failed': {
      requireThat(state.config.execution, 'Execution is disabled');
      session(data.binding, task);
      shape(data, ['binding', 'failure'], [], 'Execution failure');
      const { failure } = data;
      shape(failure, ['code', 'evidence', 'action', 'reason', 'correctable', 'fingerprint'], [], 'Execution failure');
      id(failure.code, 'failure code');
      note(failure.reason, 'failure reason');
      note(failure.action, 'failure action');
      sha(failure.fingerprint);
      requireThat(typeof failure.correctable === 'boolean', 'Invalid correction flag');
      const repeated = task.failure?.fingerprint === failure.fingerprint;
      const canRetry = failure.correctable && !repeated && task.attempts < recoveryLimit(state.config, contract);
      task.failure = { ...failure, repeated };
      task.status = canRetry ? 'recovering' : 'blocked';
      task.blocker = repeated ? 'The same correction failed again' : failure.reason;
      break;
    }
    case 'check_failed':
      shape(data, ['binding', 'reason']);
      session(data.binding, task);
      note(data.reason, 'check failure');
      task.status = task.attempts < contract.recoveryLimit ? 'recovering' : 'blocked';
      task.blocker = data.reason;
      break;
    case 'retry':
      shape(data, ['binding']);
      session(data.binding, task, true);
      requireThat(!state.config.execution || task.activity !== 'interrupted', 'Interrupted correction requires reconciliation');
      assertCurrent(assignmentRefs(task), observed);
      if (channel.via === 'native-owner') {
        task.attempts = 0;
        task.responses.push({ disposition: 'correct', ...provenance(event, channel) });
        delete task.failure;
      } else {
        task.attempts += 1;
      }
      task.status = 'running';
      task.blocker = null;
      break;
    case 'recover_evidence': {
      shape(data, ['evidence', 'blockedResult']);
      const result = currentResult(state, task);
      requireThat((contract.version === 2 ? result && task.next?.destination === 'blocked' : result?.routes[0] === 'evidence_missing')
        && data.blockedResult === digest(result),
        'Recovery requires the exact missing-evidence result');
      ref(data.evidence, 'evidence');
      assertCurrent([task.input, data.evidence], observed);
      task.responses.push({ ...structuredClone(data), ...provenance(event, channel) });
      if (contract.version === 1) resolve(task, routeFor(contract, 'evidence_available', 'recover'));
      else task.next = null;
      task.status = 'running';
      task.result = null;
      task.blocker = null;
      break;
    }
  }
}

function preflight(state, event, channel) {
  shape(event, ['id', 'project', 'mode', 'task', 'expectedRevision', 'type', 'data'], ['fixture']);
  requireThat(event.project === state.config.project && event.mode === state.config.mode
    && event.fixture === state.config.fixture, 'Wrong project or mode binding');
  id(event.id, 'event');
  id(event.task, 'task');
  id(event.type, 'event type');
  shape(event.data, [], Object.keys(event.data ?? {}));
  authenticate(state.config, event.type, channel);
  if (event.type.startsWith('record_') || event.type === 'fixture_observe') {
    requireThat(state.config.recording, 'Recording is disabled');
  }
  requireThat(!state.config.recording || event.type !== 'result', 'Use the checkpoint recording API for results');
  const fingerprint = digest({ event, channel }, 512);
  if (state.config.recording) {
    requireThat(Buffer.byteLength(JSON.stringify(event)) <= 24 * 1024, 'Recording input exceeds 24 KiB');
  }
  const replay = receiptAt(state, event.id);
  if (replay) {
    requireThat(replay.fingerprint === fingerprint, 'Conflicting replay');
    return { fingerprint, replay };
  }
  requireThat(event.expectedRevision === state.revision, 'Stale checkpoint revision');
  requireThat(canRollover(state) || state.revision < receiptLimit, 'Checkpoint event limit reached; hold for retention review');
  return { fingerprint };
}

export function taskArtifacts(task, state, seen = new Set()) {
  if (seen.has(task.id)) return [];
  seen.add(task.id);
  const refs = assignmentRefs(task);
  if (task.result && (task.prerequisites || state?.config.execution || task.status === 'waiting_acceptance' || (state?.config.recording && task.acceptance))) {
    const result = currentResult(state, task);
    refs.push(...result.outputs, ...result.evidence, ...Object.values(result.methods), ...(result.runnableFiles ?? []));
    for (const operation of result.decisionRefs ?? []) {
      refs.push(...receiptAt(state, operation).record.body.sources);
    }
  }
  if (state?.config.recording || task.prerequisites) {
    for (const producer of workflowProducers(task)) refs.push(...taskArtifacts(taskAt(state, producer), state, seen));
  }
  return refs;
}

export function artifactProducer(task, state, artifact) {
  const predecessor = task.predecessor ? taskAt(state, task.predecessor) : null;
  if (predecessor && taskArtifacts(predecessor, state).includes(artifact)) {
    return artifactProducer(predecessor, state, artifact) ?? predecessor.id;
  }
  return artifact === task.input ? task.predecessor ?? null : task.id;
}

export function observationRefs(state, event, channel, contracts) {
  if (preflight(state, event, channel).replay) return [];
  const { data, task, type } = event;
  if (type === 'prepare') {
    if (contracts[data.stage]?.version === 2) workflowReadiness(state, data, contracts[data.stage]);
    return [...assignmentRefs(data).map(item => ref(item)), ...workflowProducers(data)
      .filter(producer => taskAt(state, producer) !== undefined).flatMap(producer => taskArtifacts(taskAt(state, producer), state))];
  }
  if (type === 'native_session') return [];
  const current = taskAt(state, task);
  requireThat(current, 'Unknown pilot task');
  if (['fixture_observe', 'native_check_observe', 'record_result'].includes(type)) {
    session(data.binding, current);
    requireThat(current.status === 'running', 'Illegal pilot task transition');
    const contract = contracts[current.stage];
    if (type !== 'record_result') return [current.input, ...observationFiles(data, contract, type === 'native_check_observe')];
    shape(data, ['binding', 'content']);
    const { result, refs } = recordedResult(state, current, data, contract);
    resultRoute(result, current, contract);
    return [...taskArtifacts(current, state), ...refs];
  }
  if (type === 'record_decision') {
    shape(data, ['binding', 'content']);
    session(data.binding, current);
    requireThat(current.status === 'running', 'Illegal pilot task transition');
    return [...(state.config.execution ? taskArtifacts(current, state) : [current.input]),
      ...decisionSources(data.content, current)];
  }
  if (type === 'answer' && current.gate?.kind === 'question') {
    const record = receiptAt(state, current.gate.id)?.record;
    if (record?.kind === 'decision') {
      requireThat(data.request === current.gate.id, 'Wrong pending owner question');
      decisionResponse(data, record.body);
      return [...(state.config.execution ? taskArtifacts(current, state) : [current.input]),
        ...decisionSources(record.body, current)];
    }
  }
  if (type === 'accept') {
    requireThat(current.status === 'waiting_acceptance', 'Illegal pilot task transition');
    return [...taskArtifacts(current, state), ...(data.readback ? [ref(data.readback, 'evidence')] : [])];
  }
  if (type === 'result') {
    requireThat(Array.isArray(data.outputs) && data.outputs.length <= contracts[current.stage].outputs.length
      && Array.isArray(data.evidence) && data.evidence.length <= 12, 'Invalid result references');
    shape(data.methods, [], contracts[current.stage].methods.map(item => item.id));
    return [...taskArtifacts(current, state), ...data.outputs.map(value => ref(value)),
      ...data.evidence.map(value => ref(value, 'evidence')), ...Object.values(data.methods).map(value => ref(value, 'evidence'))];
  }
  if (type === 'recover_evidence') return [current.input, ref(data.evidence, 'evidence')];
  if (['confirm_inputs', 'grant', 'start', 'resume_turn', 'answer', 'retry'].includes(type)) return taskArtifacts(current, state);
  return [];
}

export function transition(state, event, channel, contracts, observed = {}, at) {
  const { fingerprint, replay } = preflight(state, event, channel);
  if (replay) return { state, receipt: replay, replay: true };
  const next = copyHistory(state, structuredClone(state));
  let record;
  if (event.type === 'prepare') {
    requireThat((canRollover(state) ? Object.values(state.tasks).filter(task => !terminal.has(task.status)).length
      : Object.keys(state.tasks).length) < 64, 'Checkpoint task limit reached');
    next.tasks[event.task] = prepare(state, event, contracts, observed);
  } else if (event.type === 'native_session') {
    requireThat(sessionAt(state, event.task) !== undefined || (canRollover(state)
      ? Object.values(state.sessions).filter(session => !session.closed && !(session.child && session.stop)).length
      : Object.keys(state.sessions).length) < 64,
      'Native session limit reached; hold for retention review');
    next.sessions[event.task] = structuredClone(event.data);
  } else {
    const existing = taskAt(next, event.task);
    requireThat(existing, 'Unknown pilot task');
    const task = Object.hasOwn(next.tasks, event.task) ? existing : structuredClone(existing);
    next.tasks[event.task] = task;
    const contract = contracts[task.stage];
    const stopOrCancel = state.config.native && ['end_turn', 'cancel'].includes(event.type);
    requireThat(contract && (contract.sha256 === task.contract || stopOrCancel), 'Task contract changed');
    if (contract.version === 2 && ['confirm_inputs', 'grant', 'start', 'resume_turn', 'accept'].includes(event.type)) {
      workflowReadiness(state, task, contract);
    }
    if (state.config.native && ['native_facts', 'native_method_read', 'native_tool_observe', 'native_check_observe', 'record_result', 'record_decision', 'wait',
      'execution_failed', 'answer', 'accept', 'refresh_review', 'retry'].includes(event.type)) {
      const session = sessionAt(state, task.binding?.thread);
      requireThat((!session?.hold || session.hold === 'unconfirmed_turn_end') && !session?.closed,
        'The native session needs continuity reconciliation');
    }
    if (['start', 'grant', 'confirm_inputs', 'refresh_review', 'resume_turn', 'reconcile_turn', 'retry', 'accept', 'record_result', 'record_decision', 'answer'].includes(event.type)) {
      requireThat(!staleProducer(state, task), 'Accepted upstream revision was superseded; reconcile dependent task');
    }
    if ((state.config.recording || contract.version === 2) && ['confirm_inputs', 'grant', 'start', 'resume_turn', 'retry',
      'accept', 'record_result', ...(state.config.execution ? ['record_decision', 'answer'] : [])].includes(event.type)) {
      for (const producer of workflowProducers(task)) {
        assertCurrent(taskArtifacts(taskAt(state, producer), state), observed);
      }
    }
    record = applyEvent(state, task, event, channel, contract, observed, at);
    if (task.revisit && (event.type === 'accept' && task.acceptance || task.inheritedApproval?.result === event.id)) {
      const old = structuredClone(taskAt(next, task.revisit));
      requireThat(!old.supersededBy, 'Revisited iteration already superseded');
      old.supersededBy = task.id;
      next.tasks[old.id] = old;
    }
  }
  next.revision += 1;
  const receipt = { id: event.id, task: event.task, revision: next.revision, fingerprint };
  if (state.config.native) {
    const task = taskAt(next, event.task);
    Object.assign(receipt, { at, type: event.type, via: channel.via,
      ...(event.type === 'native_session' && channel.via === 'native-owner' && {
        assignment: structuredClone(event.data.assignment), owner: channel.actor, message: channel.message,
      }),
      ...(task && event.type !== 'native_session' && {
        status: task.status, activity: task.activity, binding: task.binding ?? null,
        ...(event.type === 'retry' && { attempts: task.attempts }),
        ...(event.type === 'native_method_read' && { methodRead: structuredClone(event.data) }),
        ...(event.type === 'native_tool_observe' && { toolObservation: structuredClone(event.data) }),
        ...(event.type === 'execution_failed' && { failure: task.failure.code }),
        ...(channel.message && { message: channel.message }),
      }) });
  }
  next.receipts[event.id] = record ? { ...receipt, record } : receipt;
  return { state: next, receipt: receiptAt(next, event.id), replay: false };
}
