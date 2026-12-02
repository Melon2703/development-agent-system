import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { initializeCheckpoint, openCheckpoint } from '../pilot/lib/checkpoint.mjs';
import { digest, hash } from '../pilot/lib/validation.mjs';

const originals = fileURLToPath(new URL('./fixtures/pilot-originals/', import.meta.url));
const lock = fileURLToPath(new URL('../workflow/integrations/selected-skills-lock.json', import.meta.url));
const cli = fileURLToPath(new URL('../bin/cli.mjs', import.meta.url));
const agent = { via: 'agent' };

function setup(t, mode = 'fixture', runnerSource) {
  const sandbox = mkdtempSync(join(realpathSync(tmpdir()), 'das-execution-'));
  t.after(() => rmSync(sandbox, { recursive: true, force: true }));
  const root = join(sandbox, 'product');
  mkdirSync(root);
  const runner = join(sandbox, 'runner.mjs');
  const script = runnerSource ?? `import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
test('brief states an observable outcome', () => {
  const paths = JSON.parse(process.env.DAS_PILOT_OUTPUTS);
  assert.match(readFileSync(paths[0], 'utf8'), /Pickup reminder/);
});
`;
  writeFileSync(runner, script);
  const config = { enabled: true, recording: true, mode, project: 'library', owner: 'owner',
    candidate: 'a'.repeat(64), execution: { runner: hash(script) }, ...(mode === 'fixture' && { fixture: 'case' }) };
  const store = initializeCheckpoint(root, config, { runner });
  const owner = { via: 'fixture-owner', fixture: 'case', actor: 'owner', source: 'offline-driver' };
  const runtime = { ...owner, via: 'fixture-runtime', actor: 'runtime' };
  const file = (kind, path, content) => {
    writeFileSync(join(root, path), content);
    return { kind, path, revision: 'r1', sha256: hash(content) };
  };
  const input = file('framing-input', 'idea.txt', 'Borrowers miss pickup deadlines.');
  const prepare = (task = 'framing', overrides = {}) => store.prepare({
    task, thread: null, intent: { kind: 'new_task', entry: 'greenfield' },
    assignment: { stage: 'product-framing', objective: 'Investigate missed pickups', scope: 'reminders',
      track: 'greenfield', depth: 'standard', input, lane: 'main', ...overrides },
  });
  const apply = (id, task, type, data, channel = agent, expectedRevision = store.read().revision) =>
    store.apply({ id, task, type, data, project: config.project, mode, expectedRevision,
    ...(config.fixture ? { fixture: config.fixture } : {}) }, channel);
  function install() {
    cpSync(originals, join(root, '.agents/skills'), { recursive: true });
    cpSync(lock, join(root, '.workflow-skills-lock.json'));
  }
  function grant(task, prepared, op = `grant-${task}`) {
    return apply(op, task, 'grant', { prepared }, owner);
  }
  function start(task, grantId = `grant-${task}`) {
    const binding = { thread: `thread-${task}`, turn: 'turn-1' };
    apply(`start-${task}`, task, 'start', { grant: grantId, binding }, runtime);
    return binding;
  }
  return { root, runner, config, store, owner, runtime, input, file, prepare, apply, install, grant, start };
}

test('P01–P03/H04 prepare holds on missing or changed pinned originals and exposes only scoped context', t => {
  const { root, store, prepare, install, grant, start } = setup(t);
  mkdirSync(join(root, '.codex/skills'), { recursive: true });
  cpSync(originals, join(root, '.codex/skills'), { recursive: true });
  assert.deepEqual(prepare(), {
    status: 'blocked', code: 'missing_method', scope: 'reminders',
    evidence: '.agents/skills/grilling/SKILL.md', action: 'Restore the reviewed project-local original.',
  });
  assert.equal(store.read().revision, 0);
  install();
  const result = prepare();
  assert.equal(result.status, 'waiting_launch');
  assert.match(result.prepared, /^[a-f0-9]{64}$/);
  assert.equal(result.context.methods[0].path, '.agents/skills/grilling/SKILL.md');
  assert.ok(result.context.methods[0].bytes > 1000);
  assert.equal(result.context.instructions.delivery, 'locator');
  assert.doesNotMatch(JSON.stringify(result), /greenfield_or_material_decision|\| Owner accepts/);
  assert.deepEqual(prepare(), result);
  assert.equal(store.read().revision, 1);
  grant('framing', result.prepared);
  const original = join(root, '.agents/skills/grilling/SKILL.md');
  writeFileSync(original, 'Modified same-name skill');
  assert.throws(() => start('framing'), /differs from the reviewed original/);
  assert.equal(store.read().tasks.framing.grant.status, 'reserved');
});

function resultFor({ file, store }, binding, content = 'Pickup reminder for occasional readers', operation = 'brief-check') {
  const brief = file('product-brief', 'brief.txt', content);
  const source = file('evidence', 'framing-evidence.txt', 'Scripted owner and research evidence.');
  const method = file('evidence', 'method-evidence.txt', 'Scripted Grilling coverage.');
  const coverage = [{ method: 'grilling', activation: 'invoked', read: 'complete', companions: 'inapplicable', output: method }];
  return {
    coverage,
    result: { operation, task: 'framing', kind: 'result', binding, expectedRevision: store.read().revision,
      content: { outcome: 'ready', routes: ['brief_for_ux'], outputs: [brief], evidence: [source],
        methods: { grilling: method }, facts: { materialDecision: false, materialDomainChange: false },
        decisionRefs: [], blockers: [], handoff: 'Review the exact brief.' } },
  };
}

test('P05/P07/P08/H01 real checks open acceptance, and exact acceptance only proposes UX', t => {
  const fixture = setup(t);
  const { store, install, prepare, grant, start, apply, runtime, owner } = fixture;
  install();
  grant('framing', prepare().prepared);
  const binding = start('framing');
  store.record({ kind: 'decision', operation: 'audience', task: 'framing', binding,
    expectedRevision: store.read().revision, content: { scope: 'reminders', question: 'Who is this for?',
      alternatives: ['Occasional', 'Frequent'], recommendation: 'Occasional',
      reasons: 'Focus on first-order problems.', proposedOutcome: 'Occasional', sources: [fixture.input],
      methodFacts: { materialDecision: true } } });
  apply('wait-turn', 'framing', 'end_turn', { binding, disposition: 'idle' }, runtime);
  assert.equal(store.next('framing').status, 'waiting_input');
  assert.throws(() => apply('unasked', 'framing', 'answer', { request: 'audience', response: 'Looks good' }), /fixture-owner/);
  apply('owner-audience', 'framing', 'answer', { request: 'audience', choice: 'Occasional',
    response: 'Occasional readers. Keep it simple.' }, owner);
  apply('resume', 'framing', 'resume_turn', { previous: binding, turn: 'turn-2' }, runtime);
  const { result, coverage } = resultFor(fixture, { ...binding, turn: 'turn-2' });
  result.content.facts.materialDecision = true;
  result.content.decisionRefs = ['audience'];
  assert.throws(() => store.check({ ...result, command: 'anything' }, coverage, runtime), /unexpected command/);
  assert.throws(() => store.check(result, coverage, agent), /fixture-runtime/);
  assert.throws(() => store.record(result), /execution API/);
  const checked = store.check(result, coverage, runtime);
  assert.equal(checked.status, 'waiting_acceptance');
  assert.equal(checked.check.exitCode, 0);
  assert.equal(store.next('framing').status, 'waiting_acceptance');
  assert.equal(store.read().tasks.framing.acceptance, null);
  assert.deepEqual(store.check(result, coverage, runtime), { ...checked, replay: true });
  const method = join(fixture.root, '.agents/skills/grilling/SKILL.md');
  const original = readFileSync(method);
  writeFileSync(method, 'Changed original after the check.');
  assert.equal(store.check(result, coverage, runtime).code, 'unverified_method');
  assert.throws(() => apply('accept-stale-method', 'framing', 'accept',
    { outputs: result.content.outputs, route: 'brief_for_ux' }, owner), /differs from the reviewed original/);
  assert.equal(store.read().tasks.framing.acceptance, null);
  writeFileSync(method, original);
  apply('accept-brief', 'framing', 'accept', { outputs: result.content.outputs, route: 'brief_for_ux' }, owner);
  const next = store.next('framing');
  assert.equal(next.status, 'ready');
  assert.equal(next.launch, 'separate_grant');
  assert.deepEqual(next.assignment.input, result.content.outputs[0]);
  assert.deepEqual(next.assignment.predecessor, 'framing');
  assert.deepEqual(next.decisions, ['audience']);
  assert.doesNotMatch(JSON.stringify(next), /Keep it simple/);
  const request = { task: 'ux', thread: null, intent: { kind: 'assigned', stage: 'ux-definition' },
    assignment: next.assignment };
  assert.throws(() => store.prepare({ ...request, assignment: { ...next.assignment,
    input: { ...next.assignment.input, revision: 'forged' } } }), /exact artifact/);
  const ux = store.prepare(request);
  assert.equal(ux.status, 'waiting_launch');
  assert.throws(() => start('ux'), /Exact reserved grant required/);
  grant('ux', ux.prepared);
  fixture.file('product-brief', 'brief.txt', 'A changed draft');
  assert.equal(store.next('framing').producer, 'framing');
  assert.throws(() => start('ux'), /stale product-brief/);
  assert.equal(store.read().tasks.ux.grant.status, 'reserved');
  fixture.file('product-brief', 'brief.txt', 'Pickup reminder for occasional readers');
  const uxBinding = start('ux');
  const revision = store.read().revision;
  assert.equal(apply('start-ux', 'ux', 'start', { grant: 'grant-ux', binding: uxBinding }, runtime, revision - 1).replay, true);
  assert.equal(store.read().revision, revision);
  const uxSpec = fixture.file('ux-spec', 'ux.txt', 'Pickup reminder starts with a consent step.');
  const uxEvidence = fixture.file('evidence', 'ux-evidence.txt', 'Scripted review of the invariant flow.');
  const uxCheck = store.check({ kind: 'result', operation: 'ux-check', task: 'ux', expectedRevision: revision,
    binding: uxBinding, content: { outcome: 'ready', routes: ['technical_plan'], outputs: [uxSpec], evidence: [uxEvidence],
      methods: {}, facts: { materialDecision: false, materialDomainChange: false, selection: 'unresolved' },
      decisionRefs: [], blockers: [], handoff: 'Plan the invariant sequence.' } }, [], runtime);
  assert.equal(uxCheck.status, 'waiting_acceptance');
  apply('accept-ux', 'ux', 'accept', { outputs: [uxSpec], route: 'technical_plan' }, owner);
  assert.deepEqual(store.next('ux'), { status: 'proposal', task: 'ux', destination: 'engineering-contracts',
    launch: 'separate_grant', handoff: 'invariant_ux_only', inputs: [uxSpec], decisions: [] });
  assert.equal(Object.keys(store.read().tasks).length, 2);
});

test('F01–F03/H05 invalid schemas recover and failed checks require a same-task fix', t => {
  const fixture = setup(t);
  const { store, install, prepare, grant, start, apply, runtime } = fixture;
  install();
  grant('framing', prepare().prepared);
  const binding = start('framing');
  const wrong = resultFor(fixture, binding, 'Wrong brief', 'bad-schema');
  wrong.result.content.routes = ['brief_for_ux', 'bounded_change'];
  const invalid = store.check(wrong.result, wrong.coverage, runtime);
  assert.equal(invalid.code, 'invalid_result');
  assert.equal(invalid.status, 'recovering');
  apply('retry-schema', 'framing', 'retry', { binding });
  const failed = resultFor(fixture, binding, 'Wrong brief', 'test-failed');
  const outcome = store.check(failed.result, failed.coverage, runtime);
  assert.equal(outcome.code, 'objective_check_failed');
  assert.equal(outcome.check.exitCode, 1);
  assert.ok(readFileSync(join(fixture.root, outcome.check.output.path), 'utf8').includes('not ok'));
  apply('retry-test', 'framing', 'retry', { binding });
  const fixed = resultFor(fixture, binding, 'Pickup reminder', 'test-fixed');
  assert.equal(store.check(fixed.result, fixed.coverage, runtime).status, 'waiting_acceptance');
  assert.equal(store.read().tasks.framing.attempts, 2);
});

test('P04/H03/H04 CLI preserves an owner exchange and holds unsupported native method work', t => {
  const fixture = setup(t);
  const { root, config, store, install, prepare, grant, start, apply, owner, input } = fixture;
  const control = join(root, '.das-pilot/checkpoint.json');
  const cliCall = (command, data) => {
    const run = spawnSync(process.execPath, [cli, 'pilot', command], {
      cwd: root, input: JSON.stringify({ config, ...data }), encoding: 'utf8', timeout: 5000,
    });
    assert.equal(run.status, 0, run.stderr);
    return JSON.parse(run.stdout);
  };
  install();
  grant('framing', prepare().prepared);
  const binding = start('framing');
  const material = store.methods('framing', binding, { materialDomainChange: true });
  assert.equal(material.methods.find(item => item.id === 'domain-modeling').companions.length, 2);
  assert.equal(store.methods('framing', binding, { nativeRequired: true }).code, 'denied_capability');
  cliCall('record', { submission: { kind: 'decision', operation: 'question', task: 'framing', binding,
    expectedRevision: store.read().revision, content: { scope: 'reminders', question: 'Whom should we serve?',
      alternatives: ['Occasional readers', 'Frequent readers'], recommendation: 'Occasional readers',
      reasons: 'They miss more deadlines.', proposedOutcome: 'Occasional readers', sources: [input],
      methodFacts: { materialDecision: true } } } });
  const before = readFileSync(control);
  const status = cliCall('status', { thread: binding.thread, intent: { kind: 'new_task', entry: 'defect' } });
  assert.equal(status.status, 'waiting_input');
  assert.equal(status.stage, 'maintenance');
  assert.equal(status.gate.question, 'Whom should we serve?');
  assert.equal(cliCall('next', { task: 'framing' }).status, 'waiting_input');
  assert.deepEqual(readFileSync(control), before);
  apply('answer', 'framing', 'answer', { request: 'question', response: 'Occasional readers. Keep it simple.',
    choice: 'Occasional readers' }, owner);
  assert.equal(store.inspect(binding.thread, { kind: 'continue' }).action, 'continue');
  assert.match(store.renderRecord('framing'), /Occasional readers\. Keep it simple\./);
});

test('R01/R03/R04/H02 revision changes the acceptance target and declining terminates the proposal', t => {
  const fixture = setup(t);
  const { store, prepare, grant, start, apply, owner, runtime } = fixture;
  const assignment = { stage: 'product-framing', objective: 'Narrow an existing brief', scope: 'reminders',
    track: 'existing', depth: 'routine', input: fixture.input, lane: 'main' };
  assert.equal(store.prepare({ task: 'framing', thread: null, intent: { kind: 'new_task', entry: 'feature' }, assignment }).stage,
    'feature-intake');
  assert.throws(() => store.prepare({ task: 'framing', thread: null, intent: { kind: 'assigned', stage: 'unknown' },
    assignment: { ...assignment, stage: 'unknown' } }), /outside the pilot/);
  const ready = store.prepare({ task: 'framing', thread: null, intent: { kind: 'assigned', stage: 'product-framing' }, assignment });
  grant('framing', ready.prepared);
  const binding = start('framing');
  const previous = resultFor(fixture, binding);
  previous.result.content.routes = ['bounded_change'];
  previous.result.content.methods = {};
  store.check(previous.result, [], runtime);
  apply('revise', 'framing', 'revise', { target: digest(previous.result.content.outputs), feedback: 'Limit to pickup reminders.' }, owner);
  assert.equal(store.next('framing').feedback, 'product-framing');
  const revised = resultFor(fixture, binding, 'Pickup reminder with one notification', 'revised-brief');
  revised.result.content.routes = ['bounded_change'];
  revised.result.content.methods = {};
  store.check(revised.result, [], runtime);
  assert.throws(() => apply('old-acceptance', 'framing', 'accept',
    { outputs: previous.result.content.outputs, route: 'bounded_change' }, owner), /exact current/);
  apply('exact-acceptance', 'framing', 'accept', { outputs: revised.result.content.outputs, route: 'bounded_change' }, owner);
  assert.equal(store.next('framing').destination, 'feature-intake');
  assert.equal(store.next('framing').launch, 'separate_grant');

  fixture.install();
  grant('second', prepare('second', { lane: 'separate' }).prepared);
  start('second');
  apply('decline-second', 'second', 'decline', { reason: 'Stop this assignment.' }, owner);
  assert.equal(store.next('second').status, 'declined');
  assert.throws(() => apply('extra-retry', 'second', 'retry', { binding }), /Illegal/);
});

test('P06/F03/F04/H05 a missing artifact, withheld coverage and repeated checks have distinct outcomes', t => {
  const fixture = setup(t);
  const { root, store, install, prepare, grant, start, apply, runtime } = fixture;
  install();
  grant('framing', prepare().prepared);
  const binding = start('framing');
  const missing = resultFor(fixture, binding, 'Wrong brief', 'missing-output');
  const revision = store.read().revision;
  assert.equal(store.check(missing.result, [], runtime).code, 'missing_method_evidence');
  assert.equal(store.read().revision, revision);
  rmSync(join(root, 'brief.txt'));
  const invalid = store.check(missing.result, missing.coverage, runtime);
  assert.equal(invalid.code, 'invalid_evidence');
  assert.match(invalid.evidence, /stale product-brief/);
  apply('retry-missing', 'framing', 'retry', { binding });
  const failing = resultFor(fixture, binding, 'Same wrong brief', 'failing-check');
  assert.equal(store.check(failing.result, failing.coverage, runtime).status, 'recovering');
  apply('retry-failing', 'framing', 'retry', { binding });
  const repeated = resultFor(fixture, binding, 'Same wrong brief', 'repeated-check');
  const blocked = store.check(repeated.result, repeated.coverage, runtime);
  assert.equal(blocked.status, 'blocked');
  assert.equal(blocked.remaining, 0);
  assert.throws(() => apply('retry-blocked', 'framing', 'retry', { binding }), /Illegal/);
});

test('R06/R07/F06/H06/H07 lanes have separate authority and preserve the other scope on failure', t => {
  const fixture = setup(t);
  const { store, install, prepare, grant, start, apply, runtime, owner } = fixture;
  install();
  const a = prepare();
  const b = prepare('other', { scope: 'renewal' });
  assert.throws(() => prepare('conflicting'), /Conflicting active lane/);
  assert.throws(() => apply('pretend-grant', 'framing', 'grant', { prepared: a.prepared, approved: true }), /fixture-owner/);
  assert.equal(store.read().tasks.other.binding, null);
  grant('framing', a.prepared);
  grant('other', b.prepared);
  const binding = start('framing');
  const other = start('other');
  const good = resultFor(fixture, binding);
  assert.equal(store.check(good.result, good.coverage, runtime).status, 'waiting_acceptance');
  // A blocked lane has a separate turn and exact result. Its failed test cannot accept or replace the other task.
  const bad = resultFor(fixture, other, 'Wrong renewal brief', 'other-check');
  bad.result.task = 'other';
  bad.result.content.outputs = [fixture.file('product-brief', 'other.txt', 'Wrong renewal brief')];
  bad.result.content.evidence = [fixture.file('evidence', 'renewal.txt', 'Simulated renewal research')];
  fixture.file('product-brief', 'brief.txt', 'Pickup reminder for occasional readers');
  assert.equal(store.check(bad.result, bad.coverage, runtime).status, 'recovering');
  apply('accept-a', 'framing', 'accept', { outputs: good.result.content.outputs, route: 'brief_for_ux' }, owner);
  assert.equal(store.next('framing').status, 'ready');
  assert.equal(store.read().tasks.other.status, 'recovering');
  fixture.file('evidence', 'framing-evidence.txt', 'Changed accepted research');
  const stale = store.next('framing');
  assert.equal(stale.producer, 'framing');
  assert.equal(stale.code, 'stale_input');
  assert.equal(Object.keys(store.read().tasks).length, 2);
});

test('F05/F07/H08 interrupted checks remain held through reopen and replay', t => {
  const fixture = setup(t, 'fixture', 'process.exit(2);\n');
  const { root, runner, config, store, install, prepare, grant, start, apply, owner, runtime } = fixture;
  install();
  grant('framing', prepare().prepared);
  const resumed = openCheckpoint(root, config, { runner });
  assert.equal(resumed.read().tasks.framing.grant.status, 'reserved');
  const binding = start('framing');
  const { result, coverage } = resultFor(fixture, binding);
  const failed = resumed.check(result, coverage, runtime);
  assert.equal(failed.status, 'blocked');
  assert.equal(failed.code, 'runner_interrupted');
  assert.deepEqual(resumed.check(result, coverage, runtime), { ...failed, replay: true });
  assert.throws(() => apply('bad-retry', 'framing', 'retry', { binding }), /Illegal/);
  apply('cancel-check', 'framing', 'cancel', { reason: 'Owner ends the interrupted assignment.' }, owner);
  assert.equal(resumed.next('framing').status, 'cancelled');
  mkdirSync(join(root, '.das-pilot/writer.lock'));
  assert.equal(resumed.next('framing').code, 'reconcile_writer');
  assert.throws(() => prepare('new'), /busy or interrupted/);
});

test('H08 candidate checkpoints hold simulated owner and runtime authority', t => {
  const { store, install, prepare, grant, runtime } = setup(t, 'candidate');
  install();
  const proposal = prepare();
  assert.throws(() => grant('framing', proposal.prepared), /Native owner and runtime surfaces are held/);
  assert.throws(() => store.check({ kind: 'result', operation: 'fixture-copy', task: 'framing', expectedRevision: 1,
    binding: { thread: 'copied', turn: 'copied' }, content: {} }, [], runtime), /offline fixture-runtime/);
  assert.equal(store.read().tasks.framing.status, 'waiting_launch');
});

test('P04 material methods declared in preparation remain bound at grant and start', t => {
  const { store, install, prepare, grant, start } = setup(t);
  install();
  const plan = prepare('framing', { facts: { materialDomainChange: true } });
  assert.deepEqual(plan.context.methods.map(method => method.id), ['grilling', 'domain-modeling']);
  grant('framing', plan.prepared);
  const binding = start('framing');
  assert.equal(store.methods('framing', binding, { materialDomainChange: true }).status, 'ready');
});

const checkProcess = `
  import fs from 'node:fs';
  import cp from 'node:child_process';
  import { basename } from 'node:path';
  import { syncBuiltinESMExports } from 'node:module';
  const [module, root, runner, config, submission, methods, channel, fault] = process.argv.slice(1);
  if (fault === 'transient-spawn') {
    let first = true;
    const spawn = cp.spawnSync;
    cp.spawnSync = (...args) => {
      if (!first) return spawn(...args);
      first = false;
      return { error: Object.assign(new Error('Injected process creation failure'), { code: 'EAGAIN' }) };
    };
  } else {
    const rename = fs.renameSync;
    fs.renameSync = (...args) => {
      const checkpoint = basename(args[1]) === 'checkpoint.json';
      if (!checkpoint || fault === 'after-rename') rename(...args);
      if (checkpoint) {
        process.kill(process.pid, 'SIGKILL');
        Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 2000);
      }
    };
  }
  syncBuiltinESMExports();
  const { openCheckpoint } = await import(module);
  const store = openCheckpoint(root, JSON.parse(config), { runner });
  console.log(JSON.stringify(store.check(JSON.parse(submission), JSON.parse(methods), JSON.parse(channel))));
`;

function childCheck(fixture, result, coverage, fault) {
  const file = new URL('../pilot/lib/checkpoint.mjs', import.meta.url).href;
  return spawnSync(process.execPath, ['--input-type=module', '--eval', checkProcess, file, fixture.root,
    fixture.runner, JSON.stringify(fixture.config), JSON.stringify(result), JSON.stringify(coverage),
    JSON.stringify(fixture.runtime), fault], { encoding: 'utf8', timeout: 6000 });
}

test('F05 one injected pre-spawn resource error retries the same bounded real Node check', t => {
  const fixture = setup(t);
  const { store, install, prepare, grant, start } = fixture;
  install();
  grant('framing', prepare().prepared);
  const { result, coverage } = resultFor(fixture, start('framing'));
  const run = childCheck(fixture, result, coverage, 'transient-spawn');
  assert.equal(run.status, 0, run.stderr);
  assert.equal(JSON.parse(run.stdout).check.exitCode, 0);
  assert.equal(store.read().revision, result.expectedRevision + 2);
  assert.equal(store.read().tasks.framing.attempts, 0);
});

for (const fault of ['before-rename', 'after-rename']) {
  test(`H08 SIGKILL ${fault} publishes both check and result or holds both`, t => {
    const fixture = setup(t);
    const { root, config, runner, install, prepare, grant, start, runtime } = fixture;
    install();
    grant('framing', prepare().prepared);
    const { result, coverage } = resultFor(fixture, start('framing'));
    const child = childCheck(fixture, result, coverage, fault);
    assert.equal(child.signal, 'SIGKILL', child.stderr);
    const store = openCheckpoint(root, config, { runner });
    const state = store.read();
    const committed = fault === 'after-rename';
    assert.equal(state.revision, result.expectedRevision + (committed ? 2 : 0));
    assert.equal(state.tasks.framing.status, committed ? 'waiting_acceptance' : 'running');
    assert.equal(Object.values(state.receipts).filter(item => item.record?.kind === 'observation').length, committed ? 1 : 0);
    assert.equal(Object.values(state.receipts).filter(item => item.record?.kind === 'result').length, committed ? 1 : 0);
    assert.equal(store.next('framing').code, 'reconcile_writer');
    assert.throws(() => store.check(result, coverage, runtime), /writer is busy or interrupted/);
  });
}

test('P08 the scoped runner reads declared files and is denied other reads, writes and child launches', t => {
  const fixture = setup(t, 'fixture', `import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
test('runner permissions', () => {
  const [requested] = JSON.parse(process.env.DAS_PILOT_OUTPUTS);
  assert.match(readFileSync(requested, 'utf8'), /Pickup reminder/);
  assert.throws(() => readFileSync(join(dirname(requested), 'owner-private.txt')), { code: 'ERR_ACCESS_DENIED' });
  assert.throws(() => writeFileSync(requested, 'modified'), { code: 'ERR_ACCESS_DENIED' });
  assert.throws(() => spawnSync(process.execPath, ['-e', 'throw new Error()']), { code: 'ERR_ACCESS_DENIED' });
});`);
  const { root, runtime, store, install, prepare, grant, start } = fixture;
  install();
  writeFileSync(join(root, 'owner-private.txt'), 'Fixture-owned content');
  grant('framing', prepare().prepared);
  const { result, coverage } = resultFor(fixture, start('framing'));
  assert.equal(store.check(result, coverage, runtime).check.exitCode, 0);
  assert.equal(readFileSync(join(root, 'owner-private.txt'), 'utf8'), 'Fixture-owned content');
});

test('R04 non-ready evidence blocker is recorded without a Node run', t => {
  const fixture = setup(t);
  const { root, runner, runtime, store, install, prepare, grant, start } = fixture;
  install();
  grant('framing', prepare().prepared);
  const { result } = resultFor(fixture, start('framing'));
  rmSync(runner);
  Object.assign(result.content, { outcome: 'route', routes: ['evidence_missing'], outputs: [], methods: {},
    reason: 'Library pickup records unavailable.' });
  assert.deepEqual(store.check(result, [], runtime).check, { tool: 'node-test', status: 'inapplicable' });
  assert.equal(store.next('framing').status, 'blocked');
  assert.match(store.renderRecord('framing'), /Library pickup records unavailable/);
});

test('P08 a changed pinned runner holds start without consuming its reserved launch', t => {
  const fixture = setup(t);
  const { runner, store, install, prepare, grant, start } = fixture;
  install();
  grant('framing', prepare().prepared);
  writeFileSync(runner, 'throw new Error("changed runner");');
  assert.throws(() => start('framing'), /runner unavailable or changed/);
  assert.equal(store.read().tasks.framing.grant.status, 'reserved');
});
