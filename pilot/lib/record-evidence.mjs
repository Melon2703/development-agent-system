import { receiptAt } from './checkpoint-history.mjs';
import { continuityAcceptance, continuityChallenges, continuityStage } from './semantic-continuity.mjs';
import { productionStage } from './semantic-production.mjs';
import { deliverableStage } from './semantic-deliverables.mjs';
import { experienceStage } from './semantic-experience.mjs';
import { engineeringMethodCoverage, domainModelCoverage, grillingCoverage, supportsGrilling, observedProcedure } from './native-methods.mjs';
import { figmaReview } from './figma-review.mjs';
import { resultCheck } from './results.mjs';
import { assignmentRefs } from './workflow-bindings.mjs';
import { isQuestionRound, localRefs } from './records.mjs';
import { digest, id, note, ref, requireThat, sha, shape } from './validation.mjs';

export function observationFiles(data, contract, native = false) {
  shape(data, ['binding', 'target', 'environment', 'methods', 'checks'], [], native ? 'Native check observation' : 'Fixture observation');
  sha(data.target);
  id(data.environment, 'environment identifier');
  requireThat(Array.isArray(data.methods) && data.methods.length <= contract.methods.length
    && Array.isArray(data.checks) && data.checks.length <= 8, 'Invalid fixture evidence counts');
  for (const method of data.methods) {
    shape(method, ['method', 'activation', 'read', 'companions', 'output'], native ? ['native'] : []);
    requireThat(contract.methods.some(item => item.id === method.method), 'Unrecognized pilot method');
    requireThat(['invoked', 'reused', 'unknown'].includes(method.activation)
      && ['complete', 'partial', 'unknown'].includes(method.read)
      && ['complete', 'partial', 'inapplicable', 'unknown'].includes(method.companions), 'Invalid method coverage');
  }
  requireThat(new Set(data.methods.map(method => method.method)).size === data.methods.length,
    'Duplicate method in fixture observation');
  for (const check of data.checks) {
    shape(check, ['tool', 'exitCode', 'output']);
    requireThat(['node-test', 'review', ...(contract.version === 2 ? ['artifact-readback'] : [])].includes(check.tool) && Number.isInteger(check.exitCode)
      && check.exitCode >= 0 && check.exitCode <= 255, 'Invalid observed check');
  }
  return localRefs([...data.methods, ...data.checks].map(item => item.output), ['evidence'], 10);
}

export function recordedResult(state, task, data, contract, pendingCheck = false) {
  const { binding, content } = data;
  shape(content, ['outcome', 'routes', 'outputs', 'evidence', 'facts', 'methods', 'decisionRefs', 'blockers', 'handoff'],
    ['reason', 'observation', ...(contract.version === 2 ? ['review'] : []),
      ...(task.semantic && task.stage === 'select-ux' ? ['designImpacts'] : []),
      ...(task.semantic && experienceStage(task.stage) ? ['captureSource', 'runnableFiles'] : []),
      ...(task.semantic && (deliverableStage(task.stage) || productionStage(task.stage) || continuityStage(task.stage)) ? ['challenged'] : []),
      ...(task.semantic && task.stage === 'verify-release' ? ['releaseDesignReview'] : [])], 'Result content');
  const { decisionRefs, blockers, handoff, observation, designImpacts, captureSource, challenged, releaseDesignReview, runnableFiles = [], ...result } = content;
  if (releaseDesignReview) {
    figmaReview(releaseDesignReview);
    requireThat(result.outcome === 'ready' && result.evidence.some(ref => digest(ref) === digest(releaseDesignReview.snapshot)),
      'Bind the release design readback to the exact readiness evidence');
  }
  if (challenged) {
    const scopes = {
      visual_decision_needed: ['design-selection', 'approved-design'],
      behavior_decision_needed: ['design-selection', 'approved-design', 'selected-ux'],
      assumption_failed: ['product-brief'], interaction_failed: ['selected-ux'],
      expression_failed_candidate_ready: ['approved-design', 'runtime-approval'],
      expression_failed_rebuild: ['approved-design', 'runtime-approval'],
      ...(continuityStage(task.stage) && continuityChallenges),
      ...(task.stage === 'stabilize-system' && Object.fromEntries(
        ['revise_foundations', 'revise_components', 'principles_challenged', 'value_challenged', 'behavior_challenged']
          .map(route => [route, ['validation-record']]))),
    }[result.routes[0]];
    requireThat((result.outcome === 'route' || task.stage === 'maintenance') && scopes && Array.isArray(challenged)
      && challenged.every(kind => scopes.includes(kind) && task.prerequisites.some(item =>
        item.readiness === 'approved' && item.artifact.kind === kind)), 'Challenge must identify exact affected approved inputs');
  }
  requireThat(!captureSource || ['authorized_capture', 'synthetic'].includes(captureSource), 'Unknown external evidence provenance');
  requireThat(Array.isArray(runnableFiles) && runnableFiles.length <= 8 && (!runnableFiles.length || captureSource === 'authorized_capture'),
    'Runtime identities require authorized capture');
  runnableFiles.forEach(file => ref(file, 'runnable-file'));
  if (designImpacts) {
    shape(designImpacts, ['visualFits', 'scopeFits']);
    requireThat(result.outcome === 'ready' && Object.values(designImpacts).every(value => typeof value === 'boolean'),
      'Design impacts must belong to the exact ready selection');
  }
  requireThat(Array.isArray(decisionRefs) && decisionRefs.length <= 8
    && new Set(decisionRefs).size === decisionRefs.length, 'Invalid or duplicate decision references');
  const decisions = decisionRefs.map(operation => {
    id(operation, 'decision reference');
    const entry = receiptAt(state, operation);
    const response = task.responses.findLast(response => response.request === operation);
    requireThat(entry?.task === task.id && entry.record?.kind === 'decision'
      && (isQuestionRound(entry.record.body.methodStep) ? response?.roundComplete === true : response?.choice !== undefined),
      'Result requires a confirmed decision in the same task');
    return entry.record;
  });
  note(handoff, 'substantive handoff');
  requireThat(Array.isArray(blockers) && blockers.length <= 6 && new Set(blockers).size === blockers.length,
    'Invalid or duplicate blockers');
  for (const blocker of blockers) note(blocker, 'blocker');
  requireThat(['ready', 'route'].includes(result.outcome) && (result.outcome !== 'ready' || blockers.length === 0),
    'Invalid result outcome or blockers');
  shape(result.methods, [], contract.methods.map(method => method.id));
  const outputs = localRefs(result.outputs, contract.outputs, contract.version === 2 ? contract.outputs.length : 2);
  const evidence = localRefs([...localRefs(result.evidence, ['evidence'], 12, 1),
    ...Object.values(result.methods)], ['evidence'], 14);
  const inputs = [...new Set(assignmentRefs(task).map(item => item.path))];
  requireThat(new Set([...inputs, ...[...outputs, ...evidence].map(item => item.path)]).size
    === inputs.length + outputs.length + evidence.length, 'Result input, outputs and evidence require distinct files');

  let batch;
  if (observation !== undefined) {
    id(observation, 'observation reference');
    const row = receiptAt(state, observation);
    const { observation: _, ...target } = content;
    requireThat(row?.task === task.id && row.record?.kind === 'observation'
      && (!state.config.native || row.via === 'native-check')
      && digest(row.record.binding) === digest(binding) && row.record.body.target === digest(target),
    'Observed evidence scope, turn or exact result revision mismatch');
    batch = row.record.body;
  }
  if (result.outcome === 'ready') {
    if (state.config.execution) {
      for (const fact of ['materialDecision', 'materialDomainChange']) {
        requireThat(!decisions.some(decision => decision.body.methodFacts?.[fact]) || result.facts?.[fact],
          `Result conflicts with the recorded decision’s ${fact} trigger`);
      }
    }
    const route = contract.routes.find(route => route.code === result.routes[0]);
    const pendingOwner = task.semantic && (task.stage === 'feature-intake'
      || continuityAcceptance(task, route, result.facts));
    if (result.facts?.materialDecision === true && !pendingOwner) requireThat(decisions.length, 'Material decision remains unconfirmed');
  }
  if (result.outcome === 'ready' || result.review) {
    requireThat(pendingCheck || batch, 'Ready result requires scoped observed evidence');
    const checkTool = resultCheck(contract, result.facts, task);
    if (batch) requireThat(batch.checks.some(item => item.tool === checkTool) && batch.checks.every(item => item.exitCode === 0),
      'Ready result requires passing observed checks');
    for (const [name, output] of Object.entries(batch ? result.methods : {})) {
      const method = batch.methods.find(item => item.method === name);
      if (state.config.native) {
        const locator = (task.nativeMethods ?? task.execution.context.methods).find(item => item.id === name);
        const coverage = locator && [
          name === 'grilling' && supportsGrilling(task) && (() => grillingCoverage(state, task, content, locator, Boolean(method?.native?.exchanges))),
          name === 'domain-modeling' && task.semantic && ['product-framing', 'ux-definition', 'engineering-contracts'].includes(task.stage)
            && (() => domainModelCoverage(state, task, locator, output)),
          observedProcedure(task, name)
            && (() => engineeringMethodCoverage(state, task, locator, output)),
        ].find(Boolean);
        requireThat(coverage && method?.native && digest(method) === digest(coverage()),
          'Required native method coverage unavailable or incomplete');
      } else {
        requireThat(method && ['invoked', 'reused'].includes(method.activation) && method.read === 'complete'
          && ['complete', 'inapplicable'].includes(method.companions) && digest(method.output) === digest(output),
        'Required method coverage unavailable or incomplete');
      }
    }
  }
  if (batch) {
    for (const check of batch.checks) {
      requireThat(result.evidence.some(item => digest(item) === digest(check.output)),
        'Observed check output is absent from result evidence');
    }
    for (const method of batch.methods) {
      requireThat(result.methods[method.method] && digest(result.methods[method.method]) === digest(method.output),
        'Observed method output is absent from result evidence');
    }
  }
  return { result: { binding, ...result }, refs: [
    ...assignmentRefs(task), ...outputs, ...evidence, ...runnableFiles, ...decisions.flatMap(decision => decision.body.sources),
  ] };
}

export function evidenceLines(state, observation, format, artifactLine) {
  if (observation === undefined) return ['- Observed fixture coverage unavailable'];
  const { record, revision } = receiptAt(state, observation);
  const { checks, methods, environment } = record.body;
  return [
    `- ${record.via} ${record.actor} · ${record.source} · observation ${observation} · revision ${revision} · environment ${environment}`,
    ...methods.flatMap(item => [
      `- Method ${item.method} · ${item.activation} · read ${item.read} · companions ${item.companions} · ${artifactLine(item.output)}`,
      ...(item.native ? [`- Native method evidence ${item.native.version} · delivery ${item.native.delivery} · reads ${item.native.reads.join(', ')}${item.native.exchanges ? ` · decisions ${item.native.exchanges.map(exchange => exchange.decision).join(', ')}`
        : item.native.exchangeCount ? ` · observed exchanges ${item.native.exchangeCount}` : ''}`] : []),
    ]),
    ...checks.map(item => `- Check ${item.tool} · exit ${item.exitCode} · ${artifactLine(item.output)}`),
    `- Target digest ${format(record.body.target)}`,
  ];
}
