import { continuityCapture, continuityStage } from './semantic-continuity.mjs';
import { executionCapture, productionStage } from './semantic-production.mjs';
import { preparationCapture, validationCapture } from './semantic-deliverables.mjs';
import { snapshotRef } from './design-evidence.mjs';
import { figmaReview } from './figma-review.mjs';
import { assignmentRefs } from './workflow-bindings.mjs';
import { digest, note, ref, requireThat, sha, shape } from './validation.mjs';

export function experienceCapture({ capture, task, binding, kind, semantic, now = new Date() }) {
  shape(capture, ['task', 'prepared', 'thread', 'turn', 'scope', 'source', 'capturedAt', 'kind', 'observations'],
    ['figma', 'runtime', 'alternatives', 'assets', 'procedures', 'preparation', 'validation', 'browserValidation', 'validationReuse', 'execution', 'figmaSource', 'designContext', 'continuity']);
  requireThat(capture.task === task.id && capture.prepared === task.prepared && capture.thread === binding.thread
    && capture.turn === binding.turn && capture.scope === digest(assignmentRefs(task)) && capture.kind === kind,
  'Capture must bind the current turn, operation, exact inputs and scope');
  const time = Date.parse(capture.capturedAt);
  requireThat(Number.isFinite(time) && new Date(time).toISOString() === capture.capturedAt && time <= now.getTime()
    && now.getTime() - time < 15 * 60 * 1000, 'Obtain fresh independently scoped evidence');
  requireThat(['authorized_capture', 'synthetic'].includes(capture.source), 'Use a trusted evidence collector');
  note(capture.observations, 'independently captured observations');
  const retainSnapshot = value => snapshotRef(value, semantic.retain, semantic.captureBlob);
  const evidence = [];
  let review;
  let referenceReview;
  let authoring;
  if (capture.figma) {
    const { binding: revision, links, snapshot, brief, gaps, operation, methods, reviewable } = capture.figma;
    shape(capture.figma, ['binding', 'links', 'snapshot', 'brief', 'gaps', 'operation', 'methods', 'reviewable']);
    requireThat(typeof reviewable === 'boolean' && revision.scope === capture.scope
      && ['read_only', 'canvas', 'visible', 'library', 'visible_library'].includes(operation)
      && Array.isArray(methods) && methods.length <= 8, 'Bind the scoped Figma operation and method evidence');
    const required = [ ...(operation !== 'read_only' ? ['figma-use'] : []),
      ...(operation.includes('visible') ? ['figma-generate-design'] : []),
      ...(operation.includes('library') ? ['figma-generate-library'] : []) ];
    requireThat(required.every(name => methods.some(method => method.name === name)),
      'Observe the required Figma authoring and library methods');
    authoring = methods.map(method => {
      shape(method, ['name', 'evidence']);
      note(method.name, 'Figma procedure');
      return { name: method.name, evidence: retainSnapshot(method.evidence) };
    });
    review = figmaReview({ binding: revision, links, snapshot: retainSnapshot(snapshot),
      capturedAt: capture.capturedAt, brief, gaps });
    referenceReview = review;
    evidence.push(review.snapshot);
    if (!reviewable && !['experience-candidate', 'design-selection', 'visual-study'].includes(kind)) review = undefined;
  }
  let figmaSource;
  if (capture.figmaSource) {
    const { binding, links, snapshot } = capture.figmaSource;
    shape(capture.figmaSource, ['binding', 'links', 'snapshot']);
    requireThat(task.stage === 'stabilize-system' && referenceReview && binding.scope === capture.scope,
      'A separate source readback is scoped to the library stabilization operation');
    figmaSource = figmaReview({ binding, links, snapshot: retainSnapshot(snapshot), capturedAt: capture.capturedAt,
      brief: 'Exact approved source for stabilization.', gaps: [] });
    evidence.push(figmaSource.snapshot);
  }
  let designContext;
  if (capture.designContext) {
    const { revision, links, methodAt, contextAt, firstEditAt, context, screenshot } = capture.designContext;
    shape(capture.designContext, ['revision', 'links', 'methodAt', 'contextAt', 'context', 'screenshot'], ['firstEditAt']);
    requireThat(task.stage === 'integrate-experience' && referenceReview && revision === referenceReview.binding.revision
      && digest(links) === digest(referenceReview.links) && authoring.some(item => item.name === 'figma-design-to-code')
      && Date.parse(methodAt) < Date.parse(contextAt) && Date.parse(contextAt) <= time
      && (firstEditAt === undefined || Date.parse(contextAt) < Date.parse(firstEditAt) && Date.parse(firstEditAt) <= time),
    'Observe the original design-to-code method and exact Figma design context before editing');
    designContext = { revision, links, methodAt, contextAt, firstEditAt,
      context: retainSnapshot(context), screenshot: retainSnapshot(screenshot) };
  }
  let runtime;
  if (capture.runtime) {
    requireThat(capture.source === 'authorized_capture', 'Synthetic capture cannot establish executed runtime evidence');
    const { files, process, browser, target, fullScope } = capture.runtime;
    shape(capture.runtime, ['files', 'process', 'fullScope'], ['browser', 'target']);
    requireThat(Boolean(browser) !== Boolean(target), 'Capture the browser or approved target runtime interaction');
    requireThat(typeof fullScope === 'boolean' && Array.isArray(files) && files.length > 0 && files.length <= 8
      && new Set(files.map(file => file.path)).size === files.length && files.every(file => !file.path.startsWith('das-private/')),
    'Runtime evidence requires the exact runnable product files');
    files.forEach(file => ref(file, 'runnable-file'));
    semantic.verify(files);
    const revision = digest(files);
    shape(process, ['revision', 'entrypoint', 'exitCode', 'output']);
    requireThat(process.revision === revision && files.some(file => file.path === process.entrypoint) && process.exitCode === 0,
      'Verify the successful subprocess against the exact runnable revision');
    const tested = browser ?? target;
    shape(tested, ['revision', browser ? 'origin' : 'environment', 'interactions', 'observations']);
    requireThat(tested.revision === revision && (!browser || /^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(browser.origin))
      && Array.isArray(tested.interactions) && tested.interactions.length > 0 && tested.interactions.length <= 16,
    'Verify the actual scoped runtime interactions on the same revision');
    if (target) note(target.environment, 'authorized target runtime');
    tested.interactions.forEach(value => note(value, 'exercised interaction'));
    runtime = { files, revision, fullScope, process: { ...process, output: retainSnapshot(process.output) },
      [browser ? 'browser' : 'target']: { ...tested, observations: retainSnapshot(tested.observations) } };
  }
  let alternatives;
  if (capture.alternatives) {
    requireThat(Array.isArray(capture.alternatives) && capture.alternatives.length >= 2 && capture.alternatives.length <= 6
      && new Set(capture.alternatives.map(item => item.label)).size === capture.alternatives.length
      && new Set(capture.alternatives.map(item => item.reference)).size === capture.alternatives.length,
    'Capture distinct exact alternatives in the approved medium');
    alternatives = capture.alternatives.map(item => {
      shape(item, ['label', 'reference', 'snapshot']);
      note(item.label, 'alternative label');
      note(item.reference, 'exact alternative reference');
      return { ...item, snapshot: retainSnapshot(item.snapshot) };
    });
  }
  const assets = capture.assets?.map(asset => {
    shape(asset, ['identity', 'revision', 'sample']);
    note(asset.identity, 'exact asset identity');
    note(asset.revision, 'exact asset revision');
    return { ...asset, sample: retainSnapshot(asset.sample) };
  });
  requireThat(!assets || assets.length > 0 && assets.length <= 24
    && new Set(assets.map(asset => asset.identity)).size === assets.length, 'Capture distinct checked assets');
  const procedures = capture.procedures?.map(procedure => {
    shape(procedure, ['method', 'outcome', 'artifact']);
    requireThat(capture.source === 'authorized_capture'
      && ['codebase-design', 'api-and-interface-design'].includes(procedure.method), 'Use independently observed engineering procedure evidence');
    note(procedure.outcome, 'substantive procedure outcome');
    return { ...procedure, artifact: retainSnapshot(procedure.artifact) };
  });
  requireThat(!procedures || procedures.length > 0 && procedures.length <= 2
    && new Set(procedures.map(item => item.method)).size === procedures.length
    && procedures.indexOf(procedures.find(item => item.method === 'api-and-interface-design')) !== 0,
  'Observe Codebase Design before API and Interface Design');
  requireThat(!capture.preparation || task.stage === 'prepare-design', 'Preparation evidence belongs to Prepare Design');
  requireThat(!capture.validation || task.stage === 'validate-experience', 'Validation evidence belongs to Validate Experience');
  const preparation = capture.preparation && preparationCapture(capture.preparation, capture.figma, retainSnapshot);
  const validation = capture.validation && validationCapture(capture.validation, capture.source, retainSnapshot);
  const validationReuse = capture.validationReuse;
  if (validationReuse !== undefined) {
    sha(validationReuse);
    requireThat(validation?.length && capture.source === 'authorized_capture', 'Record current scoped evidence for any reused disposition');
  }
  let browserValidation;
  if (capture.browserValidation) {
    const { tested, observations, cleanup } = capture.browserValidation;
    shape(capture.browserValidation, ['tested', 'observations', 'cleanup']);
    requireThat(task.stage === 'validate-experience' && capture.source === 'authorized_capture'
      && validation?.some(row => row.tested === tested && ['technical', 'scripted'].includes(row.source)),
    'DevTools evidence must cover the independently observed evaluated revision');
    browserValidation = semantic.retain(JSON.stringify({ tested,
      observations: retainSnapshot(observations), cleanup: retainSnapshot(cleanup) }), 'evidence');
  }
  const execution = capture.execution && productionStage(task.stage)
    && executionCapture(capture.execution, retainSnapshot, runtime, capture.capturedAt, semantic.captureBlob);
  requireThat(!capture.execution || execution && capture.source === 'authorized_capture',
    'Use the trusted runtime collector for executed production checks');
  requireThat(!capture.continuity || continuityStage(task.stage), 'Use continuity capture only for its assigned stage');
  const continuity = capture.continuity && continuityCapture(task, capture.continuity, capture.capturedAt, retainSnapshot);
  const observation = semantic.retain(JSON.stringify({ source: capture.source, scope: capture.scope,
    capturedAt: capture.capturedAt, observations: capture.observations, figmaSource, designContext, alternatives, authoring, runtime, assets, procedures, preparation, validation, validationReuse, browserValidation, execution, continuity,
    ...(capture.figma && { figma: { links: capture.figma.links, binding: capture.figma.binding, snapshot: evidence[0] } }),
  }), 'evidence');
  evidence.push(observation);
  return { review, referenceReview, figmaSource, designContext, evidence, observation, runtime, alternatives, assets, procedures, preparation, validation, validationReuse, browserValidation, execution, continuity, authoring, source: capture.source };
}
