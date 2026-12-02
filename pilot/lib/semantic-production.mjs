import { currentMapping } from './semantic-continuity.mjs';
import { digest, note, requireThat, sha } from './validation.mjs';

export const productionStages = {
  'stabilize-system': 'Stabilize System',
  'implement-behavior': 'Implement Behavior',
  'integrate-experience': 'Integrate Experience',
  'verify-release': 'Verify Release',
};

export const productionStage = stage => Object.hasOwn(productionStages, stage);

export const productionSections = {
  'system-release': ['stable_coverage', 'published_revisions', 'provisional_disposition', 'search_reuse',
    'compatibility', 'migration', 'owner', 'consumer_checks', 'limitations'],
  'behavior-build': ['behavior', 'contract', 'public_interface', 'checks', 'integration', 'limitations'],
  'production-build': ['runtime', 'design_contracts', 'real_dependencies', 'checks', 'drift', 'release_checks', 'limitations'],
  'release-evidence': ['candidate', 'criteria', 'checks', 'defects', 'limitations', 'disposition'],
};

export function productionInput(task, kind, readiness = 'ready') {
  const entries = task.prerequisites.filter(item => item.artifact.kind === kind);
  requireThat(entries.length <= 1, `Bind one exact ${kind}`);
  const item = entries[0];
  return item && (item.readiness === readiness || item.readiness === 'approved') ? item.artifact : undefined;
}

const approved = (task, kind) => productionInput(task, kind, 'approved');
const linked = (body, ...refs) => refs.every(ref => ref && body?.inputs?.some(input => digest(input) === digest(ref)));
const reference = task => task.mode === 'runtime' ? approved(task, 'runtime-approval')
  : approved(task, 'approved-design') ?? approved(task, 'runtime-approval');

function eligibleRuntime(task, scope, read) {
  const runtime = read('runtime-approval');
  return runtime?.observation?.revision && runtime.observation.fullScope
    && scope.requirements?.runtimeOnly && !scope.requirements.separateDesign
    && !scope.requirements.handoff && !scope.requirements.sharedSystem
    && linked(runtime, approved(task, 'work-scope'), approved(task, 'selected-ux'));
}

function validation(task, read, use, ...inputs) {
  const evidence = read('validation-record');
  return approved(task, 'validation-record') && evidence?.disposition !== 'evidence_plan'
    && evidence?.sections?.disposition === 'sufficient' && evidence.validationUse === use
    && linked(evidence, approved(task, 'work-scope'))
    && inputs.some(input => linked(evidence, input));
}

function contractBasis(task, scope, read) {
  const contract = productionInput(task, 'engineering-contract');
  requireThat(contract || !scope.requirements?.essentialBoundary, 'Bind the ready engineering contract');
  if (!contract) return;
  const body = read('engineering-contract');
  const accepted = body?.requiredDecisions === 'accepted' || body?.requiredDecisions === 'open'
    && approved(task, 'technical-decision') && read('technical-decision')?.contract === digest(contract);
  const behavior = approved(task, 'behavior-basis') ?? approved(task, 'selected-ux') ?? approved(task, 'ux-spec');
  requireThat(accepted && linked(body, approved(task, 'work-scope'))
    && (!behavior || linked(body, behavior)
      || body.sections?.ux_dependencies === 'invariant' && linked(body, approved(task, 'ux-spec'))),
  'Bind the engineering contract to the exact scope, approved behavior and accepted decisions');
}

export function productionBasis(task, read, others = [], readOther) {
  const stage = task.stage;
  const scope = read('work-scope');
  requireThat(approved(task, 'work-scope') && scope, 'Bind the exact approved work scope');
  if (stage === 'implement-behavior') {
    const lane = read('lane-ownership');
    requireThat(approved(task, 'lane-ownership') && lane?.independent === true && lane.lane === task.lane
      && lane.writeTargets?.length && linked(lane, approved(task, 'work-scope'), productionInput(task, 'engineering-contract'))
      && !task.prerequisites.some(item => ['approved-design', 'runtime-approval', 'design-selection'].includes(item.artifact.kind)),
    'Bind the approved independent contract lane and its write targets');
  }
  if (['implement-behavior', 'integrate-experience'].includes(stage)) {
    const active = others.filter(prior => prior.id !== task.id && ['implement-behavior', 'integrate-experience'].includes(prior.stage)
      && !['completed', 'declined', 'cancelled', 'blocked'].includes(prior.status));
    const writes = read('lane-ownership')?.writeTargets;
    if (writes) requireThat(Array.isArray(writes) && writes.every(path => typeof path === 'string'
      && path.split('/').every(part => part && part !== '.' && part !== '..') && !path.includes('\\')),
    'Write targets must be exact repository-relative paths');
    requireThat(active.every(prior => {
      const priorWrites = readOther(prior, 'lane-ownership')?.writeTargets;
      return approved(task, 'lane-ownership') && approved(prior, 'lane-ownership') && Array.isArray(priorWrites)
        && writes?.length && writes.every(path => priorWrites.every(other =>
          path !== other && !path.startsWith(other + '/') && !other.startsWith(path + '/')));
    }), 'Active implementation lanes require approved disjoint write scopes');
    contractBasis(task, scope, read);
  }
  if (stage === 'stabilize-system') {
    const owner = read('system-ownership');
    requireThat(approved(task, 'system-ownership') && owner?.library && owner.owner
      && linked(owner, approved(task, 'work-scope')), 'Bind the approved shared-library owner and scope');
    requireThat(others.every(prior => prior.id === task.id || !['stabilize-system', 'foundations', 'components'].includes(prior.stage)
      || ['completed', 'declined', 'cancelled', 'blocked'].includes(prior.status)
      || (readOther(prior, 'system-ownership')?.library
        ? readOther(prior, 'system-ownership').library !== owner.library : prior.scope !== task.scope)),
    'Assign one writer for the affected shared library');
    if (task.mode === 'initial' || task.mode === 'promotion' && scope.requirements?.validation) {
      requireThat(validation(task, read, 'shared_system', reference(task)), 'Bind accepted validation of the exact experience for system use');
    }
  }
  const plan = read('verification-plan');
  if (plan?.beforeIntegration && stage === 'integrate-experience' && task.mode !== 'provisional') {
    requireThat(approved(task, 'verification-plan') && linked(plan, approved(task, 'work-scope'))
      && (validation(task, read, 'integration', reference(task)) || validation(task, read, 'shared_system', reference(task))),
    'Start only after the applicable pre-integration validation');
  }
  if (stage === 'integrate-experience' && ['design', 'runtime', 'provisional'].includes(task.mode)) {
    requireThat(linked(read(reference(task)?.kind), approved(task, 'work-scope'), approved(task, 'selected-ux')),
      'Use the exact approved experience and selected UX for this scope');
    if (task.mode === 'design' && scope.sections?.execution_route === 'runtime_first') {
      requireThat(linked(read('approved-design'), approved(task, 'runtime-approval')),
        'Runtime-first with a design handoff binds the exact accepted upstream runtime');
    }
    if (task.mode === 'runtime') requireThat(eligibleRuntime(task, scope, read), 'Runtime-only integration requires full explicitly scoped coverage');
  }
}

const routes = {
  'stabilize-system': {
    intent_unclear: ['drift-evidence'],
    mechanical_design_correction: [['approved-design', 'design-selection'], 'drift-evidence'],
    runtime_correction: ['drift-evidence', 'engineering-contract', 'production-coverage'],
    mapping_eligible: ['published-design-component', 'code-counterpart', 'counterpart-verification'],
    revise_foundations: ['foundation-set'],
    revise_components: ['foundation-set', 'component-set'],
    repair_decision_needed: ['stable-assets', 'accepted-finding'],
    principles_challenged: ['visual-brief'],
    value_challenged: ['product-brief'],
    behavior_challenged: ['selected-ux'],
  },
  'implement-behavior': {
    boundary_decision: ['engineering-contract'],
    behavior_decision: [['behavior-basis', 'ux-spec', 'selected-ux']],
    value_challenged: ['product-brief'],
  },
  'integrate-experience': {
    consequential_change: ['intent-basis'],
    behavior_build_pending: ['engineering-contract'],
    independent_defect: ['behavior-build'],
    boundary_decision: ['engineering-contract'],
    behavior_challenged: ['selected-ux'],
    provisional_coverage_missing: ['foundation-set'],
    stable_coverage_missing: [['approved-design', 'runtime-approval'], ['foundation-set', 'component-set']],
    intent_unclear: ['drift-evidence'],
  },
  'verify-release': {
    independent_defect: ['behavior-build'],
    production_defect: ['production-build'],
    architecture_invalid: ['engineering-contract'],
    value_challenged: ['product-brief'],
    behavior_challenged: ['selected-ux'],
    principles_open: ['visual-brief'],
    visual_candidate_ready: [['experience-candidate', 'approved-design', 'runtime-approval']],
    visual_candidate_needed: ['selected-ux'],
    mechanical_design_discrepancy: [['design-selection', 'approved-design']],
    intent_unclear: ['drift-evidence'],
    stable_asset_defect: ['stable-assets', ['repair-decision', 'accepted-finding']],
    foundations_defect: ['foundation-set'],
    components_defect: ['foundation-set', 'component-set'],
    product_evidence_pending: ['assumption-basis'],
    mapping_pending: ['published-design-component', 'code-counterpart', 'counterpart-verification'],
  },
};

const capturedFindingRoutes = new Set(['revise_foundations', 'revise_components', 'repair_decision_needed',
  'provisional_coverage_missing', 'stable_coverage_missing', 'shared_scope_missing']);
const defectRoutes = new Set(['local_defect', 'independent_defect', 'production_defect', 'architecture_invalid',
  'value_challenged', 'behavior_challenged', 'behavior_decision', 'boundary_decision', 'principles_challenged',
  'principles_open', 'visual_candidate_ready', 'visual_candidate_needed', 'mechanical_design_discrepancy',
  'intent_unclear', 'stable_asset_defect', 'foundations_defect', 'components_defect',
  'mechanical_design_correction', 'runtime_correction', 'consequential_change']);

export function productionResult({ task, route, facts, read, capture }) {
  const code = route.code;
  if (route.destination === 'blocked') return {};
  const scope = read('work-scope');
  const has = kind => productionInput(task, kind);
  const design = reference(task);
  const build = task.stage === 'verify-release' ? task.input : undefined;
  const checked = capture?.execution;
  const needs = routes[task.stage][code] ?? [];
  const ready = route.outputs.length > 0;
  if (ready && checked) {
    const planned = read('verification-plan');
    requireThat(!has('verification-plan') || approved(task, 'verification-plan')
      && linked(planned, approved(task, 'work-scope'))
      && Array.isArray(planned.checks) && planned.checks.length
      && planned.checks.every(id => checked.checks.some(check => check.id === id && check.status === 'pass')),
    'The checked revision must cover each approved verification criterion');
    if (planned?.methods) {
      requireThat(Object.entries(planned.methods).every(([key, value]) => typeof value === 'boolean' && facts[key] === value),
        'Apply the original methods bound by the approved check plan');
    }
  }
  const tested = build ? read(build.kind)?.observation?.revision : checked?.revision;
  requireThat(needs.every(alternatives => [alternatives].flat().some(has)), 'Bind the exact inputs required by this outcome');
  if (defectRoutes.has(code) || capturedFindingRoutes.has(code)) requireThat(checked?.checks.some(check => check.status === 'fail' && check.classification === code)
    && (!build || checked.revision === tested), 'Record the observed failure classified at the responsible boundary');

  if (task.stage === 'stabilize-system') {
    if (ready && (facts.twoAxisReview || facts.independentReview)) verifyReview(checked, facts);
    if (checked?.testedConditionsChanged) {
      requireThat(['revise_foundations', 'revise_components', 'principles_challenged', 'value_challenged', 'behavior_challenged'].includes(code)
        && checked.changed?.length, 'Route the tested condition change through the affected decision and fresh review');
      if (approved(task, 'validation-record')) return { challenged: ['validation-record'] };
    }
    if (code === 'revise_components') requireThat(!checked?.changed?.includes('foundation-set'),
      'Component revision requires foundations that still fit');
    if (code === 'repair_decision_needed') requireThat(task.mode === 'repair', 'Use this outcome within scoped stable repair');
    if (ready) {
      const consumers = read('system-ownership')?.consumers;
      requireThat(Array.isArray(consumers) && consumers.length && new Set(consumers).size === consumers.length
        && consumers.every(consumer => checked?.checks.some(check => check.target === consumer && check.status === 'pass'))
        && capture.assets?.length && checked.search === true && checked.testedConditionsChanged === false,
      'Verify reuse and all affected consumers before stabilizing; changed tested conditions require review and validation');
      const publication = read('publication-evidence');
      const authorization = read('system-publication-authority');
      const checkedRevisions = Object.fromEntries(capture.assets.map(asset => [asset.identity, asset.revision]));
      requireThat(has('publication-evidence') && publication?.owner === read('system-ownership')?.owner
        && linked(publication, approved(task, 'system-ownership'), approved(task, 'work-scope'))
        && digest(publication.revisions) === digest(checkedRevisions),
      'Verify the exact published stable revisions and owner');
      requireThat(facts.publication === true ? approved(task, 'system-publication-authority')
        && authorization?.human === true && authorization.libraryOwner === publication.owner
        && digest(authorization.revisions) === digest(checkedRevisions)
        && linked(authorization, approved(task, 'system-ownership'), approved(task, 'work-scope'))
        && linked(publication, approved(task, 'system-publication-authority'))
        : publication.alreadyStable === true && !checked.changed?.length,
      'Require approval from the human and library owner before publishing a changed library');
      if (code === 'production_ready') requireThat(approved(task, 'selected-ux') && design
        && (!scope.requirements?.essentialBoundary || has('engineering-contract')), 'Production integration inputs must be ready');
      if (code === 'system_only_complete') requireThat(scope.sections?.execution_route === 'maintenance_only'
        || scope.requirements?.systemOnly === true, 'The assignment must be system-only');
      return { stableCoverage: capture.assets, affectedSets: checked.changed ?? [] };
    }
  }

  if (task.stage === 'implement-behavior' && ready) {
    const lane = read('lane-ownership');
    requireThat(lane.joinRequired === (code === 'join_required')
      && (lane.joinRequired || lane.productEvidencePending === (code === 'validation_pending')),
    'Use the approved lane join and product-evidence obligations');
    if (code === 'validation_pending') requireThat(approved(task, 'assumption-basis'), 'Bind the approved pending evidence question');
    if (code === 'release_ready') requireThat(scope.sections?.execution_route === 'code_only',
      'Only a standalone code candidate advances directly to Verify Release');
  }

  if (task.stage === 'integrate-experience') {
    if (code === 'consequential_change') requireThat(task.mode === 'routine', 'Route material change out of routine scope');
    if (code === 'behavior_build_pending') requireThat(facts.separateBuild && !has('behavior-build'),
      'A separately scoped behavior build must still be pending');
    if (code === 'provisional_coverage_missing') requireThat(!has('component-set'), 'Component coverage must still be missing');
    if (code === 'stable_coverage_missing') requireThat(scope.requirements?.sharedSystem && !approved(task, 'system-release')
      && (!scope.requirements.validation || validation(task, read, 'shared_system', design)), 'Bind ready stabilization inputs');
    if (code === 'shared_scope_missing') requireThat(!scope.requirements?.sharedSystem,
      'Identify the observed shared change outside scope');
    if (ready && task.mode === 'provisional') {
      const kind = approved(task, 'provisional-join-authority') ? 'provisional-join-authority' : 'provisional-join';
      const authority = read(kind);
      const question = read('assumption-basis');
      requireThat(code === 'provisional_join' && scope.requirements?.sharedSystem && !approved(task, 'system-release')
        && !approved(task, 'validation-record') && approved(task, kind) && authority?.human === true
        && authority.libraryOwner === true && authority.isolated === true && authority.use === 'validation_only'
        && question?.use === 'shared_system' && authority.objective === question.objective
        && authority.environment === checked?.environment && authority.consumer === checked?.consumer
        && linked(authority, approved(task, 'work-scope'), approved(task, 'assumption-basis'), design)
        && ['foundation-set', 'component-set', 'engineering-contract', 'behavior-build'].every(kind =>
          !has(kind) || linked(authority, has(kind)))
        && authority.inputs.every(ref => task.prerequisites.some(item => item.readiness !== 'draft' && digest(item.artifact) === digest(ref))),
      'Bind the exact dual-authorized isolated validation question, consumers and provisional dependencies');
      requireRuntime(task, facts, capture);
      return { provisional: { authority: digest(approved(task, kind)), environment: authority.environment, consumer: authority.consumer } };
    }
    if (ready) {
      requireThat((task.mode === 'routine') === (code === 'routine_release_ready') || task.mode !== 'routine' && code !== 'provisional_join',
        'Use the production outcome for the applicable integration mode');
      requireThat(!facts.separateBuild || linked(read('behavior-build'), approved(task, 'work-scope'), has('engineering-contract')),
        'Join the exact separate behavior build on its engineering contract');
      requireThat(['engineering-contract', 'behavior-build', 'system-release'].every(kind =>
        !has(kind) || checked?.dependencies?.includes(digest(has(kind)))),
      'Observe each real dependency on its exact bound revision');
      requireThat(!(facts.productionCoverage || scope.requirements?.sharedSystem)
        || approved(task, 'system-release') && read('system-release')?.stableCoverage?.length,
      'Closing production integration requires approved stable system coverage');
      const pending = (scope.requirements?.validation || facts.validationRequired) && !validation(task, read, 'integration', design)
        && !validation(task, read, 'shared_system', design);
      requireThat(Boolean(pending) === (code === 'product_evidence_pending')
        && (!pending || approved(task, 'assumption-basis')), 'Respect the exact pending product evidence obligation');
    }
  }

  if (task.stage === 'verify-release') {
    const candidate = read(build.kind);
    requireThat(tested && linked(candidate, approved(task, 'work-scope'))
      && (task.mode !== 'standalone' || scope.sections?.execution_route === 'code_only')
      && (!facts.userFacing || design && linked(candidate, design, approved(task, 'selected-ux')))
      && (!facts.contractInputs || linked(candidate, has('engineering-contract'))),
    'Verify the exact build against its bound scope, experience and contracts');
    if (code === 'product_evidence_pending') requireThat(facts.validationRequired && !validation(task, read, 'release', build),
      'Required candidate-bound validation must still be pending');
    if (code === 'mapping_pending') requireThat(facts.mappingRequired && !currentMapping(task, read), 'An eligible required mapping must still be pending');
    if (ready) {
      const checkIds = scope.releaseChecks ?? read('verification-plan')?.checks;
      requireThat(Array.isArray(checkIds) && checkIds.length && new Set(checkIds).size === checkIds.length
        && checkIds.every(id => checked?.checks.some(check => check.id === id && check.status === 'pass')),
      'Check every exact criterion approved for release');
      requireThat(checked?.revision === tested && (!facts.validationRequired || validation(task, read, 'release', build)),
        'Release verification requires exact candidate checks and accepted product evidence');
      requireThat(!facts.mappingRequired || currentMapping(task, read),
        'Verify the exact release-required mapping pair');
      if (facts.independentReview || facts.twoAxisReview) verifyReview(checked, facts);
    }
  }

  if (ready && task.stage !== 'stabilize-system') requireRuntime(task, facts, capture);
  return {};
}

function verifyReview(checked, facts) {
  const review = checked?.review;
  requireThat(checked && review && review.candidate === checked.revision && review.independent === true,
    'Required independent review must be bound to the checked revision');
  if (facts.twoAxisReview) requireThat(review.commit && review.baseline && review.commit !== review.baseline
    && review.launchAuthorized === true && review.axes?.length === 2
    && review.axes.some(axis => axis.name === 'standards' && axis.disposition === 'pass')
    && review.axes.some(axis => axis.name === 'spec' && ['pass', 'covered_by_gate'].includes(axis.disposition))
    && new Set(review.axes.map(axis => axis.reviewer)).size === 2,
  'Observe the committed comparison, separate launch authority and both independent review dispositions');
}

function requireRuntime(task, facts, capture) {
  const execution = capture?.execution;
  requireThat(capture?.runtime && execution?.revision === capture.runtime.revision
    && execution.checks.length && execution.checks.every(check => check.status === 'pass'),
  'Require actual passing checked execution on the exact runnable revision');
  requireThat(!facts.devtools || capture.runtime.browser && execution.cleanup,
    'DevTools checks need observed browser interactions and cleanup on the exact candidate');
  requireThat(!facts.unresolvedFailure || execution.diagnosis, 'Record the observed failing feedback loop and confirmed cause');
  requireThat(!facts.tdd || execution.tdd, 'Require exact owner-confirmed test-first evidence and executed Red and Green');
  const required = execution.required;
  requireThat(!required || required.every(id => execution.checks.some(item => item.id === id)),
    'Keep missing scoped checks open');
  if (task.stage === 'integrate-experience' && task.mode !== 'provisional') {
    requireThat(execution.realDependencies, 'Close integration on real dependencies at the exact candidate revision');
  }
}

function observedTest(output, name, passed, readBlob) {
  const text = typeof output === 'string' ? output : readBlob(output.sha256).toString('utf8');
  const line = passed ? /^ok \d+ - (.*)$/ : /^not ok \d+ - (.*)$/;
  return text.startsWith('TAP version 13\n') && text.split('\n').some(value => line.exec(value)?.[1] === name)
    && (passed ? /^# fail 0$/m.test(text) : /(?:ERR_ASSERTION|AssertionError)/.test(text));
}

export function executionCapture(report, retain, runtime, capturedAt, readBlob) {
  const { revision, checks, required, environment, cleanup, diagnosis, tdd, review, search, changed,
    testedConditionsChanged, realDependencies, consumer, dependencies } = report;
  requireThat(typeof revision === 'string' && /^[a-f0-9]{64}$/.test(revision)
    && (!runtime || runtime.revision === revision), 'Bind checks to the exact runnable revision');
  note(environment, 'check environment');
  requireThat(Array.isArray(checks) && checks.length > 0 && checks.length <= 24
    && new Set(checks.map(check => check.id)).size === checks.length, 'Record each observed scoped check once');
  for (const check of checks) {
    note(check.id, 'check identity');
    note(check.target, 'check target');
    requireThat(check.revision === revision && ['pass', 'fail', 'open'].includes(check.status)
      && (check.status !== 'fail' || typeof check.classification === 'string'),
    'Report the check disposition on its exact tested revision');
  }
  requireThat(required === undefined || Array.isArray(required) && required.length <= 24
    && required.every(id => typeof id === 'string' && id.trim()), 'Record required check identifiers');
  requireThat(changed === undefined || Array.isArray(changed)
    && changed.every(kind => ['foundation-set', 'component-set'].includes(kind))
    && new Set(changed).size === changed.length, 'Identify affected system sets exactly');
  requireThat(dependencies === undefined || Array.isArray(dependencies) && dependencies.length <= 20
    && new Set(dependencies).size === dependencies.length && dependencies.every(ref => /^[a-f0-9]{64}$/.test(ref)),
  'Record exact exercised dependency revisions');
  let slices;
  if (tdd) {
    requireThat(Array.isArray(tdd.slices) && tdd.slices.length > 0 && tdd.slices.length <= 8,
      'Record the ordered executed slices');
    slices = tdd.slices.map(({ seam, confirmation, confirmedAt, testWrittenAt, test, testSha256, red, green, nestedInvocation }) => {
      note(seam, 'confirmed public test seam');
      note(test, 'exact failing test name');
      requireThat(Date.parse(confirmedAt) < Date.parse(testWrittenAt) && Date.parse(testWrittenAt) <= Date.parse(red?.at)
        && Date.parse(red.at) < Date.parse(green?.at) && Date.parse(green.at) <= Date.parse(capturedAt)
        && red?.exitCode === 1 && green?.exitCode === 0 && red.revision !== green.revision
        && /^[a-f0-9]{64}$/.test(red.revision) && /^[a-f0-9]{64}$/.test(green.revision),
      'Observe seam confirmation before test writes and the intended Red before Green on distinct revisions');
      sha(testSha256);
      requireThat(red.testSha256 === testSha256 && green.testSha256 === testSha256
        && observedTest(red.output, test, false, readBlob) && observedTest(green.output, test, true, readBlob),
      'Run the same exact test with the intended assertion failure in Red and a passing Green');
      return { seam, test, testSha256, confirmation: retain(confirmation), confirmedAt, testWrittenAt,
        red: { ...red, output: retain(red.output) }, green: { ...green, output: retain(green.output) },
        ...(nestedInvocation && { nestedInvocation: retain(nestedInvocation) }) };
    });
    requireThat(slices.at(-1).green.revision === revision && runtime?.files?.some(file => file.sha256 === slices.at(-1).testSha256)
      && slices.every((slice, index) =>
      index === 0 || Date.parse(slices[index - 1].green.at) <= Date.parse(slice.testWrittenAt)),
    'Complete slices incrementally and bind the final Green to the candidate');
  }
  return { revision, checks: checks.map(check => ({ ...check, evidence: retain(check.evidence) })), required, environment,
    cleanup: cleanup && retain(cleanup), diagnosis: diagnosis && retain(diagnosis), consumer,
    review: review && { candidate: review.candidate, evidence: retain(review.evidence),
      independent: review.independent, commit: review.commit, baseline: review.baseline,
      launchAuthorized: review.launchAuthorized, axes: review.axes?.map(axis => {
        note(axis.reviewer, 'independent reviewer');
        return { name: axis.name, disposition: axis.disposition, reviewer: axis.reviewer, evidence: retain(axis.evidence) };
      }) },
    tdd: slices, search, changed, testedConditionsChanged, realDependencies, dependencies };
}
