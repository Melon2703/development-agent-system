import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { digest } from '../pilot/lib/validation.mjs';
import { initializeCheckpoint, openCheckpoint } from '../pilot/lib/checkpoint.mjs';

const config = { enabled: true, recording: true, project: 'project-a', mode: 'fixture',
  fixture: 'case-a', owner: 'owner-a', candidate: 'a'.repeat(64) };
const agent = { via: 'agent' };
const owner = { via: 'fixture-owner', fixture: config.fixture, actor: config.owner, source: 'offline-driver' };
const runtime = { ...owner, via: 'fixture-runtime', actor: 'runtime-a' };

function file(root, kind, path, content) {
  writeFileSync(join(root, path), content);
  return { kind, path, revision: 'r1', sha256: createHash('sha256').update(content).digest('hex') };
}

function setup(t, configuration = config) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'das-records-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const store = initializeCheckpoint(root, configuration);
  const input = file(root, 'framing-input', 'idea.md', 'Fixture idea\n');
  const apply = (id, task, type, data, channel = agent) => store.apply({
    id, task, type, data, project: configuration.project, mode: configuration.mode,
    ...(configuration.fixture ? { fixture: configuration.fixture } : {}),
    expectedRevision: store.read().revision,
  }, channel);
  function start(task, stage = 'product-framing', extra = {}) {
    const binding = { thread: `thread-${task}`, turn: `turn-${task}` };
    apply(`prepare-${task}`, task, 'prepare', { stage, objective: 'Frame the idea', input,
      depth: 'major', scope: 'checkout', track: 'greenfield', lane: task, ...extra });
    apply(`grant-${task}`, task, 'grant', { prepared: store.read().tasks[task].prepared }, owner);
    apply(`start-${task}`, task, 'start', { grant: `grant-${task}`, binding }, runtime);
    return binding;
  }
  return { root, store, input, apply, start };
}

function decision(task, binding, input, expectedRevision, operation = 'proposal') {
  return { operation, task, expectedRevision, kind: 'decision', binding,
    content: { scope: 'checkout', question: 'Which travelers?', alternatives: ['New', 'Frequent'],
      recommendation: 'New', reasons: 'The pilot covers onboarding.', proposedOutcome: 'New', sources: [input] } };
}

test('W01/W02 pending proposal preserves exact separate owner response and optional rationale', t => {
  const { root, store, input, apply, start } = setup(t);
  const binding = start('framing');
  const proposal = decision('framing', binding, input, 3);
  const { receipt } = store.record(proposal);
  assert.match(receipt.record, /^D-/);
  assert.equal(receipt.source, '.das-pilot/checkpoint.json#/state/receipts/proposal/record');
  assert.match(receipt.at, /^\d{4}-\d\d-\d\dT/);
  assert.equal(store.read().tasks.framing.status, 'waiting_input');
  assert.equal(store.inspect(binding.thread, { kind: 'answer_question' }).gate.question, 'Which travelers?');
  assert.match(store.renderRecord('framing'), /Pending owner response/);
  assert.throws(() => apply('fake', 'framing', 'answer', { request: 'proposal', response: 'New' }), /fixture-owner/);
  assert.throws(() => apply('wrong', 'framing', 'answer', { request: 'wrong', response: 'New' }, owner), /Wrong pending/);
  apply('owner-answer', 'framing', 'answer', {
    request: 'proposal', response: 'Frequent', choice: 'Frequent', rationale: 'The current study covers frequent travelers.',
  }, owner);
  const reopened = openCheckpoint(root, config);
  const view = reopened.renderRecord('framing');
  assert.match(view, /Owner response.*Frequent/);
  assert.match(view, /Owner rationale.*The current study/);
  assert.match(view, /fixture-owner.*owner-answer/);
  store.record(decision('framing', binding, input, 5, 'second'));
  apply('no-rationale', 'framing', 'answer', { request: 'second', response: 'Defer the decision', disposition: 'deferred' }, owner);
  assert.match(reopened.renderRecord('framing'), /Owner rationale.*not supplied/);
  assert.match(reopened.renderRecord('framing'), /Owner response.*Defer the decision/);
  assert.equal(store.read().tasks.framing.grant.status, 'consumed');
  assert.match(readFileSync(join(root, '.das-pilot', 'checkpoint.json'), 'utf8'), /owner-answer/);
});

function localCheck(root, matched) {
  const path = matched ? 'pass-check.mjs' : 'fail-check.mjs';
  writeFileSync(join(root, path),
    `import test from 'node:test';
import { fileURLToPath } from 'node:url'; import assert from 'node:assert/strict';
    test('scoped runner PRIVATE_TEST_SENTINEL', () => assert.equal(1, ${matched ? 1 : 2}));
`);
  const run = spawnSync(process.execPath, ['--test', path], { cwd: root, encoding: 'utf8', timeout: 5000,
    env: Object.fromEntries(Object.entries(process.env).filter(([key]) => key !== 'NODE_TEST_CONTEXT')) });
  assert.equal(run.status, matched ? 0 : 1);
  return { tool: 'node-test', exitCode: run.status,
    output: file(root, 'evidence', matched ? 'checks.txt' : 'failed-checks.txt', run.stdout) };
}

function ready(root, binding) {
  const brief = file(root, 'product-brief', 'brief.md', 'Canonical product brief\n');
  const check = localCheck(root, true);
  const skill = file(root, 'evidence', 'method.txt', 'scoped method output\n');
  return { binding, check, content: {
    outcome: 'ready', routes: ['brief_for_ux'], outputs: [brief], evidence: [check.output],
    facts: { materialDecision: false, materialDomainChange: false }, methods: { grilling: skill },
    decisionRefs: [], handoff: 'Review the onboarding scope.', blockers: [],
  } };
}

test('W03/E01–E04 a ready result requires exact fixture observations and a deterministic, scoped view', t => {
  const { root, store, apply, start } = setup(t);
  const readyResult = ready(root, start('framing'));
  const { content, binding } = readyResult;
  const send = (observation, payload = content) => store.record({
    operation: 'record-ready', task: 'framing', expectedRevision: store.read().revision,
    kind: 'result', binding, content: { ...payload, ...(observation ? { observation } : {}) },
  });
  assert.throws(() => send(), /observed evidence/);
  const batch = { binding, target: digest(content), environment: 'offline-test',
    methods: [{ method: 'grilling', activation: 'invoked', read: 'complete', companions: 'complete',
      output: content.methods.grilling }],
    checks: [readyResult.check] };
  assert.throws(() => apply('agent-observation', 'framing', 'fixture_observe', batch), /fixture-runtime/);
  assert.throws(() => apply('wrong-turn', 'framing', 'fixture_observe',
    { ...batch, binding: { ...binding, turn: 'other' } }, runtime), /binding/);
  apply('wrong-target', 'framing', 'fixture_observe', { ...batch, target: '9'.repeat(64) }, runtime);
  assert.throws(() => send('wrong-target'), /scope/);
  apply('partial', 'framing', 'fixture_observe',
    { ...batch, methods: [{ ...batch.methods[0], read: 'partial', companions: 'partial' }] }, runtime);
  assert.throws(() => send('partial'), /method coverage/);
  const failing = localCheck(root, false);
  const failedContent = { ...content, evidence: [failing.output] };
  apply('bad-run', 'framing', 'fixture_observe', { ...batch, target: digest(failedContent), checks: [failing] }, runtime);
  assert.throws(() => send('bad-run', failedContent), /observed checks/);
  const absent = { ...batch, checks: [{ ...batch.checks[0], output: { ...content.evidence[0], path: 'absent.txt' } }] };
  assert.throws(() => apply('missing-output', 'framing', 'fixture_observe', absent, runtime), /Missing or stale/);
  assert.throws(() => apply('native-claim', 'framing', 'fixture_observe', { ...batch, provenance: 'native' }, runtime),
    /unexpected provenance/);
  apply('actual-fixture', 'framing', 'fixture_observe', batch, runtime);
  const checkPath = join(root, content.evidence[0].path);
  const originalCheck = readFileSync(checkPath);
  writeFileSync(checkPath, 'edited since check observation');
  assert.throws(() => send('actual-fixture'), /Missing or stale evidence/);
  writeFileSync(checkPath, originalCheck);
  const recorded = send('actual-fixture');
  assert.match(recorded.receipt.record, /^R-/);
  assert.equal(store.read().tasks.framing.status, 'waiting_acceptance');
  const view = store.renderRecord('framing');
  assert.equal(view, openCheckpoint(root, config).renderRecord('framing'));
  assert.match(view, /brief_for_ux/);
  assert.match(view, /fixture-runtime/);
  assert.match(view, /Native observations and token counters unavailable/);
  assert.doesNotMatch(view, /PRIVATE_TEST_SENTINEL/);
  const scoped = join(root, 'fixture-view.md');
  const exported = join(root, 'scoped-export');
  writeFileSync(scoped, view);
  const legacyEvidence = fileURLToPath(new URL('../maintenance/scripts/execution-evidence.mjs', import.meta.url));
  const evidenceCli = (...args) => {
    const result = spawnSync(process.execPath, [legacyEvidence, ...args],
      { cwd: root, encoding: 'utf8', timeout: 5000 });
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  evidenceCli('export', exported, '--since', '2026-11-27', '--until', '2026-11-28',
    '--missing', 'native-unavailable', '--attach', `derived/stage-03-fixture.md=${scoped}`);
  const audit = evidenceCli('audit', exported);
  assert.equal(audit.metrics, null);
  assert.equal(audit.manifest.content.sessions[0].state, 'missing');
  assert.equal(readFileSync(join(exported, 'derived-stage-03-fixture.md'), 'utf8'), view);
  assert.match(view, new RegExp(content.outputs[0].sha256));
  assert.equal(readFileSync(join(root, 'brief.md'), 'utf8'), 'Canonical product brief\n');
  apply('accept', 'framing', 'accept', { outputs: content.outputs, route: 'brief_for_ux' }, owner);
  assert.match(store.renderRecord('framing'), /Fixture artifact acceptance.*accept/);
  assert.equal(store.read().tasks.framing.next.execution, 'proposal-only');
  assert.throws(() => apply('reapprove', 'framing', 'accept', { outputs: content.outputs, route: 'brief_for_ux' }, owner),
    /Illegal/);
  const ux = start('ux', 'ux-definition', { predecessor: 'framing', input: content.outputs[0] });
  const uxCheck = file(root, 'evidence', 'ux-checks.txt', 'scoped UX result');
  const uxContent = { outcome: 'route', routes: ['decision_unavailable'], outputs: [], evidence: [uxCheck],
    facts: { materialDecision: true, materialDomainChange: false }, methods: {}, decisionRefs: [],
    handoff: 'Wait for an owner choice.', reason: 'Choice unavailable.', blockers: ['Choice unavailable.'] };
  writeFileSync(join(root, content.evidence[0].path), 'evidence edited');
  assert.match(store.renderRecord('framing'), /Fixture artifact acceptance.*stale/);
  assert.equal(store.inspect(ux.thread, { kind: 'continue' }).action, 'hold');
  const uxResult = { operation: 'ux-result', task: 'ux', kind: 'result', binding: ux,
    expectedRevision: store.read().revision, content: uxContent };
  assert.throws(() => store.record(uxResult), /Missing or stale/);
  writeFileSync(join(root, content.outputs[0].path), 'brief edited');
  assert.equal(store.inspect(binding.thread, { kind: 'continue' }).action, 'hold');
  assert.throws(() => store.record(uxResult), /Missing or stale/);
  writeFileSync(join(root, content.outputs[0].path), 'Canonical product brief\n');
  writeFileSync(checkPath, originalCheck);
  const recordedUx = store.record(uxResult);
  assert.deepEqual(store.record(uxResult), { ...recordedUx, replay: true });
  assert.equal(store.read().tasks.ux.status, 'blocked');
  assert.match(store.renderRecord('ux'), /decision_unavailable/);
});

test('W04/W07/A01 rejected and replayed submissions preserve authoritative bytes', t => {
  const { root, store, input, apply, start } = setup(t);
  const binding = start('framing');
  const proposal = decision('framing', binding, input, 3);
  const checkpoint = join(root, '.das-pilot', 'checkpoint.json');
  const before = readFileSync(checkpoint);
  const tryContent = (patch, failure) => assert.throws(() => store.record({
    ...proposal, content: { ...proposal.content, ...patch },
  }), failure);
  tryContent({ accepted: true }, /unexpected accepted/);
  tryContent({ responseRef: 'fake-transcript' }, /unexpected responseRef/);
  tryContent({ scope: 'unrelated' }, /scope mismatch/);
  tryContent({ sources: [{ ...input, kind: 'tool-output' }] }, /artifact type/);
  tryContent({ sources: [{ ...input, path: '../idea.md' }] }, /Unsafe/);
  tryContent({ sources: [input, input] }, /Duplicate/);
  tryContent({ question: 'x'.repeat(4097) }, /Invalid decision question/);
  tryContent({ alternatives: Array.from({ length: 8 }, (_, index) => String(index).repeat(4000)) }, /24 KiB/);
  const outside = mkdtempSync(join(realpathSync(tmpdir()), 'das-records-outside-'));
  t.after(() => rmSync(outside, { recursive: true, force: true }));
  const external = file(outside, 'evidence', 'external.md', 'PRIVATE_OUTSIDE');
  symlinkSync(join(outside, external.path), join(root, 'linked.md'));
  tryContent({ sources: [{ ...external, path: 'linked.md' }] }, /Unsafe/);
  assert.throws(() => store.record({ ...proposal, operation: '__proto__' }), /Invalid event/);
  assert.throws(() => store.record({ ...proposal, expectedRevision: 2 }), /Stale/);
  assert.throws(() => apply('legacy', 'framing', 'result', { binding }), /recording API/);
  assert.deepEqual(readFileSync(checkpoint), before);
  const recorded = store.record(proposal);
  const after = readFileSync(checkpoint);
  const reversed = Object.fromEntries(Object.entries(proposal.content).reverse());
  assert.deepEqual(store.record({ ...proposal, content: reversed }), { ...recorded, replay: true });
  assert.throws(() => store.record({ ...proposal, content: { ...proposal.content, question: 'Changed?' } }),
    /Conflicting replay/);
  assert.deepEqual(readFileSync(checkpoint), after);
});

test('W08 keeps legacy work records and product decisions intact; tracker and Figma are locators', t => {
  const { root, store, input, start } = setup(t);
  const binding = start('framing');
  const legacy = '# Existing hand-written work record\n\nUnstructured user notes.\n';
  const decisionSource = file(root, 'evidence', 'work-record.md', legacy);
  const proposal = decision('framing', binding, input, 3);
  proposal.content.sources.push(decisionSource);
  proposal.content.locators = [{ tool: 'tracker', id: 'PROD-42' },
    { tool: 'figma', id: 'design-file', node: '1:2', revision: 'design-v1' }];
  store.record(proposal);
  assert.match(store.renderRecord('framing'), /tracker locator.*readback unavailable/);
  assert.match(store.renderRecord('framing'), /figma locator.*readback unavailable/);
  assert.equal(readFileSync(join(root, decisionSource.path), 'utf8'), legacy);
});

test('W09/A01 refuses fixture acceptance, observations and checkpoint import in candidate mode', t => {
  const { root } = setup(t);
  const { fixture, ...withoutFixture } = config;
  const candidate = { ...withoutFixture, mode: 'candidate' };
  assert.throws(() => openCheckpoint(root, candidate), /namespace mismatch/);
  const control = setup(t, candidate);
  control.apply('prepare', 'framing', 'prepare', { stage: 'product-framing', objective: 'Frame the idea',
    input: control.input, depth: 'major', scope: 'checkout', track: 'greenfield', lane: 'framing' });
  for (const [type, channel] of [['grant', owner], ['accept', owner], ['fixture_observe', runtime]]) {
    assert.throws(() => control.apply('forged-' + type, 'framing', type, {}, channel), /Native owner and runtime surfaces/);
  }
  assert.equal(control.store.read().revision, 1);
  assert.equal(control.store.read().tasks.framing.status, 'waiting_launch');
});

const childScript = `
  import fs from 'node:fs';
  import { basename } from 'node:path';
  import { syncBuiltinESMExports } from 'node:module';
  const [url, root, config, submission, fault] = process.argv.slice(1);
  const pause = () => {
    fs.writeSync(1, 'paused\\n');
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10000);
    throw new Error('Fault harness timed out');
  };
  const rename = fs.renameSync;
  const flush = fs.fsyncSync;
  let published = false;
  if (fault) {
    fs.renameSync = (...args) => {
      if (basename(args[1]) === 'checkpoint.json' && fault === 'before-rename') pause();
      rename(...args);
      if (basename(args[1]) !== 'checkpoint.json') return;
      published = true;
      if (fault === 'after-rename') pause();
    };
    fs.fsyncSync = fd => {
      flush(fd);
      if (published && fault === 'after-flush') pause();
    };
    syncBuiltinESMExports();
  }
  const { openCheckpoint } = await import(url);
  try {
    const result = openCheckpoint(root, JSON.parse(config)).record(JSON.parse(submission));
    console.log(JSON.stringify(result));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
`;

function recordChild(t, root, submission, fault = '') {
  const url = new URL('../pilot/lib/checkpoint.mjs', import.meta.url).href;
  const child = spawn(process.execPath, ['--input-type=module', '--eval', childScript, url, root,
    JSON.stringify(config), JSON.stringify(submission), fault], { stdio: ['ignore', 'pipe', 'pipe'] });
  const closed = once(child, 'close');
  let stderr = '';
  child.stderr.setEncoding('utf8').on('data', data => { stderr += data; });
  t.after(() => {
    if (child.exitCode === null && child.signalCode === null) child.kill('SIGKILL');
    return closed;
  });
  return { child, closed, stderr: () => stderr };
}

test('W05 concurrent recording on separate lanes retains both records after one verified retry', { timeout: 10000 }, async t => {
  const { root, store, input, start } = setup(t);
  const a = start('lane-a');
  const b = start('lane-b');
  const submissions = [decision('lane-a', a, input, 6, 'proposal-a'), decision('lane-b', b, input, 6, 'proposal-b')];
  const children = submissions.map(submission => recordChild(t, root, submission));
  const codes = await Promise.all(children.map(item => item.closed.then(([code]) => code)));
  assert.deepEqual(codes.toSorted(), [0, 1]);
  const failed = codes.indexOf(1);
  assert.match(children[failed].stderr(), /Stale|writer is busy/);
  assert.equal(store.read().revision, 7);
  assert.deepEqual(await recordChild(t, root, { ...submissions[failed], expectedRevision: 7 }).closed, [0, null]);
  for (const submission of submissions) {
    assert.match(store.renderRecord(submission.task), new RegExp(submission.operation));
  }
  assert.equal(store.read().revision, 8);
});

for (const fault of ['before-rename', 'after-rename', 'after-flush']) {
  test(`W06 SIGKILL ${fault} preserves exact records and holds mutations`, { timeout: 10000 }, async t => {
    const { root, store, input, start } = setup(t);
    const binding = start('framing');
    const proposal = decision('framing', binding, input, 3);
    const process = recordChild(t, root, proposal, fault);
    const marker = await Promise.race([
      once(process.child.stdout, 'data').then(([bytes]) => bytes.toString().trim()),
      process.closed.then(() => process.stderr()),
    ]);
    assert.equal(marker, 'paused');
    assert.equal(process.child.kill('SIGKILL'), true);
    assert.deepEqual(await process.closed, [null, 'SIGKILL']);
    const recovered = openCheckpoint(root, config);
    const committed = fault !== 'before-rename';
    assert.equal(recovered.read().revision, committed ? 4 : 3);
    assert.equal(recovered.renderRecord('framing').includes('Pending owner response'), committed);
    assert.throws(() => recovered.record(proposal), /writer is busy or interrupted/);
    assert.equal(store.inspect(binding.thread, { kind: 'continue' }).action, 'hold');
  });
}

test('W03/W09 decision links bind owner response and current source through result history', t => {
  const { root, store, input, apply, start } = setup(t);
  const binding = start('framing');
  const domain = file(root, 'evidence', 'research.md', 'Evidence behind the decision.\n');
  const proposal = decision('framing', binding, input, 3);
  proposal.content.sources.push(domain);
  const d = store.record(proposal).receipt.record;
  apply('answer', 'framing', 'answer', { request: 'proposal', choice: 'New', response: 'Choose New.' }, owner);
  const { content, check } = ready(root, binding);
  content.facts.materialDecision = true;
  content.decisionRefs = ['proposal'];
  apply('observed', 'framing', 'fixture_observe', {
    binding, target: digest(content), environment: 'offline-test', checks: [check],
    methods: [{ method: 'grilling', activation: 'invoked', read: 'complete', companions: 'complete',
      output: content.methods.grilling }],
  }, runtime);
  const submission = { operation: 'ready', kind: 'result', task: 'framing', binding, expectedRevision: 6,
    content: { ...content, observation: 'observed' } };
  writeFileSync(join(root, domain.path), 'new evidence');
  assert.throws(() => store.record(submission), /Missing or stale/);
  writeFileSync(join(root, domain.path), 'Evidence behind the decision.\n');
  const recorded = store.record(submission);
  apply('revision-feedback', 'framing', 'revise', { target: digest(content.outputs), feedback: 'Narrow the scope.' }, owner);
  assert.equal(store.read().tasks.framing.result, null);
  const reopened = openCheckpoint(root, config);
  const firstPage = reopened.renderRecord('framing', { limit: 1 });
  assert.match(firstPage, /Next page after checkpoint revision 4/);
  assert.doesNotMatch(firstPage, /Outcome ready/);
  const nextPage = reopened.renderRecord('framing', { after: 4 });
  assert.match(nextPage, new RegExp(recorded.receipt.record));
  assert.match(nextPage, new RegExp(d));
  assert.match(nextPage, /Outcome ready/);
  assert.match(nextPage, /first recorded/);
  const updatedBrief = file(root, 'product-brief', 'brief.md', 'Narrowed product brief');
  const updated = { ...content, outputs: [updatedBrief] };
  apply('rechecked', 'framing', 'fixture_observe', {
    binding, target: digest(updated), environment: 'offline-test', checks: [check],
    methods: [{ method: 'grilling', activation: 'reused', read: 'complete', companions: 'complete',
      output: updated.methods.grilling }],
  }, runtime);
  reopened.record({ ...submission, operation: 'revised-result', expectedRevision: 9,
    content: { ...updated, observation: 'rechecked' } });
  assert.match(reopened.renderRecord('framing'), new RegExp(`previous SHA-256 ${content.outputs[0].sha256}`));
  assert.deepEqual(reopened.record(submission), { ...recorded, replay: true });
});
