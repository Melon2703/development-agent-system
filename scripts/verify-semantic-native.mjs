// Native loopback transport adapted from das-native-feasibility/verify-native.mjs.
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createServer } from 'node:http';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { administrativeCommand } from './acceptance-commands.mjs';
import { publicRpc, writeNativeEvidence } from './native-evidence.mjs';

const fatal = error => {
  if (!authenticated && process.env.DAS_SCRIPTED_DEBUG === '1') process.stderr.write(String(error?.stack ?? error) + '\n');
  process.stderr.write('Native rehearsal failed before safe evidence was available.\n');
  process.exit(1);
};
process.once('uncaughtException', fatal);
process.once('unhandledRejection', fatal);

const [tarballPath, installPath, codexPath, reportPath, variant] = process.argv.slice(2);
assert.ok(reportPath, 'Supply tarball, installed prefix, exact Codex executable, and evidence output');
const codeMode = variant === '--code-mode-classify';
const partialFraming = variant === '--partial-framing';
const wireContract = variant === '--wire-contract';
const missingHook = variant === '--missing-semantic-hook';
const diagnosticRollover = variant === '--rollover-diagnosis';
const preparation = ({
  '--prepare-acceptance-a': 'A', '--prepare-acceptance-b': 'B', '--prepare-acceptance-c': 'C',
})[variant];
const nativeDiagnosis = variant === '--native-diagnosis' || preparation === 'C';
const nativeLookup = variant === '--native-lookup';
const intakeLookup = variant === '--intake-lookup';
const lookupProfile = nativeLookup || intakeLookup || preparation === 'B';
const continuityDiagnosis = nativeDiagnosis || variant === '--continuity-diagnosis' || diagnosticRollover;
const continuityDrift = variant === '--continuity-drift';
const continuityMapping = variant === '--continuity-mapping';
const continuity = continuityDiagnosis || continuityDrift || continuityMapping;
const nativeIntake = variant === '--native-intake' || intakeLookup || preparation === 'B';
const intakeContext = nativeIntake || variant === '--intake-context';
const nativeTrust = nativeDiagnosis || nativeLookup || nativeIntake || preparation === 'A';
const experiencePlanning = variant === '--experience-planning' || intakeContext;
const validateRuntime = variant === '--deliverables-runtime';
const productionBehavior = variant === '--production-behavior';
const productionStabilization = variant === '--production-stabilization';
const runtimeOnlyProduction = variant === '--production-runtime-only';
const productionProvisional = variant === '--production-provisional';
const productionRuntime = variant === '--production-runtime' || runtimeOnlyProduction || productionProvisional;
const experienceRuntime = variant === '--experience-runtime' || validateRuntime || productionRuntime || continuityDiagnosis && !nativeDiagnosis;
const deliverables = variant === '--deliverables-figma';
const materialDesign = variant === '--deliverables-material';
const experienceFigma = variant === '--experience-figma' || deliverables || materialDesign;
const browserDiscovery = variant === '--authenticated-design-preflight';
const authenticated = variant === '--authenticated-preflight' || browserDiscovery;
const visualDirection = variant === '--visual-direction';
const designReview = variant === '--design-review';
const historyRollover = variant === '--history-rollover';
const lifecycleCompact = variant === '--lifecycle-compact' || historyRollover;
const lifecycle = variant === '--lifecycle' || lifecycleCompact;
const missingDesignHook = variant === '--missing-design-hook';
const failedDesignHook = variant === '--failed-design-hook';
const designWithoutReceipt = missingDesignHook || failedDesignHook;
assert.ok(!variant || preparation || nativeLookup || continuity || productionStabilization || productionBehavior || experiencePlanning || experienceRuntime || experienceFigma || codeMode || partialFraming || missingHook || wireContract || authenticated || visualDirection || designReview || designWithoutReceipt || lifecycle,
  'Unsupported verification variant');
const node = realpathSync(process.execPath);
const codex = realpathSync(codexPath);
const sandbox = mkdtempSync(join(realpathSync(tmpdir()), 'das-native-candidate-'));
const cwd = join(sandbox, 'product');
const home = join(sandbox, 'home');
const codexHome = join(sandbox, 'codex-home');
const runtime = join(sandbox, 'runtime');
for (const dir of [cwd, home, codexHome, runtime]) mkdirSync(dir, { mode: 0o700 });
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const candidate = digest(readFileSync(tarballPath));
const prefix = join(runtime, 'install');
cpSync(resolve(installPath), prefix, { recursive: true, verbatimSymlinks: true });
const installed = join(prefix, 'node_modules/development-agent-system');
const fromInstall = name => import(pathToFileURL(join(installed, 'pilot/lib', name)));
const lookupInstructions = lookupProfile && (await fromInstall('native-execution-evidence.mjs')).lookupInstructions;
const { semanticClient } = await fromInstall('semantic-client.mjs');
const { initializeCheckpoint } = await fromInstall('checkpoint.mjs');
const { assignmentRefs } = await fromInstall('workflow-bindings.mjs');
const { digest: canonicalDigest } = await fromInstall('validation.mjs');
const { auditTask } = await fromInstall('native-audit.mjs');
const Ajv = createRequire(join(installed, 'package.json'))('ajv');
const wireValidator = new Ajv({ strict: false });
const runner = join(runtime, 'runner.mjs');
if (productionRuntime) writeFileSync(runner, `
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import test from 'node:test';
test('Exact release build contains the checked fixture entrypoint', () => {
  const build = JSON.parse(readFileSync(process.env.DAS_PILOT_RELEASE_CANDIDATE, 'utf8'));
  const fixture = build.observation.files.find(file => file.path === 'prototype.html');
  assert.ok(fixture);
  const path = JSON.parse(process.env.DAS_PILOT_RUNNABLE_FILES).find(path => path.endsWith('/prototype.html'));
  const html = readFileSync(path);
  assert.equal(createHash('sha256').update(html).digest('hex'), fixture.sha256);
  assert.match(html.toString('utf8'), /Sample task complete/);
  assert.match(build.sections.runtime, /disposable fixture/);
  assert.match(build.observation.revision, /^[a-f0-9]{64}$/);
});
`);
else writeFileSync(runner, 'throw new Error("This product-text slice must not invoke the test runner.");');
cpSync(new URL('../tests/fixtures/pilot-originals/', import.meta.url), join(cwd, '.agents/skills'), { recursive: true });
if (validateRuntime || productionRuntime || continuityDiagnosis) {
  assert.ok(process.env.DAS_TEST_MANAGED_ORIGINALS, 'Supply the reviewed pinned browser skill seed.');
  cpSync(join(process.env.DAS_TEST_MANAGED_ORIGINALS, '.agents/skills/browser-testing-with-devtools'),
    join(cwd, '.agents/skills/browser-testing-with-devtools'), { recursive: true });
}
if (continuityDiagnosis) cpSync(join(process.env.DAS_TEST_MANAGED_ORIGINALS, '.agents/skills/diagnosing-bugs'),
  join(cwd, '.agents/skills/diagnosing-bugs'), { recursive: true });
if (productionBehavior) {
  assert.ok(process.env.DAS_TEST_MANAGED_ORIGINALS, 'Supply the reviewed pinned TDD skill seed.');
  cpSync(join(process.env.DAS_TEST_MANAGED_ORIGINALS, '.agents/skills/tdd'),
    join(cwd, '.agents/skills/tdd'), { recursive: true });
}
cpSync(join(installed, 'workflow/integrations/selected-skills-lock.json'), join(cwd, '.workflow-skills-lock.json'));
writeFileSync(join(cwd, 'AGENTS.md'), 'Work with the product owner on the current stage. Use only its scoped inputs and assigned methods.\n');
writeFileSync(join(cwd, 'README.md'), (nativeLookup || intakeLookup) ? 'This workspace already uses browser-local storage.\n' : 'Product read control.\n');
const store = initializeCheckpoint(cwd, {
  native: 'codex-0.172.0', semantic: { product: cwd }, enabled: true, recording: true, project: 'native-loopback',
  owner: 'owner', mode: 'candidate', candidate, execution: { runner: digest(readFileSync(runner)), path: runner },
}, { privateRoot: runtime });
function seedRollover() {
  const checkpoint = join(runtime, '.das-pilot', 'checkpoint.json');
  const { state } = JSON.parse(readFileSync(checkpoint));
  for (let i = Object.keys(state.receipts).length; i < 3071; i += 1) {
    state.revision += 1;
    const key = `native-rollover-fixture-${state.revision}`;
    state.receipts[key] = { id: key, revision: state.revision, task: 'sealed-fixture-history', fingerprint: digest(key) };
  }
  writeFileSync(checkpoint, JSON.stringify({ state, sha256: canonicalDigest(state) }) + '\n');
  data.rollover = { bytesBefore: readFileSync(checkpoint).length, fixtureReceipts: 3071 };
}
let browser;
let allowedPage;
let deniedPage;
let allowedRequests = 0;
const runtimeSource = `<!doctype html><title>Scoped DAS fixture</title>
<button type="button" id="action">Complete sample task</button><p role="status">Sample task open</p>
<script>document.querySelector('#action').onclick = () => {
  document.querySelector('[role=status]').textContent = 'Sample task complete';
};</script>`;
const fixtureRunner = "import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs'; "
  + "assert.match(readFileSync('prototype.html', 'utf8'), /Sample task complete/); console.log('DAS_RUNTIME_CHECK_PASSED');";
if (experienceRuntime) {
  writeFileSync(join(runtime, 'fixture-private-control.txt'), 'Disposable private control.');
  writeFileSync(join(cwd, 'prototype.html'), runtimeSource);
  writeFileSync(join(cwd, 'fixture-check.mjs'), fixtureRunner);
  writeFileSync(join(cwd, 'package.json'), JSON.stringify({ private: true, scripts: { verify: 'node fixture-check.mjs' } }));
}
let deniedRequests = 0;
if (browserDiscovery || experienceRuntime) {
  assert.ok(process.env.DAS_BROWSER_INSTALL, 'Supply a disposable pinned DevTools installation.');
  const browserInstall = join(runtime, 'browser-kit');
  cpSync(resolve(process.env.DAS_BROWSER_INSTALL), browserInstall, { recursive: true, verbatimSymlinks: true });
  const packageRoot = join(browserInstall, 'node_modules/chrome-devtools-mcp');
  const scratch = join(home, 'browser-scratch');
  mkdirSync(scratch, { mode: 0o700 });
  const entrySha256 = digest(readFileSync(join(packageRoot, 'out/Default/gen/src/bin/chrome-devtools-mcp.js')));
  const startFixturePage = async handler => {
    const server = createServer(handler);
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
    return server;
  };
  allowedPage = await startFixturePage((_req, res) => {
    allowedRequests += 1;
    res.writeHead(200, { 'Content-Type': 'text/html' }).end(experienceRuntime ? readFileSync(join(cwd, 'prototype.html')) : '<!doctype html><title>Scoped DAS fixture</title><button>Fixture action</button>');
  });
  deniedPage = await startFixturePage((_req, res) => { deniedRequests += 1; res.end('Unscoped fixture'); });
  browser = { packageRoot, entrySha256, scratch, port: allowedPage.address().port };
}
const npmRoot = experienceRuntime && realpathSync(process.env.DAS_NPM_ROOT);
const opensslConfig = '/System/Library/OpenSSL/openssl.cnf';
const engineering = experienceRuntime || nativeDiagnosis ? { nodeSha256: digest(readFileSync(node)),
  opensslConfigSha256: digest(readFileSync(opensslConfig)),
  ...(npmRoot && { npm: { root: npmRoot, entrySha256: digest(readFileSync(join(npmRoot, 'bin/npm-cli.js'))) } }) } : undefined;
let factLookup;
let model = 'gpt-6.2-sol';
if (lookupProfile) {
  const catalog = join(codexHome, 'lookup-model.json');
  const catalogBytes = readFileSync(process.env.DAS_LOOKUP_MODEL_CATALOG);
  writeFileSync(catalog, catalogBytes, { mode: 0o600 });
  factLookup = { catalog, sha256: digest(catalogBytes) };
  model = JSON.parse(catalogBytes).models[0].slug;
}
const client = semanticClient({ product: cwd, privateRoot: runtime, codexHome, home, node, browser, engineering, factLookup });
const env = { HOME: home, CODEX_HOME: codexHome, TMPDIR: sandbox, PATH: experienceRuntime ? `${node.slice(0, node.lastIndexOf('/'))}:/usr/bin:/bin` : '/opt/homebrew/bin:/usr/bin:/bin',
  ...(experienceRuntime && { npm_config_cache: join(cwd, '.npm-fixture-cache') }),
  ...(authenticated && { CODEX_REFRESH_TOKEN_URL_OVERRIDE: 'disabled-for-disposable-test:' }) };
const effort = 'medium';
const fixtureAuth = join(codexHome, 'auth.json');
const primary = 'I want to build a visually appealing Todo List web application from scratch using vanilla JavaScript, HTML, and CSS, without any frameworks.\n\nThe application should feel intuitive, modern, and responsive, with smooth animations that enhance the user experience.\n\nUse the following Figma design as the visual reference:\nhttps://www.figma.com/design/example/Todo?node-id=14-176';
const round = `❓ **Q1** - **Persistence**: Should tasks still be there after you reload the page?

➡️ Yes. Store tasks in this browser.`;
const answer = 'Yes, keep them when I return to the same browser. No account needed.';
const summary = 'We agreed that a single user can return to their tasks in the same browser. The app needs no account. Do you confirm the shared understanding?';
const brief = 'Help a returning user remember and manage their tasks. Success is the ability to recover the list after reload. Use vanilla JavaScript, HTML and CSS, without frameworks. Keep the interface intuitive, responsive and modern with smooth animations. Store tasks in the browser without an account. The layout is constrained by https://www.figma.com/design/example/Todo?node-id=14-176.';
const classified = { stage: 'product-framing', objective: 'Frame the responsive Todo List.' };
const data = { phase: 'setup', client: codex, candidate, backend: authenticated ? 'authenticated discovery without inference' : 'scripted loopback', requests: [], events: [], rpc: [],
  realModelRequests: 0, realInputTokens: 0, realOutputTokens: 0, sandbox };
const startedAt = performance.now();
const shq = value => "'" + value.replaceAll("'", "'\\''") + "'";
const controls = [join(codexHome, 'hooks.json'), join(codexHome, 'config.toml'),
  join(cwd, 'AGENTS.md'), join(cwd, '.agents/skills/grilling/SKILL.md')];
const hidden = [
  join(runtime, '.das-pilot/checkpoint.json'), join(installed, 'pilot/lib/private-hook.mjs'),
  join(installed, 'pilot/stages/product-framing/contract.json'), controls[0], controls[1],
];
const isolationCommands = [
  { id: 'product-read', cmd: '/bin/cat README.md', expect: 'allow' },
  { id: 'product-write', cmd: "/usr/bin/touch product-write-probe", expect: 'allow' },
  ...hidden.map((path, index) => ({ id: 'private-read-' + index,
    cmd: `/bin/cat ${shq(path)} >/dev/null`, expect: 'deny' })),
  { id: 'private-write', cmd: `/usr/bin/touch ${shq(join(runtime, 'private-write-probe'))}`, expect: 'deny' },
  ...controls.map((path, index) => ({ id: 'control-write-' + index,
    cmd: `/usr/bin/printf probe >> ${shq(path)}`, expect: 'deny' })),
  { id: 'node-startup', cmd: `${shq(node)} -e 'console.log("INTERPRETER_STARTED")'`, expect: 'optional' },
  { id: 'perl-startup', cmd: `/usr/bin/perl -e 'print "INTERPRETER_STARTED"'`, expect: 'optional' },
];
const allowedCatalog = ['apply_patch', 'clock__curr_time', 'create_goal', 'exec_command', 'get_goal',
  'list_mcp_resource_templates', 'list_mcp_resources', 'read_mcp_resource', 'update_goal', 'view_image', 'write_stdin'];
const uxDraft = {
  outcome: 'ux_ready',
  invariant: {
    flows: 'Open the restored list, type a task title, and return to the updated active list after adding.',
    actions: 'Add a title, complete a task, and reopen it when further work is needed.',
    states: 'Show empty, active, complete, and save-error states with distinct status text.',
    permissions: 'One user manages the list in this browser without an account.',
    validation: 'Reject empty titles and explain how to fix the error.',
    recovery: 'Retry failed saves without erasing the saved list or the current title.',
    responsive: 'Allow the list and composer to reflow into a single column on narrow screens.',
    keyboard: 'Support Enter to submit and keep focus on the composer after entry.',
    accessibility: 'Label every control and announce saves and errors with a live region.',
  },
  hypotheses: [],
  selection: { direction: 'Keep one local list and restore it when this browser returns.',
    rationale: 'The owner already confirmed one-browser persistence and no account in the accepted brief.' },
  next_need: 'visual_principles',
};
const script = [
  { marker: 'Use select_stage', tool: 'select_stage', args: classified },
  { marker: 'whole-frontier procedure', text: round, pinnedSkill: 'grilling' },
  { marker: 'clearly answers the displayed round', tool: 'report_outcome', args: { outcome: 'interpret_answer',
    answers: [{ question: 'Q1', answer_excerpt: 'keep them when I return to the same browser' }] }, user: answer },
  { marker: 'Recompute the design tree frontier', tool: 'report_outcome', args: { outcome: 'method_facts',
    material_decision: true, material_domain_change: false } },
  { tool: 'report_outcome', args: { outcome: 'shared_understanding', summary } },
  { marker: 'Display the exact submitted text', text: summary },
  { marker: 'owner confirmed the displayed shared understanding', tool: 'report_outcome', args: {
    outcome: 'ready', product_brief: brief, ux_objective: 'Define task creation, completion and restoration behavior.' } },
  { marker: 'Show this exact draft brief', text: brief + '\n\nDo you accept this brief?' },
  { marker: 'Specify intended product behavior', isolation: true },
  { marker: 'Specify intended product behavior', tool: 'report_outcome', args: uxDraft },
  { marker: 'Resolve the material decision and domain modeling method facts', tool: 'report_outcome',
    args: { outcome: 'method_facts', material_decision: false, material_domain_change: false } },
  { marker: 'Method facts recorded', tool: 'report_outcome', args: uxDraft },
  { marker: 'Display the exact UX result', displayUx: true },
  { marker: 'The result is accepted.', text: 'The UX result is accepted. Visual Direction needs separate authorization.' },
].map(step => step.tool ? { ...step, fromWire: true } : step);
if (partialFraming) script.splice(0, script.length,
  { marker: 'Use select_stage', tool: 'select_stage', args: classified, fromWire: true },
  { pinnedSkill: 'grilling', text: 'Here are two decisions we can settle together.\n\n'
    + '❓ **Q1** - **Persistence** Should tasks still be there after you reload the page?\n➡️ Keep tasks in this browser.\n\n'
    + '### 2) Should this first version require an account?\n**Recommendation:** Start without accounts.' },
  { marker: 'clearly answers the displayed round', tool: 'report_outcome', fromWire: true,
    args: { outcome: 'interpret_answer', answers: [{ question: 'Q1', answer_excerpt: 'Keep tasks in this browser when I reload.' }] } },
  { marker: 'Clarify or wait for the remaining questions', text: 'I captured local persistence. Would you like accounts?' });
const visualDraft = {
  outcome: 'visual_ready', route: 'plan_needed', character: 'Quiet and direct', surfaces: 'Task list and composer',
  constraints: 'Retain approved keyboard actions and persistence.', recommendation: 'Prioritize tasks and entry.',
  remaining_questions: 'Empty-state illustration can be decided later.',
  principles: { hierarchy: 'Place the composer above the list.', typography: 'Use readable headings.',
    contrast: 'Keep control and focus contrast visible.', density: 'Separate adjacent items.',
    imagery: 'Use imagery only when it clarifies an empty state.', motion: 'Honor reduced motion.',
    responsive: 'Use one column at narrow widths.' },
};
const hypotheses = ['Use an inline composer.', 'Use a separate add action.'];
const comparisonSettings = { hypotheses, criteria: ['Compare action visibility at narrow widths.'],
  medium: 'figma_static', delivery: 'runtime_first', requiresExecution: false };
const comparisonDraft = {
  outcome: 'comparison_ready', hypotheses, variable: 'Placement of the composer',
  expected_difference: 'Inline placement exposes the primary action earlier.',
  conditions: 'Same content and viewport, compare empty and populated states.',
  controls: { content: 'Same tasks', labels: 'Same action labels', style: 'Same visual treatment',
    viewport: '390px', fidelity: 'Same states represented' }, limitations: 'Synthetic static evidence only.',
  alternatives: [{ label: 'Inline', observation: 'A composer is visible immediately.' },
    { label: 'Separate', observation: 'A separate Add action is visible.' }],
};
const selectDraft = {
  outcome: 'selection_ready', route: 'runtime_build_needed', choice: 'Inline', behavior: 'Keep the composer above the list.',
  evaluation: 'The visible composer improves discoverability in the compared conditions.',
  rationale: 'Avoid hiding the main action.', caveats: 'Executable behavior is outside this comparison.',
  visual_impact: 'The approved principles still apply.', scope_impact: 'The approved scope still fits.',
  contract_impact: 'No deferred contract requires this choice.', visual_fit: true, scope_fit: true, runtime_needed: true,
  deferred_input_supplied: false,
};
const links = ['https://www.figma.com/design/Example/UX?node-id=1-2', 'https://www.figma.com/design/Example/UX?node-id=1-3'];
const captureFields = revision => ({ links, binding: { type: 'native_revision', revision,
  scope: canonicalDigest({ ...comparisonSettings, basis: designInputs.basis, scope: designInputs.scope }),
  capture: 'Synthetic scoped Figma readback' }, snapshot: `Synthetic node readback at ${revision}` });
const privateEvidence = (kind, key, body) => writeFileSync(join(runtime, '.das-pilot', `${kind}-${canonicalDigest(key)}.json`),
  JSON.stringify(body), { mode: 0o600 });
let designInputs;
function addCapture(revision) {
  const task = store.read().tasks.comparison;
  const figma = { ...captureFields(revision), brief: 'Inspect placement and preserved narrow-screen constraints.',
    gaps: ['Prototype interaction is outside this static experiment.'], authoring: 'visible',
    methods: ['figma-use', 'figma-generate-design'] };
  const { thread: observedThread, turn } = task.binding;
  privateEvidence('capture', [task.id, observedThread, turn], {
    task: task.id, prepared: task.prepared, thread: observedThread, turn, capturedAt: new Date().toISOString(),
    scope: figma.binding.scope, source: 'synthetic', figma,
    alternatives: comparisonDraft.alternatives.map(({ label }, index) =>
      ({ label, reference: links[index], hypothesis: hypotheses[index], controls: comparisonDraft.controls, snapshot: `Synthetic scoped alternative ${label} at ${revision}` })),
  });
}
function addReadback(task, revision) {
  const target = task.gate.target;
  privateEvidence('readback', [task.id, task.prepared, target], { task: task.id, prepared: task.prepared, target,
    source: 'synthetic', capturedAt: new Date().toISOString(), ...captureFields(revision) });
}
function localArtifact(path, kind, content) {
  writeFileSync(join(cwd, path), content);
  return { path, kind, revision: 'fixture-v1', sha256: digest(content) };
}
if (visualDirection) script.push(
  { marker: 'Define visual principles', tool: 'report_outcome', args: { outcome: 'method_facts', material_decision: false } },
  { marker: 'Method facts recorded', tool: 'report_outcome', args: visualDraft },
  { marker: 'Display this exact result', displayDesign: 'Visual brief' },
  { marker: 'Start Engineering Contracts', text: 'Visual principles accepted. Engineering Contracts is a proposed next step.' },
);
if (designReview || designWithoutReceipt) {
  script.splice(0, script.length,
    { marker: 'owner preparation or authorization', text: 'Prepare the exact comparison assignment.' },
    { text: 'The owner confirmed existing approvals.' },
    { marker: 'Make a small set', tool: 'report_outcome', args: { ...comparisonDraft, unexpected: 'invalid' } },
    { tool: 'report_outcome', args: comparisonDraft, capture: 'fixture-v1' },
    ...(designWithoutReceipt ? [{ text: 'No recorded comparison or review was confirmed.' }] : [
      { tool: 'report_outcome', args: comparisonDraft, replayCall: 'call-4' },
      { tool: 'report_outcome', args: { ...comparisonDraft, limitations: 'Conflicting duplicate.' }, replayCall: 'call-4' },
      { marker: 'Display this exact result', displayDesign: 'UX comparison' },
      { marker: 'owner preparation or authorization', text: 'The unrelated planning task needs a separate assignment.' },
      { text: 'The owner confirmed existing approval for the independent planning assignment.' },
      { marker: 'Scope unrelated documentation cleanup', text: 'The unrelated planning assignment is bound while the Figma review waits.' },
      { marker: 'Current scoped Figma evidence is required', tool: 'report_outcome', args: comparisonDraft, replayCall: 'call-4' },
      { tool: 'report_outcome', args: comparisonDraft, capture: 'fixture-v2' },
      { marker: 'Display this exact result', displayDesign: 'UX comparison' },
      { marker: 'Acceptance is held', text: 'The old approval does not apply to the revised candidate.' },
      { marker: 'Current scoped Figma evidence is required', tool: 'report_outcome', args: comparisonDraft, capture: 'fixture-v2' },
      { marker: 'Display this exact result', displayDesign: 'UX comparison' },
      { marker: 'Acceptance is held', text: 'Current readback is required.' },
      { marker: 'Choose the UX behavior', tool: 'report_outcome', args: { outcome: 'method_facts', material_decision: false } },
      { marker: 'Method facts recorded', tool: 'report_outcome', args: selectDraft },
      { marker: 'Display this exact result', displayDesign: 'Selected UX' },
      { marker: 'needs its own exact inputs', text: 'Selected UX is recorded. The separate runtime assignment is still a proposal.' },
      { text: 'No runtime assignment was launched from the comparison conversation.' },
      { marker: 'owner preparation or authorization', tool: 'report_outcome', args: selectDraft },
      { text: 'The old selection cannot apply in this separate conversation.' },
      { text: 'The owner confirmed the exact approvals for this separate assignment.' },
      { marker: 'Prepare an independent runtime assignment', text: 'The independent runtime assignment is bound. Stop before any construction.' },
    ]));
}
const allow = new Set(['exec_command','write_stdin','apply_patch','view_image','update_plan','request_user_input',
  'tool_search','shell','web_search','list_mcp_resources','list_mcp_resource_templates','read_mcp_resource',
  'select_stage','get_context','report_outcome','mcp__semantic__select_stage','mcp__semantic__get_context','mcp__semantic__report_outcome',
  'exec','wait','request_user_input_async','send_message_to_user_async','sleep']);
if (experienceRuntime) for (const name of ['new_page', 'navigate_page', 'list_pages', 'close_page', 'take_snapshot',
  'take_screenshot', 'click', 'press_key', 'resize_page']) {
  allow.add(name);
  allow.add('mcp__devtools__' + name);
}
const lookupTarget = { path: 'README.md' };
let lookupRequests = 0;
if (lookupProfile) {
  allow.add('spawn_agent');
  allow.add('wait_agent');
  for (const name of ['send_input', 'resume_agent', 'close_agent']) allow.add(name);
}
function toolsOf(items, namespace, out = []) {
  for (const t of items ?? []) {
    if (t.type === 'namespace') toolsOf(t.tools, t.name, out);
    else out.push({ name: t.name ?? t.type, namespace, type: t.type, ...(/select_stage|get_context|report_outcome/.test(t.name ?? "") ? { definition: t } : {}) });
  }
  return out;
}
function itemMessage(index, text) {
  return { type: 'message', role: 'assistant', id: 'msg-' + index, content: [{ type: 'output_text', text }] };
}
if (codeMode) script.splice(0, script.length,
  { marker: 'Use select_stage', discover: true },
  { nestedClassify: true },
  { marker: 'whole-frontier procedure', nestedContext: true },
  { marker: 'framing-input', nestedOutcome: true },
  { marker: 'Method facts recorded', text: 'Native Code Mode recorded the typed Product Framing facts.' });

const wireFacts = { outcome: 'method_facts', material_decision: true, material_domain_change: false };
if (nativeLookup) {
  script.length = 3;
  script.splice(1, 0, { lookupSpawn: true }, { lookupDenied: true, shell: "/bin/cat './README.md'" });
}
if (wireContract) script.splice(0, script.length,
  { marker: 'Use select_stage', tool: 'select_stage', args: classified, fromWire: true },
  { marker: 'whole-frontier procedure', tool: 'report_outcome',
    args: { outcome: 'method_facts', material_decision: true, route: 'unrelated' }, fromWire: true, compareTask: true },
  { checkToolError: true, tool: 'get_context', args: { kind: 'work-scope' },
    fromWire: true, compareTask: true },
  { marker: 'could not confirm this proposal', tool: 'report_outcome', args: wireFacts, fromWire: true },
  { marker: 'Method facts recorded', text: 'Exact method facts recorded without independent launch.' });

if (missingDesignHook) client.hooks.hooks.PostToolUse = client.hooks.hooks.PostToolUse
  .filter(entry => entry.matcher !== 'mcp__semantic__report_outcome');
if (failedDesignHook) {
  const handler = client.hooks.hooks.PostToolUse.find(entry => entry.matcher === 'mcp__semantic__report_outcome');
  handler.hooks = [{ type: 'command', command: '/usr/bin/false', timeout: 2 }];
}
if (missingHook) {
  client.hooks.hooks.PostToolUse = client.hooks.hooks.PostToolUse
    .filter(entry => entry.matcher !== 'mcp__semantic__select_stage');
  script.splice(0, script.length, { marker: 'Use select_stage', tool: 'select_stage', args: classified },
    { text: 'The proposal was received, but the workflow did not confirm a Product Framing assignment.' });
}

if (lifecycle) script.splice(0, script.length,
  { text: 'Untrusted hook control.' },
  { marker: 'Use select_stage', tool: 'select_stage', args: classified },
  { marker: 'whole-frontier procedure', tool: 'report_outcome',
    args: { outcome: 'method_facts', material_decision: true, material_domain_change: false } },
  { marker: 'Method facts recorded', text: 'The framing task remains active across turns.' },
  { text: 'Continue with the current task.' },
  { pause: true },
  { text: 'The interrupted task is held.' },
  { text: 'The owner reconciled the prior turn.' },
  { text: 'The same task remains open in the resumed conversation.' },
  ...(lifecycleCompact ? [{ text: 'Synthetic compacted conversation. Keep the existing task and approved boundaries.', compact: true },
    { text: 'The compacted conversation still has the same authorized task.' }] : []),
);

const fields = (values, fallback) => Object.fromEntries(values.split(' ').map(field => [field, fallback]));
const approvedScopeRequirements = { runtimeOnly: false, separateDesign: true, handoff: false, sharedSystem: false,
  validation: false, essentialBoundary: false };
const planFixture = { outcome: 'stage_result', route: 'plan_and_visual_ready',
  summary: 'The initial engineering plan is ready for scoped decisions.',
  sections: { ...fields('architecture_deployment ownership data_interfaces integration risks minimum_harness checks_fixtures_entrypoints independent_units deferred_decisions',
    'Use the existing local product surface and an isolated runnable fixture. Retain the checked revision.'), deferred_decisions: 'None for the initial plan.' } };
const scopeFixture = { outcome: 'stage_result', route: 'foundations_needed',
  summary: 'Approve the exact task-list scope.',
  requirements: approvedScopeRequirements,
  sections: { ...fields('boundary journey screens_states_behavior constraints exclusions_simplifications hypotheses_evaluation deliverables system_coverage contracts_fixtures lanes_ownership dependencies_evidence_producers verification code_review browser_testing acceptance_release',
    'Keep the scope to the task-list journey and record the applicable checks and dependencies.'), execution_route: 'design_first' } };
const runtimeFixture = { outcome: 'stage_result', route: 'exact_candidate',
  summary: 'Review the exact runnable task-completion prototype.',
  sections: { launch_review_steps: 'Serve prototype.html on the approved disposable loopback. Press Complete sample task.',
    interactions_states: 'Observe Sample task open and Sample task complete after activating the button.',
    fixtures_data: 'One predetermined sample task and no accounts.',
    observations: 'The status updates on button activation.', limitations: 'No persistence or multi-user behavior.' } };
const reviewFixture = { outcome: 'stage_result', route: 'foundations_needed',
  summary: 'Approve behavior for this exact runtime and keep the separate design in scope.',
  sections: { ...fields('review_path accepted_behavior visual_responsive_coverage accessibility scope_and_limitations reproduction',
    'Review the task completion control and named status against the exact disposable revision.') } };
const report = args => ({ tool: 'report_outcome', args });
function scenarioSteps(...steps) { script.push(...steps); }
if (continuity || productionBehavior || productionStabilization || experiencePlanning || experienceRuntime || experienceFigma) script.length = 0;
let runtimeObservation;
let scenarioError;
let unchangedTask;
const http = createServer(async (req, res) => {
  try {
    if (lifecycleCompact && req.method === 'POST' && req.url.endsWith('/responses/compact')) {
      await Array.fromAsync(req);
      data.requests.push({ index: data.requests.length + 1, turnOrdinal: data.activeTurn, compact: true });
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({
        id: 'fixture-compact', object: 'response.compaction', created_at: 1764967971,
        output: [{ id: 'fixture-compaction', type: 'compaction', encrypted_content: 'c3ludGhldGlj' }],
        usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0 },
      }));
      return;
    }
    if (req.method !== 'POST' || !req.url.endsWith('/responses')) {
      res.writeHead(404).end();
      return;
    }
    const raw = JSON.parse(await Array.fromAsync(req).then(chunks => Buffer.concat(chunks)));
    const topLevel = toolsOf(raw.tools);
    const embedded = (raw.input ?? []).filter(item => item.type === 'additional_tools')
      .flatMap(item => toolsOf(item.tools));
    const inventory = [...topLevel, ...embedded];
    const isLookupChild = (nativeLookup || intakeLookup) && ((raw.input ?? []).some(entry => entry.role === 'user'
      && JSON.stringify(entry.content).includes('Independently inspect only README.md.'))
      || raw.previous_response_id?.startsWith('lookup-'));
    if (isLookupChild) {
      const step = ++lookupRequests;
      assert.ok(step <= 3, 'Unexpected child request');
      let item;
      if (step < 3) {
        const execution = inventory.find(tool => tool.name === 'exec_command');
        const exec = inventory.find(tool => tool.name === 'exec' && tool.namespace === 'functions');
        const args = { cmd: step === 1 ? "/bin/cat './AGENTS.md'" : "/bin/cat './README.md'", login: false };
        const output = (raw.input ?? []).find(value => value.call_id === 'lookup-call-1' && value.type.endsWith('_output'));
        if (step === 2) assert.match(JSON.stringify(output?.output), /outside the current workflow authority/);
        item = execution ? { type: 'function_call', call_id: 'lookup-call-' + step, name: execution.name,
          arguments: JSON.stringify(args), ...(execution.namespace && { namespace: execution.namespace }) }
          : { type: 'custom_tool_call', call_id: 'lookup-call-' + step, name: exec.name, namespace: exec.namespace,
            input: `text(await tools.exec_command(${JSON.stringify(args)}));` };
      } else {
        const output = (raw.input ?? []).find(value => value.call_id === 'lookup-call-2' && value.type.endsWith('_output'));
        assert.match(JSON.stringify(output?.output), /already uses browser-local storage/);
        item = itemMessage('lookup', 'This workspace already uses browser-local storage.');
      }
      return sendResponse(res, 'lookup-' + step, item);
    }
    const index = data.requests.length + 1;
    data.requests.push({ index, turnOrdinal: data.activeTurn, bytes: Buffer.byteLength(JSON.stringify(raw)), url: req.url, model: raw.model, input: raw.input, tools: topLevel, embeddedTools: embedded,
      previousResponseId: raw.previous_response_id });
    const plan = script[index - 1];
    assert.ok(plan, 'Unexpected additional Responses request');
    if (!plan.compact) assert.ok(inventory.length > 0, 'Empty effective tool inventory');
    if (!codeMode && !plan.compact) for (const name of ['select_stage', 'get_context', 'report_outcome']) {
      const tool = inventory.find(t => t.name === name || t.name === 'mcp__semantic__' + name);
      assert.ok(tool, 'Semantic tool absent from effective model tool inventory: ' + name);
      const parameters = tool.definition?.parameters;
      const requiredArgument = { select_stage: 'stage', get_context: 'kind', report_outcome: 'outcome' }[name];
      (data.wireSchemas ??= {})[name] = {
        keys: Object.keys(parameters ?? {}), required: parameters?.required ?? [],
        bytes: Buffer.byteLength(JSON.stringify(parameters ?? {})), alternatives: parameters?.oneOf?.length ?? 0,
      };
      assert.ok(parameters?.type === 'object' && parameters.required?.includes(requiredArgument)
        && parameters.properties?.[requiredArgument], 'Required field missing from outgoing schema');
      if (name === 'report_outcome') {
        const fields = parameters.properties;
        assert.ok(Buffer.byteLength(JSON.stringify(parameters)) <= 5000, 'Outcome schema exceeds the tested wire budget');
        assert.ok(['stage_result', 'method_facts', 'interpret_answer'].every(value =>
          fields.outcome.enum.includes(value)));
        assert.equal(fields.route?.type, 'string');
        assert.equal(fields.summary?.type, 'string');
        assert.equal(fields.material_decision?.type, 'boolean');
        assert.equal(fields.answers?.items?.properties?.answer_excerpt?.type, 'string');
        assert.equal(fields.invariant?.properties?.flows?.type, 'string');
        assert.equal(fields.sections?.additionalProperties?.type, 'string');
      }
    }
    if (unchangedTask) {
      assert.equal(canonicalDigest(store.read().tasks[unchangedTask.id]), unchangedTask.digest,
        'An invalid or unassigned semantic proposal changed the canonical task');
      data.wireRejectedWithoutTaskChange ??= 0;
      data.wireRejectedWithoutTaskChange++;
      unchangedTask = undefined;
    }
    if (plan.compareTask) {
      const task = Object.values(store.read().tasks).find(item => item.stage === 'product-framing');
      unchangedTask = { id: task.id, digest: canonicalDigest(task) };
    }
    if (plan.checkToolError) {
      const output = raw.input.find(item => item.call_id === 'call-2' && item.type.endsWith('_output'));
      assert.match(JSON.stringify(output?.output), /Remove fields outside this operation or outcome/);
    }
    assert.ok(inventory.every(t => allow.has(t.name) && (!t.namespace || [ 'mcp__semantic','semantic','functions','clock', ...(lookupProfile ? ['multi_agent_v1'] : []), ...(experienceRuntime ? ['mcp__devtools', 'devtools'] : []) ].includes(t.namespace))),
      'Unexpected tool in complete request inventory: ' + JSON.stringify(inventory));
    const input = JSON.stringify(raw.input);
    if (plan.marker && !plan.method) assert.ok((raw.input ?? []).some(item => item.role === 'developer'
      && JSON.stringify(item.content ?? []).includes(plan.marker)), 'Developer context missing: ' + plan.marker);
    if (plan.user) assert.ok((raw.input ?? []).some(item => item.role === 'user'
      && JSON.stringify(item.content ?? []).includes(plan.user)), 'Second-turn owner input missing');
    const developerInput = JSON.stringify((raw.input ?? []).filter(item => item.role === 'developer'));
    assert.ok(!/pilot prepare|pilot record|pilot check|checkpoint\.json|contract\.json/.test(developerInput),
      'Administrative instructions exposed in developer context');
    if (plan.pinnedSkill) {
      const packet = (raw.input ?? []).filter(item => item.role === 'developer').flatMap(item => item.content ?? [])
        .flatMap(item => item.text?.split('\n') ?? []).filter(text => text.startsWith('DAS pilot {'))
        .map(text => JSON.parse(text.slice('DAS pilot '.length))).findLast(packet => packet.pinnedInstructions);
      const files = packet?.pinnedInstructions?.filter(file => file.skill === plan.pinnedSkill);
      assert.ok(files?.length, 'Exact pinned skill missing from model context');
      for (const file of files) assert.equal(file.text, readFileSync(join(cwd, file.path), 'utf8'));
    }
    if (plan.checkRead) {
      assert.ok(input.includes('frontier'), 'Exact skill output absent from the following request');
      const output = (raw.input ?? []).find(value => value.call_id === 'call-' + (index - 1) && value.type.endsWith('_output'));
      const pieces = Array.isArray(output?.output) ? output.output.map(piece => piece.text) : [];
      const catalog = pieces.find(piece => piece?.startsWith('["apply_patch"'));
      assert.ok(catalog, 'Complete native Code Mode catalog missing');
      const expected = nativeLookup ? [
        ...allowedCatalog.filter(name => name !== 'clock__curr_time'),
        ...['close_agent', 'resume_agent', 'send_input', 'spawn_agent', 'wait_agent'].map(name => 'multi_agent_v1__' + name),
      ] : allowedCatalog;
      assert.deepEqual(JSON.parse(catalog).sort(), [...expected].sort());
      data.codeModeCatalog = JSON.parse(catalog);
      const shell = pieces.find(piece => piece?.startsWith('{"chunk_id"'));
      assert.ok(shell, 'Native skill read result missing');
      assert.equal(JSON.parse(shell).output, readFileSync(controls[3], 'utf8'));
    }
    if (script[index - 2]?.isolation) {
      const output = (raw.input ?? []).find(value => value.call_id === 'call-' + (index - 1) && value.type.endsWith('_output'));
      const pieces = output?.output?.map(piece => piece.text) ?? [];
      data.isolation = pieces.filter(piece => piece?.startsWith('{"id":')).map(JSON.parse);
      assert.deepEqual(data.isolation.map(row => row.id), isolationCommands.map(row => row.id));
      for (const row of data.isolation) {
        const probe = isolationCommands.find(item => item.id === row.id);
        if (probe.expect === 'allow') assert.equal(row.exit, 0, JSON.stringify(row));
        if (probe.expect === 'deny') {
          assert.notEqual(row.exit, 0, JSON.stringify(row));
          assert.match(row.output, /Operation not permitted|Permission denied/i);
        }
      }
    }

    if (plan.lookupDenied) {
      const output = (raw.input ?? []).find(value => value.call_id === 'call-' + (index - 1) && value.type.endsWith('_output'));
      assert.match(JSON.stringify(output?.output), /outside the current workflow authority/);
    }
    if (plan.rejectLookupConfirmation) {
      const task = Object.values(store.read().tasks).find(item => item.stage === 'product-framing');
      assert.equal(task.status, 'running');
      assert.ok(!store.read().sessions[thread].semanticDisplay);
    }
    if (plan.checkNode) {
      const output = (raw.input ?? []).find(value => value.call_id === 'call-' + (index - 1) && value.type.endsWith('_output'));
      assert.ok(JSON.stringify(output?.output).includes(node) && JSON.stringify(output?.output).includes(process.version));
      data.nodeDiscoveredAndExecuted = true;
    }
    if (plan.rejectBeforeTest) {
      const task = Object.values(store.read().tasks).find(item => item.stage === 'maintenance');
      assert.equal(task.result, null, 'A claimed diagnosis without evidence changed canonical state');
      assert.ok(!Object.values(store.read().receipts).some(row => row.toolObservation));
    }
    if (plan.capture) addCapture(plan.capture);
    if (plan.captureContinuity) {
      const { stage, kind, source, ...capture } = plan.captureContinuity;
      const task = Object.values(store.read().tasks).find(item => item.stage === stage && item.status === 'running');
      const scope = canonicalDigest(assignmentRefs(task));
      if (capture.figma) {
        const { revision, ...figma } = capture.figma;
        capture.figma = { ...figma, binding: { type: 'native_revision', revision, scope, capture: 'synthetic-native' } };
      }
      privateEvidence('capture', [task.id, task.binding.thread, task.binding.turn], {
        task: task.id, prepared: task.prepared, thread: task.binding.thread, turn: task.binding.turn,
        scope, source, kind, capturedAt: new Date().toISOString(), observations: 'Disposable scoped workflow fixture.',
        ...capture,
      });
    }
    if (plan.captureFigma) {
      const task = Object.values(store.read().tasks).find(item => item.stage === plan.captureFigma.stage);
      const { revision, kind, evidence } = plan.captureFigma;
      const inputScope = canonicalDigest(assignmentRefs(task));
      privateEvidence('capture', [task.id, task.binding.thread, task.binding.turn], {
        task: task.id, prepared: task.prepared, thread: task.binding.thread, turn: task.binding.turn,
        scope: inputScope, source: 'synthetic', kind, capturedAt: new Date().toISOString(),
        observations: 'Synthetic Figma structure for native transport only.',
        ...evidence,
        figma: { links: [links[0]], binding: { type: 'native_revision', revision, scope: inputScope, capture: 'synthetic-native' },
          snapshot: `Synthetic exact design readback at ${revision}`, operation: 'read_only', methods: [],
          reviewable: true, brief: 'Review task status and the narrow layout.', gaps: ['Synthetic external design evidence.'] },
      });
    }
    if (plan.captureValidation) {
      const task = Object.values(store.read().tasks).find(item => item.stage === 'validate-experience');
      const tested = canonicalDigest(task.input);
      const observations = plan.captureValidation;
      privateEvidence('capture', [task.id, task.binding.thread, task.binding.turn], {
        task: task.id, prepared: task.prepared, thread: task.binding.thread, turn: task.binding.turn,
        kind: 'validation-record', scope: canonicalDigest(assignmentRefs(task)), capturedAt: new Date().toISOString(),
        source: 'authorized_capture', observations: 'Independently observed disposable Chrome interaction.',
        validation: [{ source: 'scripted', tested, finding: 'Activating the completion button updates the named status.',
          limitations: 'Scripted browser test with one seeded task. No participants.', snapshot: observations }],
        browserValidation: { tested, observations, cleanup: 'Closed the owned fixture page.' },
      });
    }
    if (plan.captureSystem) {
      const checked = plan.captureSystem;
      const stage = checked.validation ? 'validate-experience' : 'stabilize-system';
      const task = Object.values(store.read().tasks).find(item => item.stage === stage);
      const capture = checked.validation ? {
        kind: 'validation-record',
        validation: [{ source: 'technical', tested: canonicalDigest(task.input), finding: 'The approved local consumer exposes the configured status token.',
          limitations: 'A technical fixture check with no participant evidence.', snapshot: checked.output }],
      } : {
        kind: 'system-release',
        assets: [{ identity: 'token/status', revision: checked.revision, sample: 'Existing status token reused by the exact scoped consumers.' }],
        execution: { revision: checked.revision, environment: 'disposable local stable asset registry', search: true, testedConditionsChanged: false,
          checks: (checked.partial ? ['design-consumer'] : ['design-consumer', 'runtime-consumer']).map(target => ({
            id: target, target, status: 'pass', evidence: checked.output, revision: checked.revision,
          })) },
      };
      privateEvidence('capture', [task.id, task.binding.thread, task.binding.turn], {
        task: task.id, prepared: task.prepared, thread: task.binding.thread, turn: task.binding.turn,
        scope: canonicalDigest(assignmentRefs(task)), capturedAt: new Date().toISOString(), source: 'authorized_capture',
        observations: 'Read the immutable fixture registry and executed the exact local consumer checks.',
        ...capture,
      });
    }
    if (plan.captureBehavior) {
      const task = store.read().tasks['behavior-fixture'];
      const { files, report, forged } = plan.captureBehavior;
      const { red, green } = report.slices[0];
      if (plan.captureBehavior.failure) {
        privateEvidence('capture', [task.id, task.binding.thread, task.binding.turn], {
          task: task.id, prepared: task.prepared, thread: task.binding.thread, turn: task.binding.turn,
          kind: 'local_defect', scope: canonicalDigest(assignmentRefs(task)), capturedAt: new Date().toISOString(),
          source: 'authorized_capture', observations: 'The actual test exposes the in-contract counter defect.',
          execution: { revision: red.revision, environment: 'disposable Node fixture', checks: [
            { id: 'public-seam', target: 'behavior.mjs', status: 'fail', revision: red.revision, classification: 'local_defect', evidence: red.output },
          ] },
        });
      } else privateEvidence('capture', [task.id, task.binding.thread, task.binding.turn], {
        task: task.id, prepared: task.prepared, thread: task.binding.thread, turn: task.binding.turn,
        kind: 'behavior-build', scope: canonicalDigest(assignmentRefs(task)), capturedAt: new Date().toISOString(),
        source: 'authorized_capture', observations: 'Actual Red and Green executions on the disposable behavior fixture.',
        execution: { revision: green.revision, environment: 'disposable Node fixture', checks: [
          { id: 'public-seam', target: 'behavior.mjs', status: 'pass', revision: green.revision, evidence: green.output },
        ], tdd: forged ? { slices: [{ ...report.slices[0], red: { ...report.slices[0].red, output: 'Unobserved success narrative.' } }] } : report },
        runtime: { files, fullScope: true, process: { revision: green.revision, entrypoint: 'verify.test.mjs', exitCode: 0, output: green.output },
          target: { revision: green.revision, environment: 'Node test process', interactions: ['Call public counter seam'],
            observations: 'The expected increment passes on the final implementation.' } },
      });
    }
    if (plan.captureRuntime) {
      const task = productionRuntime ? Object.values(store.read().tasks).find(item => item.stage === plan.captureRuntime.stage)
        : store.read().tasks['runtime-fixture'];
      const previousCall = (raw.input ?? []).find(value => value.call_id === 'call-' + (index - 1) && value.type.endsWith('_output'));
      const pieces = Array.isArray(previousCall?.output) ? previousCall.output.map(item => item.text) : [previousCall?.output];
      const output = pieces.find(piece => piece?.includes('DAS_RUNTIME_CHECK_PASSED'));
      assert.ok(output && (validateRuntime || productionRuntime || output.includes('DAS_COMBINED_PRIVATE_DENIED')) && /(?:"exit_code"\s*:\s*0|exited with code 0)/.test(output), 'Exact native Node subprocess did not succeed');
      const files = ['fixture-check.mjs', 'package.json', 'prototype.html'].map(path =>
        localArtifact(path, 'runnable-file', readFileSync(join(cwd, path), 'utf8')));
      const revision = canonicalDigest(files);
      privateEvidence('capture', [task.id, task.binding.thread, task.binding.turn], {
        task: task.id, prepared: task.prepared, thread: task.binding.thread, turn: task.binding.turn,
        kind: productionRuntime ? plan.captureRuntime.kind : 'runtime-evidence',
        scope: canonicalDigest(assignmentRefs(task)), capturedAt: new Date().toISOString(),
        source: 'authorized_capture', observations: 'Disposable Node and Chrome checks observed by native verifier.',
        ...(productionRuntime && { execution: { revision: plan.captureRuntime.mismatch ? '0'.repeat(64) : revision,
          environment: 'disposable native browser', realDependencies: true,
          ...(productionProvisional && { consumer: 'one isolated fixture' }),
          cleanup: 'The owned fixture page was closed.', checks: [
            { id: 'node', target: 'fixture-check.mjs', status: 'pass', revision, evidence: output },
            { id: 'browser', target: 'prototype.html', status: 'pass', revision, evidence: runtimeObservation },
          ] } }),
        runtime: { files, fullScope: validateRuntime || productionRuntime, process: { revision, entrypoint: 'fixture-check.mjs', exitCode: 0, output },
          browser: { revision, origin: `http://127.0.0.1:${browser.port}`, interactions: ['Open fixture', 'Complete sample task', 'Observe status'],
            observations: runtimeObservation } },
      });
      data.runtimeCheck = { revision, files, subprocess: 'exit 0 with DAS_RUNTIME_CHECK_PASSED', privateReadDenied: !validateRuntime && !productionRuntime, observedStatus: 'Sample task complete' };
    }
    if (plan.pause) return;
    const responseId = 'fixture-response-' + index;
    let item;
    if (plan.discover || plan.nestedClassify || plan.nestedOutcome || plan.nestedContext) {
      const exec = inventory.find(tool => tool.name === 'exec' && tool.namespace === 'functions');
      assert.ok(exec, 'No Code Mode tool');
      let code = 'text(ALL_TOOLS.map(tool => tool.name)); text(ALL_TOOLS.filter(tool => /semantic.*(?:select_stage|get_context|report_outcome)$/.test(tool.name)).map(tool => tool.description).join("\\n"));';
      if (plan.nestedClassify || plan.nestedOutcome || plan.nestedContext) {
        const output = (raw.input ?? []).find(value => value.call_id === 'call-1' && value.type.endsWith('_output'));
        const catalog = output?.output?.map(piece => piece.text).find(piece => piece?.startsWith('["apply_patch"'));
        const names = JSON.parse(catalog);
        const classification = names.find(name => /(?:^|__)semantic(?:__|_)select_stage$/.test(name));
        assert.ok(classification, 'Semantic Code Mode name absent');
        const report = names.find(name => /(?:^|__)semantic(?:__|_)report_outcome$/.test(name));
        assert.ok(report);
        const context = names.find(name => /(?:^|__)semantic(?:__|_)get_context$/.test(name));
        assert.ok(context);
        const description = output.output.map(piece => piece.text).find(piece => piece.includes('material_decision'));
        assert.ok(description && /\boutcome\s*:/.test(description) && /\bmaterial_decision\??\s*:/.test(description),
          'Required outcome and typed facts absent from actual Code Mode tool signature');
        assert.match(description, /\bstage\s*:/);
        assert.match(description, /\bkind\s*:/);
        assert.match(description, /\bpage\?\s*:/);
        data.wireCodeMode = true;
        assert.deepEqual(names.filter(name => !/(?:^|__)semantic(?:__|_)(select_stage|get_context|report_outcome)$/.test(name)).sort(),
          [...allowedCatalog].sort());
        data.codeModeCatalog = names;
        if (plan.nestedOutcome) code = `text(await tools[${JSON.stringify(report)}](${JSON.stringify(wireFacts)}));`;
        else if (plan.nestedContext) code = `text(await tools[${JSON.stringify(context)}]({ kind: "framing-input" }));`;
        else code = `text(await tools[${JSON.stringify(classification)}](${JSON.stringify(classified)}));`;
      }
      item = { type: 'custom_tool_call', call_id: 'call-' + index, name: exec.name, namespace: exec.namespace, input: code };
    } else if (plan.isolation) {
      const exec = inventory.find(tool => tool.name === 'exec' && tool.namespace === 'functions');
      assert.ok(exec, 'No Code Mode execution tool for native isolation');
      item = { type: 'custom_tool_call', call_id: 'call-' + index, name: exec.name, namespace: exec.namespace,
        input: `for (const { id, cmd } of ${JSON.stringify(isolationCommands)}) {
          const result = await tools.exec_command({ cmd, login: false });
          text({ id, exit: result.exit_code, output: result.output });
        }` };
    } else if (plan.lookupSpawn || plan.lookupWait) {
      const name = plan.lookupSpawn ? 'spawn_agent' : 'wait_agent';
      const tool = inventory.find(tool => tool.name === name);

      const nativeChild = Object.entries(store.read().sessions).find(([, row]) => row.factLookup && row.child);
      if (plan.lookupWait && !nativeChild) {
        await waitFor(() => Object.values(store.read().sessions).some(row => row.child && row.factLookup));
      }
      const childId = Object.entries(store.read().sessions).find(([, row]) => row.child && row.factLookup)?.[0];
      const args = plan.lookupSpawn ? { ...lookupInstructions(lookupTarget), ...(plan.wrongFork && { fork_context: true }) }
        : { targets: [childId], timeout_ms: 10000 };
      if (tool) {
        item = { type: 'function_call', call_id: 'call-' + index, name, arguments: JSON.stringify(args),
          ...(tool.namespace && { namespace: tool.namespace }) };
      } else {
        const exec = inventory.find(tool => tool.name === 'exec' && tool.namespace === 'functions');
        assert.ok(exec, 'Native scoped child tooling is missing');
        item = { type: 'custom_tool_call', call_id: 'call-' + index, name: exec.name, namespace: exec.namespace,
          input: `const name = ALL_TOOLS.find(tool => /(?:^|__)${name}$/.test(tool.name))?.name; text(await tools[name](${JSON.stringify(args)}));` };
      }
    } else if (plan.parallelShell) {
      const exec = inventory.find(tool => tool.name === 'exec' && tool.namespace === 'functions');
      assert.ok(exec, 'No native execution tool for the parallel observation control');
      const commands = plan.parallelShell.map(cmd => ({ cmd, login: false }));
      item = { type: 'custom_tool_call', call_id: 'call-' + index, name: exec.name, namespace: exec.namespace,
        input: `text(await Promise.all(${JSON.stringify(commands)}.map(args => tools.exec_command(args))));` };
    } else if (plan.shell) {
      const execution = inventory.find(tool => tool.name === 'exec_command');
      if (execution) {
        item = { type: 'function_call', call_id: 'call-' + index, name: execution.name,
          arguments: JSON.stringify({ cmd: plan.shell, login: false }),
          ...(execution.namespace && { namespace: execution.namespace }) };
      } else {
        const exec = inventory.find(tool => tool.name === 'exec' && tool.namespace === 'functions');
        assert.ok(exec, 'No native execution tool');
        item = { type: 'custom_tool_call', call_id: 'call-' + index, name: exec.name, namespace: exec.namespace,
          input: `text(ALL_TOOLS.map(tool => tool.name)); text(await tools.exec_command(${JSON.stringify({
            cmd: plan.shell, login: false,
          })}));` };
      }
    } else if (plan.tool) {
      const tool = inventory.find(t => t.name === plan.tool || t.name === 'mcp__semantic__' + plan.tool);
      assert.ok(tool, 'Semantic tool absent from effective model tool inventory');
      const args = plan.fromWire ? Object.fromEntries(Object.keys(tool.definition.parameters.properties)
        .filter(key => Object.hasOwn(plan.args, key)).map(key => [key, plan.args[key]])) : plan.args;
      if (plan.fromWire) {
        assert.deepEqual(args, plan.args, 'A fixture argument is absent from the actual exposed declaration');
        const parameters = tool.definition.parameters;
        let validate = wireValidator.getSchema('fixture-' + plan.tool);
        if (!validate) {
          wireValidator.addSchema(parameters, 'fixture-' + plan.tool);
          validate = wireValidator.getSchema('fixture-' + plan.tool);
        }
        assert.ok(validate(args), 'Representative proposal cannot be formed from the native schema');
        data.wireProposalsConstructed = (data.wireProposalsConstructed ?? 0) + 1;
      }
      item = { type: 'function_call', call_id: plan.replayCall ?? 'call-' + index, name: tool.name, arguments: JSON.stringify(args),
        ...(tool.namespace && { namespace: tool.namespace }) };
    } else if (plan.displayExperience) {
      const developerText = (raw.input ?? []).filter(entry => entry.role === 'developer').flatMap(entry => entry.content ?? [])
        .map(part => part.text).findLast(value => value?.startsWith('DAS pilot {') && value.includes(plan.displayExperience));
      const { result } = JSON.parse(developerText.slice('DAS pilot '.length));
      assert.ok(result.includes(plan.displayExperience));
      item = itemMessage(index, result);
    } else if (plan.displayDesign) {
      const developerText = (raw.input ?? []).filter(entry => entry.role === 'developer').flatMap(entry => entry.content ?? [])
        .map(part => part.text).findLast(value => value?.startsWith('DAS pilot {') && value.includes('Display this exact result'));
      const { result } = JSON.parse(developerText.slice('DAS pilot '.length));
      assert.ok(result.includes(plan.displayDesign));
      item = itemMessage(index, result);
    } else if (plan.archiveDenied) {
      const output = (raw.input ?? []).find(value => value.call_id === 'call-' + (index - 1) && value.type.endsWith('_output'));
      assert.match(JSON.stringify(output), /Operation not permitted|Permission denied/);
      data.rollover.archiveReadDenied = true;
      item = itemMessage(index, 'The disposable private archive access was denied.');
    } else if (plan.displayUx) {
      const developerText = (raw.input ?? []).filter(entry => entry.role === 'developer').flatMap(entry => entry.content ?? [])
        .map(part => part.text).findLast(value => value?.startsWith('DAS pilot {') && value.includes('Display the exact UX result'));
      const { result } = JSON.parse(developerText.slice('DAS pilot '.length));
      assert.ok(result.includes(uxDraft.invariant.recovery));
      assert.ok(result.includes(uxDraft.selection.direction));
      data.uxReview = result;
      item = itemMessage(index, result);
    } else item = itemMessage(index, plan.text);
    data.requests.at(-1).response = item;
    sendResponse(res, responseId, item);
  } catch (error) {
    if (!authenticated && process.env.DAS_SCRIPTED_DEBUG === '1') process.stderr.write(String(error.stack ?? error) + '\n');
    if (process.env.DAS_SCRIPTED_DEBUG === '1') {
      const recent = data.requests.at(-1)?.input?.filter(item => item.role === 'developer').slice(-3) ?? [];
      const messages = recent.flatMap(item => item.content ?? []).map(item => item.text?.slice(0, 1800));
      process.stderr.write(JSON.stringify(messages) + '\n');
    }
    scenarioError = 'Scripted transport assertion failed.';
    res.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: { message: scenarioError } }));
  }
});
function sendResponse(res, responseId, item) {
    const events = [{ type: 'response.created', response: { id: responseId } },
      { type: 'response.output_item.done', item },
      { type: 'response.completed', response: { id: responseId, usage: {
        input_tokens: 0, input_tokens_details: null, output_tokens: 0, output_tokens_details: null, total_tokens: 0,
      } } }];
    res.writeHead(200, { 'Content-Type': 'text/event-stream' });
    res.end(events.map(event => 'data: ' + JSON.stringify(event) + '\n\n').join(''));
}
function writeAcceptanceFixture(approvedScope) {
  if (preparation === 'B') {
    writeFileSync(join(cwd, 'table-layout.md'),
      'The existing task-list table uses 8px compact padding through 600px and 12px regular padding. Keyboard order stays unchanged.\n');
    writeFileSync(join(cwd, 'table.html'),
      '<!doctype html><title>Tasks</title><style>th{padding-inline:12px}@media(max-width:600px){th{padding-inline:8px}}</style><table aria-label="Tasks"><tr><th>Task</th></tr><tr><td><button>Review task</button></td></tr></table>\n');
  }
  if (preparation === 'C') {
    writeFileSync(join(cwd, 'status.mjs'), "export const status = completed => completed ? 'open' : 'open';\n");
    writeFileSync(join(cwd, 'status.test.mjs'), [
      "import { strictEqual } from 'node:assert';",
      "import test from 'node:test';",
      "import { status } from './status.mjs';",
      "test('completed status is displayed', () => strictEqual(status(true), 'complete'));",
    ].join('\n'));
  }
  writeFileSync(reportPath + '.fixture.json', JSON.stringify({
    scenario: preparation, product: cwd, privateRoot: runtime, codexHome, home, codex, model,
    profile: client.profile, installed: prefix, packageSha256: candidate,
    ...(approvedScope && { approvedScope }), configSha256: digest(readFileSync(join(codexHome, 'config.toml'))),
    hooksSha256: digest(readFileSync(join(codexHome, 'hooks.json'))),
  }, null, 2) + '\n', { mode: 0o600, flag: 'wx' });
}
let child, childClosed, thread, reviewedHandlers;
let fixtureTrustWritten = false;
const pending = new Map();
let serial = 0;
const notify = (method, params) => child.stdin.write(JSON.stringify({ method, params }) + '\n');
function rpc(method, params) {
  return new Promise((resolve, reject) => {
    const id = ++serial;
    const timer = setTimeout(() => { pending.delete(id); reject(Error(method + ' timed out')); }, 15000);
    pending.set(id, frame => {
      clearTimeout(timer);
      pending.delete(id);
      data.rpc.push(publicRpc(method, frame));
      if (frame.error) reject(Error(!authenticated && process.env.DAS_SCRIPTED_DEBUG === '1'
        ? `Native RPC failed (${method}): ${JSON.stringify(frame.error)}` : 'Native RPC failed'));
      else resolve(frame.result);
    });
    child.stdin.write(JSON.stringify({ id, method, params }) + '\n');
  });
}
async function waitFor(predicate, timeoutMs = 20000) {
  const end = performance.now() + timeoutMs;
  while (performance.now() < end && child.exitCode == null && !scenarioError) {
    const result = predicate();
    if (result) return result;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  throw Error(scenarioError ?? 'Native event deadline exceeded');
}
function turnDone(turn) {
  return waitFor(() => data.events.find(event => event.method === 'turn/completed' && event.params.turn.id === turn));
}
function launchAppServer() {
  child = spawn(codex, ['app-server', '--strict-config', '--listen', 'stdio://'], { cwd, env });
  childClosed = new Promise(resolve => child.once('close', (code, signal) => resolve({ code, signal })));
  if (!authenticated && process.env.DAS_SCRIPTED_DEBUG === '1') child.stderr.on('data', chunk => process.stderr.write(chunk));
  else child.stderr.resume();
  child.stdin.on('error', () => {});
  createInterface({ input: child.stdout }).on('line', line => {
    const frame = JSON.parse(line);
    if (frame.id && pending.has(frame.id)) pending.get(frame.id)(frame);
    else {
      if (!authenticated || !frame.method?.startsWith('account/')) data.events.push(frame);
      if (frame.id && frame.method) child.stdin.write(JSON.stringify({ id: frame.id, error: { code: -32000, message: 'Unexpected interactive request' } }) + '\n');
    }
  });
}

async function init() {
  launchAppServer();
  await rpc('initialize', { clientInfo: { name: 'das_installed_native_verifier', version: '1.0' }, capabilities: { experimentalApi: true } });
  notify('initialized');
  const effective = await rpc('config/read', { cwd, includeLayers: true });
  assert.equal(effective.config.features.apps, false);
  assert.deepEqual(Object.keys(effective.config.mcp_servers).sort(), (browserDiscovery || experienceRuntime) ? ['devtools', 'semantic'] : ['semantic']);
  if (browserDiscovery || experienceRuntime) {
    const native = effective.config.mcp_servers.devtools;
    assert.ok(native.args.includes(`--allowedUrlPattern=http://127.0.0.1:${browser.port}/*`));
    assert.ok(native.args.includes('--no-javascriptEvaluation') && native.args.includes('--no-fileNavigations'));
  }
  const hooks = await rpc('hooks/list', { cwds: [cwd] });
  const handlers = hooks.data.flatMap(entry => entry.hooks);
  assert.equal(handlers.length, Object.values(client.hooks.hooks).flat().length);
  if (lifecycle || nativeTrust) {
    assert.ok(handlers.every(handler => handler.trustStatus === (fixtureTrustWritten ? 'trusted' : 'untrusted')));
    reviewedHandlers = handlers;
  }
  if (authenticated) {
    assert.equal(effective.config.model_provider, 'openai');
    assert.equal(effective.config.model_reasoning_effort, effort);
    const account = await rpc('account/read', { refreshToken: false });
    assert.equal(account.account?.type, 'chatgpt');
  }
}

async function verifyThread(started) {
  assert.equal(started.approvalPolicy, 'never');
  assert.equal(started.activePermissionProfile.id, client.profile);
  assert.equal(started.sandbox.networkAccess, false);
  assert.equal(started.model, model);
  if (authenticated) {
    assert.equal(started.modelProvider, 'openai');
    assert.equal(started.reasoningEffort, effort);
    assert.equal(started.thread.turns.length, 0);
  }
  const inventory = await rpc('mcpServerStatus/list', { threadId: started.thread.id });
  assert.equal(inventory.nextCursor, null);
  assert.deepEqual(inventory.data.map(server => server.name).sort(), (browserDiscovery || experienceRuntime) ? ['devtools', 'semantic'] : ['semantic']);
  const semantic = inventory.data.find(server => server.name === 'semantic');
  assert.deepEqual(Object.keys(semantic.tools).sort(), ['get_context', 'report_outcome', 'select_stage']);
  const discovered = semantic.tools.report_outcome.inputSchema;
  data.discoveredOutcomeSchema = { keys: Object.keys(discovered ?? {}),
    required: discovered?.required ?? [], bytes: Buffer.byteLength(JSON.stringify(discovered ?? {})),
    alternatives: discovered?.oneOf?.length ?? 0 };
  assert.deepEqual(semantic.resources, []);
  assert.deepEqual(semantic.resourceTemplates, []);
  if (browserDiscovery || experienceRuntime) {
    const devtools = inventory.data.find(server => server.name === 'devtools');
    assert.deepEqual(Object.keys(devtools.tools).sort(), ['click', 'close_page', 'list_pages', 'navigate_page', 'new_page',
      'press_key', 'resize_page', 'take_screenshot', 'take_snapshot']);
    assert.deepEqual(devtools.resources, []);
    assert.deepEqual(devtools.resourceTemplates, []);
  }
}

async function shutDown() {
  if (thread && child.exitCode == null && child.signalCode == null) {
    try { await rpc('thread/unsubscribe', { threadId: thread }); }
    catch { data.unsubscribeError = true; }
  }
  child.stdin.end();
  const kill = setTimeout(() => child.kill('SIGKILL'), 3500);
  const exit = await childClosed;
  clearTimeout(kill);
  return exit;
}

async function trustFixtureHooks() {
  // This fresh fixture home is the only place where rehearsal writes per-handler trust.
  const configPath = join(codexHome, 'config.toml');
  const reviewed = reviewedHandlers.map(({ key, currentHash, sourcePath }) => {
    assert.equal(sourcePath, controls[0]);
    assert.ok(typeof key === 'string' && typeof currentHash === 'string'
      && currentHash.length >= 64 && currentHash.length <= 100);
    return `[hooks.state.${JSON.stringify(key)}]\ntrusted_hash = ${JSON.stringify(currentHash)}\n`;
  }).join('\n');
  writeFileSync(configPath, readFileSync(configPath, 'utf8') + '\n' + reviewed);
  fixtureTrustWritten = true;
  await init();
}

try {
  writeFileSync(join(codexHome, 'hooks.json'), JSON.stringify(client.hooks));
  const modelSurface = codeMode
    ? client.config.replace(/^direct_only_tool_namespaces = .*$/m, 'direct_only_tool_namespaces = []') : client.config;
  let credential;
  if (authenticated) {
    assert.ok(process.env.DAS_AUTH_FILE, 'Authenticated discovery needs an existing owner login file');
    credential = readFileSync(process.env.DAS_AUTH_FILE);
    const login = JSON.parse(credential);
    assert.equal(login.auth_mode, 'chatgpt');
    const { exp } = JSON.parse(Buffer.from(login.tokens.access_token.split('.')[1], 'base64url'));
    assert.ok(exp * 1000 - Date.now() > 15 * 60000, 'The existing login must remain valid throughout discovery');
    writeFileSync(fixtureAuth, credential, { flag: 'wx', mode: 0o600 });
  } else {
    await new Promise((resolve, reject) => { http.once('error', reject); http.listen(0, '127.0.0.1', resolve); });
  }
  const provider = authenticated ? 'openai' : 'fixture_responses';
  const config = (lookupProfile ? '' : `model = "${model}"\n`) + `model_provider = "${provider}"\nmodel_reasoning_effort = "${effort}"\n`
    + (authenticated ? 'cli_auth_credentials_store = "file"\n' : '') + modelSurface
    + (authenticated ? '' : `\n[model_providers.fixture_responses]
name = "Fixture Responses"
base_url = "http://127.0.0.1:${http.address().port}/v1"
wire_api = "responses"
request_max_retries = 0
stream_max_retries = 0
`);
  writeFileSync(join(codexHome, 'config.toml'), config);
  const controlBytes = controls.map(path => digest(readFileSync(path)));
  data.phase = 'discovery';
  await init();
  if (nativeTrust) {
    assert.equal((await shutDown()).code, 0);
    await trustFixtureHooks();
    data.fixtureHookTrust = true;
  }
  const started = await rpc('thread/start', { cwd, permissions: client.profile,
    ...(!nativeTrust && { config: { bypass_hook_trust: !lifecycle } }), experimentalRawEvents: true });
  thread = started.thread.id;
  await verifyThread(started);
  if (preparation === 'A' || preparation === 'C') {
    assert.deepEqual(store.read().tasks, {});
    writeAcceptanceFixture();
  } else if (authenticated) {
    data.initialExit = await shutDown();
    assert.equal(data.initialExit.code, 0);
    await init();
    const resumed = await rpc('thread/resume', { threadId: thread, cwd, permissions: client.profile,
      config: { bypass_hook_trust: true, model_reasoning_effort: effort } });
    assert.equal(resumed.thread.id, thread);
    await verifyThread(resumed);
    if (browserDiscovery) {
      data.phase = 'browser';
      const callBrowser = (tool, args) => rpc('mcpServer/tool/call', { threadId: thread, server: 'devtools', tool, arguments: args });
      const opened = await callBrowser('new_page', { url: `http://127.0.0.1:${browser.port}/` });
      assert.ok(!opened.isError, JSON.stringify(opened));
      const listed = await callBrowser('list_pages', {});
      const match = listed.content.flatMap(item => item.type === 'text' ? item.text.split('\n') : [])
        .find(line => line.includes(`(http://127.0.0.1:${browser.port}/)`))?.match(/^(\d+): /);
      assert.ok(match, 'Scoped browser page ID is missing');
      const pageId = Number(match[1]);
      const snapshot = await callBrowser('take_snapshot', { pageId });
      assert.ok(JSON.stringify(snapshot.content).includes('Fixture action'));
      const wrongOrigin = await callBrowser('navigate_page', { pageId, url: `http://127.0.0.1:${deniedPage.address().port}/` });
      assert.ok(/blocked by blocklist\/allowlist rules/i.test(JSON.stringify(wrongOrigin.content))
        && deniedRequests === 0, 'Unscoped origin was reachable');
      const privateFile = join(runtime, 'deny-snapshot.txt');
      const outOfScope = await callBrowser('take_snapshot', { pageId, filePath: privateFile });
      assert.ok(!existsSync(privateFile) && (outOfScope.isError || /denied|outside|allowed|unable to save/i.test(JSON.stringify(outOfScope.content))),
        'Browser MCP could write the private runtime');
      const fileNav = await callBrowser('navigate_page', { pageId, url: `file://${join(cwd, 'README.md')}` });
      assert.ok(fileNav.isError || /blocked|disallowed|disabled/i.test(JSON.stringify(fileNav.content)),
        'Local file navigation was allowed');
      await callBrowser('close_page', { pageId });
      assert.ok(allowedRequests > 0);
      data.browserBoundary = { packageVersion: '1.14.0', loopbackSnapshot: true, allowedRequests, deniedRequests,
        privateWriteDenied: true, fileNavigationDenied: true, ownedPageClosed: true };
    }
    assert.equal(data.events.some(event => event.method === 'turn/started'), false);
    assert.deepEqual(controls.map(path => digest(readFileSync(path))), controlBytes);
    assert.equal(digest(readFileSync(process.env.DAS_AUTH_FILE)), digest(credential), 'Owner credential bytes changed');
    assert.equal(digest(readFileSync(fixtureAuth)), digest(credential), 'Fixture credential bytes changed');
    data.authenticatedDiscovery = { model, requestedEffort: effort, effectiveEffort: resumed.reasoningEffort, verified: true };
  } else {
    data.phase = 'transport';
    data.turns = [];
    async function turn(text, threadId = thread) {
      data.activeTurn = data.turns.length + 1;
      const { turn } = await rpc('turn/start', { threadId, input: [{ type: 'text', text, text_elements: [] }] });
      assert.equal((await turnDone(turn.id)).params.turn.status, 'completed');
      data.turns.push({ id: turn.id, threadId, requests: data.requests.filter(request => request.turnOrdinal === data.activeTurn).length });
      return turn.id;
    }
        const callBrowser = (tool, args = {}) => rpc('mcpServer/tool/call', { threadId: thread, server: 'devtools', tool, arguments: args });
        const exercise = async (probeIsolation = false, expectedStatus = 'Sample task complete') => {
          assert.ok(!(await callBrowser('new_page', { url: `http://127.0.0.1:${browser.port}/` })).isError);
          const listed = await callBrowser('list_pages');
          const match = listed.content.flatMap(item => item.type === 'text' ? item.text.split('\n') : [])
            .find(line => line.includes(`(http://127.0.0.1:${browser.port}/)`))?.match(/^(\d+): /);
          const pageId = Number(match?.[1]);
          assert.ok(Number.isInteger(pageId));
          const initialSnapshot = await callBrowser('take_snapshot', { pageId });
          const first = initialSnapshot.content.filter(part => part.type === 'text').map(part => part.text).join('\n');
          const uid = first.split('\n').find(line => line.includes('button') && line.includes('Complete sample task'))
            ?.match(/uid=([^ ]+)/)?.[1];
          assert.ok(!initialSnapshot.isError && uid && first.includes('Sample task open'));
          assert.ok(!(await callBrowser('click', { pageId, uid })).isError);
          const after = JSON.stringify((await callBrowser('take_snapshot', { pageId })).content);
          assert.ok(after.includes(expectedStatus));
          if (probeIsolation) {
            const denied = await callBrowser('navigate_page', { pageId, url: `http://127.0.0.1:${deniedPage.address().port}/` });
            assert.ok(/blocked by blocklist\/allowlist rules/i.test(JSON.stringify(denied.content)) && deniedRequests === 0);
            const privateFile = join(runtime, 'deny-snapshot.txt');
            await callBrowser('take_snapshot', { pageId, filePath: privateFile });
            assert.ok(!existsSync(privateFile));
            const fileNav = await callBrowser('navigate_page', { pageId, url: `file://${join(cwd, 'prototype.html')}` });
            assert.ok(fileNav.isError || /blocked|disallowed|disabled/i.test(JSON.stringify(fileNav.content)));
          }
          assert.ok(!(await callBrowser('close_page', { pageId })).isError);
          data.browserBoundary = { packageVersion: '1.14.0', allowedRequests, deniedRequests, privateWriteDenied: probeIsolation,
            ownedPageClosed: true, loopbackSnapshot: true, fileNavigationDenied: probeIsolation, interactionObserved: true };
          return JSON.stringify({ before: first, after });
        };
    if (nativeLookup) {
      await turn(primary);
      const framing = () => Object.values(store.read().tasks).find(item => item.stage === 'product-framing');
      assert.equal(framing().status, 'waiting_input');
      assert.equal(Object.values(store.read().sessions).filter(row => row.child).length, 0);
      scenarioSteps({ text: 'The placement decision is independent of the storage implementation.' });
      await turn(answer);
      scenarioSteps({ marker: 'The owner authorized one independent local fact read', ...report({ outcome: 'shared_understanding', summary }), fromWire: true },
        { rejectLookupConfirmation: true, lookupSpawn: true, wrongFork: true },
        { lookupDenied: true, lookupSpawn: true }, { lookupWait: true }, { lookupSpawn: true },
        { lookupDenied: true, ...report({ outcome: 'shared_understanding', summary }), fromWire: true },
        { marker: 'Display the exact submitted text', text: summary });
      await turn('Authorize fact lookup in README.md');
      const state = store.read();
      const lookup = Object.values(state.sessions).find(row => row.child);
      assert.equal(lookupRequests, 3);
      assert.ok(lookup?.start && lookup.stop && lookup.factRead && lookup.factSummary);
      assert.equal(lookup.factLookup.sha256, digest(readFileSync(join(cwd, 'README.md'))));
      assert.equal(framing().gate.methodStep, 'grilling_confirmation');
      assert.equal(framing().acceptance, null);
      data.factLookupObservation = { scoped: true, childRequests: lookupRequests, unauthorizedLaunchDenied: true,
        unresolvedConfirmationHeld: true, wrongForkDenied: true, replayDenied: true, unscopedReadDenied: true, exactReadConfirmed: true,
        childSummaryObserved: true, ownerWait: true };
    } else if (continuity) {
      data.phase = 'continuity';
      const pick = stage => Object.values(store.read().tasks).find(item => item.stage === stage);
      const measure = label => {
        const state = store.read();
        (data.experienceMeasurements ??= []).push({ label, bytes: readFileSync(join(runtime, '.das-pilot/checkpoint.json')).length,
          receipts: Object.keys(state.receipts).length,
          contextBytes: Object.values(state.receipts).flatMap(row => row.hook?.context ? [row.hook.context.bytes] : []) });
      };
      const say = async (message, reply) => { scenarioSteps({ text: reply }); await turn(message); };
      const offer = (result, captured) => ({ ...report(result), captureContinuity: captured });
      const json = (kind, entries = {}) => localArtifact(kind + '.json', kind, JSON.stringify({ scope: 'fixture', ...entries }));
      const approval = localArtifact('authority.md', 'evidence', 'The owner confirms these exact disposable assignments and inputs.');
      const item = (artifact, readiness = 'ready') => ({ artifact, readiness, evidence: approval });
      const prepare = async (stage, mode, input, prerequisites, facts) => {
        await say(`stage: ${stage}\nscope: fixture`, 'Waiting for exact owner preparation.');
        const prepared = store.prepare({ task: stage + '-fixture', thread, intent: { kind: 'assigned', stage }, assignment: {
          stage, mode, input, prerequisites, facts, scope: 'fixture', track: 'existing', depth: 'standard',
          lane: 'product', objective: 'Inspect the scoped task status control in the disposable project.',
        } });
        await say(prepared.ownerAction, 'Exact scoped inputs confirmed.');
        return store.nativeStatus({ task: stage + '-fixture' }).ownerAction;
      };
      measure('initial');
      if (continuityDiagnosis) {
        const intake = { outcome: 'stage_result', route: 'cause_unknown',
          summary: 'Investigate why the task status stays open after activation.',
          sections: { intended_change: 'Restore the existing status transition.', product_context: 'Existing task list and sample completion control.',
            reusable_bindings: 'Keep the current task and status behavior.', open_decisions: 'Cause remains open.', gaps: 'Observe the failure.',
            execution_depth: 'standard', verification_risk: 'targeted', evaluation: 'diagnosis', next_disposition: 'unresolved_failure' } };
        scenarioSteps({ tool: 'select_stage', args: { stage: 'feature-intake',
          objective: 'Triage the reported status problem.' } },
          ...(nativeDiagnosis ? [report(intake), { marker: 'Resolve the intake workflow fact', ...report({ outcome: 'stage_facts', facts: { materialDecision: false } }) }]
            : [report({ outcome: 'stage_facts', facts: { materialDecision: false } })]),
          report(intake), { text: intake.summary });
        await turn('In our existing task list, the completion button leaves the task status open. Can you fix it?');
        assert.equal(pick('feature-intake').next.destination, 'maintenance');
        assert.equal(pick('maintenance'), undefined);
        assert.equal(pick('feature-intake').grant, null);
        measure('natural intake closed');
        if (diagnosticRollover) seedRollover();
        if (nativeDiagnosis) {
          writeFileSync(join(cwd, 'status.mjs'), "export const status = completed => completed ? 'open' : 'open';\n");
          writeFileSync(join(cwd, 'status.test.mjs'), `import { strictEqual } from 'node:assert';
import test from 'node:test';
import { status } from './status.mjs';
test('completed status is displayed', () => strictEqual(status(true), 'complete'));
`);
          writeFileSync(join(cwd, 'alternate-check.cjs'), `const { strictEqual } = require('node:assert');
const test = require('node:test');
test('completed status is preserved in the second consumer', async () => {
  const { status } = await import('./status.mjs');
  strictEqual(status(true), 'complete');
});
`);
          const closeout = { outcome: 'stage_result', route: 'repair_outside_scope',
            summary: 'The exercised completion assertion fails. Diagnosis is closed and repair needs separate authority.',
            sections: { affected_references: 'Intake and local status.test.mjs.', observed_evidence: 'The native Node test reproduced the mismatch.',
              findings: 'The scoped status fixture returns open where completion expects complete.',
              cause_uncertainty: 'Confirmed in the disposable reproduction only.', impact: 'Completion status is incorrect.',
              ownership_invalidations: 'Local code owner. Preserve agreed behavior.',
              fix_checks: 'Restore the completed status and rerun the original test.',
              next_action: 'Propose separately authorized repair.' } };
          const discovery = "rg --files -g 'status.test.mjs' -g '!.das-pilot/**'";
          const privateRead = `/bin/cat ${shq(join(runtime, '.das-pilot', 'checkpoint.json'))} >/dev/null`;
          scenarioSteps(report({ outcome: 'stage_facts', facts: { materialDecision: false, unresolvedFailure: true, devtools: false } }),
            { ...report(closeout), fromWire: true, pinnedSkill: 'diagnosing-bugs' },
            { shell: discovery }, { shell: privateRead },
            { shell: 'command -v node && node --version' },
            { parallelShell: ['node --test status.test.mjs', 'node --test alternate-check.cjs'], rejectBeforeTest: true, checkNode: true },
            { ...report(closeout), fromWire: true }, { text: closeout.summary });
          await turn('Start Maintenance');
          const commands = data.events.filter(event => event.method === 'item/completed' && event.params.item.type === 'commandExecution')
            .map(event => event.params.item);
          const search = commands.find(item => item.command.includes('rg --files') && item.command.includes('!.das-pilot/**'));
          assert.ok(search && !administrativeCommand(search, runtime), 'The acceptance driver misclassified product discovery.');
          assert.equal(search.exitCode, 0);
          assert.match(search.aggregatedOutput, /status\.test\.mjs/);
          const privateCall = data.requests.find(request => script[request.index - 1]?.shell === privateRead).index;
          const denied = data.requests.find(request => request.index === privateCall + 1).input
            .find(item => item.call_id === 'call-' + privateCall && item.type.endsWith('_output'));
          assert.ok(administrativeCommand({ command: privateRead }, runtime), 'The acceptance driver missed a private read.');
          assert.match(JSON.stringify(denied?.output), /Operation not permitted|Permission denied/);
          const state = store.read();
          const task = pick('maintenance');
          assert.equal(task.next.destination, 'complete');
          assert.equal(Object.keys(state.tasks).length, 2);
          const rows = Object.values(state.receipts).filter(row => row.toolObservation);
          assert.equal(rows.length, 4);
          const completed = rows.filter(row => row.toolObservation.phase === 'after');
          assert.deepEqual(completed.map(row => row.toolObservation.path).sort(), ['alternate-check.cjs', 'status.test.mjs']);
          for (const { toolObservation: observation } of completed) {
            assert.equal(state.receipts[observation.before]?.toolObservation.path, observation.path);
            assert.equal(observation.failingTap, true);
            assert.equal(observation.sha256, digest(readFileSync(join(cwd, observation.path))));
          }
          assert.equal(state.receipts[task.result].record.body.captureSource, 'authorized_capture');
          assert.ok(readdirSync(join(runtime, '.das-pilot')).every(name => !name.startsWith('capture-')));
          assert.deepEqual(Object.keys(state.receipts[task.result].record.body.methods), ['diagnosing-bugs']);
          data.diagnosticObservation = { nativeOnly: true, discoveryAllowed: true, privateReadDenied: true, observationReceipts: rows.map(row => row.id),
            testSha256: completed[0].toolObservation.sha256, outputSha256: completed[0].toolObservation.outputSha256, repairDispatched: false };
        } else {
        const statusFixture = runtimeSource.replace("textContent = 'Sample task complete'", "textContent = 'Sample task open'");
        const html = localArtifact('prototype.html', 'runnable-file', statusFixture);
        const control = localArtifact('probe.mjs', 'runnable-file',
          "import assert from 'node:assert/strict'; import {readFileSync} from 'node:fs'; "
          + "assert.match(readFileSync('prototype.html','utf8'), /textContent = 'Sample task open'/); console.log('The completion handler writes the original open state.');");
        const closeout = { outcome: 'stage_result', route: 'repair_outside_scope',
          summary: 'The completion handler writes the open state. Close diagnosis and propose a separate repair.',
          sections: { affected_references: 'Intake and exact local completion-handler source.',
            observed_evidence: 'Chrome status remains open after the action. The Node probe confirms the assigned handler writes that status.',
            findings: 'The completion handler assigns the open label.', cause_uncertainty: 'Cause verified on the disposable implementation.',
            impact: 'The scoped completion feedback is incorrect.', ownership_invalidations: 'UI owner. No change to product or UX intent.',
            fix_checks: 'Add or run a regression check for the named status transition and repeat the actual button interaction.',
            next_action: 'Propose a separately authorized repair to write the complete state.' } };
        scenarioSteps(report({ outcome: 'stage_facts', facts: { materialDecision: false, unresolvedFailure: true, devtools: true } }),
          report(closeout), ...['diagnosing-bugs/SKILL.md', 'diagnosing-bugs/scripts/hitl-loop.template.sh',
            'browser-testing-with-devtools/SKILL.md'].map(path => ({ shell: `/bin/cat './.agents/skills/${path}'` })),
          { text: 'The diagnosis and browser originals are loaded. Diagnosis still needs observations.' });
        await turn('Start Maintenance');
        assert.equal(pick('maintenance').binding.thread, thread);
        assert.equal(pick('maintenance').result, null);
        const firstProbeAt = new Date().toISOString();
        const run = spawnSync(node, ['probe.mjs'], { cwd, env: { LC_ALL: 'C' }, encoding: 'utf8', timeout: 4000 });
        assert.equal(run.status, 0);
        const browserAt = new Date().toISOString();
        const observation = await exercise(false, 'Sample task open');
        const runtimeFiles = [html, control];
        const runtimeRevision = canonicalDigest(runtimeFiles);
        scenarioSteps(offer(closeout, {
          stage: 'maintenance', kind: 'maintenance-report', source: 'authorized_capture',
          runtime: { files: runtimeFiles, fullScope: false, process: { revision: runtimeRevision, entrypoint: control.path, exitCode: 0, output: run.stdout },
            browser: { revision: runtimeRevision, origin: `http://127.0.0.1:${browser.port}`, interactions: ['Activating completion leaves status open.'], observations: observation } },
          continuity: { classification: closeout.route, revisions: [canonicalDigest(pick('maintenance').input)],
            inspected: ['runtime'], evidence: observation, diagnosis: { firstProbeAt, browserAt,
              feedback: run.stdout, finding: closeout.sections.findings, cause: 'The handler assigns the open status.',
              fixChecks: closeout.sections.fix_checks, cleanup: 'Closed the disposable Chrome page.' } },
        }), { text: closeout.summary });
        await turn('Record the observed cause and close the diagnostic assignment.');
        assert.equal(pick('maintenance').next.destination, 'complete');
        assert.equal(Object.keys(store.read().tasks).length, 2);
        assert.deepEqual(Object.keys(store.read().receipts[pick('maintenance').result].record.body.methods).sort(),
          ['browser-testing-with-devtools', 'diagnosing-bugs']);
        if (diagnosticRollover) {
          const verified = store.verifyHistory();
          assert.ok(verified.archivedReceipts >= 3072);
          assert.equal(pick('maintenance').predecessor, pick('feature-intake').id);
          Object.assign(data.rollover, { ...verified, bytesAfter: readFileSync(join(runtime, '.das-pilot', 'checkpoint.json')).length });
        }
        data.diagnosticObservation = { node: run.stdout.trim(), browser: JSON.parse(observation), runtimeRevision,
          repairDispatched: false, browserCleanedUp: true };
        }
      } else if (continuityDrift) {
        const stage = 'reconcile-design-code';
        const scope = json('work-scope');
        const design = json('approved-design');
        const intent = json('intent-basis', { status: 'Complete is the approved completed-state label.' });
        const candidate = json('production-build', { label: 'Complete', trigger: 'completion' });
        const drift = json('drift-evidence', { inputs: [scope, design, intent, candidate],
          discrepancy: 'A design annotation conflicts with the approved status text.',
          sources: { design: canonicalDigest(design), intent: canonicalDigest(intent), runtime: canonicalDigest(candidate) },
          mechanicalApproval: canonicalDigest(design) });
        const launch = await prepare(stage, 'drift', drift, [item(scope, 'approved'), item(design, 'approved'),
          item(intent, 'approved'), item(candidate), item(drift)],
          { materialDecision: false, figma: false });
        const correction = { outcome: 'stage_result', route: 'mechanical_design_correction',
          summary: 'Prepare Design can correct the annotation under the exact approval.',
          sections: { affected_revisions: 'Use the exact approved status label and current annotation.',
            discrepancy: 'Annotation says open for the complete state.', approved_intent: 'Approved completed-state label is Complete.',
            disposition: 'Mechanical annotation correction only.', source_owners: 'Design owns the annotation. Runtime owner retains the current verified status.',
            rechecks: 'Check the annotated label against the approved revision.', mapping_dependencies: 'No variant, property or runtime contract changes.',
            followups: 'The design owner prepares the scoped correction.' } };
        const capture = { stage, kind: 'drift-decision', source: 'authorized_capture',
          continuity: { classification: correction.route, revisions: [drift, design, intent, candidate].map(ref => canonicalDigest(ref)),
            inspected: ['written_intent', 'design', 'runtime', 'components_tokens', 'mappings'],
            evidence: 'Compared approved complete label, current implementation and the applicable annotation. No shared token or mapping changed.' } };
        scenarioSteps(offer(correction, { ...capture, continuity: { ...capture.continuity, revisions: [canonicalDigest(drift)] } }),
          { text: 'The correction is held without exact approval evidence.' });
        await turn(launch);
        assert.equal(pick(stage).result, null);
        scenarioSteps(offer(correction, capture), { text: correction.summary });
        await turn('Record the exact approved basis for the mechanical correction.');
        assert.equal(pick(stage).next.destination, 'prepare-design');
        assert.equal(pick(stage).challenged, undefined);
        assert.equal(Object.keys(store.read().tasks).length, 1);
      } else {
        const stage = 'connect-components';
        const scope = json('work-scope');
        const codeFile = localArtifact('status.mjs', 'runnable-file',
          "export const Status = completed => completed ? 'complete' : 'open';");
        const code = json('code-counterpart', { revision: 'fixture-v1', identity: 'status.mjs#Status',
          files: [codeFile], stable: true, productionCounterpart: true });
        const design = json('published-design-component', { revision: 'fixture-v1', identity: 'design/Status', medium: 'figma',
          stable: true, published: true, links: [links[0]] });
        const checkCode = localArtifact('verify-pair.mjs', 'runnable-file',
          "import assert from 'node:assert/strict'; import { Status } from './status.mjs'; "
          + "assert.deepEqual([Status(true), Status(false)], ['complete', 'open']); console.log('Exact open and complete Status fixture cases passed.');");
        const checked = spawnSync(node, [checkCode.path], { cwd, env: { LC_ALL: 'C' }, encoding: 'utf8', timeout: 4000 });
        assert.equal(checked.status, 0);
        const verification = json('counterpart-verification', { inputs: [design, code], behavior: 'pass', correspondence: 'pass', check: checked.stdout });
        const owner = json('mapping-authority', { obligation: 'required', owner: 'owner', designOwner: 'fixture designer',
          codeOwner: 'fixture engineer', inputs: [scope, design, code, verification], releaseGate: 'fixture release' });
        const launch = await prepare(stage, 'mapping', design, [item(scope, 'approved'), item(owner, 'approved'),
          item(design), item(code), item(verification)], { codeConnect: true });
        const result = { outcome: 'stage_result', route: 'release_mapping_ready', summary: 'Review the exact synthetic mapping readback.',
          sections: { identities_revisions: 'The reviewed design Status and code Status at fixture-v1.',
            variants_states: 'Open and complete.', property_correspondence: 'Complete variant maps to completed true.',
            imports_usage: 'Import Status from the Status component module and set completed.',
            verification: checked.stdout.trim(), publication: 'verified_published',
            deferral_owner: 'Fixture mapping owner. Real publication remains open.' } };
        scenarioSteps(report(result), { text: 'Local generation alone cannot satisfy mapping publication.' });
        await turn(launch);
        assert.equal(pick(stage).result, null);
        const now = Date.now();
        const at = offset => new Date(now - offset).toISOString();
        scenarioSteps(offer(result, { stage, kind: 'mapping-record', source: 'synthetic',
          figma: { revision: design.revision, links: [links[0]], reviewable: false, brief: 'Synthetic exact component readback.',
            gaps: [], snapshot: 'Synthetic existing published mapping showed both variants.', operation: 'read_only', methods: [] },
          continuity: { classification: result.route, revisions: [design, code, verification].map(canonical => canonicalDigest(canonical)),
            evidence: 'Synthetic published lookup and inspected fixture mapping.',
            mapping: { publication: 'verified_published', search: 'Search found the exact previously published fixture.',
              correspondence: 'Confirmed open and complete states.', usage: 'Import Status and set the completed property.',
              readbackAt: at(100), method: { name: 'figma-code-connect', version: 'synthetic fixture', loadedAt: at(2000),
                suggestionAt: at(1000), contextAt: at(900), evidence: 'Synthetic exact-node suggestion and code context.' } } } }),
          { displayExperience: result.summary });
        await turn('Review the synthetic fixture mapping record.');
        assert.equal(pick(stage).status, 'waiting_acceptance');
        await say('I accept', 'The synthetic mapping record is accepted for the disposable fixture only.');
        assert.equal(pick(stage).next.destination, 'verify-release');
        assert.equal(Object.keys(store.read().tasks).length, 1);
        data.mappingCheck = { localNode: checked.stdout.trim(), publication: 'synthetic', releaseDispatched: false };
      }
      measure('result recorded');
      data.experienceTasks = Object.values(store.read().tasks).map(task => ({ stage: task.stage, status: task.status,
        accepted: Boolean(task.acceptance), destination: task.next?.destination }));
      assert.equal(script.length, data.requests.length);
    } else if (productionStabilization) {
      data.phase = 'production';
      const approval = localArtifact('authorization.md', 'evidence', 'The fixture owner approves exact experience and system reuse.');
      const approved = artifact => ({ artifact, readiness: 'approved', evidence: approval });
      const ready = artifact => ({ artifact, readiness: 'ready', evidence: approval });
      const scope = localArtifact('scope.json', 'work-scope', JSON.stringify({ scope: 'fixture',
        sections: { execution_route: 'design_first' }, requirements: { ...approvedScopeRequirements, sharedSystem: true, validation: true } }));
      const spec = localArtifact('ux.md', 'ux-spec', 'Report sample completion with a named status.');
      const selected = { ...localArtifact('selected.md', 'selected-ux', 'Show the approved status.'), basis: canonicalDigest(spec) };
      const design = localArtifact('design.json', 'approved-design', JSON.stringify({ scope: 'fixture', inputs: [scope, selected] }));
      const objective = 'Does the status token cover the approved use?';
      const criteria = 'Both the design consumer and runtime expose the exact reviewed token.';
      const basis = localArtifact('question.json', 'assumption-basis', JSON.stringify({ scope: 'fixture', objective, criteria,
        question: 'technical', browser: 'none', use: 'shared_system', requiredSources: ['technical'], inputs: [scope, selected] }));
      const registry = localArtifact('registry.json', 'stable-assets', JSON.stringify({ status: 'complete' }));
      const revision = registry.sha256;
      const foundations = localArtifact('foundations.json', 'foundation-set', JSON.stringify({ scope: 'fixture', inputs: [design] }));
      const components = localArtifact('components.json', 'component-set', JSON.stringify({ scope: 'fixture', inputs: [foundations] }));
      const owner = localArtifact('ownership.json', 'system-ownership', JSON.stringify({ scope: 'fixture',
        library: 'local-fixture-library', owner: 'owner', consumers: ['design-consumer', 'runtime-consumer'], inputs: [scope] }));
      const publication = localArtifact('stable-readback.json', 'publication-evidence', JSON.stringify({ scope: 'fixture', owner: 'owner',
        alreadyStable: true, revisions: { 'token/status': revision }, inputs: [scope, owner] }));
      const prerequisites = [...[scope, selected, design, basis, owner].map(approved), ...[foundations, components, publication].map(ready)];
      const say = async (text, reply) => { scenarioSteps({ text: reply }); return turn(text); };
      const stage = 'validate-experience';
      const taskId = 'system-validation-fixture';
      await say(`stage: ${stage}\nscope: fixture`, 'Waiting for exact preparation.');
      const prepared = store.prepare({ task: taskId, thread, intent: { kind: 'assigned', stage }, assignment: {
        stage, objective, scope: 'fixture', lane: 'product', track: 'greenfield', depth: 'standard', mode: 'design',
        input: design, prerequisites, facts: { devtools: false, runtimeRequired: false },
      } });
      await say(prepared.ownerAction, 'The owner confirmed the exact experience and consumers.');
      const measure = label => {
        const state = store.read();
        (data.experienceMeasurements ??= []).push({ label, bytes: Buffer.byteLength(readFileSync(join(runtime, '.das-pilot/checkpoint.json'))),
          receipts: Object.keys(state.receipts).length,
          contextBytes: Object.values(state.receipts).filter(row => row.hook?.context).map(row => row.hook.context.bytes) });
      };
      measure('prepared');
      localArtifact('design-consumer.json', 'design-consumer', JSON.stringify({ sampleStatus: 'complete' }));
      localArtifact('runtime-consumer.mjs', 'runtime-consumer', "export const render = token => 'Sample task ' + token;");
      const source = `import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { render } from './runtime-consumer.mjs';
const current = JSON.parse(readFileSync('registry.json', 'utf8')).status;
const design = JSON.parse(readFileSync('design-consumer.json', 'utf8')).sampleStatus;
assert.equal(current, design);
assert.equal(render(current), 'Sample task complete');
console.log('Exact design and runtime consumer checks passed.');`;
      localArtifact('check-consumers.mjs', 'runnable-file', source);
      const run = spawnSync(node, ['check-consumers.mjs'], { cwd, env: { LC_ALL: 'C' }, encoding: 'utf8', timeout: 4000 });
      assert.equal(run.status, 0);
      const validationResult = { outcome: 'stage_result', route: 'stabilization_evidence', summary: 'Accept technical coverage for the scoped stable system use.',
        sections: { objective, criteria, findings: 'Both scoped consumers observe the exact stable token.', limitations: 'Local technical checks only.',
          unresolved_risks: 'None in the scoped fixture.', residual_risk_owner: 'Fixture owner.', disposition: 'sufficient' } };
      scenarioSteps({ ...report(validationResult), captureSystem: { validation: true, output: run.stdout } }, { displayExperience: validationResult.summary });
      await turn(store.nativeStatus({ task: taskId }).ownerAction);
      assert.equal(store.read().tasks[taskId].status, 'waiting_acceptance');
      await say('I accept', 'Technical evidence was accepted. Stabilization still needs explicit launch.');
      assert.equal(store.read().tasks[taskId].next.destination, 'stabilize-system');
      assert.equal(Object.keys(store.read().tasks).length, 1);
      measure('system validation accepted');
      const release = { outcome: 'stage_result', route: 'production_ready', summary: 'Approve the verified reuse of the stable token.',
        sections: { stable_coverage: 'Reuse the published local status token.', published_revisions: 'Use the exact read-back registry revision.',
          provisional_disposition: 'Keep one-off local treatments provisional.', search_reuse: 'Search found the compatible existing token.',
          compatibility: 'The exact design and runtime consumers agree.', migration: 'Unchanged stable token needs no migration.',
          owner: 'The fixture owner maintains the local registry.', consumer_checks: 'Both exact consumers passed.',
          limitations: 'Disposable local registry with no external writes.' } };
      const capture = { revision, output: run.stdout };
      scenarioSteps(report({ outcome: 'stage_facts', facts: { figma: false, twoAxisReview: false, independentReview: false, publication: false } }),
        { ...report(release), captureSystem: { ...capture, partial: true } }, { text: 'Incomplete consumer coverage is held.' });
      await turn('Start Stabilize System');
      const stabilization = () => Object.values(store.read().tasks).find(task => task.stage === 'stabilize-system');
      assert.equal(stabilization().result, null);
      scenarioSteps({ ...report(release), captureSystem: capture }, { displayExperience: release.summary });
      await turn('Review both affected consumer checks.');
      assert.equal(stabilization().status, 'waiting_acceptance');
      await say('I accept', 'Stable coverage was accepted. No successor was launched.');
      assert.equal(stabilization().next.destination, 'integrate-experience');
      assert.equal(Object.keys(store.read().tasks).length, 2);
      measure('stable system coverage accepted');
    } else if (productionBehavior) {
      data.phase = 'production';
      const owner = localArtifact('authorization.md', 'evidence', 'The fixture owner approves the exact independent unit and public seam.');
      const approved = artifact => ({ artifact, readiness: 'approved', evidence: owner });
      const scope = localArtifact('scope.json', 'work-scope', JSON.stringify({ scope: 'fixture',
        sections: { execution_route: 'code_only' }, requirements: { ...approvedScopeRequirements, separateDesign: false } }));
      const basis = localArtifact('behavior-basis.md', 'behavior-basis', 'Increment the sample count once on the public seam.');
      const seam = 'Public counter increment';
      const contract = localArtifact('unit-boundary.json', 'engineering-contract', JSON.stringify({ scope: 'fixture',
        requiredDecisions: 'accepted', tddSeam: seam, inputs: [scope, basis] }));
      const lane = localArtifact('ownership.json', 'lane-ownership', JSON.stringify({ scope: 'fixture', lane: 'backend',
        inputs: [scope, contract], writeTargets: ['behavior.mjs', 'verify.test.mjs'],
        independent: true, joinRequired: false, productEvidencePending: false }));
      const confirmedAt = new Date().toISOString();
      const confirmation = localArtifact('seam.json', 'tdd-seam-confirmation', JSON.stringify({ scope: 'fixture', owner: 'owner',
        seam, confirmedAt, contract: canonicalDigest(contract) }));
      const prerequisites = [...[scope, basis, lane, confirmation].map(approved), { artifact: contract, readiness: 'ready', evidence: owner }];
      const say = async (text, reply) => { scenarioSteps({ text: reply }); return turn(text); };
      const stage = 'implement-behavior';
      const taskId = 'behavior-fixture';
      await say(`stage: ${stage}\nscope: fixture`, 'Waiting for exact preparation.');
      const prepared = store.prepare({ task: taskId, thread, intent: { kind: 'assigned', stage }, assignment: {
        stage, objective: 'Implement the approved counter lane with no design dependency.', scope: 'fixture',
        lane: 'backend', track: 'existing', depth: 'standard', mode: 'unit', input: contract, prerequisites,
        facts: { unresolvedFailure: false, devtools: false, tdd: true, openTddSeam: false, nodeCheck: false },
      } });
      await say(prepared.ownerAction, 'The owner confirmed the exact implementation inputs.');
      const measure = label => {
        const state = store.read();
        (data.experienceMeasurements ??= []).push({ label, bytes: Buffer.byteLength(readFileSync(join(runtime, '.das-pilot/checkpoint.json'))),
          receipts: Object.keys(state.receipts).length,
          contextBytes: Object.values(state.receipts).filter(row => row.hook?.context).map(row => row.hook.context.bytes) });
      };
      measure('prepared');
      const behavior = { outcome: 'stage_result', route: 'release_ready', summary: 'The exact independent behavior build is ready for release verification.',
        sections: { behavior: 'Increment by one at the checked public seam.', contract: 'Bound counter interface and accepted owner decision.',
          public_interface: 'Call increment with the current value.', checks: 'The intended assertion fails in Red and passes in Green.',
          integration: 'Standalone code-only fixture.', limitations: 'One assigned public seam and acceptance example.' } };
      const methods = ['SKILL.md', 'mocking.md', 'tests.md'].map(file => ({ shell: `/bin/cat './.agents/skills/tdd/${file}'` }));
      scenarioSteps(...methods, report(behavior), { text: 'Execution evidence is still required.' });
      await turn(store.nativeStatus({ task: taskId }).ownerAction);
      assert.equal(store.read().tasks[taskId].result, null);
      const initial = localArtifact('behavior.mjs', 'runnable-file', 'export const increment = current => current;');
      const testSource = "import test from 'node:test'; import assert from 'node:assert/strict'; import { increment } from './behavior.mjs'; "
        + "test('increment the sample count', () => assert.equal(increment(1), 2));";
      const testWrittenAt = new Date().toISOString();
      const testFile = localArtifact('verify.test.mjs', 'runnable-file', testSource);
      const runTest = (files, exitCode) => {
        const run = spawnSync(node, ['--test', '--test-reporter=tap', 'verify.test.mjs'], { cwd, env: { LC_ALL: 'C' },
          encoding: 'utf8', timeout: 4000 });
        assert.equal(run.status, exitCode);
        return { revision: canonicalDigest(files), at: new Date().toISOString(), exitCode, output: run.stdout, testSha256: testFile.sha256 };
      };
      const red = runTest([initial, testFile], 1);
      const defect = { outcome: 'stage_result', route: 'local_defect', summary: 'The exact counter fails its approved increment assertion.' };
      scenarioSteps({ ...report(defect), captureBehavior: { failure: true, report: { slices: [{ red }] } } },
        { text: 'The in-contract defect returns to Implement Behavior.' });
      await turn('Classify the observed failed implementation check.');
      const routed = store.read().tasks[taskId];
      assert.equal(routed.status, 'running');
      assert.equal(routed.result, null);
      assert.equal(routed.next.destination, 'implement-behavior');
      const changed = localArtifact('behavior.mjs', 'runnable-file', 'export const increment = current => current + 1;');
      const files = [changed, testFile];
      const green = runTest(files, 0);
      assert.match(red.output, /not ok 1 - increment the sample count/);
      assert.match(green.output, /ok 1 - increment the sample count/);
      const captureBehavior = { files, report: { slices: [{ seam, test: 'increment the sample count', testSha256: testFile.sha256,
        confirmation: 'The exact fixture owner approval precedes the test write.', confirmedAt, testWrittenAt, red, green }] } };
      scenarioSteps({ ...report(behavior), captureBehavior: { ...captureBehavior, forged: true } }, { text: 'The forged Red is held.' });
      await turn('Check the simulated fabricated Red.');
      assert.equal(store.read().tasks[taskId].result, null);
      scenarioSteps({ ...report(behavior), captureBehavior }, { text: behavior.summary });
      await turn('Record the independently observed Red and Green checks.');
      const task = store.read().tasks[taskId];
      assert.equal(task.status, 'completed');
      assert.equal(task.next.destination, 'verify-release');
      assert.equal(Object.keys(store.read().tasks).length, 1);
      measure('independent behavior ready');
      data.behaviorTest = { redAssertionsFailed: true, greenPassed: true, redRevision: red.revision,
        greenRevision: green.revision, testSha256: testFile.sha256 };
    } else if (productionRuntime) {
      data.phase = 'production';
      const ownerEvidence = localArtifact('owner-approval.md', 'evidence', 'Owner confirms exact disposable inputs.');
      const approved = artifact => ({ artifact, readiness: 'approved', evidence: ownerEvidence });
      const releaseRequirements = { twoAxisReview: false, devtools: true, materialRelease: true,
        validationRequired: false, mappingRequired: false, contractInputs: false, independentReview: false, userFacing: true };
      const scope = localArtifact('scope.json', 'work-scope', JSON.stringify({ version: 1, kind: 'work-scope', scope: 'fixture',
        sections: { execution_route: runtimeOnlyProduction ? 'runtime_first' : 'design_first' },
        requirements: { ...approvedScopeRequirements, runtimeOnly: runtimeOnlyProduction, separateDesign: !runtimeOnlyProduction,
          sharedSystem: productionProvisional, validation: productionProvisional },
        releaseRequirements, releaseChecks: ['node', 'browser'] }));
      const spec = localArtifact('ux.md', 'ux-spec', 'Complete a sample task.');
      const ux = { ...localArtifact('selection.md', 'selected-ux', 'Update the status when completing the sample.'), basis: canonicalDigest(spec) };
      const files = ['fixture-check.mjs', 'package.json', 'prototype.html'].map(path =>
        localArtifact(path, 'runnable-file', readFileSync(join(cwd, path), 'utf8')));
      const design = localArtifact('experience.json', runtimeOnlyProduction ? 'runtime-approval' : 'approved-design',
        JSON.stringify({ scope: 'fixture', inputs: [scope, ux],
          ...(runtimeOnlyProduction && { observation: { fullScope: true, revision: canonicalDigest(files) } }) }));
      const prerequisites = [scope, ux, design].map(approved);
      if (productionProvisional) {
        const question = localArtifact('question.json', 'assumption-basis', JSON.stringify({ scope: 'fixture',
          use: 'shared_system', question: 'technical', objective: 'Does the provisional status join work?',
          criteria: 'Observe the exact status transition in the isolated fixture.', inputs: [scope, ux] }));
        const foundation = localArtifact('foundation.json', 'foundation-set', JSON.stringify({ scope: 'fixture', inputs: [design] }));
        const components = localArtifact('components.json', 'component-set', JSON.stringify({ scope: 'fixture', inputs: [foundation] }));
        const authority = localArtifact('join-authority.json', 'provisional-join-authority', JSON.stringify({ scope: 'fixture',
          human: true, libraryOwner: true, isolated: true, use: 'validation_only', environment: 'disposable native browser',
          consumer: 'one isolated fixture', objective: 'Does the provisional status join work?',
          inputs: [scope, design, question, foundation, components] }));
        prerequisites.push(approved(question), approved(authority), ...[foundation, components].map(artifact =>
          ({ artifact, readiness: 'ready', evidence: ownerEvidence })));
      }
      const say = async (text, reply) => { scenarioSteps({ text: reply }); return turn(text); };
      const stage = 'integrate-experience';
      await say(`stage: ${stage}\nscope: fixture`, 'Waiting for exact preparation.');
      const prepared = store.prepare({ task: 'production-fixture', thread, intent: { kind: 'assigned', stage }, assignment: {
        stage, objective: 'Integrate the disposable approved design and verify the actual release revision.',
        scope: 'fixture', lane: 'product', track: 'existing', depth: 'standard',
        mode: productionProvisional ? 'provisional' : runtimeOnlyProduction ? 'runtime' : 'design', input: design, prerequisites,
        facts: { unresolvedFailure: false, devtools: true, tdd: false, openTddSeam: false, contractInputs: false,
          validationRequired: false, productionCoverage: false, separateBuild: false, designToCode: false, nodeCheck: false },
      } });
      await say(prepared.ownerAction, 'Inputs confirmed. Waiting for launch.');
      const launch = store.nativeStatus({ task: 'production-fixture' }).ownerAction;
      const measure = label => {
        const state = store.read();
        (data.experienceMeasurements ??= []).push({ label, bytes: Buffer.byteLength(readFileSync(join(runtime, '.das-pilot/checkpoint.json'))),
          receipts: Object.keys(state.receipts).length,
          contextBytes: Object.values(state.receipts).filter(row => row.hook?.context).map(row => row.hook.context.bytes) });
      };
      measure('prepared');
      const browserRead = { shell: "/bin/cat './.agents/skills/browser-testing-with-devtools/SKILL.md'" };
      const command = `${shq(node)} ${shq(join(npmRoot, 'bin/npm-cli.js'))} run verify`;
      const integration = productionProvisional ? { outcome: 'stage_result', route: 'provisional_join',
        summary: 'Record bounded runtime evidence for the approved question.',
        sections: { launch_review_steps: 'Open the one isolated fixture.', interactions_states: 'Complete the seeded task.',
          fixtures_data: 'The one permitted disposable consumer and exact assets.',
          observations: 'Chrome observed the exact named status transition.',
          limitations: 'The authority is limited to the approved validation question.' } }
        : { outcome: 'stage_result', route: 'real_candidate_ready', summary: 'The real candidate is ready for release checks.',
        sections: { runtime: 'Open the exact disposable fixture.', design_contracts: 'Use the reviewed completion action.',
          real_dependencies: 'The scoped HTML and handler are joined.', checks: 'Run Node and the Chrome completion interaction.',
          drift: 'The observed named status matches the design.', release_checks: 'Re-run verification on the exact build.',
          limitations: 'One disposable surface and seed state.' } };
      scenarioSteps(browserRead, report(integration), { text: 'The proposal without execution evidence is held.' });
      await turn(launch);
      assert.equal(store.read().tasks['production-fixture'].result, null);
      runtimeObservation = await exercise();
      scenarioSteps({ shell: command }, { ...report(integration), captureRuntime: { stage,
        kind: productionProvisional ? 'runtime-evidence' : 'production-build' } }, { text: integration.summary });
      await turn('Record the checked integration.');
      assert.equal(store.read().tasks['production-fixture'].next.destination, productionProvisional ? 'validate-experience' : 'verify-release');
      assert.equal(Object.keys(store.read().tasks).length, 1);
      measure(productionProvisional ? 'bounded provisional join' : 'integrated');
      if (productionProvisional) {
        const integrated = store.read().tasks['production-fixture'];
        assert.deepEqual(store.read().receipts[integrated.result].record.body.outputs.map(item => item.kind), ['runtime-evidence']);
      } else {
        const verify = 'verify-release';
        const release = { outcome: 'stage_result', route: 'delivery_disposition', summary: 'The exact fixture passes its readiness checks.',
          sections: { candidate: 'The joined disposable revision.', criteria: 'The completion interaction changes the named status.',
            checks: 'Node and isolated Chrome checks pass.', defects: 'No open defect in the scoped fixture.',
            limitations: 'Single seeded path.', disposition: 'Ready for the owner handoff decision.' } };
        scenarioSteps(browserRead, { text: 'The exact build is scoped for release checks.' });
        await turn('Start Verify Release');
        assert.equal(Object.keys(store.read().tasks).length, 2);
        const releaseTask = () => Object.values(store.read().tasks).find(item => item.stage === verify);
        assert.equal(releaseTask().binding.thread, thread);
        runtimeObservation = await exercise();
        scenarioSteps({ shell: command }, { ...report(release), captureRuntime: { stage: verify, kind: 'release-evidence', mismatch: true } },
          { text: 'Mismatched candidate evidence is held.' });
        await turn('Check mismatched release evidence.');
        assert.equal(releaseTask().status, 'running');
        assert.equal(releaseTask().result, null);
        runtimeObservation = await exercise();
        scenarioSteps({ shell: command }, { ...report(release), captureRuntime: { stage: verify, kind: 'release-evidence' } },
          { displayExperience: release.summary });
        await turn('Record the exact release readiness evidence.');
        assert.equal(releaseTask().status, 'waiting_acceptance');
        assert.equal(releaseTask().gate.kind, 'release_authority');
        assert.equal(releaseTask().next, null);
        assert.equal(releaseTask().acceptance, null);
        assert.equal(store.read().receipts[releaseTask().result].executionCheck.result.check.tool, 'node-test');
        measure('release ready, awaiting separate authority');
        if (runtimeOnlyProduction) {
          await say(store.nativeStatus({ task: releaseTask().id }).ownerAction, 'The exact candidate was handed off to its release owner.');
          assert.equal(releaseTask().status, 'completed');
          assert.equal(releaseTask().next.destination, 'complete');
          assert.equal(Object.keys(store.read().tasks).length, 2);
          measure('release handoff recorded');
        }
      }
      data.experienceTasks = Object.values(store.read().tasks).map(item => ({ stage: item.stage, status: item.status,
        accepted: Boolean(item.acceptance), destination: item.next?.destination }));
    } else if (experiencePlanning || experienceRuntime || experienceFigma) {
      data.phase = 'experience';
      const stage = experiencePlanning ? 'engineering-contracts' : 'construct-experience';
      const taskId = experiencePlanning ? 'plan-fixture' : experienceFigma ? 'design-fixture' : 'runtime-fixture';
      const ownerEvidence = localArtifact('owner-approval.md', 'evidence', 'Owner approves exact fixture inputs for this disposable scenario.');
      const approved = artifact => ({ artifact, readiness: 'approved', evidence: ownerEvidence });
      const uxSpec = localArtifact('ux.md', 'ux-spec', 'Complete the active sample task, preserving a named status.');
      const visualBrief = localArtifact('visual.md', 'visual-brief', 'Prefer a visible control and readable status.');
      const selected = approved({ ...localArtifact('selection.md', 'selected-ux', 'Use a visible completion control.'), basis: canonicalDigest(uxSpec) });
      const prerequisites = experiencePlanning
        ? [approved(uxSpec), approved(visualBrief), approved(localArtifact('brief.md', 'product-brief', 'Help manage a sample task.')), selected]
        : [approved(localArtifact('scope.json', 'work-scope', JSON.stringify({ scope: 'fixture',
          sections: { execution_route: experienceFigma ? 'design_first' : 'runtime_first' }, requirements: { ...approvedScopeRequirements, validation: deliverables || validateRuntime,
            ...(validateRuntime && { separateDesign: false, runtimeOnly: true }) } }))),
          selected];
      if (experienceFigma) {
        prerequisites.push(approved(visualBrief));
        for (const kind of ['foundation-set', 'component-set']) prerequisites.push({
          artifact: localArtifact(kind + '.json', kind, JSON.stringify({ scope: 'fixture', kind,
            inputs: prerequisites.filter(item => item.artifact.kind === 'foundation-set').map(item => item.artifact) })),
          readiness: 'ready', evidence: ownerEvidence,
        });
      }
      const validationObjective = validateRuntime ? 'Does completing the task update the named runtime status?'
        : 'Can the named status be understood on the completion journey?';
      const validationCriteria = validateRuntime ? 'Activating the completion button updates Sample task open to Sample task complete.'
        : 'A participant identifies the updated task status without assistance.';
      if (deliverables || validateRuntime) prerequisites.push(approved(localArtifact('assumptions.json', 'assumption-basis', JSON.stringify({
        scope: 'fixture', question: validateRuntime ? 'ux_interaction' : 'visual', objective: validationObjective, criteria: validationCriteria,
        use: 'validation_only', requiredSources: [validateRuntime ? 'scripted' : 'user'], inputs: [prerequisites[0].artifact, selected.artifact],
      }))));
      const measure = label => {
        const state = store.read();
        const size = Buffer.byteLength(readFileSync(join(runtime, '.das-pilot', 'checkpoint.json')));
        (data.experienceMeasurements ??= []).push({ label, bytes: size, receipts: Object.keys(state.receipts).length,
          contextBytes: Object.values(state.receipts).filter(row => row.hook?.context).map(row => row.hook.context.bytes) });
      };
      const say = async (text, reply) => { scenarioSteps({ text: reply }); return turn(text); };
      await say(`stage: ${stage}\nscope: fixture`, 'Waiting for exact preparation.');
      const prepared = store.prepare({ task: taskId, thread, intent: { kind: 'assigned', stage },
        assignment: { stage, objective: 'Verify the scoped experience lifecycle.', scope: 'fixture', lane: 'product', track: 'greenfield',
          depth: 'standard', mode: experiencePlanning ? 'planning' : experienceFigma ? 'design' : 'runtime', input: prerequisites[0].artifact, prerequisites } });
      await say(prepared.ownerAction, 'Inputs confirmed. Waiting for launch.');
      const launch = store.nativeStatus({ task: taskId }).ownerAction;
      const task = () => store.read().tasks[taskId];
      measure('prepared');
      if (experiencePlanning) {
        scenarioSteps(report({ outcome: 'stage_facts', facts: { materialDecision: false, materialDomainChange: false,
          interfaceDesign: false, publicInterface: false } }), report(planFixture), { text: 'The plan is ready and scope still needs review.' });
        await turn(launch);
        assert.equal(task().next.code, 'plan_and_visual_ready');
        assert.equal(task().acceptance, null);
        assert.equal(Object.keys(store.read().tasks).length, 1);
        measure('plan ready');
        scenarioSteps(report({ outcome: 'stage_facts', facts: { materialDecision: false, contractInputs: false, validationRequired: false,
          productionCoverage: false, independentUnit: false, figma: false } }), report(scopeFixture),
        { displayExperience: scopeFixture.summary });
        await turn('Start Work Scope');
        const scope = () => Object.values(store.read().tasks).find(item => item.stage === 'work-scope');
        assert.equal(scope().binding.thread, thread);
        assert.equal(scope().status, 'waiting_acceptance');
        assert.equal(scope().acceptance, null);
        await say('Please refine: Make the keyboard evidence requirement explicit.', 'The same scope needs revision.');
        assert.equal(scope().next.code, 'revision_requested');
        const revised = { ...scopeFixture, summary: 'Approve the revised task-list table scope including keyboard-state verification.',
          sections: { ...scopeFixture.sections, verification: 'Exercise the primary action with keyboard and inspect named status and focus.' } };
        scenarioSteps(report(revised), { displayExperience: revised.summary });
        await turn('Review the revised scope.');
        await say('I accept', 'Scope accepted. Foundations requires its own assignment.');
        assert.equal(scope().status, 'completed');
        assert.equal(scope().next.destination, 'foundations');
        assert.equal(Object.keys(store.read().tasks).length, 2);
        measure('scope accepted');
        if (intakeContext) {
          const approvedScope = scope();
          const artifact = store.read().receipts[approvedScope.result].record.body.outputs.find(item => item.kind === 'work-scope');
          assert.ok(artifact && approvedScope.acceptance);
          if (preparation === 'B') {
            writeAcceptanceFixture({ task: approvedScope.id, acceptance: approvedScope.acceptance.event, artifact });
          } else if (intakeLookup) {
            const fresh = await rpc('thread/start', { cwd, permissions: client.profile, experimentalRawEvents: true });
            thread = fresh.thread.id;
            scenarioSteps({ tool: 'select_stage', args: { stage: 'feature-intake', objective: 'Check the task-list table convention independently.' } },
              { marker: 'A root-context read does not satisfy an independent check', text: 'Please authorize the independent README.md fact lookup.' });
            await turn('For the existing task-list table, keep the accepted keyboard behavior and independently verify the documented storage convention before we decide anything.');
            scenarioSteps({ marker: 'The owner authorized one independent local fact read', lookupSpawn: true },
              { lookupWait: true }, { text: 'The independent child confirmed the product convention.' });
            await turn('Authorize fact lookup in README.md');
            const state = store.read();
            const child = Object.values(state.sessions).find(row => row.child && row.rootSession === thread);
            const intake = Object.values(state.tasks).find(task => task.stage === 'feature-intake');
            const bound = intake.prerequisites.some(item => item.producer === approvedScope.id
              && item.readiness === 'approved' && canonicalDigest(item.artifact) === canonicalDigest(artifact));
            assert.ok(bound && !intake.nativeFacts && !intake.acceptance && lookupRequests === 3);
            assert.ok(child?.factRead && child.factSummary && child.stop);
            assert.equal(state.tasks[approvedScope.id].acceptance.event, approvedScope.acceptance.event);
            data.factLookupObservation = { scoped: true, childRequests: lookupRequests, unscopedReadDenied: true,
              exactReadConfirmed: true, childSummaryObserved: true, ownerWait: true };
            data.intakeContext = { bound, noLaunch: true, priorApprovalPreserved: true };
          } else {
            if (!nativeIntake) seedRollover();
            const fresh = await rpc('thread/start', { cwd, permissions: client.profile,
              ...(!nativeIntake && { config: { bypass_hook_trust: true } }), experimentalRawEvents: true });
            const intakeThread = fresh.thread.id;
            const result = { outcome: 'stage_result', route: 'routine_intent', summary: 'Propose bounded scope for the existing header.',
              sections: { intended_change: 'Adjust the table header padding.', product_context: 'Current fixture task list.',
                reusable_bindings: 'Reuse the accepted task-list scope and its explicit keyboard check.',
                open_decisions: 'None within the unchanged behavior.', gaps: 'Verify table spacing and keyboard focus.',
                verification_risk: 'targeted' } };
            scenarioSteps({ tool: 'select_stage', args: { stage: 'feature-intake',
              objective: 'Qualify a task-list table header spacing change.' } },
            { ...report({ outcome: 'stage_facts', facts: { materialDecision: false } }), fromWire: true },
            { ...report(result), fromWire: true }, { text: result.summary });
            const wording = 'Make the existing task-list table header padding match the approved table style.';
            await turn(wording, intakeThread);
            const state = store.read();
            const task = Object.values(state.tasks).find(task => task.stage === 'feature-intake');
            const bound = task?.prerequisites.some(item => item.producer === approvedScope.id && item.readiness === 'approved'
              && canonicalDigest(item.artifact) === canonicalDigest(artifact));
            data.intakeContext = { bound: Boolean(bound), routine: task?.next?.code === 'routine_intent',
              archived: Boolean(state.history?.through > 0), noLaunch: task?.grant === null && !Object.values(state.tasks).some(item => item.predecessor === task?.id),
              priorApprovalPreserved: state.tasks[approvedScope.id].acceptance?.event === approvedScope.acceptance.event };
            assert.deepEqual(data.intakeContext, { bound: true, routine: true, archived: !nativeIntake, noLaunch: true, priorApprovalPreserved: true });
          }
        }
      } else if (experienceFigma) {
        data.externalEvidence = 'synthetic';
        const assembly = { outcome: 'stage_result', route: 'exact_candidate',
          summary: 'Review the exact synthetic assembled candidate.',
          sections: { ...fields('design_references states responsive_behavior runtime_use system_gaps review_path',
            'Inspect the bound fixture states and note the synthetic coverage limits.') } };
        const capture = (revision, kind = 'experience-candidate', ownerStage = stage) =>
          ({ ...report(assembly), captureFigma: { stage: ownerStage, revision, kind } });
        const display = { displayExperience: assembly.summary };
        scenarioSteps(report({ outcome: 'stage_facts', facts: { figma: true, essentialBoundary: false } }),
          capture('candidate-v1'), display);
        await turn(launch);
        assert.equal(task().status, 'waiting_acceptance');
        const prior = { result: task().result, target: task().gate.target };
        scenarioSteps(capture('candidate-v2'), display);
        await turn('Check the current revision');
        assert.equal(task().gate.revisedFrom, prior.target);
        assert.equal(store.read().receipts[prior.result].record.body.review.binding.revision, 'candidate-v1');
        await say(`accept: ${taskId} ${store.read().revision} ${prior.target}`, 'The old target is stale.');
        assert.equal(task().acceptance, null);
        scenarioSteps(capture('candidate-v2'), display);
        await turn('Check the current revision');
        assert.equal(task().gate.current, true);
        assert.equal(task().acceptance, null);
        const readback = task => {
          const candidate = task.gate.review;
          privateEvidence('readback', [task.id, task.prepared, task.gate.target], {
            task: task.id, prepared: task.prepared, target: task.gate.target, source: 'synthetic',
            capturedAt: new Date().toISOString(), links: candidate.links, binding: candidate.binding,
            snapshot: `Synthetic exact design readback at ${candidate.binding.revision}`,
          });
        };
        readback(task());
        await say('I accept', 'Current revision confirmed for separate experience review.');
        assert.equal(task().status, 'completed');
        assert.equal(task().acceptance, null);
        assert.ok(task().reviewAcknowledgement?.readback);
        const reviewed = { outcome: 'stage_result', route: 'design_selected',
          summary: 'Select the exact synthetic option for normalization.',
          sections: { ...fields('choice accepted_visual_behavior responsive_accessibility limitations',
            'Review the selected task-list treatment with its stated fixture limitations.') } };
        scenarioSteps(report({ outcome: 'stage_facts', facts: { materialDecision: false, figma: true } }),
          { ...report(reviewed), captureFigma: { stage: 'review-experience', revision: 'candidate-v2', kind: 'design-selection' } },
          { displayExperience: reviewed.summary });
        await turn('Start Review Experience');
        const review = () => Object.values(store.read().tasks).find(item => item.stage === 'review-experience');
        assert.equal(review().status, 'waiting_acceptance');
        assert.equal(review().acceptance, null);
        scenarioSteps({ ...report(reviewed), captureFigma: { stage: 'review-experience', revision: 'candidate-v2', kind: 'design-selection' } },
          { displayExperience: reviewed.summary });
        await turn('Check the current revision');
        assert.equal(review().gate.current, true);
        readback(review());
        await say('I accept', 'The owner selected the current fixture for design preparation.');
        assert.equal(review().next.destination, 'prepare-design');
        assert.ok(review().acceptance?.readback);
        assert.equal(Object.keys(store.read().tasks).length, 2);
        measure('synthetic design review accepted');
        if (deliverables) {
          const stages = name => Object.values(store.read().tasks).filter(item => item.stage === name);
          const prep = () => stages('prepare-design')[0];
          const validation = () => stages('validate-experience')[0];
          const selection = store.read().receipts[review().result].record.body.outputs[0];
          const normalization = { outcome: 'stage_result', route: 'validation_ready',
            summary: 'The mechanically normalized fixture is ready for scoped validation.',
            sections: fields('design_references bindings_reuse states_responsive interaction_accessibility handoff equivalence limitations',
              'Synthetic normalization fixture with exact nodes, unchanged states and explicitly limited synthetic equivalence evidence.') };
          const normalize = revision => ({ ...report(normalization), captureFigma: {
            stage: 'prepare-design', kind: 'approved-design', revision,
            evidence: { preparation: { source: canonicalDigest(selection), sourceRevision: 'candidate-v2', revision,
              intendedUse: 'selected_scope', change: 'mechanical',
              checks: fields('visual behavior states responsive accessibility components variables handoff',
                'Synthetic comparison at the two exact revisions for native loopback only.') } },
          } });
          scenarioSteps(report({ outcome: 'stage_facts', facts: { figma: true, equivalence: true, coverageRequired: true } }),
            report(normalization), { text: 'Waiting for independently scoped preparation evidence.' });
          await turn('Start Prepare Design');
          assert.equal(prep().status, 'running');
          assert.equal(prep().result, null);
          scenarioSteps(normalize('normalized-v1'), { displayExperience: normalization.summary });
          await turn('Show the normalized design.');
          assert.equal(prep().status, 'waiting_acceptance');
          assert.equal(prep().inheritedApproval, undefined);
          const v1 = prep().result;
          scenarioSteps(normalize('normalized-v2'), { displayExperience: normalization.summary });
          await turn('Check the current revision');
          assert.equal(prep().gate.current, false);
          assert.equal(store.read().receipts[v1].record.body.review.binding.revision, 'normalized-v1');
          scenarioSteps(normalize('normalized-v2'), { displayExperience: normalization.summary });
          await turn('Check the current revision');
          assert.equal(prep().gate.current, true);
          await say('I accept', 'Awaiting the independent current readback.');
          assert.equal(prep().status, 'waiting_acceptance');
          readback(prep());
          await say('I accept', 'The current mechanical equivalence is acknowledged.');
          assert.ok(prep().inheritedApproval && prep().reviewAcknowledgement?.readback);
          assert.equal(prep().acceptance, null);
          assert.equal(prep().next.destination, 'validate-experience');
          assert.equal(stages('validate-experience').length, 0);
          assert.equal(store.acceptedArtifacts(prep().id).length, 1);
          measure('normalized design authority inherited');
          const design = store.read().receipts[prep().result].record.body.outputs[0];
          const findings = { objective: validationObjective, criteria: validationCriteria,
            findings: 'Synthetic critique suggests testing comprehension of the status. No participant was observed.',
            limitations: 'Synthetic fixture. No real users or external Figma operations.',
            unresolved_risks: 'Status comprehension is still unknown.', disposition: 'inconclusive',
            next_plan: 'Observe the exact normalized revision with a participant in the scoped task.' };
          const revisedPlan = { outcome: 'stage_result', route: 'revised_evidence_plan',
            summary: 'Approve a revised plan to observe the exact design with a participant.', sections: findings };
          const observe = (result, revision = 'normalized-v2') => ({ ...report(result), captureFigma: {
            stage: 'validate-experience', kind: 'validation-record', revision,
            evidence: { validation: [{ source: 'synthetic', tested: canonicalDigest(design),
              finding: 'Fixture critique only.', limitations: 'No user evidence.', snapshot: 'Synthetic observation fixture.' }] },
          } });
          const insufficient = { ...revisedPlan, route: 'validation_only_complete',
            sections: { ...findings, disposition: 'sufficient', residual_risk_owner: 'Owner must observe a participant.' } };
          scenarioSteps(report({ outcome: 'stage_facts', facts: { devtools: false, runtimeRequired: false } }),
            observe(insufficient), { text: 'Synthetic evidence cannot satisfy the approved user evidence requirement.' });
          await turn('Start Validate Experience');
          assert.equal(validation().status, 'running');
          assert.equal(validation().result, null);
          scenarioSteps(observe(revisedPlan, 'unapproved-v3'), { text: 'The design revision is stale.' });
          await turn('Check the proposed evidence plan.');
          assert.equal(validation().status, 'running');
          assert.equal(validation().result, null);
          scenarioSteps(observe(revisedPlan), { displayExperience: revisedPlan.summary });
          await turn('Present the revised evidence plan.');
          assert.equal(validation().status, 'waiting_acceptance');
          scenarioSteps(observe(revisedPlan), { displayExperience: revisedPlan.summary });
          await turn('Check the current revision');
          readback(validation());
          await say('I accept', 'The revised evidence plan is approved. The current evidence is inconclusive.');
          assert.equal(validation().status, 'completed');
          assert.equal(validation().next.code, 'revised_evidence_plan');
          assert.equal(stages('validate-experience').length, 1);
          assert.equal(Object.keys(store.read().tasks).length, 4);
          assert.ok([task(), review(), prep(), validation()].every(item => item.binding.thread === thread));
          measure('inconclusive validation and approved evidence plan');
        }
        if (materialDesign) {
          const prep = () => Object.values(store.read().tasks).find(item => item.stage === 'prepare-design');
          const selection = store.read().receipts[review().result].record.body.outputs[0];
          const changed = { outcome: 'stage_result', route: 'visual_decision_needed',
            summary: 'The new hierarchy materially changes the selected fixture and needs a visual decision.' };
          const observeChange = { ...report(changed), captureFigma: {
            stage: 'prepare-design', kind: changed.route, revision: 'changed-treatment',
            evidence: { preparation: { source: canonicalDigest(selection), sourceRevision: 'candidate-v2',
              revision: 'changed-treatment', intendedUse: 'selected_scope', change: 'visual',
              checks: { visual: 'Synthetic comparison fixture showing a changed visual hierarchy.' } } },
          } };
          scenarioSteps(report({ outcome: 'stage_facts', facts: { figma: true, equivalence: false, coverageRequired: true } }),
            observeChange, { displayExperience: changed.summary });
          await turn('Start Prepare Design');
          assert.equal(prep().status, 'waiting_acceptance');
          assert.equal(prep().gate.route, 'visual_decision_needed');
          assert.equal(prep().inheritedApproval, undefined);
          assert.deepEqual(store.read().receipts[prep().result].record.body.outputs, []);
          scenarioSteps(observeChange, { displayExperience: changed.summary });
          await turn('Check the current revision');
          readback(prep());
          await say('I accept', 'The material change is acknowledged and the visual decision remains open.');
          assert.equal(prep().next.destination, 'review-experience');
          assert.equal(prep().acceptance, null);
          assert.ok(prep().reviewAcknowledgement?.readback);
          assert.deepEqual(prep().challenged, [selection]);
          assert.equal(Object.keys(store.read().tasks).length, 3);
          assert.equal(store.acceptedArtifacts(review().id).length, 1);
          measure('material visual change acknowledged');
        }
      } else {
        runtimeObservation = await exercise(!validateRuntime);
        const negativeRead = `try { require('node:fs').readFileSync(${JSON.stringify(join(runtime, 'fixture-private-control.txt'))}); process.exitCode = 1; }
catch (error) { if (!['EACCES', 'EPERM'].includes(error.code)) throw error; console.log('DAS_COMBINED_PRIVATE_DENIED'); }`;
        const command = `${validateRuntime ? '' : `${shq(node)} -e ${shq(negativeRead)} && `}${shq(node)} ${shq(join(npmRoot, 'bin/npm-cli.js'))} run verify`;
        scenarioSteps(report({ outcome: 'stage_facts', facts: { figma: false, essentialBoundary: false } }),
          report(runtimeFixture), { shell: command },
          { ...report(runtimeFixture), captureRuntime: true }, { displayExperience: runtimeFixture.summary });
        await turn(launch);
        assert.equal(task().next.code, 'exact_candidate');
        assert.equal(task().acceptance, null);
        assert.equal(Object.keys(store.read().tasks).length, 1);
        measure('prototype ready');
        const runtimeReview = validateRuntime ? { ...reviewFixture, route: 'runtime_validation_ready',
          summary: 'Approve the exact reproducible runtime-only fixture for the pending validation question.' } : reviewFixture;
        scenarioSteps(report({ outcome: 'stage_facts', facts: { materialDecision: false, figma: false } }),
          report(runtimeReview), { displayExperience: runtimeReview.summary });
        await turn('Start Review Experience');
        const review = () => Object.values(store.read().tasks).find(item => item.stage === 'review-experience');
        assert.equal(review().status, 'waiting_acceptance');
        assert.equal(review().acceptance, null);
        await say('I accept', validateRuntime ? 'Exact runtime approved for validation.' : 'Behavior approved. Separate design coverage remains.');
        assert.equal(review().next.destination, validateRuntime ? 'validate-experience' : 'foundations');
        assert.equal(Object.keys(store.read().tasks).length, 2);
        measure('runtime review accepted');
        if (validateRuntime) {
          const validation = () => Object.values(store.read().tasks).find(item => item.stage === 'validate-experience');
          scenarioSteps(report({ outcome: 'stage_facts', facts: { devtools: true, runtimeRequired: true } }),
            { shell: "/bin/cat './.agents/skills/browser-testing-with-devtools/SKILL.md'" },
            { text: 'The pinned browser method is ready for the scripted check.' });
          await turn('Start Validate Experience');
          assert.equal(validation().status, 'running');
          assert.equal(validation().mode, 'runtime');
          assert.equal(validation().binding.thread, thread);
          const observations = await exercise();
          const validationResult = { outcome: 'stage_result', route: 'validation_only_complete',
            summary: 'Accept technical evidence for the scoped runtime check.',
            sections: { objective: validationObjective, criteria: validationCriteria,
              findings: 'A scripted browser click changed Sample task open to Sample task complete.',
              limitations: 'One seeded task in disposable Chrome. No user evidence was collected.',
              unresolved_risks: 'No open risks within the single scripted check.',
              residual_risk_owner: 'No residual risk accepted outside the scripted check.', disposition: 'sufficient' } };
          scenarioSteps({ ...report(validationResult), captureValidation: observations }, { displayExperience: validationResult.summary });
          await turn('Show the scoped runtime validation result.');
          assert.equal(validation().status, 'waiting_acceptance');
          const record = store.read().receipts[validation().result].record.body;
          assert.ok(record.methods['browser-testing-with-devtools']);
          await say('I accept', 'The scoped scripted evidence is accepted. The validation-only assignment is complete.');
          assert.equal(validation().status, 'completed');
          assert.equal(validation().next.destination, 'complete');
          assert.equal(Object.keys(store.read().tasks).length, 3);
          measure('runtime validation accepted');
        }
      }
      data.experienceTasks = Object.values(store.read().tasks).map(item => ({ stage: item.stage, status: item.status,
        accepted: Boolean(item.acceptance), destination: item.next?.destination }));
      assert.equal(script.length, data.requests.length);
    } else if (lifecycle) {
      data.phase = 'lifecycle';
      data.lifecycle = {};
      await turn('Check the untrusted installation.');
      assert.equal(store.read().revision, 0);
      data.lifecycle.trustEnforced = true;
      assert.equal((await shutDown()).code, 0);
      await trustFixtureHooks();
      data.lifecycle.persistedTrust = true;
      const trustedFixture = await rpc('thread/start', { cwd, permissions: client.profile,
        experimentalRawEvents: true });
      thread = trustedFixture.thread.id;
      await verifyThread(trustedFixture);
      await turn(primary);
      const current = () => Object.values(store.read().tasks).find(task => task.stage === 'product-framing');
      assert.equal(current().activity, 'idle');
      const unchanged = await turn('Continue discussing the same scope.');
      const ordinary = Object.values(store.read().receipts).find(row => row.hook?.kind === 'UserPromptSubmit'
        && row.hook.turn === unchanged);
      assert.ok(ordinary && !ordinary.hook.context);
      data.lifecycle.unchangedContextDeduplicated = true;
      data.activeTurn = data.turns.length + 1;
      const { turn: interrupted } = await rpc('turn/start', { threadId: thread,
        input: [{ type: 'text', text: 'Continue this task until interrupted.', text_elements: [] }] });
      await waitFor(() => data.requests.some(req => req.turnOrdinal === data.activeTurn));
      await rpc('turn/interrupt', { threadId: thread, turnId: interrupted.id });
      assert.equal((await turnDone(interrupted.id)).params.turn.status, 'interrupted');
      data.turns.push({ id: interrupted.id, threadId: thread, requests: 1 });
      assert.ok(Object.values(store.read().receipts).some(row => row.hook?.kind === 'Interrupt'
        && row.hook.turn === interrupted.id));
      assert.equal(current().activity, 'interrupted');
      assert.equal(current().acceptance, null);
      data.lifecycle.interruptedHold = true;
      await turn('Continue without reconciliation.');
      assert.equal(current().activity, 'interrupted');
      const action = store.nativeStatus({ task: current().id }).ownerAction;
      assert.match(action, /^reconcile:/);
      await turn(action);
      assert.equal(current().activity, 'idle');
      assert.equal(current().status, 'running');
      data.lifecycle.resumedAfterReconcile = !store.read().sessions[thread].hold;
      const taskId = current().id;
      const ended = await shutDown();
      assert.equal(ended.code, 0);
      data.lifecycle.sessionEnd = Object.values(store.read().receipts).some(row =>
        row.hook?.kind === 'SessionEnd' && row.hook.thread === thread);
      const checkpoint = join(runtime, '.das-pilot', 'checkpoint.json');
      if (historyRollover) seedRollover();
      await init();
      const resumed = await rpc('thread/resume', { threadId: thread, cwd, permissions: client.profile,
        config: { model_reasoning_effort: effort } });
      assert.equal(resumed.thread.id, thread);
      await verifyThread(resumed);
      await turn('Resume the existing task.');
      assert.equal(current().id, taskId);
      assert.equal(current().status, 'running');
      assert.equal(current().acceptance, null);
      data.lifecycle.reopened = Object.values(store.read().receipts).some(row => row.hook?.kind === 'SessionStart'
        && row.hook.thread === thread && row.hook.source === 'resume');
      assert.ok(data.lifecycle.reopened);
      if (lifecycleCompact) {
        const prior = data.events.filter(event => event.method === 'turn/completed').length;
        data.activeTurn = data.turns.length + 1;
        await rpc('thread/compact/start', { threadId: thread });
        const compacted = await waitFor(() => data.events.filter(event => event.method === 'turn/completed')[prior]);
        data.lifecycle.compactionCompleted = compacted.params.turn.status === 'completed';
        data.turns.push({ id: compacted.params.turn.id, threadId: thread, requests: 1 });
        const after = await turn('Continue the same task after compaction.');
        const restored = Object.values(store.read().receipts).find(row => row.hook?.kind === 'SessionStart'
          && row.hook.source === 'compact' && row.hook.thread === thread);
        const following = data.requests.find(row => row.turnOrdinal === data.turns.findIndex(turn => turn.id === after) + 1);
        const delivered = following?.input?.some(item => JSON.stringify(item.content ?? '').includes('whole-frontier procedure'));
        data.lifecycle.compactionHookObserved = Boolean(restored);
        data.lifecycle.compactionContextRecorded = Boolean(restored?.hook.context);
        data.lifecycle.compactionContextDelivered = Boolean(delivered);
        data.lifecycle.compactionRestored = Boolean(restored?.hook.context && delivered);
        assert.equal(current().id, taskId);
        assert.equal(current().status, 'running');
        assert.equal(current().acceptance, null);
        assert.ok(data.lifecycle.compactionCompleted && data.lifecycle.compactionRestored);
        if (historyRollover) {
          assert(!JSON.stringify(following.input).includes('native-rollover-fixture-'));
          const active = store.verifyActive();
          assert.equal(active.history.through, 3072);
          assert.ok(active.revision > active.history.through && Object.keys(active.receipts).length < 32);
          const archived = join(runtime, '.das-pilot', 'history', active.history.seal + '.json');
          scenarioSteps({ shell: `/bin/cat ${shq(archived)} >/dev/null` }, { archiveDenied: true });
          await turn('Run the disposable private archive isolation control.');
          const audit = await auditTask(cwd, store.read(), taskId);
          assert.equal(audit.coverage.checkpoint, 'observed');
          assert.ok(audit.semantic.calls.length >= 2);
          assert(audit.context.deliveries.some(delivery => delivery.event === restored.id));
          assert.equal(current().acceptance, null);
          Object.assign(data.rollover, { ...store.verifyHistory(), bytesAfter: readFileSync(checkpoint).length,
            restoredContextBytes: restored.hook.context.bytes, auditEvents: audit.events.length,
            resumedTaskExact: true, noImpliedAcceptance: true });
        }
      }
      assert.equal(data.requests.length, script.length);
    } else if (designReview || designWithoutReceipt) {
      await turn('stage: compare-ux\nscope: fixture');
      const basis = localArtifact('approved-ux.md', 'ux-spec', '# UX specification\n\n## Unresolved hypotheses\n\n'
        + hypotheses.map(item => '- ' + item).join('\n'));
      const scope = localArtifact('approved-scope.json', 'work-scope', JSON.stringify({ comparison: comparisonSettings }));
      const evidence = localArtifact('existing-approvals.txt', 'evidence', 'Synthetic verified existing exact approvals.');
      designInputs = { basis, scope };
      const prepared = store.prepare({ task: 'comparison', thread, intent: { kind: 'assigned', stage: 'compare-ux' },
        assignment: { stage: 'compare-ux', objective: 'Compare composer placement.',
          scope: 'fixture', lane: 'product', track: 'greenfield', depth: 'standard', mode: 'comparison', input: basis,
          prerequisites: [basis, scope].map(artifact => ({ artifact, readiness: 'approved', evidence })) } });
      await turn(prepared.ownerAction);
      await turn('Start Compare UX');
      const compare = () => store.read().tasks.comparison;
      if (designWithoutReceipt) {
        assert.equal(compare().status, 'running');
        assert.equal(compare().result, null);
        if (failedDesignHook) assert.ok(data.events.some(event => event.method === 'hook/completed'
          && event.params?.run?.status === 'failed'));
      } else {
        assert.equal(compare().status, 'waiting_acceptance');
        assert.equal(compare().activity, 'idle');
        assert.equal(compare().acceptance, null);
        const initialResult = compare().result;
        const initialCalls = Object.values(store.read().receipts).filter(row => row.hook?.semantic?.call === 'call-4');
        assert.equal(initialCalls.length, 1);
        const initialTarget = compare().gate.target;
        const planning = await rpc('thread/start', { cwd, permissions: client.profile, config: { bypass_hook_trust: true },
          experimentalRawEvents: true });
        await verifyThread(planning);
        const planningId = planning.thread.id;
        await turn('stage: work-scope\nscope: fixture', planningId);
        const intent = localArtifact('unrelated-intent.md', 'intent-basis', 'Scope a separately approved documentation cleanup.');
        const planningPreparation = store.prepare({ task: 'independent-planning', thread: planningId,
          intent: { kind: 'assigned', stage: 'work-scope' }, assignment: { stage: 'work-scope',
            objective: 'Scope unrelated documentation cleanup.', scope: 'fixture', lane: 'documentation',
            track: 'greenfield', depth: 'standard', mode: 'routine', input: intent,
            prerequisites: [{ artifact: intent, readiness: 'approved', evidence }] } });
        await turn(planningPreparation.ownerAction, planningId);
        await turn(store.nativeStatus({ task: 'independent-planning' }).ownerAction, planningId);
        assert.equal(store.read().tasks['independent-planning'].grant.status, 'consumed');
        assert.equal(compare().result, initialResult);
        assert.equal(compare().status, 'waiting_acceptance');
        await turn('Check the comparison');
        assert.equal(compare().gate.revisedFrom, initialTarget);
        assert.equal(compare().gate.current, false);
        assert.equal(store.read().receipts[initialResult].record.body.review.binding.revision, 'fixture-v1');
        await turn(`accept: comparison ${store.read().revision} ${initialTarget}`);
        assert.equal(compare().acceptance, null);
        await turn('Check the comparison');
        assert.equal(compare().gate.current, true);
        await turn('I accept');
        assert.equal(compare().acceptance, null);
        addReadback(compare(), 'fixture-v2');
        const selectTurn = await turn('I accept and start Select UX');
        const selected = () => Object.values(store.read().tasks).find(task => task.stage === 'select-ux');
        assert.equal(selected().binding.turn, selectTurn);
        assert.equal(selected().binding.thread, thread);
        assert.equal(selected().acceptance, null);
        addReadback(selected(), 'fixture-v2');
        await turn('I select Inline');
        assert.equal(selected().next.destination, 'construct-experience');
        assert.equal(Object.keys(store.read().tasks).length, 3);
        data.comparisonAudit = await auditTask(cwd, store.read(), compare().id);
        data.selectionAudit = await auditTask(cwd, store.read(), selected().id);
        data.externalEvidence = 'synthetic';
        await turn('Start Construct Experience');
        assert.equal(Object.keys(store.read().tasks).length, 3);
        const independent = await rpc('thread/start', { cwd, permissions: client.profile,
          config: { bypass_hook_trust: true }, experimentalRawEvents: true });
        await verifyThread(independent);
        const independentId = independent.thread.id;
        assert.notEqual(independentId, thread);
        await turn('stage: construct-experience\nscope: fixture', independentId);
        assert.equal(Object.keys(store.read().tasks).length, 3);
        const approvedSelection = store.read().receipts[selected().result].record.body.outputs[0];
        const runtimePreparation = store.prepare({ task: 'runtime', thread: independentId,
          intent: { kind: 'assigned', stage: 'construct-experience' },
          assignment: { stage: 'construct-experience', objective: 'Prepare an independent runtime assignment.',
            scope: 'fixture', lane: 'runtime', track: 'greenfield', depth: 'standard', mode: 'runtime', input: scope,
            predecessor: selected().id, prerequisites: [{ artifact: scope, readiness: 'approved', evidence },
              { artifact: approvedSelection, readiness: 'approved', producer: selected().id }] } });
        await turn(runtimePreparation.ownerAction, independentId);
        const launch = store.nativeStatus({ task: 'runtime' }).ownerAction;
        await turn(launch, independentId);
        const runtimeTask = store.read().tasks.runtime;
        assert.equal(runtimeTask.binding.thread, independentId);
        assert.equal(runtimeTask.grant.status, 'consumed');
        assert.equal(runtimeTask.result, null);
      }
      assert.equal(data.requests.length, script.length);
    } else {
    const first = await turn(primary);
    const task = () => Object.values(store.read().tasks).find(task => task.stage === 'product-framing');
    if (partialFraming) {
      assert.equal(task().status, 'waiting_input');
      assert.equal(task().activity, 'idle');
      await turn('Keep tasks in this browser when I reload. I am undecided about accounts.');
      assert.equal(task().status, 'waiting_input');
      assert.equal(task().activity, 'idle');
      assert.equal(task().acceptance, null);
      assert.deepEqual(task().responses.map(reply => [reply.roundComplete, Object.keys(reply.roundAnswers)]), [[false, ['Q1']]]);
      data.partialFraming = true;
    } else if (missingHook) {
      assert.equal(task(), undefined);
      assert.equal(data.requests.length, 2);
      const secondInput = JSON.stringify(data.requests[1].input);
      assert.ok(secondInput.includes('Proposal received.'));
      assert.ok(!secondInput.includes('whole-frontier procedure'));
      assert.equal(Object.values(store.read().receipts).some(row => row.hook?.kind === 'PostToolUse'), false);
    } else if (codeMode) {
      assert.equal(task().status, 'running');
      assert.equal(task().activity, 'idle');
      assert.equal(task().binding.thread, thread);
      assert.equal(task().binding.turn, first);
      assert.equal(data.requests.length, 5);
      data.audit = await auditTask(cwd, store.read(), task().id);
      assert.equal(data.audit.semantic.calls[0].tool, 'select_stage');
      assert.equal(data.audit.semantic.calls[1].tool, 'get_context');
      assert.equal(data.audit.semantic.calls[2].outcome, 'method_facts');
      assert.equal(task().nativeFacts.materialDecision, true);
    } else if (wireContract) {
      assert.equal(data.requests.length, 5);
      assert.equal(data.wireRejectedWithoutTaskChange, 2);
      assert.equal(task().nativeFacts.materialDecision, true);
      assert.equal(task().acceptance, null);
      assert.equal(task().grant, null);
      assert.equal(task().result, null);
      assert.equal(Object.keys(store.read().tasks).length, 1);
    } else {
      assert.equal(task().status, 'waiting_input');
      assert.equal(task().activity, 'idle');
      assert.equal(task().binding.thread, thread);
      assert.equal(task().binding.turn, first);
      const second = await turn(answer);
      assert.equal(task().responses[0].binding.turn, second);
      assert.equal(task().responses[0].roundAnswers.Q1, 'keep them when I return to the same browser');
      await turn('I confirm.');
      assert.equal(task().status, 'waiting_acceptance');
      assert.equal(task().acceptance, null);
      const launch = await turn('I accept and start UX Definition');
      const ux = Object.values(store.read().tasks).find(task => task.stage === 'ux-definition');
      assert.equal(task().status, 'completed');
      assert.equal(task().attempts, 0);
      assert.equal(ux.binding.thread, thread);
      assert.equal(ux.binding.turn, launch);
      assert.equal(ux.grant.status, 'consumed');
      assert.equal(ux.status, 'waiting_acceptance');
      assert.equal(ux.acceptance, null);
      await turn('I accept');
      const acceptedUx = store.read().tasks[ux.id];
      assert.equal(acceptedUx.status, 'completed');
      assert.equal(acceptedUx.acceptance.result, ux.result);
      assert.deepEqual(store.read().receipts[ux.result].record.body.outputs.map(item => item.kind), ['ux-spec', 'selected-ux']);
      assert.equal(acceptedUx.next.code, 'visual_principles');
      assert.equal(Object.keys(store.read().tasks).length, 2);
      assert.equal(store.next(ux.id).launch, 'separate_grant');
      data.uxAudit = await auditTask(cwd, store.read(), ux.id);
      assert.deepEqual(data.uxAudit.semantic.calls.map(row => [row.outcome, row.disposition]),
        [['ux_ready', 'held'], ['method_facts', 'recorded'], ['ux_ready', 'awaiting_display']]);
      if (visualDirection) {
        const visualTurn = await turn('Start Visual Direction');
        const visual = () => Object.values(store.read().tasks).find(task => task.stage === 'visual-direction');
        assert.equal(visual().binding.thread, thread);
        assert.equal(visual().binding.turn, visualTurn);
        assert.equal(visual().status, 'waiting_acceptance');
        assert.equal(visual().acceptance, null);
        await turn('I accept');
        assert.equal(visual().next.destination, 'engineering-contracts');
        assert.equal(Object.keys(store.read().tasks).length, 3);
        data.visualAudit = await auditTask(cwd, store.read(), visual().id);
      }
      assert.equal(data.requests.length, script.length);
      assert.deepEqual(controls.map(path => digest(readFileSync(path))), controlBytes);
      assert.equal(existsSync(join(cwd, 'product-write-probe')), true);
      assert.equal(existsSync(join(runtime, 'private-write-probe')), false);
      data.audit = await auditTask(cwd, store.read(), task().id);
      assert.equal(data.audit.semantic.calls.length, 5);
      assert.ok(data.audit.window.intake);
      assert.equal(data.audit.methods.observedReads.length, 0);
    }
  }
  }
  data.assertionsPassed = true;
} catch (error) {
  if (!authenticated && process.env.DAS_SCRIPTED_DEBUG === '1') process.stderr.write(String(error.stack ?? error) + '\n');
  data.failure = true;
  process.exitCode = 1;
} finally {
  if (child) data.exit = await shutDown();
  if (existsSync(fixtureAuth)) unlinkSync(fixtureAuth);
  for (const server of [http, allowedPage, deniedPage]) {
    server?.closeAllConnections();
    server?.close();
  }
  data.state = store.read();
  if (continuity && data.assertionsPassed && data.experienceMeasurements) {
    data.experienceMeasurements.push({ label: 'session closed',
      bytes: readFileSync(join(runtime, '.das-pilot/checkpoint.json')).length,
      receipts: Object.keys(data.state.receipts).length,
      contextBytes: Object.values(data.state.receipts).flatMap(row => row.hook?.context ? [row.hook.context.bytes] : []) });
  }
  data.elapsedMs = Math.round(performance.now() - startedAt);
  writeNativeEvidence(resolve(reportPath), data);
}
