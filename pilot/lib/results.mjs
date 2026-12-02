import { ExecutionHold } from './execution.mjs';
import { figmaReview } from './figma-review.mjs';
import { assignmentRefs, requireProfile } from './workflow-bindings.mjs';
import { requiredMethods } from './contracts.mjs';
import { digest, note, ref, requireThat, shape } from './validation.mjs';

export function routeFor(contract, code, gate) {
  const route = contract.routes.find(route => route.code === code && route.on === gate);
  requireThat(route, `Unknown ${gate} outcome for ${contract.stage}`);
  return route;
}

export function assertCurrent(refs, observed) {
  for (const artifact of refs) {
    requireThat(Object.hasOwn(observed, artifact.path) && observed[artifact.path] === artifact.sha256,
      `Missing or stale ${artifact.kind} at ${artifact.path}`);
  }
}

export function resultCheck(contract, facts, task) {
  if (task?.semantic && !contract.releaseScopeVersion && !(['integrate-experience', 'implement-behavior'].includes(task.stage)
    && facts.nodeCheck === true)) return 'review';
  if (contract.version === 1 || contract.checks.includes('node_required') || facts.nodeCheck === true) return 'node-test';
  return 'artifact-readback';
}

function workflowResult(data, task, contract) {
  shape(data, ['binding', 'outcome', 'routes', 'outputs', 'evidence', 'facts', 'methods'], ['reason', 'review']);
  requireThat(['ready', 'route'].includes(data.outcome) && Array.isArray(data.routes) && data.routes.length === 1,
    'Clarify the single applicable typed outcome');
  const route = contract.routes.find(route => route.code === data.routes[0]);
  const ready = route && ['ready', 'accept'].includes(route.on);
  requireThat(route && (route.on === 'result' || ready) && ready === (data.outcome === 'ready'),
    `Unknown or incorrectly gated outcome for ${contract.stage}`);
  const release = contract.gates.includes('exact_release_authority');
  const checkFacts = contract.checks.some(check => ['node_when_applicable', 'node_required'].includes(check))
    ? ['nodeCheck'] : [];
  shape(data.facts, [], [...contract.facts, ...checkFacts, 'nativeRequired', ...(release ? ['deliveryAuthority'] : [])], 'Workflow result facts');
  requireThat(Object.values(data.facts).every(value => typeof value === 'boolean' || value === 'unknown'),
    'Workflow facts must be explicit Boolean or unknown');
  const known = task.nativeFacts ?? task.execution?.context.facts ?? {};
  for (const key of [...contract.facts, ...checkFacts, 'nativeRequired']) {
    const value = data.facts[key];
    requireThat(typeof known[key] !== 'boolean' || value === known[key],
      `Reconcile the conflicting fact ${key} with the current task`);
    const needed = ready && !(release && key === 'nodeCheck') && (key !== 'nativeRequired' || known.nativeRequired !== undefined)
      || key === 'figma' && route.figmaReview;
    requireThat(!needed || typeof value === 'boolean', `Resolve the unknown workflow fact ${key}`);
  }
  if (ready) {
    requireThat(!data.facts.nativeRequired, 'Required native operation is held');
    requireProfile(task, contract, data.facts);
    requireThat(!Object.hasOwn(data, 'reason'), 'Ready result cannot include a blocker');
  } else note(data.reason, 'route reason');
  requireThat(Array.isArray(data.outputs) && data.outputs.length <= contract.outputs.length
    && new Set(data.outputs.map(item => item.kind)).size === data.outputs.length, 'Invalid workflow output count');
  requireThat(Array.isArray(data.evidence) && data.evidence.length > 0 && data.evidence.length <= 12,
    'Result requires scoped evidence references');
  for (const evidence of data.evidence) ref(evidence, 'evidence');
  for (const artifact of data.outputs) {
    ref(artifact);
    requireThat(contract.outputs.includes(artifact.kind), `Unexpected workflow output ${artifact.kind}`);
    if (artifact.kind === 'selected-ux') {
      const basis = task.prerequisites.find(item => item.artifact.kind === 'ux-spec')?.artifact;
      requireThat(basis && artifact.basis === digest(basis), 'Selected UX requires the exact UX spec reference digest');
    }
  }
  requireThat(route.outputs.length ? data.outputs.some(item => route.outputs.includes(item.kind))
    : data.outputs.length === 0, 'Result outputs do not match the typed outcome');
  if (contract.stage === 'construct-experience' && ready) {
    requireThat(data.outputs.length === 1 && data.outputs[0].kind ===
      (task.mode === 'runtime' ? 'runtime-evidence' : 'experience-candidate'), 'Candidate output conflicts with the selected construction mode');
  }
  if (contract.stage === 'engineering-contracts' && ready) {
    requireThat((task.mode === 'assessment') === (route.code === 'feasibility_disposition'),
      'Feasibility assessment is scoped to its draft input and output');
  }
  if (contract.stage === 'integrate-experience' && ready) {
    requireThat((task.mode === 'provisional') === (route.code === 'provisional_join'),
      'Isolated provisional integration cannot close production integration');
  }
  if (contract.stage === 'work-scope' && task.mode === 'ordered' && ready) {
    requireThat(task.prerequisites.some(item => item.artifact.kind === 'visual-brief' && item.readiness === 'approved')
      && task.prerequisites.some(item => item.artifact.kind === 'engineering-plan' && item.readiness !== 'draft'),
    'Ordered review must settle the visual and technical inputs before accepting scope');
  }
  if (release && ready) {
    requireThat(task.track !== 'greenfield' || task.semantic && task.mode === 'standalone' || data.facts.twoAxisReview === true,
      'Greenfield production release requires two-axis review');
    requireThat(data.facts.nodeCheck !== false, 'Reconcile the conflicting fact nodeCheck: the scoped release candidate requires a Node check');
    requireThat(data.review === undefined, 'Release requires a separate exact owner handoff or delivery decision');
    const prepared = task.execution?.context.facts ?? {};
    const unresolved = contract.facts.find(key => typeof prepared[key] !== 'boolean' || prepared[key] !== data.facts[key]);
    requireThat(!unresolved, `Resolve the unknown workflow fact ${unresolved} in the exact prepared release scope`);
    const implied = { userFacing: ['selected-ux', 'approved-design', 'runtime-approval'],
      validationRequired: ['validation-record'], mappingRequired: ['mapping-record'], contractInputs: ['engineering-contract'] };
    for (const [key, kinds] of Object.entries(implied)) {
      requireThat(prepared[key] || !task.prerequisites.some(({ artifact }) => kinds.includes(artifact.kind)),
        `Reconcile the conflicting fact ${key} with the bound release prerequisites`);
    }
    if (!task.semantic && (prepared.independentReview || prepared.twoAxisReview)) {
      throw new ExecutionHold('release_review_held', 'independent-review',
        'Obtain independently observed review on this exact candidate, or record the defect or missing evidence.',
        'Required independent release review receipt is unavailable');
    }
    requireThat(task.track !== 'greenfield' || data.facts.validationRequired === true,
      'Greenfield release requires accepted validation evidence');
  }
  if (contract.stage === 'prepare-design' && ready) {
    requireThat(data.facts.equivalence === true, 'Mechanical normalization requires checked equivalence');
  }
  requireThat(data.facts.openTddSeam !== true || data.facts.tdd === true, 'Open TDD seam requires the TDD method');
  shape(data.methods, [], contract.methods.map(method => method.id));
  for (const evidence of Object.values(data.methods)) ref(evidence, 'evidence');
  if (ready || data.review) {
    for (const method of requiredMethods(contract, task.track, data.facts)) {
      requireThat(Object.hasOwn(data.methods, method.id), `Missing method evidence: ${method.id}`);
    }
  }
  if (data.review !== undefined) {
    requireThat(route.destination !== 'blocked', 'Blocked result cannot offer a candidate for approval');
    try {
      figmaReview(data.review);
    } catch (error) {
      throw new Error(`Figma readback evidence is invalid: ${error.message}`);
    }
    requireThat(data.evidence.some(item => digest(item) === digest(data.review.snapshot)),
      'Figma readback requires the exact scoped snapshot in the result evidence');
  }
  requireThat(!(route.figmaReview && data.facts.figma === true) || data.review,
    'Present the exact reviewable Figma candidate and current scoped evidence');
  requireThat(!task.reviewRefresh || data.review || route.destination === 'blocked',
    'The current Figma review requires a fresh scoped readback');
  return route;
}

export function resultRoute(data, task, contract) {
  if (contract.version === 2) return workflowResult(data, task, contract);
  shape(data, ['binding', 'outcome', 'routes', 'outputs', 'evidence', 'facts', 'methods'], ['reason']);
  requireThat(['ready', 'route'].includes(data.outcome), 'Unknown pilot result outcome');
  const ready = data.outcome === 'ready';
  requireThat(Array.isArray(data.routes) && data.routes.length === 1, 'Clarify the single applicable outcome');
  const route = routeFor(contract, data.routes[0], ready ? 'accept' : 'result');
  const framing = contract.stage === 'product-framing';
  shape(data.facts, ['materialDecision', 'materialDomainChange'], framing ? [] : ['selection']);
  for (const name of ['materialDecision', 'materialDomainChange']) {
    requireThat(typeof data.facts[name] === 'boolean' || task.semantic && !framing && !ready && data.facts[name] === 'unknown',
      `Expected boolean fact ${name}`);
  }
  requireThat(Array.isArray(data.outputs) && Array.isArray(data.evidence) && data.evidence.length > 0
    && data.evidence.length <= 12, 'Result requires scoped evidence references');
  for (const evidence of data.evidence) ref(evidence, 'evidence');
  shape(data.methods, [], contract.methods.map(method => method.id));
  if (ready) {
    for (const method of requiredMethods(contract, task.track, data.facts)) {
      requireThat(Object.hasOwn(data.methods, method.id), `Missing method evidence: ${method.id}`);
    }
  }
  for (const evidence of Object.values(data.methods)) ref(evidence, 'evidence');
  if (ready) {
    requireThat(!Object.hasOwn(data, 'reason'), 'Ready result cannot include a blocker');
    requireThat(route.code !== 'bounded_change' || task.track === 'existing', 'Bounded change requires an existing product');
    if (!framing) {
      requireThat((route.code === 'existing_product') === (task.track === 'existing'), 'UX outcome conflicts with product track');
      requireThat(['settled', 'unresolved'].includes(data.facts.selection), 'UX result requires a selection fact');
    }
    const selected = data.facts.selection === 'settled';
    requireThat(data.outputs.length === (selected ? 2 : 1), 'Result output count conflicts with the selection');
    const [basis, selection] = data.outputs;
    ref(basis, contract.outputs[0]);
    if (selected) {
      ref(selection, 'selected-ux');
      requireThat(selection.basis === digest(basis), 'Selected UX requires the exact UX spec reference digest');
    }
  } else {
    requireThat(!Object.hasOwn(data.facts, 'selection'), 'A non-ready result cannot declare a settled or accepted UX');
    note(data.reason, 'route reason');
    requireThat(data.outputs.length === (route.handoff === 'draft_feasibility_assessment' ? 1 : 0),
      'Assessment requires one exact UX draft; other immediate routes require no outputs');
    if (data.outputs.length) ref(data.outputs[0], 'ux-spec');
  }
  return route;
}

export function validateResult(data, task, contract, observed) {
  const route = resultRoute(data, task, contract);
  assertCurrent([...assignmentRefs(task), ...data.outputs, ...data.evidence, ...Object.values(data.methods)], observed);
  return route;
}
