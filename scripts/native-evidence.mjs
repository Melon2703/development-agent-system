import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';

const sha256 = value => createHash('sha256').update(value).digest('hex');
const rpcNames = new Set([
  'initialize', 'config/read', 'hooks/list', 'account/read', 'mcpServerStatus/list', 'mcpServer/tool/call',
  'thread/start', 'thread/resume', 'thread/unsubscribe', 'thread/compact/start', 'turn/start', 'turn/interrupt',
]);
const serverNames = new Set(['semantic', 'devtools', 'figma', 'figma-framelink']);
const toolNames = new Set([
  'classify_task', 'select_stage', 'get_context', 'report_outcome', 'new_page', 'navigate_page', 'list_pages', 'close_page', 'take_snapshot',
  'take_screenshot', 'click', 'press_key', 'resize_page', 'create_session', 'get_metadata', 'get_screenshot',
  'use_figma', 'get_figma_data', 'download_figma_images',
]);
const phases = new Set(['setup', 'discovery', 'transport', 'browser', 'experience', 'production', 'continuity', 'lifecycle', 'shutdown']);
const hookNames = new Set(['SessionStart', 'UserPromptSubmit', 'PreToolUse', 'PostToolUse', 'SubagentStart', 'SubagentStop', 'Stop', 'SessionEnd', 'Interrupt']);
const stages = new Set(['product-framing', 'ux-definition', 'compare-ux', 'select-ux', 'visual-direction',
  'work-scope', 'engineering-contracts', 'visual-exploration', 'foundations', 'components', 'construct-experience', 'review-experience',
  'prepare-design', 'validate-experience', 'stabilize-system', 'implement-behavior', 'integrate-experience', 'verify-release',
  'feature-intake', 'maintenance', 'reconcile-design-code', 'connect-components']);
const statuses = new Set(['running', 'completed', 'waiting_acceptance', 'waiting_owner', 'waiting_input', 'waiting_launch',
  'interrupted', 'recovering', 'blocked', 'cancelled', 'declined']);
const dispositions = new Set(['recorded', 'held', 'awaiting_display']);
const allowed = (options, value) => options.has(value) ? value : undefined;
const count = value => Number.isSafeInteger(value) && value >= 0 ? value : undefined;
const rows = value => Array.isArray(value) ? value : [];
const boolean = value => value === true;
const checksum = value => typeof value === 'string' && /^[a-f0-9]{64}$/.test(value) ? value : undefined;
const inventory = entries => rows(entries).filter(entry => serverNames.has(entry.server)).map(entry => ({
  server: entry.server, tools: rows(entry.tools).filter(name => toolNames.has(name)).sort(),
  toolCount: count(entry.toolCount), resources: count(entry.resources), templates: count(entry.templates),
}));

export function publicConfig(config) {
  return {
    apps: config?.features?.apps === true,
    plugins: config?.features?.plugins === true,
    provider: ['openai', 'fixture_responses'].includes(config?.model_provider) ? config.model_provider : undefined,
    servers: Object.keys(config?.mcp_servers ?? {}).filter(name => serverNames.has(name)).sort(),
  };
}

export function publicRpc(method, frame) {
  const result = frame?.result;
  const entry = { method: allowed(rpcNames, method) ?? 'other', ok: Boolean(frame && !frame.error) };
  if (!entry.ok || !result) return entry;
  if (method === 'config/read') entry.config = publicConfig(result.config);
  if (method === 'account/read') entry.authenticated = result.account?.type === 'chatgpt';
  if (method === 'mcpServerStatus/list') entry.inventory = rows(result.data)
    .filter(server => serverNames.has(server.name)).map(server => ({
      server: server.name, tools: Object.keys(server.tools ?? {}).filter(name => toolNames.has(name)).sort(),
      toolCount: Object.keys(server.tools ?? {}).length,
      resources: rows(server.resources).length, templates: rows(server.resourceTemplates).length,
    }));
  return entry;
}

export function safeSummary(data) {
  return {
    passed: data.assertionsPassed === true,
    phase: allowed(phases, data.phase) ?? 'setup',
    requests: rows(data.requests).length,
    elapsedMs: count(data.elapsedMs),
  };
}

export function publicEvidence(data) {
  const alias = value => typeof value === 'string' ? sha256(value).slice(0, 16) : undefined;
  const ref = artifact => ({ kind: artifact.kind === 'evidence' ? 'evidence' : undefined,
    sha256: checksum(artifact.sha256) });
  return {
    ...safeSummary(data),
    ...(data.fixtureHookTrust && { fixtureHookTrust: true }),
    ...(data.wireSchemas && { wireSchemas: Object.fromEntries(['classify_task', 'select_stage', 'get_context', 'report_outcome']
      .filter(name => data.wireSchemas[name]).map(name => {
        const schema = data.wireSchemas[name];
        return [name, { keys: rows(schema.keys).filter(key => ['type', 'properties', 'required', 'additionalProperties', 'oneOf'].includes(key)),
          required: rows(schema.required).filter(key => ['intent', 'proposed_stage', 'objective', 'outcome', 'kind', 'stage'].includes(key)),
          bytes: count(schema.bytes), alternatives: count(schema.alternatives) }];
      })) }),
    ...(data.discoveredOutcomeSchema && { discoveredOutcomeSchema: {
      keys: rows(data.discoveredOutcomeSchema.keys).filter(key => ['type', 'properties', 'required', 'additionalProperties', 'oneOf'].includes(key)),
      required: rows(data.discoveredOutcomeSchema.required).filter(key => key === 'outcome'),
      bytes: count(data.discoveredOutcomeSchema.bytes), alternatives: count(data.discoveredOutcomeSchema.alternatives),
    } }),
    ...(data.wireProposalsConstructed !== undefined && { wireProposalsConstructed: count(data.wireProposalsConstructed) }),
    ...(data.wireCodeMode !== undefined && { wireCodeMode: boolean(data.wireCodeMode) }),
    ...(data.partialFraming !== undefined && { partialFraming: boolean(data.partialFraming) }),
    ...(data.wireRejectedWithoutTaskChange !== undefined && { wireRejectedWithoutTaskChange: count(data.wireRejectedWithoutTaskChange) }),
    candidate: checksum(data.candidate),
    modelTransport: ['scripted loopback', 'authenticated discovery without inference'].includes(data.backend) ? data.backend : undefined,
    realModelRequests: count(data.realModelRequests),
    hookFailures: rows(data.events).filter(event => event.method === 'hook/completed'
      && event.params?.run?.status === 'failed').length,
    authenticatedDiscovery: data.authenticatedDiscovery?.verified === true,
    browserBoundary: Object.fromEntries(['loopbackSnapshot', 'privateWriteDenied', 'fileNavigationDenied', 'ownedPageClosed', 'interactionObserved']
      .map(key => [key, data.browserBoundary?.[key] === true])),
    ...(data.externalEvidence === 'synthetic' && { externalEvidence: 'synthetic' }),
    ...(data.rollover && { rollover: {
      ...Object.fromEntries(['bytesBefore', 'bytesAfter', 'fixtureReceipts', 'activeReceipts', 'archivedReceipts',
        'revision', 'restoredContextBytes', 'auditEvents'].map(key => [key, count(data.rollover[key])])),
      ...Object.fromEntries(['archiveReadDenied', 'resumedTaskExact', 'noImpliedAcceptance']
        .filter(key => key in data.rollover).map(key => [key, boolean(data.rollover[key])])),
    } }),
    ...(data.nodeDiscoveredAndExecuted && { nodeDiscoveredAndExecuted: true }),
    ...(data.factLookupObservation && { factLookupObservation: {
      childRequests: count(data.factLookupObservation.childRequests),
      ...Object.fromEntries(['scoped', 'unauthorizedLaunchDenied', 'unresolvedConfirmationHeld', 'wrongForkDenied', 'replayDenied', 'unscopedReadDenied',
        'exactReadConfirmed', 'childSummaryObserved', 'ownerWait'].map(key => [key, boolean(data.factLookupObservation[key])])),
    } }),
    ...(data.diagnosticObservation?.nativeOnly ? { diagnosticObservation: {
      nativeOnly: true, discoveryAllowed: boolean(data.diagnosticObservation.discoveryAllowed),
      privateReadDenied: boolean(data.diagnosticObservation.privateReadDenied), observationReceipts: rows(data.diagnosticObservation.observationReceipts).map(alias),
      testSha256: checksum(data.diagnosticObservation.testSha256), outputSha256: checksum(data.diagnosticObservation.outputSha256),
      repairDispatched: boolean(data.diagnosticObservation.repairDispatched),
    } } : data.diagnosticObservation && { diagnosticObservation: {
      runtimeRevision: checksum(data.diagnosticObservation.runtimeRevision),
      causeConfirmedByNode: data.diagnosticObservation.node === 'The completion handler writes the original open state.',
      browserStatusRemainedOpen: data.diagnosticObservation.browser?.before?.includes('Sample task open')
        && data.diagnosticObservation.browser?.after?.includes('Sample task open'),
      repairDispatched: boolean(data.diagnosticObservation.repairDispatched),
      browserCleanedUp: boolean(data.diagnosticObservation.browserCleanedUp),
    } }),
    ...(data.intakeContext && { intakeContext: {
      bound: boolean(data.intakeContext.bound), routine: boolean(data.intakeContext.routine),
      archived: boolean(data.intakeContext.archived), noLaunch: boolean(data.intakeContext.noLaunch),
      priorApprovalPreserved: boolean(data.intakeContext.priorApprovalPreserved),
    } }),
    ...(data.mappingCheck && { mappingCheck: {
      counterpartCheckPassed: data.mappingCheck.localNode === 'Exact open and complete Status fixture cases passed.',
      publication: data.mappingCheck.publication === 'synthetic' ? 'synthetic' : undefined,
      releaseDispatched: boolean(data.mappingCheck.releaseDispatched),
    } }),
    ...(data.runtimeCheck && { runtimeCheck: {
      revision: checksum(data.runtimeCheck.revision),
      files: rows(data.runtimeCheck.files).map(file => ({ sha256: checksum(file.sha256) })),
      privateReadDenied: boolean(data.runtimeCheck.privateReadDenied),
      subprocessPassed: data.runtimeCheck.subprocess === 'exit 0 with DAS_RUNTIME_CHECK_PASSED',
      observedTaskComplete: data.runtimeCheck.observedStatus === 'Sample task complete',
    } }),
    ...(data.behaviorTest && { behaviorTest: {
      redAssertionsFailed: boolean(data.behaviorTest.redAssertionsFailed),
      greenPassed: boolean(data.behaviorTest.greenPassed),
      redRevision: checksum(data.behaviorTest.redRevision), greenRevision: checksum(data.behaviorTest.greenRevision),
      testSha256: checksum(data.behaviorTest.testSha256),
    } }),
    ...(data.experienceMeasurements && { experienceMeasurements: rows(data.experienceMeasurements).map(point => ({
      label: ['initial', 'natural intake closed', 'result recorded', 'session closed', 'prepared', 'plan ready', 'scope accepted', 'prototype ready', 'runtime review accepted', 'synthetic design review accepted', 'normalized design authority inherited',
        'inconclusive validation and approved evidence plan', 'runtime validation accepted', 'material visual change acknowledged',
        'integrated', 'release ready, awaiting separate authority', 'release handoff recorded', 'independent behavior ready', 'system validation accepted', 'stable system coverage accepted', 'bounded provisional join'].includes(point.label) ? point.label : undefined,
      bytes: count(point.bytes), receipts: count(point.receipts), contextBytes: rows(point.contextBytes).map(count),
    })) }),
    rpc: rows(data.rpc).map(row => ({
      method: allowed(rpcNames, row.method) ?? 'other', ok: boolean(row.ok),
      ...(row.config && { config: {
        apps: boolean(row.config.apps), plugins: boolean(row.config.plugins),
        provider: ['fixture_responses', 'openai'].includes(row.config.provider) ? row.config.provider : undefined,
        servers: rows(row.config.servers).filter(name => serverNames.has(name)).sort(),
      } }),
      ...(row.authenticated !== undefined && { authenticated: boolean(row.authenticated) }),
      ...(row.inventory && { inventory: inventory(row.inventory) }),
    })),
    semanticOperations: Object.values(data.state?.receipts ?? {}).filter(row => row.hook?.semantic).length,
    turns: rows(data.turns).map(row => ({ session: alias(row.threadId), turn: alias(row.id), requests: count(row.requests) })),
    hooks: Object.values(data.state?.receipts ?? {}).filter(row => hookNames.has(row.hook?.kind)).map(row => ({
      kind: row.hook.kind, contextSha256: checksum(row.hook.context?.sha256), task: alias(row.hook.task), thread: alias(row.hook.thread), turn: alias(row.hook.turn),
      status: allowed(statuses, row.hook.status), semantic: allowed(dispositions, row.hook.semantic?.disposition),
      ...(data.phase === 'continuity' && { contextBytes: count(row.hook.context?.bytes), processingMs: count(row.hook.processingMs) }),
      source: ['startup', 'resume', 'compact'].includes(row.hook.source) ? row.hook.source : undefined,
    })),
    tasks: Object.values(data.state?.tasks ?? {}).filter(task => stages.has(task.stage)).map(task => ({
      task: alias(task.id), stage: task.stage, status: allowed(statuses, task.status), accepted: Boolean(task.acceptance),
      ...(task.stage === 'prepare-design' && { inheritedApproval: Boolean(task.inheritedApproval),
        challengedInputs: rows(task.challenged).length }),
      ...(task.stage === 'validate-experience' && { disposition: allowed(new Set(['validation_only_complete',
        'revised_evidence_plan']), task.next?.code) }),
      ...(task.stage === 'verify-release' && { awaitingReleaseAuthority: task.gate?.kind === 'release_authority' }),
      ...(['feature-intake', 'maintenance', 'reconcile-design-code', 'connect-components'].includes(task.stage)
        && { destination: allowed(new Set([...stages, 'complete', 'blocked']), task.next?.destination) }),
      readback: (task.acceptance?.readback || task.reviewAcknowledgement?.readback)
        && ref(task.acceptance?.readback ?? task.reviewAcknowledgement.readback),
    })),
    lifecycle: Object.fromEntries(['trustEnforced', 'persistedTrust', 'compactionCompleted', 'compactionRestored', 'compactionHookObserved', 'compactionContextRecorded', 'compactionContextDelivered', 'interruptedHold', 'resumedAfterReconcile', 'unchangedContextDeduplicated', 'sessionEnd', 'reopened']
      .map(key => [key, data.lifecycle?.[key] === true])),
    productNode: Object.fromEntries(['started', 'productReadWrite', 'testsPassed', 'npmScriptPassed', 'privateReadDenied', 'privateWriteDenied',
      'adminDenied', 'controlsPreserved', 'alternateDenied', 'networkDenied']
      .map(key => [key, data.productNode?.[key] === true])),
  };
}

export function writeNativeEvidence(path, data) {
  writeFileSync(path, JSON.stringify(publicEvidence(data), null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  process.stdout.write(JSON.stringify(safeSummary(data)) + '\n');
}
