import { digest, note, requireThat, shape } from './validation.mjs';

export const deliverableStage = stage => ['prepare-design', 'validate-experience'].includes(stage);
export const validationSections = ['objective', 'criteria', 'findings', 'limitations', 'unresolved_risks', 'disposition'];
export const preparationSections = ['design_references', 'bindings_reuse', 'states_responsive', 'interaction_accessibility',
  'handoff', 'equivalence', 'limitations'];

const approvedRoutes = new Set(['stabilization_evidence', 'integration_evidence', 'release_evidence', 'validation_only_complete']);
const designReady = new Set(['validation_ready', 'stabilization_ready', 'integration_ready', 'design_only_complete']);
const visualFailures = new Set(['expression_failed_candidate_ready', 'expression_failed_rebuild']);
const findingRoutes = new Set(['assumption_failed', 'interaction_failed', ...visualFailures]);
const sources = ['user', 'human_review', 'analytics', 'technical', 'ai_critique', 'scripted', 'synthetic'];

const exact = (task, kind, readiness = 'ready') => {
  const items = task.prerequisites.filter(row => row.artifact.kind === kind);
  requireThat(items.length <= 1, `Bind one exact ${kind} revision`);
  const item = items[0];
  return item && (item.readiness === 'approved' || item.readiness === readiness) ? item.artifact : undefined;
};
const matches = (inputs, artifact) => Boolean(artifact && Array.isArray(inputs)
  && inputs.some(input => digest(input) === digest(artifact)));

export function deliverableInput(task) {
  if (task.stage === 'prepare-design') return exact(task, task.mode === 'mechanical' ? 'approved-design' : 'design-selection', 'approved');
  if (task.mode === 'design') return exact(task, 'approved-design', 'approved');
  if (task.mode === 'runtime') return exact(task, 'runtime-approval', 'approved');
  if (task.mode === 'provisional') return exact(task, 'runtime-evidence');
  const build = task.prerequisites.find(item => digest(item.artifact) === digest(task.input))?.artifact;
  return ['behavior-build', 'production-build'].includes(build?.kind) ? exact(task, build.kind) : undefined;
}

export function deliverableBasis(task, read) {
  const input = deliverableInput(task);
  const scope = read('work-scope');
  requireThat(input && scope?.requirements, 'Bind the exact scoped work and applicable design or runtime reference');
  const ux = exact(task, 'selected-ux', 'approved');
  const linked = (kind, inputs) => {
    const row = read(kind);
    return row?.inputs && inputs.every(item => matches(row.inputs, item));
  };
  if (task.stage === 'prepare-design') {
    const visual = exact(task, 'visual-brief', 'approved');
    const basis = [exact(task, 'work-scope', 'approved'), ux, visual];
    requireThat(linked(input.kind, basis), 'Bind the selection or approved design to the same approved scope, UX and visual direction');
    const runtime = read(input.kind).inputs.find(item => item.kind === 'runtime-approval');
    requireThat(!runtime || digest(runtime) === digest(exact(task, 'runtime-approval', 'approved')),
      'Bind the exact accepted behavior reference consumed by this design');
    const assets = ['foundation-set', 'component-set'];
    for (const kind of assets) {
      const asset = read(input.kind).inputs.find(item => item.kind === kind);
      requireThat(!asset || digest(asset) === digest(exact(task, kind)), 'Bind the exact selected system coverage');
    }
    requireThat(!exact(task, 'component-set') || linked('component-set', [exact(task, 'foundation-set')]),
      'Bind components with the checked foundation revision they use');
    return;
  }
  const basis = read('assumption-basis');
  const product = exact(task, 'product-brief', 'approved');
  requireThat(basis && ['product_value', 'ux_interaction', 'visual', 'technical'].includes(basis.question)
    && matches(basis.inputs, exact(task, 'work-scope', 'approved'))
    && (basis.question === 'product_value' ? matches(basis.inputs, product) : matches(basis.inputs, ux) || matches(basis.inputs, product))
    && basis.inputs.every(ref => task.prerequisites.some(item => item.readiness === 'approved' && digest(item.artifact) === digest(ref)))
    && ['validation_only', 'shared_system', 'integration', 'release'].includes(basis.use)
    && Array.isArray(basis.requiredSources) && basis.requiredSources.length <= sources.length
    && new Set(basis.requiredSources).size === basis.requiredSources.length
    && basis.requiredSources.every(source => sources.includes(source) && source !== 'synthetic'),
  'Bind the approved validation question, work scope, exact assumption revisions and required evidence sources');
  for (const key of ['objective', 'criteria']) note(basis[key], `validation ${key}`);
  requireThat(basis.browser === undefined || ['material', 'bounded', 'none'].includes(basis.browser),
    'State the original browser verification trigger where applicable');
  const currentScope = exact(task, 'work-scope', 'approved');
  for (const kind of ['approved-design', 'runtime-approval']) {
    if (exact(task, kind, 'approved')) requireThat(linked(kind, [currentScope, ux]),
      'Bind the approved experience reference to the exact scoped UX');
  }
  const runtime = read('runtime-approval');
  if (exact(task, 'runtime-approval', 'approved')) requireThat(runtime?.observation?.revision,
    'Use an approved, reproducible runtime revision');
  if (['production', 'provisional'].includes(task.mode)) {
    requireThat(linked(input.kind, [currentScope]), 'Bind the runtime build or evidence to the approved work scope');
  }
}

function provisionalAuthority(task, read, basis) {
  const authorization = read('provisional-join-authority');
  requireThat(exact(task, 'provisional-join-authority', 'approved') && authorization?.human === true
    && authorization.libraryOwner === true && authorization.use === 'validation_only'
    && authorization.objective === basis.objective && authorization.isolated === true
    && ['environment', 'consumer'].every(key => typeof authorization[key] === 'string' && authorization[key].trim())
    && Array.isArray(authorization.inputs) && authorization.inputs.length >= 4
    && authorization.inputs.every(ref => task.prerequisites.some(item => item.readiness !== 'draft'
      && digest(item.artifact) === digest(ref)))
    && matches(authorization.inputs, exact(task, 'work-scope', 'approved'))
    && matches(authorization.inputs, exact(task, 'assumption-basis', 'approved'))
    && matches(authorization.inputs, exact(task, 'approved-design', 'approved') ?? exact(task, 'runtime-approval', 'approved'))
    && authorization.inputs.some(ref => ['foundation-set', 'component-set'].includes(ref.kind)),
  'Require exact isolated validation-only join authority from the human and shared-library owner');
  return authorization;
}

function integrationCoverage(task, scope, acceptedEvidence) {
  const requirements = scope.requirements;
  requireThat(exact(task, 'selected-ux', 'approved')
    && (!requirements.essentialBoundary || exact(task, 'engineering-contract'))
    && (!requirements.sharedSystem || exact(task, 'system-release', 'approved'))
    && (!requirements.validation || acceptedEvidence)
    && (exact(task, 'production-coverage', 'approved') || exact(task, 'system-release', 'approved') || requirements.runtimeOnly),
  'Production unit needs selected UX, applicable contracts, production coverage and accepted validation');
}

function validateRoute({ task, route, proposal, facts, read, observation }) {
  const code = route.code;
  const scope = read('work-scope');
  const basis = read('assumption-basis');
  const input = deliverableInput(task);
  const requiresRuntime = task.mode === 'runtime' || ['production', 'provisional'].includes(task.mode) || facts.runtimeRequired === true || basis.question === 'ux_interaction';
  const runtime = read('runtime-approval');
  const design = exact(task, 'approved-design', 'approved');
  const runtimeOnly = Boolean(runtime && runtime.observation.fullScope && scope.requirements.runtimeOnly
    && !scope.requirements.separateDesign && !scope.requirements.handoff && !scope.requirements.sharedSystem);
  const approved = approvedRoutes.has(code);
  const revised = code === 'revised_evidence_plan';
  if (code === 'prerequisite_unavailable') return;
  if (code === 'runtime_reference_insufficient') {
    requireThat(task.mode === 'runtime' && !runtimeOnly, 'Scope reconsideration requires an insufficient runtime-only reference');
    return;
  }
  if (code === 'provisional_join_authorized') {
    requireThat(task.mode !== 'provisional' && scope.requirements.sharedSystem && basis.use === 'shared_system'
      && !exact(task, 'runtime-evidence') && !exact(task, 'production-build') && !exact(task, 'behavior-build')
      && !exact(task, 'system-release', 'approved'), 'Use the provisional join only for a pending shared-system evidence gap');
    provisionalAuthority(task, read, basis);
    requireThat(!scope.requirements.essentialBoundary || exact(task, 'engineering-contract'),
      'The validation join still needs applicable engineering contracts');
    return;
  }
  requireThat(basis.browser !== 'material' || facts.devtools === true,
    'Material browser validation requires the pinned DevTools method');
  if (task.mode === 'provisional') {
    const authority = provisionalAuthority(task, read, basis);
    const joined = read('runtime-evidence');
    requireThat(joined?.observation?.revision && joined.provisional?.authority === digest(exact(task, 'provisional-join-authority', 'approved'))
      && joined.provisional.environment === authority.environment && joined.provisional.consumer === authority.consumer
      && authority.inputs.every(ref => matches(joined.inputs, ref)),
    'Joined evidence must match the authorized question, environment, consumer and exact dependencies');
    requireThat(!approved || ['stabilization_evidence', 'validation_only_complete'].includes(code),
      'Provisional validation cannot authorize production integration or release');
  }
  requireThat(!approved || task.mode !== 'runtime' || runtimeOnly || basis.question === 'ux_interaction' && basis.use === 'validation_only',
    'Runtime-only use requires reproducible full scoped coverage and no separate deliverable');
  requireThat(!approved || (!scope.requirements.separateDesign && !(task.track === 'greenfield' && basis.use === 'shared_system')) || design,
    'Bind the normalized approved design for the intended validation use');
  const build = exact(task, 'production-build') ?? exact(task, 'behavior-build');
  const runtimeEvidence = task.mode === 'provisional' || task.mode === 'production' ? input
    : task.mode === 'runtime' ? exact(task, 'runtime-approval', 'approved')
      : build ?? exact(task, 'runtime-approval', 'approved');
  requireThat(!(approved || revised) || !requiresRuntime || runtimeEvidence,
    'Bind the exact approved runtime or ready production-like behavior');
  const expected = { stabilization_evidence: 'shared_system', integration_evidence: 'integration',
    release_evidence: 'release', validation_only_complete: 'validation_only' }[code];
  requireThat(!expected || basis.use === expected, 'Evidence disposition must match the approved intended use');
  if (code === 'stabilization_evidence') requireThat(scope.requirements.sharedSystem
    && (exact(task, 'foundation-set') || exact(task, 'component-set')), 'Bind the checked assets pending shared-system release');
  if (code === 'integration_evidence') integrationCoverage(task, scope, true);
  if (code === 'release_evidence') requireThat(build && (build.kind === 'production-build'
    || scope.sections?.execution_route === 'code_only'), 'Bind the exact production or standalone code candidate');
  if (code === 'expression_failed_candidate_ready') requireThat(exact(task, 'experience-candidate') || design || runtimeOnly,
    'A new visual decision needs a current reviewable candidate');
  if (code === 'expression_failed_rebuild') requireThat(scope.requirements.separateDesign
    || scope.sections?.execution_route === 'runtime_first', 'Rebuild must fit the approved construction scope');
  if (code === 'assumption_failed') requireThat(basis.question === 'product_value' && exact(task, 'product-brief', 'approved'), 'Identify the challenged approved product assumption');
  if (code === 'interaction_failed') requireThat(['ux_interaction', 'technical'].includes(basis.question) && exact(task, 'selected-ux', 'approved'), 'Identify the challenged approved UX or feasible interaction');
  const findings = proposal.sections;
  requireThat(findings?.objective === basis.objective && findings.criteria === basis.criteria,
    'Record the actual approved validation objective and criteria');
  const disposition = approved ? 'sufficient' : revised ? 'inconclusive' : code === 'assumption_failed'
    ? 'product_failed' : code === 'interaction_failed' ? ['ux_failed', 'technical_failure'] : 'visual_failed';
  requireThat([disposition].flat().includes(findings.disposition), 'Record the observed disposition for this route');
  const observations = observation?.validation ?? [];
  const allowed = [input, design, runtimeEvidence].filter(Boolean).map(artifact => digest(artifact));
  requireThat(observations.every(row => allowed.includes(row.tested)), 'Validation observations must bind an exact evaluated revision');
  requireThat(!approved || (basis.requiredSources.every(source => observations.some(row => row.source === source))
    && observations.some(row => !['ai_critique', 'synthetic'].includes(row.source))
    && (!requiresRuntime || observations.some(row => row.tested === (runtimeEvidence && digest(runtimeEvidence))
      && ['technical', 'scripted', 'user', 'human_review'].includes(row.source)))),
  'Required evidence sources and tested runtime must be present; AI or synthetic critique alone is insufficient');
  requireThat(!findingRoutes.has(code) || observations.some(row => !['ai_critique', 'synthetic'].includes(row.source)),
    'A consequential failure needs independently observed evidence');
  if (revised) requireThat(findings.next_plan?.trim(), 'Record the revised evidence plan and ready inputs for owner approval');
  if ((approved || code === 'assumption_failed') && basis.question === 'product_value') requireThat(observations.some(row => ['user', 'analytics', 'human_review'].includes(row.source)),
    'Product-value evidence must address the approved assumption beyond technical or scripted checks');
  if (approved) note(findings.residual_risk_owner, 'residual risk owner or explicit no residual risk');
  if (observation?.validationReuse) {
    const previous = read('validation-record');
    const priorSources = previous?.observation?.validation;
    requireThat(approved && observation.validationReuse === digest(exact(task, 'validation-record', 'approved') ?? null)
      && previous?.validationUse === basis.use && previous.sections?.disposition === 'sufficient'
      && previous.sections.objective === findings.objective && previous.sections.criteria === findings.criteria
      && previous.sections.limitations === findings.limitations && previous.sections.unresolved_risks === findings.unresolved_risks
      && previous.sections.residual_risk_owner === findings.residual_risk_owner
      && matches(previous.inputs, exact(task, 'assumption-basis', 'approved'))
      && Array.isArray(priorSources) && observations.every(row => priorSources.some(prior =>
        prior.source === row.source && prior.tested === row.tested && prior.finding === row.finding && prior.limitations === row.limitations)),
    'A reused disposition must preserve exact approved use, tested assumptions, evidence sufficiency, limits and residual risk');
  }
}

export function deliverableResult({ task, route, proposal, facts, semantic, observation, read }) {
  const code = route.code;
  if (code === 'prerequisite_unavailable') return {};
  deliverableBasis(task, read);
  const input = deliverableInput(task);
  const authority = task.prerequisites.find(item => digest(item.artifact) === digest(input));
  if (task.stage === 'validate-experience') {
    validateRoute({ task, route, proposal, facts, read, observation });
    const draft = code === 'revised_evidence_plan';
    const finding = findingRoutes.has(code) && semantic.retain(JSON.stringify({
      scope: task.scope, inputs: task.prerequisites.map(item => item.artifact), findings: proposal.sections, observation,
    }), 'evidence');
    const challenged = code === 'assumption_failed' ? ['product-brief'] : code === 'interaction_failed' ? ['selected-ux']
      : visualFailures.has(code) ? ['approved-design', 'runtime-approval'] : [];
    return { ...(finding && { finding }), ...(challenged.length && { challenged: challenged.filter(kind => exact(task, kind, 'approved')) }),
      ...(draft ? { disposition: 'evidence_plan' } : approvedRoutes.has(code) && { validationUse: read('assumption-basis').use }) };
  }
  const scope = read('work-scope');
  const checked = observation?.preparation;
  if (checked?.change === 'visual' || checked?.change === 'behavior') {
    requireThat(code === `${checked.change}_decision_needed`, 'Route the observed material change to the responsible decision');
  }
  if (designReady.has(code)) {
    const intendedUse = read(input.kind).preparation?.intendedUse ?? 'selected_scope';
    requireThat(facts.equivalence === true && checked?.change === 'mechanical' && checked.source === digest(input)
      && checked.intendedUse === intendedUse,
    'Inherit authority only for mechanically equivalent preparation within the accepted use');
    if (facts.coverageRequired || scope.requirements.sharedSystem) requireThat(exact(task, 'foundation-set') && exact(task, 'component-set'),
      'Bind the applicable checked foundations and components');
    if (scope.requirements.essentialBoundary && scope.sections?.execution_route === 'runtime_first') {
      requireThat(exact(task, 'runtime-approval', 'approved'), 'Bind approved runtime behavior for the normalized design');
    }
    if (code === 'validation_ready') {
      const pending = read('assumption-basis');
      requireThat(scope.requirements.validation && exact(task, 'assumption-basis', 'approved') && pending?.objective
        && pending?.criteria && matches(pending.inputs, exact(task, 'work-scope', 'approved'))
        && (pending.question !== 'ux_interaction' || exact(task, 'runtime-approval', 'approved') || exact(task, 'behavior-build')
          || exact(task, 'production-build')) && !exact(task, 'validation-record', 'approved'),
      'Bind the approved pending validation question and its applicable runtime');
    }
    const validated = read('validation-record');
    const matchesValidation = Boolean(exact(task, 'validation-record', 'approved')
      && validated?.disposition !== 'evidence_plan'
      && matches(validated?.inputs, exact(task, 'work-scope', 'approved'))
      && (matches(validated.inputs, input) || matches(validated.inputs, exact(task, 'runtime-approval', 'approved'))));
    if (code === 'stabilization_ready') requireThat(scope.requirements.sharedSystem
      && (exact(task, 'foundation-set') || exact(task, 'component-set'))
      && (!scope.requirements.validation || matchesValidation),
    'Bind the pending shared assets and applicable accepted evidence on this design basis');
    if (code === 'integration_ready') integrationCoverage(task, scope, matchesValidation);
    if (code === 'design_only_complete') requireThat(!scope.requirements.validation && !scope.requirements.sharedSystem,
      'A design-only close requires the scoped design deliverable to be complete');
    return { preparation: { ...checked, authority }, ...(observation.figma && { figma: observation.figma }) };
  }
  if (code === 'components_needed') requireThat(exact(task, 'foundation-set') && !exact(task, 'component-set'),
    'Provisional component work requires checked foundations and a coverage gap');
  if (code === 'foundations_needed') requireThat(!exact(task, 'foundation-set'), 'Provisional foundation coverage must be missing');
  if (code === 'stable_repair_needed') requireThat(exact(task, 'stable-assets') && exact(task, 'repair-decision', 'approved'),
    'Bind the stable assets and the agreed repair');
  if (code === 'normalization_pending') requireThat(facts.equivalence !== false, 'Material differences require a new decision');
  if (['visual_decision_needed', 'behavior_decision_needed'].includes(code)) {
    const change = code === 'visual_decision_needed' ? 'visual' : 'behavior';
    requireThat(facts.equivalence === false && checked?.change === change && checked.source === digest(input),
      'Bind the observed material change to the accepted source for the responsible decision');
    return { challenged: [input.kind, ...(change === 'behavior' ? ['selected-ux'] : [])] };
  }
  return {};
}

export function preparationCapture(data, figma, retainSnapshot) {
  shape(data, ['source', 'sourceRevision', 'revision', 'intendedUse', 'change', 'checks'],
    ['sourceLinks', 'sourceSnapshot', 'authoring', 'createdFile', 'designContext']);
  requireThat(Boolean(data.sourceLinks) === Boolean(data.sourceSnapshot), 'Bind both links and source readback when collecting distinct design nodes');
  if (data.sourceLinks) requireThat(figma && Array.isArray(data.sourceLinks) && data.sourceLinks.length > 0,
    'Distinct exact source links are applicable only to Figma evidence');
  if (figma) {
    const actor = data.authoring ?? 'existing';
    const methods = figma.methods.map(method => method.name);
    requireThat(['existing', 'owner', 'agent'].includes(actor)
      && (actor !== 'agent' || figma.operation !== 'read_only'), 'Collect the actual Figma authoring operation and evidence');
    requireThat(!data.createdFile || actor === 'agent' && methods.includes('figma-create-new-file'),
      'A new file requires the original Figma create method');
    requireThat(!data.designContext || methods.includes('figma-design-to-code'),
      'Observed design context calls require the original design-to-code method');
  }

  for (const key of ['source', 'sourceRevision', 'revision', 'intendedUse']) note(data[key], key);
  requireThat(!figma || data.revision === figma.binding.revision, 'Preparation checks must cover the captured Figma revision');
  requireThat(['mechanical', 'visual', 'behavior'].includes(data.change), 'Classify the actual effect of preparation');
  const checks = ['visual', 'behavior', 'states', 'responsive', 'accessibility', 'components', 'variables', 'handoff'];
  if (data.change === 'mechanical') shape(data.checks, checks, [], 'Preparation checks');
  else shape(data.checks, [data.change], [], 'Material change evidence');
  return { ...data, ...(data.sourceSnapshot && { sourceSnapshot: retainSnapshot(data.sourceSnapshot) }), checks: Object.fromEntries(Object.entries(data.checks).map(([key, proof]) => [key, retainSnapshot(proof)])) };
}

export function validationCapture(rows, captureSource, retainSnapshot) {
  requireThat(Array.isArray(rows) && rows.length > 0 && rows.length <= 12, 'Capture bounded scoped validation observations');
  return rows.map(row => {
    shape(row, ['source', 'tested', 'finding', 'limitations', 'snapshot']);
    requireThat(sources.includes(row.source) && /^[a-f0-9]{64}$/.test(row.tested)
      && (captureSource !== 'synthetic' || ['synthetic', 'ai_critique'].includes(row.source)),
    'Identify the observed evidence source and exact tested input without misrepresenting a synthetic observation');
    note(row.finding, 'observed finding');
    note(row.limitations, 'evidence limitations');
    return { ...row, snapshot: retainSnapshot(row.snapshot) };
  });
}
