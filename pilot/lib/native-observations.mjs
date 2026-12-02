import { receiptAt, sessionAt, threadChildren } from './checkpoint-history.mjs';
import { digest, id, ref, requireThat, shape } from './validation.mjs';

export function taskChildren(state, task) {
  if (!task.binding) return [];
  const launched = receiptAt(state, task.grant?.event)?.revision ?? 0;
  const accepted = receiptAt(state, task.acceptance?.event)?.revision ?? Infinity;
  return threadChildren(state, task.binding.thread).filter(([, child]) => child.assignment?.task === task.id
    || child.firstRevision > launched && child.firstRevision < accepted);
}

export function pendingChildren(state, task) {
  return taskChildren(state, task).some(([, child]) => child.factLookup?.task !== task.id && !['proposal', 'failed'].includes(child.assignment?.disposition));
}

export function observeChild(state, input, key) {
  const thread = input.agent_id;
  const prior = sessionAt(state, thread);
  requireThat(!prior || prior.child && prior.rootSession === input.session_id && prior.role === input.agent_type,
    'Conflicting native child identity.');
  const start = input.hook_event_name === 'SubagentStart';
  const child = { ...prior, child: true, role: input.agent_type, rootSession: input.session_id,
    firstRevision: prior?.firstRevision ?? state.revision + 1 };
  const locator = start ? input.transcript_path : input.agent_transcript_path;
  if (locator != null) child.transcriptPath = locator;
  if (start) {
    child.start = key;
  } else {
    const root = sessionAt(state, child.rootSession);
    const matches = input.transcript_path == null ? [] : [
      ...threadChildren(state, child.rootSession), ...(root ? [[child.rootSession, root]] : []),
    ].filter(([id, session]) => id !== thread && session.transcriptPath === input.transcript_path);
    const parent = matches.length === 1 && matches[0][0] !== thread ? matches[0][0] : null;
    requireThat(!parent || !child.parent || child.parent === parent, 'Conflicting child parent observations.');
    if (parent) child.parent = parent;
    child.stop = key;
  }
  // A later child turn is evidence that the previous disposition may have changed.
  if (child.assignment && child.lastTurn !== input.turn_id) child.assignment = { ...child.assignment, disposition: 'unknown' };
  child.lastTurn = input.turn_id;
  return child;
}

export function childAssignment(state, task, childId, body, verify) {
  const child = sessionAt(state, childId);
  requireThat(child?.child && child.rootSession === task.binding.thread
    && (!child.assignment || child.assignment.task === task.id), 'Child lineage is missing or belongs to another task.');
  const assignment = JSON.parse(body);
  shape(assignment, ['scope', 'lane', 'authorization', 'inputs', 'disposition'], ['evidence'], 'Child assignment observation');
  id(assignment.scope, 'child work scope');
  id(assignment.lane, 'child lane');
  const { authorization, inputs, disposition, evidence } = assignment;
  requireThat(Array.isArray(inputs) && inputs.length > 0 && inputs.length <= 8
    && ['active', 'unknown', 'proposal', 'failed'].includes(disposition), 'Invalid child scope or disposition.');
  requireThat(!['proposal', 'failed'].includes(disposition) || evidence, 'Child disposition requires scoped evidence.');
  if (child.assignment) {
    const { scope, lane, authorization: prior, inputs: priorInputs } = child.assignment;
    requireThat(digest([scope, lane, prior, priorInputs])
      === digest([assignment.scope, assignment.lane, authorization, inputs]), 'Assigned scope or authorization changed.');
  }
  if (disposition === 'active') {
    requireThat(!taskChildren(state, task).some(([id, related]) => id !== childId
      && ['active', 'unknown'].includes(related.assignment?.disposition)
      && related.assignment.scope === assignment.scope && related.assignment.lane === assignment.lane),
    'An observed child already occupies that scope and lane.');
  }
  verify([ref(authorization, 'evidence'), ...inputs.map(input => ref(input)), ...(evidence ? [ref(evidence, 'evidence')] : [])]);
  return { ...child, assignment: { ...assignment, task: task.id, thread: task.binding.thread,
    declared: digest(assignment) } };
}
