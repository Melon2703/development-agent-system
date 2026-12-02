import { lstatSync } from 'node:fs';
import { audit } from '../../scripts/audit-sessions.mjs';
import { taskChildren } from './native-observations.mjs';
import { id, requireThat } from './validation.mjs';

function locatorStatus(locator) {
  if (!locator) return 'missing_locator';
  try {
    return lstatSync(locator).isFile() ? 'located' : 'unsupported_locator';
  } catch {
    return 'unavailable';
  }
}

// All transcript parsing happens here, on demand. The checkpoint remains authoritative.
export async function auditTask(root, state, taskId) {
  id(taskId, 'audit task');
  const task = state.tasks[taskId];
  requireThat(state.config.native && task, 'Select one existing native task.');
  const thread = task.binding?.thread;
  const session = state.sessions[thread];
  const children = taskChildren(state, task);
  const rows = Object.values(state.receipts).sort((a, b) => a.revision - b.revision);
  const taskRows = rows.filter(row => row.task === taskId && row.type && row.type !== 'native_session');
  const rootRows = rows.filter(row => row.hook && row.hook.thread === thread);
  const childIds = new Set(children.map(([childId]) => childId));
  const childRows = rows.filter(row => row.hook && childIds.has(row.hook.thread));
  const launch = taskRows.find(row => row.type === 'start');
  const endpoint = taskRows.find(row => ['completed', 'declined', 'cancelled'].includes(row.status));
  const intake = task.intake && state.receipts[task.intake];
  const attributed = rootRows.filter(row => row.id === task.intake || row.hook.task === taskId);
  const turns = [...new Set([...(task.usedTurns ?? []), ...attributed.filter(row => row.hook.kind === 'UserPromptSubmit')
    .map(row => row.hook.turn)].filter(Boolean))];
  const cutoff = endpoint?.at ?? new Date().toISOString();
  const until = Date.parse(cutoff) + 1;
  const since = Date.parse(intake?.at ?? launch?.at);
  const participants = thread ? [
    { id: thread, role: 'root', transcript: session?.transcriptPath ?? null, parent: null,
      turns: task.usedTurns ?? [] },
    ...children.map(([childId, child]) => ({
      id: childId, role: 'child', parent: child.parent ?? null, rootSession: child.rootSession,
      transcript: child.transcriptPath ?? null,
      turns: [...new Set(childRows.filter(row => row.hook.thread === childId).map(row => row.hook.turn))],
      startObserved: Boolean(child.start), stopObserved: Boolean(child.stop),
      assignment: child.assignment ?? null, nativeDisposition: 'unknown',
    })),
  ] : [];
  for (const participant of participants) participant.log = locatorStatus(participant.transcript);
  const selected = participants.filter(item => item.log === 'located' && item.turns.length);
  const options = { detail: true, exactWorkspace: root,
    expectedParents: new Map(selected.map(item => [item.id, item.role === 'root' ? null : item.parent ?? thread])),
    turnIdsBySession: new Map(selected.map(item => [item.id, new Set(item.turns)])),
    rootTurnIdsByChild: new Map(selected.filter(item => item.role === 'child' && !item.assignment)
      .map(item => [item.id, new Set(task.usedTurns)])) };
  const native = selected.length && since < until
    ? await audit(selected.map(item => item.transcript), root, since, until, options) : null;
  const measured = new Map(native?.details.map(item => [item.id, item]) ?? []);
  const usageDetails = native?.details.filter(item => item.usageUnits > 0) ?? [];
  for (const item of participants) item.attribution = measured.has(item.id) ? 'observed' : 'unknown';
  const deliveries = attributed.filter(row => row.hook.context)
    .map(row => ({ event: row.id, turn: row.hook.turn, ...row.hook.context }));
  const results = taskRows.filter(row => row.record?.kind === 'result');
  const firstCheck = taskRows.find(row => row.executionCheck);
  const summarize = row => row ? { event: row.id, outcome: row.record.body.outcome, routes: row.record.body.routes,
    provenance: 'agent_semantic', observation: row.record.body.observation ?? null } : null;
  const methodPins = task.nativeMethods ?? task.execution.context.methods;
  return {
    task: { id: taskId, stage: task.stage, iterationOf: task.revisit ?? null, scope: task.scope, lane: task.lane,
      status: task.status, activity: task.activity, binding: task.binding ?? null, checkpointRevision: state.revision },
    versions: { protocol: state.config.native, checkpoint: state.version, candidate: state.config.candidate,
      contract: task.contract, prepared: task.prepared, runner: state.config.execution.runner },
    window: { intake: intake?.at ?? null, launched: launch?.at ?? null, cutoff, endEvent: endpoint?.id ?? null,
      elapsedMilliseconds: launch && endpoint ? Math.max(0, Date.parse(cutoff) - since) : null },
    coverage: { checkpoint: taskRows.some(row => row.type === 'prepare') ? 'observed' : 'partial',
      transcript: !native?.sessions ? 'unavailable' : participants.some(item => item.attribution !== 'observed'
        || item.role === 'child' && (!item.startObserved || !item.stopObserved))
        || native.tokenCoverage.status !== 'observed' ? 'partial' : 'observed_subtotal',
      relatedSessions: 'unverified', billing: 'unknown', quality: 'unassessed',
      sessionEndObserved: Boolean(session?.endReason || rootRows.some(row => row.hook.kind === 'SessionEnd')),
      continuityHold: session?.hold ?? null },
    semantic: {
      intake: intake?.id ?? null,
      calls: attributed.filter(row => row.hook.semantic).map(row => ({ turn: row.hook.turn, ...row.hook.semantic })),
      measuredHookMilliseconds: task.semantic ? attributed.reduce((total, row) => total + (row.hook.processingMs ?? 0), 0) : null,
      ownerWaitMilliseconds: task.responses.length ? task.responses.map(response => {
        const shown = attributed.find(row => row.hook.methodQuestion?.request === response.request);
        const reply = state.receipts[response.message];
        return shown?.at && reply?.at ? { turn: reply.hook?.turn ?? null,
          elapsed: Math.max(0, Date.parse(reply.at) - Date.parse(shown.at)) } : null;
      }).filter(Boolean) : [],
    },
    context: { attemptedDeliveries: deliveries.length, bytes: deliveries.reduce((sum, row) => sum + row.bytes, 0),
      deliveries, modelConsumption: 'unverified' },
    methods: { assigned: (methodPins ?? []).map(({ id, sha256 }) => ({ id, ...(sha256 && { sha256 }) })),
      observedReads: taskRows.filter(row => row.methodRead).map(row => ({ event: row.id,
        turn: row.methodRead.binding.turn, method: row.methodRead.method, path: row.methodRead.path })),
      observed: taskRows.filter(row => row.type === 'native_check_observe' && row.record.body.methods.length)
        .map(row => {
          const { methods } = row.record.body;
          const interviews = methods.filter(item => item.native).map(item => ({ method: item.method, ...item.native }));
          return { event: row.id, methods: methods.map(item => item.method), ...(interviews.length && { interviews }) };
        }),
      originalMethodCompliance: 'unverified' },
    outcome: { firstPass: summarize(results[0]), final: summarize(results.at(-1)), acceptance: task.acceptance?.event ?? null,
      firstCheck: firstCheck ? { event: firstCheck.id, status: firstCheck.executionCheck.result.status,
        exitCode: firstCheck.executionCheck.result.check?.exitCode ?? null, failure: firstCheck.failure ?? null } : null,
      observedFailures: taskRows.filter(row => row.type === 'execution_failed').length,
      observedRework: taskRows.filter(row => ['retry', 'revise', 'reconcile_turn'].includes(row.type)).length },
    // UserPromptSubmit can include native continuation. Keep the hook count distinct from human decisions.
    attention: { observedTaskPromptTurns: rootRows.filter(row => row.hook.kind === 'UserPromptSubmit'
      && row.hook.task === taskId).length, humanTurns: null,
      ownerActions: taskRows.filter(row => row.via === 'native-owner').map(({ id, type, message, binding }) =>
        ({ id, type, message: message ?? null, binding })) },
    events: [...taskRows, ...rootRows.filter(row => row.id === task.intake || row.hook.task === taskId || row.id === session?.start), ...childRows,
      ...rows.filter(row => row.assignment?.task === taskId)].sort((a, b) => a.revision - b.revision)
      .map(({ id, revision, at, type, via, binding, status, hook, failure, attempts, assignment, message, owner, executionCheck }) =>
        ({ id, revision, at, type, via, ...(binding && { binding }), ...(status && { status }), ...(hook && { hook }),
          ...(failure && { failure }), ...(attempts !== undefined && { attempts }),
          ...(assignment && { assignment, message, owner }),
          ...(executionCheck && { check: executionCheck.result.check ?? null, checkCode: executionCheck.result.code ?? null }) })),
    participants,
    native: native?.sessions ? {
      tokens: native.tokens, tokenCoverage: native.tokenCoverage,
      observedModelResponses: native.nativeResponses || null, totalModelRequests: null,
      derivedUncachedInput: usageDetails.length && usageDetails.every(item => item.derivedUsage.uncachedInput.count !== null)
        ? usageDetails.reduce((sum, item) => sum + item.derivedUsage.uncachedInput.count, 0) : null,
      // The analyzer deduplicates response IDs across all selected logs before reporting these rows.
      bySession: native.details.map(item => ({ session: item.id, responses: item.nativeResponses || null,
        usageUnits: item.usageUnits || null, derivedUsage: item.derivedUsage,
        models: [...new Set(item.records.markers.rows.map(row => row.model).filter(Boolean))] })),
      duplicateResponses: native.duplicateResponses, activeTurnSecondsAcrossSessions: native.activeTurnSeconds,
    } : null,
    nativeReadGaps: native ? { unreadable: native.unreadableLogs, unsupported: native.unsupportedLogs,
      lineage: native.unverifiedLineage } : null,
  };
}
