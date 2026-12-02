import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';
import { digest, hash } from '../pilot/lib/validation.mjs';

const protocol = 'codex-0.172.0';
const installed = process.env.DAS_TEST_INSTALLED_CLI;
const sourceCli = fileURLToPath(new URL('../bin/cli.mjs', import.meta.url));
const cli = installed ?? sourceCli;
const runtime = new URL('../pilot/lib/', pathToFileURL(realpathSync(cli)));
const { openNativeCheckpoint } = await import(new URL('checkpoint.mjs', runtime));
const { readPilotJson } = await import(new URL('codex-hook.mjs', runtime));
const facts = { materialDecision: false, materialDomainChange: false };
const contentOf = output => JSON.parse(output.hookSpecificOutput.additionalContext.slice('DAS pilot '.length));

function fixture(t, runnerBody, { candidate = 'a'.repeat(64) } = {}) {
  const workspace = mkdtempSync(join(realpathSync(tmpdir()), 'das-native-'));
  t.after(() => rmSync(workspace, { recursive: true, force: true }));
  const root = join(workspace, 'project');
  const runner = join(workspace, 'check.mjs');
  mkdirSync(root);
  const body = runnerBody ?? `import { readFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
test('fixture outcome', () => {
  const [path] = JSON.parse(process.env.DAS_PILOT_OUTPUTS);
  assert.match(readFileSync(path, 'utf8'), /Pickup reminder/);
});
`;
  writeFileSync(runner, body);
  const config = { native: protocol, enabled: true, recording: true, project: 'library', owner: 'owner',
    mode: 'candidate', candidate, execution: { runner: hash(body), path: runner } };
  const command = (name, input, flags = [], nodeOptions) => {
    const args = ['pilot', name, ...flags];
    const result = spawnSync(installed ?? process.execPath, installed ? args : [cli, ...args], {
      cwd: root, input: JSON.stringify(input), encoding: 'utf8', timeout: 5000,
      env: { ...process.env, PATH: [dirname(process.execPath), process.env.PATH].join(delimiter),
        ...(nodeOptions && { NODE_OPTIONS: nodeOptions }) },
    });
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  assert.deepEqual(command('init-native', { config }), { status: 'initialized', revision: 0 });
  const store = openNativeCheckpoint(root);
  const file = (kind, path, content, revision = 'r1') => {
    writeFileSync(join(root, path), content);
    return { kind, path, revision, sha256: hash(content) };
  };
  const idea = file('framing-input', 'idea.txt', 'Library paper slips are often misplaced.');
  const source = file('evidence', 'source.txt', 'Scoped local evidence from the test fixture.');
  const event = (kind, thread, data = {}) => ({
    hook_event_name: kind, session_id: thread, cwd: root, transcript_path: null,
    ...(kind === 'SessionEnd' ? {} : { model: 'fixture', permission_mode: 'default' }), ...data,
  });
  const submitHook = (input, version = protocol) => command('hook', input, [version]);
  const prompt = (thread, turn, prompt) => submitHook(event('UserPromptSubmit', thread, { turn_id: turn, prompt }));
  const stop = (thread, turn, reentry = false) => submitHook(event('Stop', thread, {
    turn_id: turn, stop_hook_active: reentry, last_assistant_message: 'Fixture response',
  }));
  const prepare = (task, thread = null, overrides = {}) => {
    const assignment = { stage: 'product-framing', track: 'existing', depth: 'standard',
      objective: 'Investigate the reminder problem.', lane: 'main', scope: 'library', input: idea, facts, ...overrides };
    return command('prepare', { request: { task, thread, intent: { kind: 'assigned', stage: assignment.stage }, assignment } });
  };
  const ready = (task, output, operation, route = 'brief_for_ux') => ({
    task, operation, kind: 'result', binding: store.read().tasks[task].binding, expectedRevision: store.read().revision,
    content: { outcome: 'ready', routes: [route], outputs: [output], evidence: [source],
      methods: {}, facts: output.kind === 'ux-spec' ? { ...facts, selection: 'unresolved' } : facts,
      decisionRefs: [], blockers: [], handoff: 'Define the pickup reminder and failure states.' },
  });
  const action = task => store.nativeStatus({ task }).ownerAction;
  async function launch(task, thread) {
    const output = await prompt(thread, 'start', action(task));
    assert.equal(contentOf(output).task, task);
  }
  return { root, runner, store, event, submitHook, prompt, stop, prepare, command, file, ready, action, launch, idea };
}

test('an unbound request exposes the installed prepare invocation without requiring a stage selector', t => {
  const { root, store, prompt, file } = fixture(t);
  const packet = contentOf(prompt('thread', 'intake', 'Please review the sample inventory report for stale documentation.'));
  assert.equal(packet.status, 'unbound');
  assert.equal(packet.selection, undefined);
  assert.equal(packet.prepare.thread, 'thread');
  const [node, executable, ...args] = packet.prepare.argv;
  assert.equal(realpathSync(node), realpathSync(process.execPath));
  assert.equal(realpathSync(executable), realpathSync(cli));
  assert.deepEqual(args, ['pilot', 'prepare']);
  assert.match(readFileSync(packet.prepare.guide, 'utf8'), /### Prepare an assignment in Codex/);
  assert.deepEqual(prompt('thread', 'repeat', 'Please review the sample inventory report for stale documentation.'), {});

  const input = file('maintenance-input', 'README.md', 'Review the sample documentation for stale references.');
  const request = {
    thread: packet.prepare.thread,
    task: 'inventory-docs',
    intent: { kind: 'new_task', entry: 'drift' },
    assignment: {
      stage: 'maintenance', objective: 'Review the sample documentation for stale references.',
      scope: 'inventory-docs', track: 'existing', depth: 'standard', lane: 'main',
      mode: 'maintenance', input, prerequisites: [{ artifact: input, readiness: 'ready' }],
      facts: { unresolvedFailure: false, devtools: false },
    },
  };
  const result = spawnSync(node, [executable, ...args], {
    cwd: root, input: JSON.stringify({ request }), encoding: 'utf8', timeout: 5000,
  });
  assert.equal(result.status, 0, result.stderr);
  const prepared = JSON.parse(result.stdout);
  assert.equal(prepared.status, 'waiting_launch');
  assert.match(prepared.ownerAction, /^launch: inventory-docs /);
  const checkpoint = store.read();
  assert.equal(checkpoint.sessions.thread.selection, undefined);
  assert.equal(checkpoint.tasks['inventory-docs'].execution.preparedIn, 'thread');
  assert.equal(checkpoint.tasks['inventory-docs'].binding, null);
  assert.equal(checkpoint.tasks['inventory-docs'].grant, null);
});

test('K01–K04/K06–K08 and X01/X02/X06/X10/X11: exact wire, selection, owner separation, wait and lifecycle', async t => {
  const { root, store, event, submitHook, prompt, stop, prepare, command, action, idea } = fixture(t);
  const startup = event('SessionStart', 'thread', { source: 'startup' });
  assert.deepEqual(command('hook', startup, [protocol]), {});
  assert.equal(store.read().sessions.thread.transcriptAvailable, false);
  assert.deepEqual(await submitHook(startup), {});
  const checkpoint = store.read();
  assert.match((await submitHook(startup, 'unknown')).systemMessage, /held/);
  assert.match((await submitHook({ ...startup, cwd: '/wrong' })).systemMessage, /held/);
  assert.match((await submitHook({ ...startup, extra: 'value' })).systemMessage, /held/);
  assert.match((await prompt('thread', 'oversized', 'x'.repeat(65 * 1024))).systemMessage, /held/);
  assert.deepEqual(store.read(), checkpoint);
  assert.equal(contentOf(await prompt('thread', 'quoted', '> stage: ux-definition')).status, 'unbound');
  assert.match((await prompt('thread', 'bad', 'stage: unknown')).systemMessage, /product-framing.*ux-definition/);
  const maintenance = contentOf(await prompt('thread', 'maintenance-selected', 'stage: maintenance'));
  assert.equal(maintenance.status, 'proposal');
  assert.equal(maintenance.selection.stage, 'maintenance');
  assert.deepEqual(store.read().tasks, {});
  assert.equal(contentOf(await prompt('thread', 'select', 'stage: product-framing\nscope: library\n\nStudy lost slips.')).selection.objective, 'Study lost slips.');
  assert.equal(prepare('wrong', 'thread', { scope: 'other' }).action, 'hold');
  const prepared = prepare('framing', 'thread');
  assert.equal(prepared.context.objective, 'Study lost slips.');
  assert.equal(prepared.context.recoveryLimit, 1);
  assert.match(prepared.context.instructions.path, /\/pilot\/stages\/product-framing\/instructions\.md$/);
  assert.equal(store.read().tasks.framing.grant, null);
  assert.throws(() => store.apply({ type: 'grant' }, { via: 'native-owner' }), /bound native/);
  const launchText = action('framing');
  const started = await prompt('thread', 'launch', launchText);
  assert.equal(contentOf(started).task, 'framing');
  assert.equal(store.read().tasks.framing.grant.wording, launchText);
  const bound = store.read().tasks.framing;
  assert.deepEqual(await prompt('thread', 'launch', launchText), {});
  assert.match((await prompt('thread', 'launch', 'changed replay')).systemMessage, /held/);
  assert.match((await prompt('thread', 'unexpected', 'Unexpected prompt without Stop')).systemMessage, /held/);
  store.record({ kind: 'decision', task: 'framing', operation: 'audience', expectedRevision: store.read().revision,
    binding: bound.binding, content: { scope: 'library', question: 'Which audience?', alternatives: ['New', 'Returning'],
      recommendation: 'New', reasons: 'Clear onboarding scope.', proposedOutcome: 'New', sources: [idea], methodFacts: facts } });
  assert.match((await stop('thread', 'launch')).systemMessage, /Answer the pending question/);
  assert.deepEqual(await stop('thread', 'launch'), {});
  const held = contentOf(await prompt('thread', 'ordinary', 'New'));
  assert.equal(held.status, 'waiting_input');
  assert.equal(held.question, 'Which audience?');
  assert.equal(store.read().tasks.framing.responses.length, 0);
  const answer = action('framing').replace('<exact choice or answer>', 'New');
  assert.match((await prompt('different', 'wrong-owner', answer)).systemMessage, /held/);
  assert.equal(contentOf(await prompt('thread', 'answer', answer)).status, 'running');
  assert.equal(store.read().tasks.framing.responses[0].choice, 'New');
  assert.deepEqual(await stop('thread', 'answer'), {});
  assert.deepEqual(await prompt('thread', 'ordinary-again', 'Continue.'), {});
  assert.deepEqual(await stop('thread', 'ordinary-again'), {});
  const active = await prompt('thread', 'new', 'Continue.');
  assert.deepEqual(active, {});
  assert.deepEqual(await submitHook(event('SessionEnd', 'thread', { reason: 'other' })), {});
  assert.equal(store.read().tasks.framing.status, 'running');
  assert.equal(store.read().tasks.framing.activity, 'active');
  assert.equal(store.read().sessions.thread.closed, true);
  assert.match((await prompt('thread', 'after-end', 'Continue anyway.')).systemMessage, /held/);
  assert.equal(root, startup.cwd);
});

test('K05/X07/X08: actual check, one persisted automatic repair, no reentry loop or arbitrary check', async t => {
  const { store, prepare, launch, file, ready, stop, command, prompt, action } = fixture(t);
  prepare('framing');
  await launch('framing', 'thread');
  const first = ready('framing', file('product-brief', 'bad.txt', 'Incomplete.'), 'bad');
  assert.throws(() => store.check(first, [], { via: 'fixture-runtime' }), /does not accept fixture/);
  const failed = command('check', { submission: first });
  assert.equal(failed.check.exitCode, 1);
  assert.equal(failed.remaining, 1);
  assert.deepEqual(await stop('thread', 'start'), { decision: 'block', reason: 'Correct the artifact and rerun the scoped check.' });
  assert.deepEqual(await stop('thread', 'start'), {});
  assert.equal(store.read().tasks.framing.attempts, 1);
  const wrongAgain = ready('framing', file('product-brief', 'wrong.txt', 'Still incomplete.'), 'wrong');
  assert.equal(command('check', { submission: wrongAgain }).status, 'blocked');
  assert.doesNotMatch(JSON.stringify(await stop('thread', 'start', true)), /"decision":"block"/);
  assert.equal(store.read().tasks.framing.attempts, 1);
  assert.equal(store.read().tasks.framing.activity, 'idle');
  const corrected = await prompt('thread', 'new-cycle', action('framing'));
  assert.match(corrected.systemMessage ?? contentOf(corrected).status, /correction cycle|running/);
  assert.equal(store.read().tasks.framing.status, 'running');
  assert.equal(store.read().tasks.framing.attempts, 0);
  const fixed = ready('framing', file('product-brief', 'brief.txt', 'Pickup reminder workflow.'), 'fixed');
  assert.equal(command('check', { submission: fixed }).status, 'waiting_acceptance');
  assert.equal(command('check', { submission: fixed }).replay, true);
  assert.match((await stop('thread', 'new-cycle')).systemMessage, /I accept/);
  file('product-brief', 'brief.txt', 'Changed after check.');
  assert.match(command('check', { submission: fixed }).code, /stale_check_artifact/);
  assert.match((await prompt('thread', 'stale', action('framing'))).systemMessage, /held/);
  assert.equal(store.read().tasks.framing.acceptance, null);
});

test('X03/X04/X09: two-stage acceptance, recoverable bytes, abandoned revisit and scoped stale dependency', async t => {
  const { root, store, prepare, launch, prompt, stop, action, ready, file, command } = fixture(t);
  prepare('framing');
  await launch('framing', 'framing-thread');
  const earlier = file('product-brief', 'brief.txt', 'Pickup reminder, version one.');
  assert.equal(store.check(ready('framing', earlier, 'check-framing'), []).check.exitCode, 0);
  await stop('framing-thread', 'start');
  const acceptance = action('framing');
  const handoff = contentOf(await prompt('framing-thread', 'accept', acceptance));
  assert.match(handoff.prompt, /^stage: ux-definition\nscope: library/);
  assert.match(handoff.prompt, /Define the pickup reminder and failure states/);
  assert.equal(handoff.launch, 'separate_grant');
  const saved = command('accepted', { task: 'framing' })[0];
  assert.equal(readFileSync(join(root, saved.path), 'utf8'), 'Pickup reminder, version one.');
  const ux = store.next('framing');
  assert.deepEqual(ux.assignment.input, earlier);
  prepare('ux', null, { ...ux.assignment, facts });
  assert.equal(store.read().tasks.ux.grant, null);
  await launch('ux', 'ux-thread');
  const spec = file('ux-spec', 'ux.txt', 'Pickup reminder UX.');
  const uxCheck = ready('ux', spec, 'check-ux', 'existing_product');
  assert.equal(command('check', { submission: uxCheck }).status, 'waiting_acceptance');
  await stop('ux-thread', 'start');
  await prompt('ux-thread', 'accept', action('ux'));
  assert.equal(store.read().tasks.ux.status, 'completed');

  assert.throws(() => prepare('ux-duplicate', null, { ...ux.assignment, facts }), /already has a UX successor/);
  prepare('ux-revisit', null, { ...ux.assignment, facts, revisit: 'ux' });
  await launch('ux-revisit', 'ux-revisit-thread');
  const revisedSpec = file('ux-spec', 'ux-v2.txt', 'Pickup reminder with new UX.', 'r2');
  assert.equal(store.check(ready('ux-revisit', revisedSpec, 'check-new-ux', 'existing_product'), []).status, 'waiting_acceptance');
  await stop('ux-revisit-thread', 'start');
  await prompt('ux-revisit-thread', 'accept', action('ux-revisit'));
  assert.equal(store.read().tasks.ux.supersededBy, 'ux-revisit');
  const revision = store.read().revision;
  const superseded = command('check', { submission: uxCheck });
  assert.equal(superseded.code, 'superseded_revision', JSON.stringify(superseded));
  assert.equal(superseded.producer, 'ux');
  assert.equal(superseded.check, undefined);
  assert.equal(store.read().revision, revision);
  assert.equal(store.next('framing').task, 'ux-revisit');

  prepare('draft', null, { revisit: 'framing' });
  await launch('draft', 'draft-thread');
  await stop('draft-thread', 'start');
  await prompt('draft-thread', 'cancel', `cancel: draft ${store.read().revision}\nKeep the earlier brief.`);
  assert.equal(store.read().tasks.draft.status, 'cancelled');
  assert.equal(store.read().tasks.framing.supersededBy, undefined);
  assert.equal(store.next('ux-revisit').status, 'proposal');
  assert.equal(prepare('independent', null, { scope: 'independent' }).status, 'waiting_launch');

  prepare('revision', null, { revisit: 'framing' });
  await launch('revision', 'revision-thread');
  const newBrief = file('product-brief', 'brief-v2.txt', 'Pickup reminder, revision two.', 'r2');
  assert.equal(store.check(ready('revision', newBrief, 'check-revision'), []).status, 'waiting_acceptance');
  await stop('revision-thread', 'start');
  await prompt('revision-thread', 'accept', action('revision'));
  assert.equal(store.read().tasks.framing.supersededBy, 'revision');
  assert.equal(store.next('ux-revisit').producer, 'framing');
  assert.equal(store.next('independent').status, 'waiting_launch');
  assert.equal(store.read().tasks.ux.status, 'completed');
  assert.equal(readFileSync(join(root, saved.path), 'utf8'), 'Pickup reminder, version one.');
  writeFileSync(join(root, saved.path), 'Not the approved artifact.');
  assert.throws(() => store.acceptedArtifacts('framing'), /differs from its approved digest/);
});

test('X05/X06: unknown facts stay explicit, changed facts send a delta, compact restores packet', async t => {
  const { store, prepare, launch, file, ready, prompt, stop, event, submitHook } = fixture(t);
  prepare('framing', null, { facts: {} });
  await launch('framing', 'thread');
  const first = store.read().tasks.framing;
  assert.equal(first.execution.context.facts.materialDomainChange, 'unknown');
  const result = ready('framing', file('product-brief', 'brief.txt', 'Pickup reminder.'), 'check');
  result.content.facts = { materialDecision: false, materialDomainChange: 'unknown' };
  assert.equal(store.check(result, []).code, 'method_facts_unresolved');
  assert.deepEqual(store.methods('framing', first.binding, facts).facts, facts);
  await stop('thread', 'start');
  const changed = contentOf(await prompt('thread', 'turn2', 'Continue.'));
  assert.deepEqual(changed, { facts, unresolvedFacts: [] });
  const before = store.read().tasks.framing;
  file('framing-input', 'idea.txt', 'Temporarily changed input. Compaction must not recheck it.');
  const compact = await submitHook(event('SessionStart', 'thread', { source: 'compact' }));
  assert.equal(compact.hookSpecificOutput.hookEventName, 'SessionStart');
  const restored = contentOf(compact);
  assert.equal(restored.input.path, 'idea.txt');
  assert.equal(restored.stage, 'product-framing');
  assert.deepEqual(restored.facts, facts);
  assert.deepEqual(store.read().tasks.framing, before);
  file('framing-input', 'idea.txt', 'Library paper slips are often misplaced.');
  assert.deepEqual(await submitHook(event('SessionStart', 'inactive', { source: 'compact' })), {});
  await stop('thread', 'turn2');
  assert.deepEqual(await prompt('thread', 'turn3', 'Continue.'), {});
  const bound = store.read().tasks.framing.binding;
  assert.equal(store.methods('framing', bound, { nativeRequired: true }).code, 'denied_capability');
  const held = ready('framing', file('product-brief', 'held.txt', 'Pickup reminder.'), 'held');
  assert.equal(store.check(held, []).code, 'denied_capability');
  assert.doesNotMatch(JSON.stringify(await stop('thread', 'turn3')), /"decision":"block"/);
});

test('native lifecycle retains exact transcript locators without reading them', async t => {
  const { root, store, event, submitHook, prepare, launch } = fixture(t);
  const first = '/fixtures/nonexistent transcript.jsonl';
  const last = '/fixtures/final.jsonl';
  assert.deepEqual(await submitHook(event('SessionStart', 'thread', { source: 'startup', transcript_path: first })), {});
  assert.equal(store.read().sessions.thread.transcriptPath, first);
  prepare('framing', 'thread');
  await launch('framing', 'thread');
  assert.equal(store.read().sessions.thread.task, 'framing');
  const end = event('SessionEnd', 'thread', { reason: 'other' });
  delete end.transcript_path;
  assert.deepEqual(await submitHook(end), {});
  assert.equal(store.read().sessions.thread.closed, true);
  assert.equal(store.read().sessions.thread.transcriptPath, first);
  assert.deepEqual(await submitHook({ ...end, transcript_path: last }), {});
  assert.deepEqual(await submitHook({ ...end, transcript_path: null }), {});
  const reopened = openNativeCheckpoint(root);
  assert.equal(reopened.nativeStatus({ task: 'framing' }).session.transcriptPath, last);
  assert.equal(reopened.read().sessions.thread.ends, 1);
  assert.deepEqual(await submitHook(event('SessionEnd', 'unknown', { reason: 'other' })), {});
  assert.equal(reopened.read().sessions.unknown.transcriptAvailable, false);
});

test('qualified launch survives only the first SessionStart in its own thread', async t => {
  const { store, event, submitHook, prepare, prompt, action, file } = fixture(t);
  prepare('framing');
  const issued = action('framing');

  await submitHook(event('SessionStart', 'other-thread', { source: 'startup' }));
  assert.match((await prompt('thread', 'wrong-thread', issued)).systemMessage, /held/);
  const beforeStartup = action('framing');
  await submitHook(event('SessionStart', 'thread', { source: 'startup' }));
  assert.match((await prompt('thread', 'wrong-digest', beforeStartup.replace(/[a-f0-9]{64}$/, '0'.repeat(64)))).systemMessage, /held/);
  assert.match((await prompt('thread', 'extra-revision', issued)).systemMessage, /held/);
  file('framing-input', 'idea.txt', 'Changed after preparation.');
  assert.match((await prompt('thread', 'stale-input', beforeStartup)).systemMessage, /held/);
  assert.equal(store.read().tasks.framing.grant, null);
  file('framing-input', 'idea.txt', 'Library paper slips are often misplaced.');
  assert.equal(contentOf(await prompt('thread', 'launch', beforeStartup)).task, 'framing');
  const task = store.read().tasks.framing;
  assert.equal(task.grant.wording, beforeStartup);
  assert.equal(task.grant.status, 'consumed');
  assert.deepEqual(task.binding, { thread: 'thread', turn: 'launch' });
  assert.deepEqual(await prompt('thread', 'launch', beforeStartup), {});
  assert.deepEqual(store.read().tasks.framing, task);
});

test('standalone bilingual owner commands resolve only current scoped launch and acceptance', async t => {
  const { store, prompt, stop, prepare, file, ready } = fixture(t);
  const status = async (thread, turn, text) => contentOf(await prompt(thread, turn, text)).status;
  assert.match((await prompt('unknown', 'missing', 'Start')).systemMessage, /held/);
  await prompt('thread', 'select', 'stage: product-framing\nscope: library');
  prepare('framing', 'thread');
  prepare('other', null, { scope: 'elsewhere' });
  await prompt('thread', 'mention', 'Can we Start later?');
  assert.equal(store.read().tasks.framing.grant, null);
  assert.match((await prompt('wrong-thread', 'unrelated', 'Начинаем')).systemMessage, /held/);
  assert.equal(await status('thread', 'start', '  sTaRt \n'), 'running');
  assert.equal(store.read().tasks.framing.grant.wording, '  sTaRt \n');
  assert.match((await prompt('thread', 'unchecked', 'I accept')).systemMessage, /held/);
  const brief = file('product-brief', 'brief.txt', 'Pickup reminder for library books.');
  assert.equal(store.check(ready('framing', brief, 'check-framing'), []).status, 'waiting_acceptance');
  await stop('thread', 'start');
  await prompt('thread', 'incidental', 'Before I accept, explain the next step.');
  assert.equal(store.read().tasks.framing.acceptance, null);
  assert.match((await prompt('wrong-thread', 'wrong-accept', 'Утверждаю')).systemMessage, /held/);
  file('product-brief', 'brief.txt', 'Changed after validation.');
  assert.match((await prompt('thread', 'stale', 'I accept')).systemMessage, /held/);
  assert.equal(store.read().tasks.framing.acceptance, null);
  file('product-brief', 'brief.txt', 'Pickup reminder for library books.');
  assert.equal(await status('thread', 'accept', '  уТвЕрЖдАю '), 'completed');
  const next = store.next('framing');
  assert.equal(next.launch, 'separate_grant');
  await prompt('ux-thread', 'select', next.prompt);
  prepare('ux', 'ux-thread', { ...next.assignment, facts });
  assert.equal(store.read().tasks.ux.grant, null);
  assert.equal(await status('ux-thread', 'start', 'НАЧИНАЕМ'), 'running');
  const spec = file('ux-spec', 'ux.txt', 'Pickup reminder UX.');
  assert.equal(store.check(ready('ux', spec, 'check-ux', 'existing_product'), []).status, 'waiting_acceptance');
  await stop('ux-thread', 'start');
  assert.equal(await status('ux-thread', 'accept', ' I ACCEPT '), 'completed');
});

test('shorthand launch holds ambiguous, stale and cancelled assignments', async t => {
  const { store, prompt, prepare, file, stop } = fixture(t);
  await prompt('thread', 'select', 'stage: product-framing\nscope: library');
  prepare('first', 'thread');
  prepare('second', 'thread', { lane: 'parallel' });
  assert.match((await prompt('thread', 'ambiguous', 'Start')).systemMessage, /held/);
  assert.equal(store.read().tasks.first.grant, null);
  assert.equal(store.read().tasks.second.grant, null);
  await prompt('specific', 'select', 'stage: product-framing\ntask: second');
  file('framing-input', 'idea.txt', 'New unprepared input.');
  assert.match((await prompt('specific', 'stale', 'Начинаем')).systemMessage, /held/);
  assert.equal(store.read().tasks.second.grant, null);
  file('framing-input', 'idea.txt', 'Library paper slips are often misplaced.');
  await prompt('specific', 'start', 'Start');
  await stop('specific', 'start');
  await prompt('specific', 'cancel', `cancel: second ${store.read().revision}\nOwner stopped work.`);
  assert.match((await prompt('specific', 'restart', 'Start')).systemMessage, /held/);
  assert.equal(store.read().tasks.second.status, 'cancelled');
});

test('plain answers are interpreted only against the current native message and question', async t => {
  const { root, store, event, submitHook, prompt, prepare, launch, stop, command, idea } = fixture(t);
  cpSync(fileURLToPath(new URL('./fixtures/pilot-originals/', import.meta.url)), join(root, '.agents/skills'), { recursive: true });
  cpSync(fileURLToPath(new URL('../workflow/integrations/selected-skills-lock.json', import.meta.url)), join(root, '.workflow-skills-lock.json'));
  const decisionFacts = { ...facts, materialDecision: true };
  prepare('framing', null, { facts: decisionFacts });
  await launch('framing', 'thread');
  store.record({ kind: 'decision', task: 'framing', operation: 'audience', expectedRevision: store.read().revision,
    binding: store.read().tasks.framing.binding, content: { scope: 'library', question: 'Which audience?',
      alternatives: ['New', 'Returning'], recommendation: 'New', reasons: 'A narrower scope.',
      proposedOutcome: 'New', sources: [idea], methodFacts: decisionFacts } });
  await stop('thread', 'start');
  const unrelated = contentOf(await prompt('thread', 'unrelated', 'Can you repeat the question?')).answerMessage;
  assert.equal(store.read().tasks.framing.status, 'waiting_input');
  await stop('thread', 'unrelated');
  const submission = { kind: 'answer', task: 'framing', operation: 'interpret', expectedRevision: store.read().revision,
    binding: { thread: 'thread', turn: 'unrelated' },
    content: { request: unrelated.request, message: unrelated.ref, choice: 'New' } };
  assert.throws(() => store.record(submission), /current native user message/);
  const wording = '  Let’s focus on readers who are new to the library.  ';
  const candidate = contentOf(await prompt('thread', 'answer', wording));
  assert.equal(store.read().tasks.framing.status, 'waiting_input');
  assert.equal(store.read().tasks.framing.responses.length, 0);
  const before = store.read().tasks.framing;
  const restored = contentOf(await submitHook(event('SessionStart', 'thread', { source: 'compact' })));
  assert.equal(restored.question, 'Which audience?');
  assert.equal(restored.methods[0].id, 'grilling');
  assert.deepEqual(restored.alternatives, ['New', 'Returning']);
  assert.deepEqual(restored.answerMessage, candidate.answerMessage);
  assert.deepEqual(store.read().tasks.framing, before);
  Object.assign(submission, { expectedRevision: store.read().revision, binding: { thread: 'thread', turn: 'answer' } });
  assert.throws(() => store.record(submission), /current native user message/);
  submission.content.message = candidate.answerMessage.ref;
  assert.throws(() => store.record({ ...submission, content: { ...submission.content, request: 'wrong' } }), /pending question/);
  assert.throws(() => store.record({ ...submission, content: { ...submission.content, response: 'I accept' } }), /unexpected response/);
  assert.equal(command('record', { submission }).replay, false);
  assert.equal(command('record', { submission }).replay, true);
  const task = store.read().tasks.framing;
  assert.equal(task.status, 'running');
  assert.equal(task.acceptance, null);
  assert.equal(task.binding.turn, 'answer');
  assert.equal(task.responses[0].message, candidate.answerMessage.ref);
  assert.equal(task.responses[0].wording, wording);
  assert.equal(task.responses[0].response, wording);
  assert.equal(task.responses[0].choice, 'New');
  assert.deepEqual(await stop('thread', 'answer'), {});
});

test('K04/K06 and R04: missing evidence holds and only the exact owner recovery resumes work', async t => {
  const { store, prepare, launch, stop, ready, file, prompt, action } = fixture(t);
  await assert.rejects(readPilotJson(new Readable({ read() {} }), 1024, 20), /deadline/);
  prepare('framing');
  await launch('framing', 'thread');
  const result = ready('framing', { kind: 'product-brief' }, 'missing');
  Object.assign(result.content, { outcome: 'route', routes: ['evidence_missing'],
    outputs: [], reason: 'Missing demand evidence.', blockers: ['Demand evidence is missing.'] });
  assert.equal(store.check(result, []).status, 'blocked');
  const stopped = await stop('thread', 'start');
  assert.equal(stopped.decision, undefined);
  assert.match(stopped.systemMessage, /recover: framing/);
  const evidence = file('evidence', 'recovery.txt', 'Scoped follow-up evidence.');
  const recover = action('framing').replace('<exact evidence reference JSON>', JSON.stringify(evidence));
  assert.match((await prompt('other', 'fake', recover)).systemMessage, /held/);
  assert.match((await prompt('thread', 'recover', recover)).systemMessage, /same task can continue/);
  assert.equal(store.read().tasks.framing.status, 'running');
  assert.equal(store.read().tasks.framing.responses.at(-1).evidence.path, 'recovery.txt');
});

test('L01–L08: lost closure holds the same task through resume and requires scoped owner reconciliation', async t => {
  const { store, event, submitHook, prepare, launch, prompt, stop, action, command } = fixture(t);
  prepare('framing');
  assert.throws(() => prepare('overlap'), /Conflicting active lane/);
  const launchText = action('framing');
  await submitHook(event('SessionStart', 'forked', { source: 'fork' }));
  assert.match((await prompt('forked', 'fork-launch', launchText)).systemMessage, /held/);
  assert.equal(store.read().tasks.framing.grant, null);
  assert.equal(contentOf(await prompt('unrelated', 'hello', 'Ordinary conversation.')).status, 'unbound');
  await launch('framing', 'thread');
  assert.match((await prompt('duplicate', 'duplicate-launch', launchText)).systemMessage, /held/);
  const before = store.read().tasks.framing;
  assert.match((await submitHook(event('SessionStart', 'thread', { source: 'clear' }))).systemMessage, /held/);
  assert.deepEqual(await submitHook(event('SessionStart', 'other', { source: 'resume' })), {});
  assert.deepEqual(await submitHook(event('SessionStart', 'thread', { source: 'resume' })), {});
  assert.deepEqual(store.read().tasks.framing, before);
  assert.equal(store.nativeStatus({ task: 'framing' }).session.continuityHold, 'missing_turn_end');
  const reconcile = action('framing');
  assert.match((await prompt('other', 'wrong', reconcile)).systemMessage, /held/);
  assert.match((await prompt('thread', 'stale', reconcile.replace(/ \d+ /, ' 0 '))).systemMessage, /held/);
  assert.match((await prompt('thread', 'wrong-turn', reconcile.replace(/start$/, 'unknown'))).systemMessage, /held/);
  assert.equal(contentOf(await prompt('thread', 'reconciled', reconcile)).task, 'framing');
  const after = store.read().tasks.framing;
  assert.deepEqual(after.binding, { thread: 'thread', turn: 'reconciled' });
  assert.deepEqual(after.grant, before.grant);
  assert.equal(after.attempts, before.attempts);
  await stop('thread', 'reconciled');
  assert.deepEqual(await prompt('thread', 'continue', 'Continue.'), {});
  const audit = command('audit', { task: 'framing' });
  assert.equal(audit.coverage.sessionEndObserved, false);
  assert.equal(audit.native, null);
  assert.equal(audit.coverage.transcript, 'unavailable');
  assert.equal(audit.attention.humanTurns, null);
  assert.equal(audit.context.attemptedDeliveries, 2);
  assert.deepEqual(audit.context.deliveries.map(row => row.generation), [1, 2]);
});

test('L07–L08/X06: Interrupt is exact and idempotent, compaction restores one packet per distinguishable event', async t => {
  const { store, event, submitHook, prepare, launch, prompt, stop, action, file, ready, command } = fixture(t);
  prepare('framing');
  await launch('framing', 'thread');
  const interrupt = turn_id => event('Interrupt', 'thread', { turn_id });
  assert.deepEqual(await submitHook(interrupt('wrong')), {});
  assert.equal(store.read().tasks.framing.activity, 'active');
  assert.deepEqual(await submitHook(interrupt('start')), {});
  const interrupted = store.read();
  assert.equal(interrupted.tasks.framing.activity, 'interrupted');
  assert.deepEqual(await submitHook(interrupt('start')), {});
  assert.deepEqual(store.read(), interrupted);
  assert.deepEqual(await stop('thread', 'start'), {});
  assert.equal(store.read().tasks.framing.activity, 'interrupted');
  const draft = file('product-brief', 'draft.txt', 'Pickup reminder');
  assert.equal(store.check(ready('framing', draft, 'interrupted-check'), []).code, 'reconcile_turn');
  assert.match((await prompt('thread', 'hold', 'Continue without reconciliation.')).systemMessage, /held/);
  const resume = await prompt('thread', 'resume', action('framing'));
  assert.equal(contentOf(resume).task, 'framing');
  const compact = event('SessionStart', 'thread', { source: 'compact' });
  const restored = await submitHook(compact);
  assert.deepEqual(await submitHook(compact), {});
  await stop('thread', 'resume');
  assert.deepEqual(await prompt('thread', 'ordinary', 'Continue.'), {});
  const audit = command('audit', { task: 'framing' });
  assert.equal(audit.context.attemptedDeliveries, 3);
  assert.equal(audit.context.deliveries.at(-1).bytes, Buffer.byteLength(restored.hookSpecificOutput.additionalContext));
  assert.equal(audit.context.deliveries.at(-1).sha256, hash(restored.hookSpecificOutput.additionalContext));
  assert.equal(audit.events.filter(row => row.hook?.kind === 'Interrupt' && row.hook.matched).length, 1);
});

test('B01–B07: shared session ID groups children, exact owner references reconcile proposals and partial failure', async t => {
  const { root, store, event, submitHook, prepare, launch, prompt, stop, file, ready, command, action, idea } = fixture(t);
  const rootPath = join(root, 'not-yet-available.jsonl');
  await submitHook(event('SessionStart', 'thread', { source: 'startup', transcript_path: rootPath }));
  prepare('framing');
  await launch('framing', 'thread');
  prepare('unaffected', null, { scope: 'elsewhere' });
  await launch('unaffected', 'other-thread');
  await stop('other-thread', 'start');
  const child = (kind, agent_id, turn_id, data = {}) => event(kind, 'thread',
    { agent_id, agent_type: 'reviewer', turn_id, ...data });
  const start = child('SubagentStart', 'worker', 'child-turn');
  assert.deepEqual(await submitHook(start), {});
  const started = store.read();
  assert.deepEqual(await submitHook(start), {});
  assert.deepEqual(store.read(), started);
  assert.equal(started.sessions.worker.parent, undefined);
  assert.equal(started.sessions.worker.rootSession, 'thread');
  assert.equal(store.nativeStatus({ task: 'framing' }).childPending, true);
  assert.equal(store.nativeStatus({ task: 'unaffected' }).childPending, false);
  assert.deepEqual(await submitHook(event('UserPromptSubmit', 'thread', {
    agent_id: 'worker', agent_type: 'reviewer', turn_id: 'child-prompt', prompt: action('framing') ?? '',
  })), {});
  const draft = file('product-brief', 'draft.txt', 'Pickup reminder');
  assert.equal(store.check(ready('framing', draft, 'scoped-check'), []).status, 'waiting_acceptance');
  assert.match((await stop('thread', 'start')).systemMessage, /child work/);
  assert.match((await prompt('thread', 'early-accept', 'I accept')).systemMessage, /held/);
  const report = file('evidence', 'child-result.txt', 'Scoped proposal evidence');
  const authorization = file('evidence', 'owner-scope.txt', 'Synthetic prior authorization for a read-only review.');
  const assignment = { scope: 'framing-review', lane: 'review', authorization, inputs: [idea], disposition: 'active' };
  const record = (thread, turn, task, child, data) =>
    prompt(thread, turn, `child: ${task} ${store.read().revision} ${child}\n${JSON.stringify(data)}`);
  assert.match((await record('other-thread', 'wrong-owner', 'unaffected', 'worker', assignment)).systemMessage, /held/);
  assert.match((await record('thread', 'record-active', 'framing', 'worker', assignment)).systemMessage, /owner-declared/);
  assert.deepEqual(await submitHook(child('SubagentStart', 'partial', 'partial-turn')), {});
  assert.match((await record('thread', 'overlap', 'framing', 'partial', assignment)).systemMessage, /held/);
  const stopped = child('SubagentStop', 'worker', 'child-turn', { transcript_path: rootPath,
    agent_transcript_path: null, stop_hook_active: false, last_assistant_message: 'PRIVATE_CHILD_BODY' });
  assert.deepEqual(await submitHook(stopped), {});
  assert.equal(store.read().sessions.worker.parent, 'thread');
  assert.equal(store.nativeStatus({ task: 'framing' }).childPending, true);
  const proposal = { ...assignment, disposition: 'proposal', evidence: report };
  assert.match((await record('thread', 'wrong-scope', 'framing', 'worker', { ...proposal, scope: 'other' })).systemMessage, /held/);
  assert.match((await record('thread', 'record-proposal', 'framing', 'worker', proposal)).systemMessage, /owner-declared/);
  assert.match((await record('thread', 'record-failure', 'framing', 'partial',
    { ...proposal, scope: 'independent-review', disposition: 'failed' })).systemMessage, /owner-declared/);
  const checkpoint = store.read();
  assert.equal(checkpoint.tasks.framing.acceptance, null);
  assert.equal(store.nativeStatus({ task: 'framing' }).childPending, false);
  assert.equal(checkpoint.tasks.unaffected.status, 'running');
  assert.equal(checkpoint.sessions.partial.stop, undefined);
  assert.doesNotMatch(JSON.stringify(checkpoint), /PRIVATE_CHILD_BODY/);
  assert.equal(contentOf(await prompt('thread', 'parent-accept', 'I accept')).status, 'completed');
  const audit = command('audit', { task: 'framing' });
  assert.equal(audit.outcome.acceptance, store.read().tasks.framing.acceptance.event);
  assert.equal(audit.outcome.firstCheck.exitCode, 0);
  assert.deepEqual(audit.methods.observed, []);
  assert.deepEqual(audit.participants.map(row => [row.id, row.nativeDisposition]),
    [['thread', undefined], ['worker', 'unknown'], ['partial', 'unknown']]);
  assert.equal(audit.participants[0].log, 'unavailable');
});

test('E02/E04/X11: task audit selects exact turns and lineage and deduplicates native response IDs', async t => {
  const { root, store, event, submitHook, prepare, launch, stop, prompt, command } = fixture(t);
  const rootLog = join(root, 'root.jsonl');
  const childLog = join(root, 'child.jsonl');
  const badLog = join(root, 'wrong-lineage.jsonl');
  await submitHook(event('SessionStart', 'thread', { source: 'startup', transcript_path: rootLog }));
  prepare('framing');
  await launch('framing', 'thread');
  const launchTime = Date.parse(Object.values(store.read().receipts).find(row => row.type === 'start').at);
  const rollout = (log, id, rows, parent) => {
    const metadata = { id, cwd: root, history_mode: 'paginated', ...(parent && { parent_thread_id: parent }) };
    writeFileSync(log, [[0, 'session_meta', metadata], ...rows]
      .map(([offset, type, payload]) => JSON.stringify({ timestamp: new Date(launchTime + offset).toISOString(), type, payload }))
      .join('\n') + '\n');
  };
  const usage = (offset, thread_id, turn_id, root_turn_id, response_id, input_tokens, cached_input_tokens) =>
    [offset, 'token_usage_record', { thread_id, turn_id, root_turn_id, response_id,
      usage: { input_tokens, cached_input_tokens, output_tokens: 2, reasoning_output_tokens: 1 }, private: 'PRIVATE_LOG_FIELD' }];
  rollout(rootLog, 'thread', [
    usage(1, 'thread', 'start', 'start', 'response-a', 10, 4),
    usage(2, 'thread', 'unbound-turn', 'unbound-turn', 'unrelated', 999, 0),
  ]);
  rollout(childLog, 'worker', [
    usage(3, 'worker', 'child-turn', 'start', 'response-a', 10, 4),
    usage(4, 'worker', 'child-turn', 'start', 'response-b', 8, 2),
    usage(5, 'worker', 'child-turn', 'unbound-turn', 'response-c', 999, 0),
  ], 'thread');
  rollout(badLog, 'wrong-child', [usage(2, 'wrong-child', 'wrong-turn', 'start', 'wrong', 999, 0)], 'foreign-root');
  const startChild = (agent_id, turn_id, transcript_path) => submitHook(event('SubagentStart', 'thread',
    { agent_id, agent_type: 'reviewer', turn_id, transcript_path }));
  assert.deepEqual(await startChild('worker', 'child-turn', childLog), {});
  assert.deepEqual(await startChild('wrong-child', 'wrong-turn', badLog), {});
  await stop('thread', 'start');
  assert.match((await prompt('thread', 'pending', 'Continue.')).systemMessage, /child work/);
  await submitHook(event('SessionEnd', 'thread', { reason: 'other' }));
  const audit = command('audit', { task: 'framing' });
  assert.equal(audit.native.tokens.input_tokens.count, 18);
  assert.equal(audit.native.derivedUncachedInput, 12);
  assert.equal(audit.native.observedModelResponses, 2);
  assert.equal(audit.native.duplicateResponses, 1);
  assert.equal(audit.nativeReadGaps.lineage, 1);
  assert.equal(audit.coverage.transcript, 'partial');
  assert.equal(audit.coverage.billing, 'unknown');
  const ended = audit.events.find(row => row.hook?.kind === 'SessionEnd').hook;
  assert.deepEqual(ended.relatedChildren, ['worker', 'wrong-child']);
  assert.equal(ended.auditCompleteness, 'unverified');
  assert.doesNotMatch(JSON.stringify(audit), /PRIVATE_LOG_FIELD|unrelated|response-c/);
});

test('X13: Figma review waits, rereads after owner edits and requires acceptance of the current scoped result', async t => {
  const { root, store, prompt, stop, prepare, command, file, ready, action, launch } = fixture(t);
  const ux = file('ux-spec', 'ux.txt', 'The choice is still open.');
  const scope = file('work-scope', 'scope.txt', 'Compare the applicable states.');
  const authority = file('evidence', 'decision.txt', 'Fixture existing owner decision for the work scope and UX basis.');
  const approved = artifact => ({ artifact, readiness: 'approved', evidence: authority });
  const complete = artifact => ({ artifact, readiness: 'ready' });
  await prompt('planning', 'selection', 'stage: compare-ux\nscope: library');
  const assignment = {
    stage: 'compare-ux', mode: 'comparison', input: ux, prerequisites: [approved(ux), approved(scope)], facts: { figma: true },
  };
  const prepared = prepare('comparison', 'planning', assignment);
  assert.equal(prepared.status, 'waiting_launch');
  assert.match(action('comparison'), /^inputs:/);
  const preparedDigest = store.read().tasks.comparison.prepared;
  assert.match((await prompt('figma', 'premature-start',
    `launch: comparison ${store.read().revision} ${preparedDigest}`)).systemMessage, /held/);
  await prompt('planning', 'confirm-inputs', action('comparison'));
  assert.equal(store.read().tasks.comparison.grant, null);
  await launch('comparison', 'figma');

  let version = 'native-v1';
  const link = 'https://www.figma.com/design/ABCDE/Comparison?node-id=1-2';
  const snapshot = file('evidence', 'figma-snapshot.json', 'First scoped capture.');
  const output = file('ux-comparison', 'comparison.txt', 'Exact scoped alternatives.');
  async function result(operation, capture, overrides = {}) {
    // Record the fixture capture after the exact owner action returned.
    await new Promise(resolve => setTimeout(resolve, 5));
    const submission = ready('comparison', output, operation, 'matched_comparison');
    Object.assign(submission.content, { facts: { figma: true }, evidence: [capture], review: {
      links: [link], binding: { type: 'native_revision', revision: version, scope: 'node 1:2 with matching states',
        capture: 'Synthetic scoped Figma readback fixture' }, snapshot: capture, capturedAt: new Date().toISOString(),
      brief: 'Compare the exact alternatives.', gaps: [],
    }, ...overrides });
    return command('check', { submission });
  }
  const missing = await result('no-capture', snapshot, { review: undefined });
  assert.equal(missing.code, 'workflow_evidence_held');
  const first = await result('review-v1', snapshot);
  assert.equal(first.status, 'waiting_acceptance');
  assert.deepEqual(first.review.links, [link]);
  assert.equal(first.check.tool, 'artifact-readback');
  assert.equal(first.current, false);
  const firstSnapshot = join(root, '.das-pilot', `artifact-${snapshot.sha256}.snapshot`);
  assert.equal(readFileSync(firstSnapshot, 'utf8'), 'First scoped capture.');
  assert.doesNotMatch(JSON.stringify(await stop('figma', 'start')), /"decision":"block"/);
  assert.equal(store.next('comparison').status, 'waiting_acceptance');

  await prompt('planning', 'override', 'stage: prepare-design\nscope: library');
  const selected = file('design-selection', 'selection.txt', 'Fixture design basis.');
  const selectedUx = file('selected-ux', 'selected.txt', 'Fixture selected basis.');
  selectedUx.basis = 'a'.repeat(64);
  assert.throws(() => prepare('design', 'planning', {
    stage: 'prepare-design', mode: 'normalize', lane: 'dependent', input: selected,
    prerequisites: [approved(selected), approved(scope), approved(selectedUx)], facts: {},
  }), /awaiting current human review/);

  await prompt('planning', 'independent', 'stage: maintenance\nscope: library');
  const maintenance = file('maintenance-input', 'independent.txt', 'Check an independent read-only scope.');
  assert.equal(prepare('independent', 'planning', { stage: 'maintenance', mode: 'maintenance', lane: 'independent',
    input: maintenance, prerequisites: [complete(maintenance)], facts: {} }).status, 'waiting_launch');
  await launch('independent', 'independent-thread');
  assert.equal(store.read().tasks.independent.status, 'running');

  const firstApproval = `accept: comparison ${store.read().revision} ${first.target}`;
  assert.match((await prompt('figma', 'premature', firstApproval)).systemMessage, /held/);
  assert.match((await prompt('figma', 'shorthand', 'I accept')).systemMessage, /held/);
  assert.equal(store.read().tasks.comparison.acceptance, null);

  // The owner or their Figma Agent has edited the prototype while the managed turn waited.
  version = 'native-v2';
  const changed = file('evidence', snapshot.path, 'Edited scoped capture.', 'r2');
  assert.match(action('comparison'), /^review:/);
  assert.ok(contentOf(await prompt('figma', 'refresh-1', action('comparison'))).figmaReadback);
  const second = await result('review-v2', changed);
  assert.equal(second.current, false);
  assert.equal(second.revisedFrom, first.target);
  assert.notEqual(second.target, first.target);
  assert.equal(readFileSync(firstSnapshot, 'utf8'), 'First scoped capture.');
  assert.equal(store.read().receipts['review-v1'].record.body.review.binding.revision, 'native-v1');
  await stop('figma', 'refresh-1');

  assert.ok(contentOf(await prompt('figma', 'refresh-2', action('comparison'))).figmaReadback);
  const wrongSnapshot = { ...changed, sha256: '0'.repeat(64) };
  assert.equal((await result('unavailable-readback', wrongSnapshot)).code, 'workflow_evidence_held');
  const third = await result('rechecked-v2', changed);
  assert.equal(third.current, true);
  assert.notEqual(third.target, second.target);
  await stop('figma', 'refresh-2');
  const approval = action('comparison');
  assert.match(approval, /^accept:/);
  assert.match((await prompt('figma', 'stale-target', approval.replace(third.target, first.target))).systemMessage, /held/);
  file('evidence', changed.path, 'The local capture bytes moved after readback.');
  assert.match(action('comparison'), /^review:/);
  assert.match((await prompt('figma', 'stale-bytes', approval)).systemMessage, /held/);
  assert.equal(store.read().tasks.comparison.acceptance, null);
  file('evidence', changed.path, 'Edited scoped capture.', 'r2');
  assert.match((await prompt('figma', 'accepted', approval)).hookSpecificOutput.additionalContext, /select-ux/);
  const next = store.next('comparison');
  assert.equal(next.recommendedStage, 'select-ux');
  assert.equal(next.launch, 'separate_grant');
  assert.equal(store.read().tasks.comparison.acceptance.target, third.target);
  assert.deepEqual(Object.keys(store.read().tasks).sort(), ['comparison', 'independent']);
  assert.equal(store.read().tasks.independent.status, 'running');
  assert.equal(store.read().tasks.comparison.binding.thread, 'figma');
  assert.equal(store.read().tasks.comparison.grant.status, 'consumed');
});

test('R06/R08/P07/M03: owner stage override and revisit preserve the exact producer and accepted history', async t => {
  const { root, store, prompt, stop, prepare, launch, ready, command, file, action } = fixture(t);
  prepare('framing');
  await launch('framing', 'framing-thread');
  const brief = file('product-brief', 'existing-brief.txt', 'Pickup reminder for an existing product.');
  assert.equal(command('check', { submission: ready('framing', brief, 'bounded-brief', 'bounded_change') }).status, 'waiting_acceptance');
  await stop('framing-thread', 'start');
  await prompt('framing-thread', 'approved', action('framing'));
  assert.equal(store.next('framing').recommendation, 'feature-intake');

  await prompt('planning-thread', 'override', 'stage: ux-definition\nscope: library');
  const assignment = { stage: 'ux-definition', input: brief, predecessor: 'framing' };
  const override = prepare('ux-override', 'planning-thread', assignment);
  assert.equal(override.status, 'waiting_launch');
  assert.equal(store.read().tasks['ux-override'].selectedOverride, true);
  assert.equal(store.read().tasks['ux-override'].grant, null);
  await launch('ux-override', 'ux-thread');
  const ux = file('ux-spec', 'existing-ux.txt', 'Pickup reminder existing UX.');
  assert.equal(command('check', { submission: ready('ux-override', ux, 'existing-ux', 'existing_product') }).status, 'waiting_acceptance');
  await stop('ux-thread', 'start');
  await prompt('ux-thread', 'accepted-ux', action('ux-override'));
  const old = store.read().tasks['ux-override'];
  const retained = store.acceptedArtifacts('ux-override')[0];

  await prompt('revisit-plan', 'select-revisit', 'stage: ux-definition\ntask: ux-override');
  prepare('ux-revisit', 'revisit-plan', { ...assignment, revisit: 'ux-override' });
  await launch('ux-revisit', 'revisit-thread');
  const revised = file('ux-spec', 'revised-ux.txt', 'Pickup reminder revised UX.');
  assert.equal(command('check', { submission: ready('ux-revisit', revised, 'revised-ux', 'existing_product') }).status, 'waiting_acceptance');
  assert.equal(store.read().tasks['ux-override'].supersededBy, undefined);
  await stop('revisit-thread', 'start');
  await prompt('revisit-thread', 'accepted-revision', action('ux-revisit'));
  assert.equal(store.read().tasks['ux-override'].supersededBy, 'ux-revisit');
  assert.deepEqual(store.read().tasks['ux-override'].acceptance, old.acceptance);
  assert.equal(readFileSync(join(root, retained.path), 'utf8'), 'Pickup reminder existing UX.');
  assert.equal(store.next('ux-override').code, 'superseded_revision');
});

test('P02/P04/M05: implementation holds a missing TDD original and unsupported nested invocation', async t => {
  const { store, prompt, prepare, launch, file, action } = fixture(t);
  const scope = file('work-scope', 'worker-scope.txt', 'Independent scoped code unit.');
  const contract = file('engineering-contract', 'worker-contract.txt', 'Settled behavior and failure seam.');
  const basis = file('behavior-basis', 'worker-behavior.txt', 'Applicable accepted behavior.');
  const evidence = file('evidence', 'worker-basis.txt', 'Scoped check and existing fixture approval.');
  const assignment = { stage: 'implement-behavior', mode: 'unit', input: contract,
    prerequisites: [scope, contract, basis].map(artifact => ({ artifact, evidence,
      readiness: artifact === contract ? 'ready' : 'approved' })), facts: {} };
  await prompt('preflight', 'assigned', 'stage: implement-behavior\nscope: library');
  assert.equal(prepare('worker', 'preflight', { ...assignment, facts: { tdd: true } }).code, 'missing_method');
  assert.equal(store.read().tasks.worker, undefined);
  prepare('worker', 'preflight', assignment);
  await prompt('preflight', 'confirmed', action('worker'));
  await launch('worker', 'worker-thread');
  const { binding } = store.read().tasks.worker;
  assert.equal(store.methods('worker', binding, { tdd: true }).code, 'missing_method');
  const held = store.methods('worker', binding, { tdd: true, openTddSeam: true, nativeRequired: true });
  assert.equal(held.code, 'denied_capability');
  assert.equal(store.read().tasks.worker.acceptance, null);
  assert.equal(store.read().tasks.worker.result, null);
});

const releaseFacts = { twoAxisReview: false, devtools: false, materialRelease: false,
  validationRequired: false, mappingRequired: false, contractInputs: false, independentReview: false,
  userFacing: false, nodeCheck: true };

async function releaseFixture(t, runnerBody, { overrides = {}, task = 'verify', scopeId = 'library', candidate,
  claims, scopeDocument = value => JSON.stringify(value), expectHold } = {}) {
  const context = fixture(t, runnerBody, { candidate });
  const { file, prepare, action, prompt, launch, ready } = context;
  const { nodeCheck, ...releaseRequirements } = { ...releaseFacts, ...overrides };
  const scope = file('work-scope', 'scope.json', scopeDocument({ version: 1, scope: scopeId, releaseRequirements }));
  const build = file('behavior-build', 'build.txt', 'Exact standalone release candidate.');
  const approval = file('evidence', 'approval.txt', 'Existing approval of the work scope only.');
  const buildBasis = file('evidence', 'build-basis.txt', 'Identity of the build only.');
  prompt('plan', 'select', 'stage: verify-release');
  const prepared = prepare(task, 'plan', { stage: 'verify-release', mode: 'standalone', input: build, scope: scopeId,
    prerequisites: [{ artifact: scope, readiness: 'approved', evidence: approval }, { artifact: build, readiness: 'ready', evidence: buildBasis }],
    facts: claims });
  if (expectHold) return { ...context, prepared };
  assert.equal(prepared.status, 'waiting_launch');
  assert.deepEqual(prepared.context.facts, { ...releaseRequirements, nodeCheck });
  assert.match(action(task), /^inputs:/);
  prompt('plan', 'confirm', action(task));
  await launch(task, 'release');
  const output = file('release-evidence', 'release.txt', 'Pickup reminder release evidence.');
  const submission = ready(task, output, 'check-release', 'delivery_disposition');
  submission.content.facts = { ...releaseFacts, ...overrides, deliveryAuthority: true };
  return { ...context, submission, task };
}

for (const nodeCheck of [true, false]) {
  test(`F-02 failing pinned runner with nodeCheck=${nodeCheck} cannot close release`, async t => {
    const { command, store, submission, root } = await releaseFixture(t,
      "import test from 'node:test'; test('unmet release criterion', () => { throw Error('unmet release criterion'); });");
    submission.content.facts.nodeCheck = nodeCheck;
    const result = command('check', { submission });
    const task = store.read().tasks.verify;
    assert.notEqual(task.next?.destination, 'complete', JSON.stringify(result));
    assert.equal(task.acceptance, null);
    if (nodeCheck) {
      assert.equal(result.code, 'objective_check_failed');
      assert.equal(result.check.exitCode, 1);
      assert.match(readFileSync(join(root, result.check.output.path), 'utf8'), /unmet release criterion/);
    } else {
      assert.equal(result.status, 'blocked');
      assert.match(JSON.stringify(result), /nodeCheck/);
    }
  });
}

for (const shorthand of [false, true]) {
  test(`F-05 changed runner holds replay and ${shorthand ? 'shorthand' : 'qualified'} acceptance`, async t => {
    const { runner, store, command, prepare, launch, ready, file, stop, prompt, action, root } = fixture(t);
    prepare('framing');
    await launch('framing', 'execution');
    const submission = ready('framing', file('product-brief', 'brief.txt', 'Pickup reminder brief.'), 'passing');
    const checked = command('check', { submission });
    assert.equal(checked.status, 'waiting_acceptance');
    assert.equal(checked.check.tool, 'node-test');
    const revision = store.read().revision;
    assert.deepEqual(command('check', { submission }), { ...checked, replay: true });
    assert.equal(store.read().revision, revision);
    if (shorthand) rmSync(runner);
    else writeFileSync(runner, 'export {}; // runner replaced after the check');
    const replay = command('check', { submission });
    stop('execution', 'start');
    const status = command('native-status', { request: { task: 'framing' } });
    const pending = store.read().tasks.framing;
    const exact = `accept: framing ${status.revision} ${pending.gate.target}`;
    const accepted = prompt('execution', 'accept', shorthand ? 'I accept' : exact);
    const state = store.read();
    assert.deepEqual({ replay: replay.code ?? replay.status, accepted: Boolean(state.tasks.framing.acceptance) },
      { replay: 'runner_unavailable', accepted: false }, JSON.stringify(accepted));
    assert.match(accepted.systemMessage, /pinned Node test runner/i);
    assert.equal(status.ownerAction, null);
    assert.equal(status.ownerPrompt, null);
    assert.match(status.blocker, /pinned Node test runner/i);
    assert.match(status.revisionAction, /^revise: framing /);
    assert.deepEqual(Object.keys(state.tasks), ['framing']);
    assert.equal(state.tasks.framing.result, 'passing');
    assert.match(store.renderRecord('framing'), /Local sources stale or unavailable/);
    assert.equal(hash(readFileSync(join(root, checked.check.output.path))), checked.check.output.sha256);
  });
}

const releaseRunner = `
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
test('checks exact release candidate', () => {
  assert.equal(readFileSync(process.env.DAS_PILOT_RELEASE_CANDIDATE, 'utf8'), 'Exact standalone release candidate.');
});
`;

for (const materialRelease of [false, true]) {
  test(`F-02 ${materialRelease ? 'material delivery' : 'routine handoff'} waits for an exact owner decision`, async t => {
    const { command, store, submission, stop, prompt, action } = await releaseFixture(t, releaseRunner,
      { overrides: { materialRelease } });
    const checked = command('check', { submission });
    assert.equal(checked.status, 'waiting_acceptance');
    assert.equal(checked.code, 'release_authority_required');
    assert.equal(checked.material, materialRelease);
    assert.equal(checked.check.tool, 'node-test');
    assert.deepEqual(Object.values(store.read().receipts).filter(row => row.via === 'native-owner').map(row => row.type),
      ['confirm_inputs', 'grant']);
    assert.equal(store.read().tasks.verify.next, null);
    assert.equal(store.read().tasks.verify.acceptance, null);

    assert.match(stop('release', 'start').systemMessage, /^handoff: verify /);
    const ownerAction = command('native-status', { request: { task: 'verify' } }).ownerAction;
    assert.match(prompt('release', 'generic-short', 'I accept').systemMessage, /held/);
    assert.match(prompt('release', 'generic-exact', ownerAction.replace('handoff:', 'accept:')).systemMessage, /held/);
    assert.equal(store.read().tasks.verify.acceptance, null);
    const verb = materialRelease ? 'deliver' : 'handoff';
    const authorized = prompt('release', 'owner-release', action('verify').replace('handoff:', `${verb}:`));
    assert.equal(contentOf(authorized).recommendation, 'complete');
    const task = store.read().tasks.verify;
    assert.equal(task.status, 'completed');
    assert.equal(task.next.destination, 'complete');
    assert.equal(task.acceptance.releaseAction, verb);
    assert.equal(task.acceptance.result, submission.operation);
    assert.equal(store.read().receipts[task.acceptance.event].via, 'native-owner');
  });
}

test('F-02 release decision targets reject another task, scope, or candidate', async t => {
  const main = await releaseFixture(t, releaseRunner);
  assert.equal(main.command('check', { submission: main.submission }).status, 'waiting_acceptance');
  main.stop('release', 'start');
  for (const [field, options] of [
    ['task', { task: 'other-task' }],
    ['scope', { scopeId: 'other-scope' }],
    ['candidate', { candidate: 'b'.repeat(64) }],
  ]) {
    const foreign = await releaseFixture(t, releaseRunner, options);
    assert.equal(foreign.command('check', { submission: foreign.submission }).status, 'waiting_acceptance');
    foreign.stop('release', 'start');
    const target = foreign.action(foreign.task).split(' ').at(-1);
    const action = main.action('verify');
    assert.notEqual(action.split(' ').at(-1), target, field);
    const borrowed = action.replace(/[a-f0-9]{64}$/, target);
    assert.match(main.prompt('release', `foreign-${field}`, borrowed).systemMessage, /held/);
    assert.equal(main.store.read().tasks.verify.acceptance, null, field);
    assert.equal(main.store.read().tasks.verify.next, null, field);
  }
  assert.equal(contentOf(main.prompt('release', 'exact', main.action('verify'))).recommendation, 'complete');
});

test('F-02 holds missing independent review and removal of a bound requirement', async t => {
  const review = await releaseFixture(t, releaseRunner, { overrides: { independentReview: true } });
  const held = review.command('check', { submission: review.submission });
  assert.equal(held.code, 'release_review_held');
  assert.match(held.action, /independently observed review/);
  review.submission.content.facts.independentReview = false;
  const changed = review.command('check', { submission: review.submission });
  assert.equal(changed.code, 'workflow_evidence_held');
  assert.match(changed.evidence, /conflicting fact independentReview/);
  assert.equal(review.store.read().tasks.verify.result, null);

  const { submission } = review;
  Object.assign(submission.content, { outcome: 'route', routes: ['gate_unavailable'], outputs: [],
    reason: 'The independent review receipt has yet to arrive.' });
  submission.content.facts.independentReview = true;
  assert.equal(review.command('check', { submission }).status, 'blocked');
  assert.equal(review.store.read().tasks.verify.next.destination, 'blocked');
  assert.equal(review.store.read().tasks.verify.result, submission.operation);
});

test('F-02 typed review obligations are bound before preparation and cannot be revised through pilot methods', async t => {
  const conflict = await releaseFixture(t, releaseRunner, { overrides: { independentReview: true },
    claims: { independentReview: false }, expectHold: true });
  assert.equal(conflict.prepared.code, 'release_scope_conflict');
  assert.equal(conflict.prepared.evidence, 'independentReview');
  assert.equal(conflict.store.read().tasks.verify, undefined);

  for (const scopeDocument of [
    value => JSON.stringify({ ...value, scope: 'another-scope' }),
    value => JSON.stringify(value).replace('"independentReview":false,', ''),
    value => JSON.stringify(value).replace('"independentReview":false', '"independentReview":true,"independentReview":false'),
  ]) {
    const unbound = await releaseFixture(t, releaseRunner, { scopeDocument, expectHold: true });
    assert.equal(unbound.prepared.code, 'release_scope_unresolved');
    assert.equal(unbound.store.read().tasks.verify, undefined);
  }

  const { command, store, submission } = await releaseFixture(t, releaseRunner, { overrides: { independentReview: true } });
  const changed = command('methods', { task: 'verify', binding: submission.binding, facts: { independentReview: false } });
  assert.equal(changed.code, 'release_scope_conflict');
  assert.equal(store.read().tasks.verify.nativeFacts, undefined);
  assert.equal(command('check', { submission }).code, 'release_review_held');
});

test('F-02 approved work-scope review cannot be downgraded by preparation flags', async t => {
  const { store, prepare, file, prompt, launch, action, command, ready, stop } = fixture(t, releaseRunner);
  const build = file('behavior-build', 'build.txt', 'Exact standalone release candidate.');
  const scope = file('work-scope', 'scope.txt', 'This exact scope requires independent review.');
  const evidence = file('evidence', 'approval.txt', 'Owner approval of this scope and exact candidate.');
  prompt('plan', 'select', 'stage: verify-release');
  const prepared = prepare('verify', 'plan', { stage: 'verify-release', mode: 'standalone', input: build,
    facts: releaseFacts, prerequisites: [
      { artifact: scope, readiness: 'approved', evidence },
      { artifact: build, readiness: 'ready', evidence },
    ] });
  if (prepared.status === 'waiting_launch') {
    prompt('plan', 'confirm', action('verify'));
    await launch('verify', 'release');
    const submission = ready('verify', file('release-evidence', 'release.txt', 'Release verification.'), 'review-probe', 'delivery_disposition');
    submission.content.facts = { ...releaseFacts, deliveryAuthority: true };
    command('check', { submission });
    stop('release', 'start');
    const handoff = action('verify');
    if (handoff) prompt('release', 'handoff', handoff);
  }
  assert.notEqual(store.read().tasks.verify?.next?.destination, 'complete');
  assert.equal(prepared.code, 'release_scope_unresolved');
});

test('F-05 identical same-stage feedback replays its receipt without claiming a passing check', async t => {
  const { store, prepare, file, prompt, launch, action, command, ready } = fixture(t);
  const scope = file('work-scope', 'scope.txt', 'Assemble the scoped runtime prototype.');
  const ux = { ...file('selected-ux', 'ux.txt', 'Approved UX.'), basis: 'b'.repeat(64) };
  const evidence = file('evidence', 'approval.txt', 'Existing approved scope and UX.');
  prompt('plan', 'select', 'stage: construct-experience');
  prepare('construct', 'plan', { stage: 'construct-experience', mode: 'runtime', input: scope, facts: {},
    prerequisites: [scope, ux].map(artifact => ({ artifact, readiness: 'approved', evidence })) });
  prompt('plan', 'confirm', action('construct'));
  await launch('construct', 'execution');
  const submission = ready('construct', scope, 'feedback', 'local_defect');
  Object.assign(submission.content, { outcome: 'route', outputs: [], facts: {},
    reason: 'The prototype needs a local correction.' });
  const result = command('check', { submission });
  assert.equal(result.status, 'running');
  const state = store.read();
  assert.equal(state.tasks.construct.result, null);
  assert.deepEqual(command('check', { submission }), { ...result, replay: true });
  assert.equal(result.check.exitCode, undefined);
  assert.equal(store.read().revision, state.revision);
});

function rewriteFixtureCheckpoint(root, modify) {
  const path = join(root, '.das-pilot', 'checkpoint.json');
  const envelope = JSON.parse(readFileSync(path, 'utf8'));
  modify(envelope.state);
  writeFileSync(path, JSON.stringify({ state: envelope.state, sha256: digest(envelope.state) }));
}

test('F-05 unchanged check replay spawns no runner and permits current owner acceptance', async t => {
  const { root, store, command, prepare, launch, ready, file, stop, prompt } = fixture(t);
  prepare('framing');
  await launch('framing', 'execution');
  const submission = ready('framing', file('product-brief', 'brief.txt', 'Pickup reminder brief.'), 'passing');
  const trace = join(root, 'spawn-count.txt');
  const preload = file('evidence', 'trace.cjs', `
const cp = require('node:child_process');
const { appendFileSync } = require('node:fs');
const spawn = cp.spawnSync;
cp.spawnSync = (...args) => {
  appendFileSync(${JSON.stringify(trace)}, 'spawn\\n');
  return spawn(...args);
};
require('node:module').syncBuiltinESMExports();
`);
  const nodeOptions = `--require="${join(root, preload.path)}"`;
  const checked = command('check', { submission }, [], nodeOptions);
  const revision = store.read().revision;
  assert.equal(checked.status, 'waiting_acceptance');
  assert.deepEqual(command('check', { submission }, [], nodeOptions), { ...checked, replay: true });
  assert.equal(readFileSync(trace, 'utf8'), 'spawn\n');
  assert.equal(store.read().revision, revision);
  stop('execution', 'start');
  assert.equal(contentOf(prompt('execution', 'accept', 'I accept')).recommendation, 'ux-definition');
  assert.ok(store.read().tasks.framing.acceptance);
});

for (const [binding, change, code] of [
  ['prerequisite', ({ root }) => writeFileSync(join(root, 'idea.txt'), 'Changed input'), 'stale_check_artifact'],
  ['result evidence', ({ root }) => rmSync(join(root, 'source.txt')), 'stale_check_artifact'],
  ['check output', ({ root, checked }) => writeFileSync(join(root, checked.check.output.path), 'Changed TAP'), 'stale_check_artifact'],
  ['contract', ({ root }) => rewriteFixtureCheckpoint(root, state => {
    state.tasks.framing.contract = 'd'.repeat(64);
  }), 'stale_contract'],
  ['runtime', ({ root }) => rewriteFixtureCheckpoint(root, state => {
    state.receipts.passing.executionCheck.identity.runner.runtime.versions.node = '99.0.0';
  }), 'stale_check_runtime'],
  ['legacy Node receipt', ({ root }) => rewriteFixtureCheckpoint(root, state => {
    delete state.receipts.passing.executionCheck.identity;
  }), 'check_identity_unavailable'],
]) {
  test(`F-05 ${binding} freshness is enforced for replay and qualified acceptance`, async t => {
    const context = fixture(t);
    const { store, command, prepare, launch, ready, file, stop, prompt, action } = context;
    prepare('framing');
    await launch('framing', 'execution');
    const submission = ready('framing', file('product-brief', 'brief.txt', 'Pickup reminder brief.'), 'passing');
    const checked = command('check', { submission });
    assert.equal(checked.status, 'waiting_acceptance');
    stop('execution', 'start');
    const acceptance = action('framing');
    change({ ...context, checked });
    const replay = command('check', { submission });
    assert.equal(replay.code, code);
    assert.match(prompt('execution', 'accept', acceptance).systemMessage, new RegExp(code));
    assert.equal(store.read().tasks.framing.acceptance, null);
    assert.equal(store.read().receipts.passing.record.kind, 'result');
    if (binding === 'legacy Node receipt') {
      const revise = acceptance.replace('accept:', 'revise:');
      prompt('execution', 'revise', `${revise}\nRecheck the current brief.`);
      assert.equal(store.read().tasks.framing.status, 'running');
      assert.equal(store.read().tasks.framing.binding.turn, 'revise');
      const fresh = ready('framing', submission.content.outputs[0], 'fresh');
      assert.equal(command('check', { submission: fresh }).status, 'waiting_acceptance');
      stop('execution', 'revise');
      prompt('execution', 'fresh-accept', action('framing'));
      assert.equal(store.read().tasks.framing.acceptance.result, 'fresh');
      assert.equal(store.read().receipts.passing.record.kind, 'result');
    }
  });
}

test('F-05 stale managed check holds a proposed successor and its reserved launch', async t => {
  const { root, runner, store, command, prepare, launch, ready, file, stop, prompt, action } = fixture(t);
  const original = readFileSync(runner);
  prepare('framing');
  await launch('framing', 'execution');
  const submission = ready('framing', file('product-brief', 'brief.txt', 'Pickup reminder brief.'), 'passing');
  assert.equal(command('check', { submission }).status, 'waiting_acceptance');
  stop('execution', 'start');
  prompt('execution', 'accept', action('framing'));
  const { assignment } = command('next', { task: 'framing' });
  prepare('ux', null, { ...assignment, facts });
  const start = action('ux');
  rmSync(runner);
  assert.equal(command('next', { task: 'framing' }).code, 'runner_unavailable');
  assert.equal(prepare('other-ux', null, { ...assignment, facts }).code, 'runner_unavailable');
  assert.match(prompt('ux-thread', 'held-launch', start).systemMessage, /runner_unavailable/);
  assert.equal(store.read().tasks.ux.grant, null);
  assert.equal(store.read().tasks['other-ux'], undefined);
  const [saved] = command('accepted', { task: 'framing' });
  assert.equal(readFileSync(join(root, saved.path), 'utf8'), 'Pickup reminder brief.');
  writeFileSync(runner, original);
  assert.equal(contentOf(prompt('ux-thread', 'restored-launch', start)).task, 'ux');
});

test('F-05 current and legacy readback receipts are independent of an unused Node runner', async t => {
  const { root, runner, store, command, prepare, launch, file, ready } = fixture(t);
  const input = file('maintenance-input', 'maintenance.txt', 'Inspect the existing product docs.');
  const maintenance = { unresolvedFailure: false, devtools: false, materialDecision: false };
  rmSync(runner);
  prepare('maintenance', null, { stage: 'maintenance', mode: 'maintenance', input,
    prerequisites: [{ artifact: input, readiness: 'ready' }], facts: maintenance });
  await launch('maintenance', 'inspect');
  const submission = ready('maintenance', file('maintenance-report', 'report.txt', 'Checked the docs.'), 'readback', 'verified_closeout');
  submission.content.facts = maintenance;
  const checked = command('check', { submission });
  assert.equal(checked.status, 'completed');
  assert.equal(checked.check.tool, 'artifact-readback');
  assert.deepEqual(command('check', { submission }), { ...checked, replay: true });
  rewriteFixtureCheckpoint(root, state => { delete state.receipts.readback.executionCheck.identity; });
  assert.deepEqual(command('check', { submission }), { ...checked, replay: true });
  assert.equal(command('next', { task: 'maintenance' }).status, 'completed');
  assert.equal(store.read().tasks.maintenance.next.destination, 'complete');
});

async function grillingFixture(t) {
  const context = fixture(t);
  const { root, store, prepare, launch, submitHook, event, prompt, action, command, ready, file, idea } = context;
  cpSync(fileURLToPath(new URL('./fixtures/pilot-originals/', import.meta.url)), join(root, '.agents/skills'), { recursive: true });
  cpSync(fileURLToPath(new URL('../workflow/integrations/selected-skills-lock.json', import.meta.url)), join(root, '.workflow-skills-lock.json'));
  const prepared = prepare('framing', null, { track: 'greenfield' });
  assert.equal(prepared.context.methods[0].id, 'grilling');
  await launch('framing', 'execution');
  const original = join(root, prepared.context.methods[0].path);
  const post = (path = original, response = readFileSync(path, 'utf8'), thread = 'execution', call = 'call-grilling') =>
    event('PostToolUse', thread, { turn_id: 'start', tool_name: 'Bash', tool_use_id: call,
      tool_input: { command: `/bin/cat '${path}'` }, tool_response: response });
  const roundQuestion = '❓ **Q1** - **Audience**: Should the first slice serve librarians?\n\n➡️ Yes. Start with the circulation desk.';
  const methodOutput = file('evidence', 'grilling.json', JSON.stringify({ version: 1, rounds: ['audience'],
    frontier: [], factLookups: 'none', designTree: 'Audience → librarians at the circulation desk.' }));
  const confirmation = `Confirm shared understanding of the settled design tree in ${methodOutput.path} @ ${methodOutput.revision} (SHA-256 ${methodOutput.sha256}).`;
  function ask(operation, question, step, sources, choice, displayed = question) {
    const state = store.read();
    command('record', { submission: { kind: 'decision', operation, task: 'framing', expectedRevision: state.revision,
      binding: state.tasks.framing.binding, content: { scope: 'library', question,
        alternatives: [choice, 'Revise'], recommendation: choice, reasons: 'Resolve the current discovery frontier.',
        proposedOutcome: choice, sources, methodFacts: facts, methodStep: step } } });
    return submitHook(event('Stop', 'execution', { turn_id: state.tasks.framing.binding.turn, stop_hook_active: false,
      last_assistant_message: displayed }));
  }
  function decision(operation, question, step, sources, choice, displayed = question, interpreted = false) {
    ask(operation, question, step, sources, choice, displayed);
    if (interpreted) {
      const turn = `answer-${operation}`;
      const { answerMessage } = contentOf(prompt('execution', turn, 'I heard the proposal.'));
      return command('record', { submission: { kind: 'answer', task: 'framing', operation: 'interpret-confirmation',
        expectedRevision: store.read().revision, binding: { thread: 'execution', turn },
        content: { request: operation, message: answerMessage.ref, choice } } });
    }
    const body = step === 'grilling_round' ? `Q1: ${choice}` : choice;
    const answer = `answer: framing ${store.read().revision} ${operation}\n${body}`;
    return prompt('execution', `answer-${operation}`, answer);
  }
  function result(decisionRefs = ['audience', 'shared']) {
    const submission = ready('framing', file('product-brief', 'framing.txt', 'Pickup reminder service for librarians.'), 'framing-result');
    submission.content.methods.grilling = methodOutput;
    submission.content.decisionRefs = decisionRefs;
    return submission;
  }
  return { ...context, original, post, ask, decision, result, roundQuestion, confirmation, methodOutput, idea };
}

test('F-01 observed Grilling passes the packaged check and keeps each owner gate distinct', async t => {
  const run = await grillingFixture(t);
  const { store, command, submitHook, post, decision, roundQuestion, confirmation, methodOutput, idea, result, stop, prompt, action } = run;
  const read = post();
  submitHook(read);
  const revision = store.read().revision;
  assert.deepEqual(submitHook(read), {});
  assert.equal(store.read().revision, revision);
  decision('audience', roundQuestion, 'grilling_round', [idea], 'Yes');
  decision('shared', confirmation, 'grilling_confirmation', [methodOutput], 'Confirm shared understanding');
  const submission = result();
  const checked = command('check', { submission });
  assert.equal(checked.status, 'waiting_acceptance', JSON.stringify(checked));
  assert.equal(checked.check.exitCode, 0);
  assert.equal(store.read().tasks.framing.acceptance, null);
  assert.deepEqual(command('check', { submission }), { ...checked, replay: true });
  const state = store.read();
  const record = state.receipts[submission.operation].record;
  const [proof] = state.receipts[record.body.observation].record.body.methods;
  assert.equal(proof.activation, 'unknown');
  assert.equal(proof.read, 'complete');
  assert.equal(proof.companions, 'inapplicable');
  assert.equal(proof.native.exchanges.length, 2);
  assert.equal(state.receipts[proof.native.delivery].hook.kind, 'UserPromptSubmit');
  assert.equal(state.receipts[proof.native.reads[0]].via, 'native-runtime');
  const audit = command('audit', { task: 'framing' });
  assert.deepEqual(audit.methods.observed[0].methods, ['grilling']);
  assert.deepEqual(audit.methods.observed[0].interviews[0], { method: 'grilling', ...proof.native });
  for (const exchange of proof.native.exchanges) {
    assert.equal(state.receipts[exchange.shown].hook.kind, 'Stop');
    assert.equal(state.receipts[exchange.answer].via, 'native-owner');
  }
  stop('execution', 'answer-shared');
  assert.equal(contentOf(prompt('execution', 'accept-method-result', action('framing'))).recommendation, 'ux-definition');
  const next = command('next', { task: 'framing' });
  assert.equal(next.launch, 'separate_grant');
  run.prepare('ux', null, { ...next.assignment, facts });
  assert.equal(store.read().tasks.ux.grant, null);
});

function finishGrilling(run, options = {}) {
  run.decision('audience', run.roundQuestion, 'grilling_round', [run.idea], 'Yes', options.displayed);
  return run.decision('shared', run.confirmation, 'grilling_confirmation', [run.methodOutput],
    'Confirm shared understanding', run.confirmation, options.interpreted);
}

function assertGrillingHeld(run, code, submission = run.result()) {
  const held = run.command('check', { submission });
  assert.equal(held.code, code, JSON.stringify(held));
  assert.equal(held.status, 'blocked');
  assert.equal(held.check, undefined);
  const state = run.store.read();
  assert.equal(state.tasks.framing.result, null);
  assert.equal(state.tasks.framing.acceptance, null);
  assert.equal(state.receipts[submission.operation], undefined);
  assert.deepEqual(Object.keys(state.tasks), ['framing']);
}

for (const kind of ['missing', 'partial', 'global copy', 'wrong thread', 'wrong turn']) {
  test(`F-01 ${kind} method read cannot certify Grilling`, async t => {
    const run = await grillingFixture(t);
    if (kind === 'partial') {
      const response = run.submitHook(run.post(run.original, readFileSync(run.original, 'utf8').slice(0, 100)));
      assert.match(response.systemMessage, /native_method_read_incomplete/);
    } else if (kind === 'global copy') {
      const copy = join(run.root, 'global-copy', 'grilling', 'SKILL.md');
      mkdirSync(dirname(copy), { recursive: true });
      cpSync(run.original, copy);
      run.submitHook(run.post(copy));
    } else if (kind === 'wrong thread') {
      run.submitHook(run.post(run.original, undefined, 'unrelated'));
    } else if (kind === 'wrong turn') {
      run.submitHook({ ...run.post(), turn_id: 'other-turn' });
    }
    finishGrilling(run);
    assertGrillingHeld(run, 'native_method_read_missing');
  });
}

test('F-01 read replay conflicts are held without replacing the original observation', async t => {
  const run = await grillingFixture(t);
  assert.deepEqual(run.submitHook(run.post()), {});
  const revision = run.store.read().revision;
  const conflict = run.submitHook(run.post(run.original, 'Different bytes for the same tool call'));
  assert.match(conflict.systemMessage, /native_method_observation_conflict/);
  assert.equal(run.store.read().revision, revision);
  finishGrilling(run);
  assert.equal(run.command('check', { submission: run.result() }).status, 'waiting_acceptance');
});

test('F-01 only displayed questions and exact owner answers can establish the interview', async t => {
  const hidden = await grillingFixture(t);
  hidden.submitHook(hidden.post());
  const rejected = hidden.decision('audience', hidden.roundQuestion, 'grilling_round', [hidden.idea], 'Yes',
    'A model summary of a question the owner did not see.');
  assert.match(rejected.systemMessage, /native_method_question_not_displayed/);
  assert.equal(hidden.action('framing'), null);
  assert.equal(hidden.store.read().tasks.framing.status, 'waiting_input');
  assert.deepEqual(hidden.store.read().tasks.framing.responses, []);
  const redisplay = contentOf(hidden.prompt('execution', 'redisplay', 'Show the pending question.'));
  assert.equal(redisplay.ownerPrompt, undefined);
  assert.match(redisplay.answerAction, /exact recorded Grilling question/);
  const shown = hidden.submitHook(hidden.event('Stop', 'execution', {
    turn_id: 'redisplay', stop_hook_active: false, last_assistant_message: hidden.roundQuestion,
  }));
  assert.equal(shown.systemMessage, 'Answer the questions in your own words.');
  hidden.prompt('execution', 'retry-answer', `answer: framing ${hidden.store.read().revision} audience\nQ1: Yes`);
  assert.deepEqual(hidden.store.read().tasks.framing.responses[0].roundAnswers, { Q1: 'Yes' });
  hidden.decision('shared', hidden.confirmation, 'grilling_confirmation', [hidden.methodOutput], 'Confirm shared understanding');
  assert.equal(hidden.command('check', { submission: hidden.result() }).status, 'waiting_acceptance');

  const model = await grillingFixture(t);
  model.submitHook(model.post());
  assert.equal(finishGrilling(model, { interpreted: true }).code, 'native_method_confirmation_ambiguous');
  assert.equal(model.store.read().tasks.framing.status, 'waiting_input');
  assert.equal(model.store.read().tasks.framing.responses.length, 1);
  assert.equal(model.command('check', { submission: model.result() }).code, 'approval_wait');
  assert.equal(model.store.read().tasks.framing.acceptance, null);

  const absent = await grillingFixture(t);
  absent.submitHook(absent.post());
  absent.decision('audience', absent.roundQuestion, 'grilling_round', [absent.idea], 'Yes');
  assertGrillingHeld(absent, 'native_method_exchange_missing', absent.result(['audience']));
});

test('F-01 requires a distinct owner answer to every displayed question before resuming', async t => {
  const run = await grillingFixture(t);
  run.submitHook(run.post());
  const question = run.roundQuestion + '\n\n---\n\n❓ **Q2** - **Retention**: Retain history?\n\n➡️ No. Discard it.';
  const partial = run.decision('audience', question, 'grilling_round', [run.idea], 'Yes');
  assert.match(partial.systemMessage, /native_method_round_incomplete/);
  assert.equal(run.store.read().tasks.framing.status, 'waiting_input');
  assert.deepEqual(run.store.read().tasks.framing.responses, []);
  const answer = body => `answer: framing ${run.store.read().revision} audience\n${body}`;
  const duplicate = run.prompt('execution', 'duplicate-answer', answer('Q1: Yes\nQ1: No'));
  assert.match(duplicate.systemMessage, /native_method_round_incomplete/);
  const deferred = run.prompt('execution', 'deferred-answer', answer('Q1: Yes\nQ2: deferred'));
  assert.match(deferred.systemMessage, /native_method_round_incomplete/);
  assert.equal(run.store.read().tasks.framing.status, 'waiting_input');
  run.prompt('execution', 'complete-answer', answer('Q1: Yes\nQ2: No'));
  const task = run.store.read().tasks.framing;
  assert.equal(task.status, 'running');
  assert.deepEqual(task.responses[0].roundAnswers, { Q1: 'Yes', Q2: 'No' });
  run.decision('shared', run.confirmation, 'grilling_confirmation', [run.methodOutput], 'Confirm shared understanding');
  assert.equal(run.command('check', { submission: run.result() }).status, 'waiting_acceptance');
});

test('F-01 ordinary replies settle questions across turns and confirm the report without commands', async t => {
  const run = await grillingFixture(t);
  run.submitHook(run.post());
  const question = run.roundQuestion + '\n\n---\n\n❓ **Q2** - **Retention**: Retain history?\n\n➡️ No. Discard it.';
  const shown = run.ask('audience', question, 'grilling_round', [run.idea], 'Yes');
  assert.equal(shown.systemMessage, 'Answer the questions in your own words.');
  const status = run.command('native-status', { request: { task: 'framing' } });
  assert.equal(status.ownerAction, null);
  assert.equal(status.ownerPrompt, 'Answer the questions in your own words.');
  function observe(turn, text) {
    const packet = contentOf(run.prompt('execution', turn, text));
    const { ref: message, request } = packet.answerMessage;
    return { packet, record: (meaning, operation = turn) => run.command('record', { submission: {
      kind: 'answer', operation, task: 'framing', expectedRevision: run.store.read().revision,
      binding: { thread: 'execution', turn }, content: { request, message, ...meaning },
    } }) };
  }
  const first = observe('first-reply', 'Начнём с библиотекарей.');
  assert.deepEqual(first.packet.pendingQuestions, ['Q1', 'Q2']);
  assert.throws(() => first.record({ roundAnswers: { Q2: 'Историю не храним.' } }), /verbatim/);
  assert.throws(() => first.record({ roundAnswers: { Q1: 'Начнём с библиотекарей', Q2: 'библиотекарей.' } }), /nonoverlapping/);
  assert.equal(first.record({ roundAnswers: { Q1: 'Начнём с библиотекарей.' } }).receipt.status, 'waiting_input');
  assert.throws(() => first.record({ roundAnswers: { Q2: 'Начнём с библиотекарей.' } }, 'reused-message'), /current native user message/);
  run.stop('execution', 'first-reply');
  const second = observe('second-reply', 'Историю не храним.');
  assert.deepEqual(second.packet.pendingQuestions, ['Q2']);
  assert.equal(second.record({ roundAnswers: { Q2: 'Историю не храним.' } }).receipt.status, 'running');
  const answers = run.store.read().tasks.framing.responses;
  assert.deepEqual(answers.map(answer => answer.roundAnswers), [{ Q1: 'Начнём с библиотекарей.' }, { Q2: 'Историю не храним.' }]);
  assert.deepEqual(answers.map(answer => answer.roundComplete), [false, true]);
  run.ask('shared', run.confirmation, 'grilling_confirmation', [run.methodOutput], 'Confirm shared understanding');
  const uncertain = observe('uncertain', 'Я пока не уверен.');
  assert.equal(uncertain.record({ choice: 'Confirm shared understanding' }).code, 'native_method_confirmation_ambiguous');
  run.stop('execution', 'uncertain');
  const confirmed = observe('confirmed', 'Да, подтверждаю отчёт.');
  assert.equal(confirmed.record({ choice: 'Confirm shared understanding' }).receipt.status, 'running');
  const submission = run.result();
  const checked = run.command('check', { submission });
  assert.equal(checked.status, 'waiting_acceptance', JSON.stringify(checked));
  assert.equal(run.store.read().tasks.framing.acceptance, null);
  assert.deepEqual(run.command('check', { submission }), { ...checked, replay: true });
});

test('F-01 a changed report or pinned method cannot reuse a confirmation or passing receipt', async t => {
  const run = await grillingFixture(t);
  run.submitHook(run.post());
  finishGrilling(run);
  const submission = run.result();
  const bytes = readFileSync(join(run.root, run.methodOutput.path));
  const different = run.file('evidence', run.methodOutput.path, 'A different design tree.', 'r2');
  assertGrillingHeld(run, 'native_method_output_mismatch',
    { ...submission, content: { ...submission.content, methods: { grilling: different } } });
  writeFileSync(join(run.root, run.methodOutput.path), bytes);
  const checked = run.command('check', { submission });
  assert.equal(checked.status, 'waiting_acceptance');
  run.stop('execution', 'answer-shared');
  const owner = run.action('framing');
  // Grilling has no operational companions. Even its pinned UI metadata is part of the reviewed package.
  writeFileSync(join(dirname(run.original), 'agents', 'openai.yaml'), 'changed after validation');
  assert.equal(run.command('check', { submission }).code, 'unverified_method');
  assert.match(run.prompt('execution', 'stale-method', owner).systemMessage, /unverified_method/);
  assert.equal(run.store.read().tasks.framing.acceptance, null);
});

test('F-01 a replacement task cannot consume an old assignment read', async t => {
  const run = await grillingFixture(t);
  run.submitHook(run.post());
  run.stop('execution', 'start');
  run.prompt('execution', 'cancel', `cancel: framing ${run.store.read().revision}\nRetire the old assignment.`);
  assert.equal(run.store.read().tasks.framing.status, 'cancelled');
  run.prepare('replacement', null, { track: 'greenfield' });
  await run.launch('replacement', 'replacement-thread');
  const revision = run.store.read().revision;
  assert.deepEqual(run.submitHook(run.post()), {});
  assert.equal(run.store.read().revision, revision);
  const submission = run.ready('replacement', run.file('product-brief', 'replacement.txt', 'Pickup reminder, revised.'), 'replacement-result');
  submission.content.methods.grilling = run.methodOutput;
  assert.equal(run.command('check', { submission }).code, 'native_method_read_missing');
  assert.equal(run.store.read().tasks.replacement.result, null);
  assert.equal(run.store.read().tasks.replacement.acceptance, null);
});

for (const openTddSeam of [false, true]) {
  test(`F-01 ${openTddSeam ? 'open' : 'settled'} TDD seam requires signals beyond Bash output`,
    { skip: !process.env.DAS_TEST_MANAGED_ORIGINALS && 'Set DAS_TEST_MANAGED_ORIGINALS to a reviewed managed seed' }, async t => {
      const { root, store, command, file, prepare, prompt, launch, action, ready, event, submitHook } = fixture(t);
      const seed = process.env.DAS_TEST_MANAGED_ORIGINALS;
      cpSync(join(seed, '.agents', 'skills'), join(root, '.agents', 'skills'), { recursive: true });
      cpSync(join(seed, '.workflow-skills-lock.json'), join(root, '.workflow-skills-lock.json'));
      const scope = file('work-scope', 'scope.txt', 'Implement a bounded library changeset.');
      const contract = file('engineering-contract', 'contract.txt', 'One exact public test seam.');
      const basis = file('behavior-basis', 'basis.txt', 'Approved behavior.');
      const evidence = file('evidence', 'approval.txt', 'Existing approval for the fixture inputs.');
      const tddFacts = { tdd: true, openTddSeam, unresolvedFailure: false, devtools: false, nodeCheck: true };
      prompt('plan', 'select', 'stage: implement-behavior');
      const prepared = prepare('behavior', 'plan', { stage: 'implement-behavior', mode: 'unit', input: contract,
        prerequisites: [scope, contract, basis].map(artifact => ({ artifact, evidence,
          readiness: artifact === contract ? 'ready' : 'approved' })), facts: tddFacts });
      assert.equal(prepared.status, 'waiting_launch');
      assert.deepEqual(prepared.context.methods.map(item => item.id), openTddSeam ? ['tdd', 'codebase-design'] : ['tdd']);
      prompt('plan', 'confirm', action('behavior'));
      await launch('behavior', 'implementation');
      const revision = store.read().revision;
      const tool = (call, commandText, output) => submitHook(event('PostToolUse', 'implementation',
        { turn_id: 'start', tool_name: 'Bash', tool_use_id: call, tool_input: { command: commandText }, tool_response: output }));
      for (const [index, locator] of prepared.context.methods.flatMap(method => [method, ...method.companions]).entries()) {
        const path = join(root, locator.path);
        assert.deepEqual(tool(`read-${index}`, `/bin/cat '${path}'`, readFileSync(path, 'utf8')), {});
      }

      writeFileSync(join(root, 'seam.test.mjs'), "import test from 'node:test'; import assert from 'node:assert/strict'; import value from './behavior.mjs'; test('public behavior', () => assert.equal(value, 1));");
      for (const [value, phase] of [[0, 'red'], [1, 'green']]) {
        writeFileSync(join(root, 'behavior.mjs'), `export default ${value};`);
        const check = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'seam.test.mjs'], { cwd: root,
          encoding: 'utf8', timeout: 5000, env: { LC_ALL: 'C' } });
        assert.equal(check.status, phase === 'red' ? 1 : 0, check.stdout + check.stderr);
        assert.match(check.stdout, phase === 'red' ? /not ok 1 - public behavior/ : /ok 1 - public behavior/);
        assert.deepEqual(tool(phase, 'node --test --test-reporter=tap seam.test.mjs', check.stdout), {});
      }
      assert.equal(store.read().revision, revision);
      const submission = ready('behavior', file('behavior-build', 'build.txt', 'Pickup reminder behavior.'), 'tdd-result', 'join_required');
      submission.content.facts = tddFacts;
      submission.content.methods = Object.fromEntries(prepared.context.methods.map(({ id }) => [
        id, file('evidence', `${id}.txt`, 'Model explanation of the reported method actions.'),
      ]));
      const result = command('check', { submission });
      assert.equal(result.code, openTddSeam ? 'native_nested_skill_unobserved' : 'native_tdd_execution_unobserved');
      if (!openTddSeam) {
        const companion = prepared.context.methods[0].companions.find(file => file.path.endsWith('/tests.md'));
        writeFileSync(join(root, companion.path), 'changed companion');
        assert.equal(command('check', { submission }).code, 'unverified_method');
      }
      assert.equal(store.read().tasks.behavior.result, null);
      assert.equal(store.read().tasks.behavior.acceptance, null);
      assert.equal(store.read().receipts['tdd-result'], undefined);
    });
}

function relocationFixture(t) {
  const f = fixture(t);
  const privateRoot = join(f.root, '..', 'private-runtime');
  mkdirSync(privateRoot, { mode: 0o700 });
  const canonical = join(f.root, '.das-pilot', 'checkpoint.json');
  const request = () => ({ action: 'migrate', authorization: {
    project: 'library', product: f.root, sourceSha256: hash(readFileSync(canonical)),
  } });
  const relocate = data => f.command('private', data, [privateRoot, 'relocate']);
  return { ...f, canonical, privateRoot, request, relocate };
}

test('native relocation preserves exact accepted history, dependencies, pending questions and replay', async t => {
  const f = relocationFixture(t);
  f.prepare('original');
  await f.launch('original', 'original-thread');
  const first = f.file('product-brief', 'brief-v1.txt', 'Pickup reminder: preserve accepted history.');
  const checked = f.command('check', { submission: f.ready('original', first, 'first-result') });
  assert.equal(checked.status, 'waiting_acceptance');
  f.stop('original-thread', 'start');
  f.prompt('original-thread', 'accept', f.action('original'));

  f.prepare('revision', null, { revisit: 'original' });
  await f.launch('revision', 'revision-thread');
  const second = f.file('product-brief', 'brief-v2.txt', 'Pickup reminder: refine the approved scope.', 'r2');
  assert.equal(f.command('check', { submission: f.ready('revision', second, 'second-result') }).status, 'waiting_acceptance');
  f.stop('revision-thread', 'start');
  f.prompt('revision-thread', 'accept', f.action('revision'));

  f.prepare('ux', null, { stage: 'ux-definition', predecessor: 'revision', input: second });
  await f.launch('ux', 'ux-thread');
  f.store.record({ kind: 'decision', task: 'ux', operation: 'audience', expectedRevision: f.store.read().revision,
    binding: f.store.read().tasks.ux.binding, content: { scope: 'library', question: 'Who receives the pickup reminder?',
      alternatives: ['Borrower', 'Librarian'], recommendation: 'Borrower', reasons: 'Direct notification.',
      proposedOutcome: 'Borrower', sources: [second], methodFacts: facts } });
  f.stop('ux-thread', 'start');
  const ended = f.event('SessionEnd', 'ux-thread', { reason: 'other', transcript_path: join(f.root, 'fixture-rollout.jsonl') });
  f.submitHook(ended);
  const before = f.store.read();
  const nativeBytes = readFileSync(f.canonical);
  const request = f.request();
  assert.equal(f.relocate(request).status, 'migrated');
  const moved = openNativeCheckpoint(f.root, { privateRoot: f.privateRoot });
  assert.deepEqual(moved.read(), before);
  assert.deepEqual(readFileSync(join(f.privateRoot, '.das-pilot', 'checkpoint.json')), nativeBytes);
  assert.equal(moved.acceptedArtifacts('original')[0].artifact.sha256, first.sha256);
  assert.equal(moved.acceptedArtifacts('revision')[0].artifact.sha256, second.sha256);
  assert.equal(moved.read().tasks.ux.gate.id, 'audience');
  assert.equal(moved.read().tasks.ux.predecessor, 'revision');
  assert.throws(() => openNativeCheckpoint(f.root));
  assert.equal(f.relocate(request).revision, before.revision);
  const hook = input => f.command('private', input, [f.privateRoot, 'hook', protocol]);
  assert.deepEqual(hook(ended), {});
  assert.equal(moved.read().revision, before.revision);
  hook(f.event('SessionStart', 'ux-thread', { source: 'resume' }));
  const restored = hook(f.event('UserPromptSubmit', 'ux-thread', { turn_id: 'continue', prompt: 'What remains open?' }));
  assert.equal(contentOf(restored).question, 'Who receives the pickup reminder?');
  assert.deepEqual(moved.read().tasks.ux.gate, before.tasks.ux.gate);
  const answer = moved.nativeStatus({ task: 'ux' }).ownerAction.replace('<exact choice or answer>', 'Borrower');
  hook(f.event('UserPromptSubmit', 'ux-thread', { turn_id: 'answer-after-migration', prompt: answer }));
  assert.equal(moved.read().tasks.ux.responses.at(-1).choice, 'Borrower');
  assert.equal(f.relocate({ ...request, action: 'rollback' }).reason, 'post_migration_changes');
  assert.equal(moved.read().tasks.ux.responses.at(-1).choice, 'Borrower');
  assert.deepEqual(readFileSync(join(f.privateRoot, 'das-relocation-backup', 'checkpoint.json')), nativeBytes);
});

for (const [phase, action] of [['before-activation', 'migrate'], ['after-move', 'migrate'],
  ['before-rollback-move', 'rollback'], ['after-rollback-move', 'rollback']]) {
  test(`native relocation recovers after process death at ${phase}`, t => {
    const f = relocationFixture(t);
    const initial = readFileSync(f.canonical);
    const request = { ...f.request(), action };
    if (action === 'rollback') f.relocate({ ...request, action: 'migrate' });
    const code = `import { relocateCheckpoint } from ${JSON.stringify(new URL('relocation.mjs', runtime).href)};
      const [root, privateRoot, request, stop] = process.argv.slice(1);
      relocateCheckpoint(root, privateRoot, JSON.parse(request), phase => {
        if (phase === stop) process.kill(process.pid, 'SIGKILL');
      });`;
    const killed = spawnSync(process.execPath, ['--input-type=module', '-e', code, f.root, f.privateRoot, JSON.stringify(request), phase],
      { encoding: 'utf8', timeout: 5000 });
    assert.equal(killed.signal, 'SIGKILL', killed.stderr);
    assert.throws(() => f.relocate(request), /operator lock exists/);
    const resumed = f.relocate({ ...request, recover: true });
    assert.equal(resumed.status, action === 'migrate' ? 'migrated' : 'rolled_back');
    if (action === 'migrate') {
      assert.throws(() => openNativeCheckpoint(f.root));
      assert.equal(f.relocate({ ...request, action: 'rollback' }).status, 'rolled_back');
      assert.equal(f.relocate({ ...request, action: 'rollback' }).status, 'rolled_back');
    }
    assert.deepEqual(readFileSync(f.canonical), initial);
    assert.equal(openNativeCheckpoint(f.root).read().revision, 0);
    assert.throws(() => openNativeCheckpoint(f.root, { privateRoot: f.privateRoot }));
  });
}

test('native relocation rejects damaged schema and an existing writer without moving the canonical checkpoint', t => {
  const f = relocationFixture(t);
  const original = readFileSync(f.canonical);
  const request = f.request();
  const path = join(f.root, '.das-pilot', 'writer.lock');
  mkdirSync(path, { mode: 0o700 });
  assert.throws(() => f.relocate(request), /Checkpoint writer is busy/);
  assert.deepEqual(readFileSync(f.canonical), original);
  rmSync(path, { recursive: true });
  const reject = relocationFixture(t);
  const invalid = JSON.parse(readFileSync(reject.canonical));
  writeFileSync(reject.canonical, JSON.stringify({ ...invalid, sha256: 'a'.repeat(64) }));
  assert.throws(() => reject.relocate(reject.request()), /checksum mismatch/);
  invalid.state.version = 99;
  writeFileSync(reject.canonical, JSON.stringify({ ...invalid, sha256: digest(invalid.state) }));
  assert.throws(() => reject.relocate(reject.request()), /Unsupported checkpoint/);
});

for (const limit of ['event', 'size']) {
  test(`native relocation near the ${limit} limit preserves the canonical checkpoint and rolls over after migration`, t => {
    const f = relocationFixture(t);
    const cap = 4 * 1024 * 1024;
    const state = f.store.read();
    const recordCount = limit === 'event' ? 4095 : 1100;
    for (let i = 1; i <= recordCount; i++) {
      const key = `history-${i}`;
      state.receipts[key] = { id: key, task: 'fixture-history', revision: i, fingerprint: hash(key) };
    }
    state.revision = recordCount;
    if (limit === 'size') {
      for (const row of Object.values(state.receipts)) {
        const remaining = cap - Buffer.byteLength(JSON.stringify(state)) - 160;
        if (remaining < 20) break;
        row.fixtureEvidence = 'x'.repeat(Math.min(4000, remaining - 18));
      }
    }
    const bytes = JSON.stringify({ state, sha256: digest(state) }) + '\n';
    assert.ok(Buffer.byteLength(bytes) <= cap);
    if (limit === 'size') assert.ok(Buffer.byteLength(bytes) >= cap - 100);
    writeFileSync(f.canonical, bytes);
    const request = f.request();
    assert.equal(f.relocate(request).revision, recordCount);
    const moved = openNativeCheckpoint(f.root, { privateRoot: f.privateRoot });
    const checkpoint = join(f.privateRoot, '.das-pilot', 'checkpoint.json');
    assert.deepEqual(readFileSync(checkpoint), Buffer.from(bytes));
    const input = f.event('SessionStart', 'near-limit', { source: 'startup' });
    moved.nativeHook(input);
    const active = JSON.parse(readFileSync(checkpoint)).state;
    assert.equal(active.revision, recordCount + 1);
    assert.equal(active.history.through, recordCount + 1);
    assert.deepEqual(active.receipts, {});
    assert.deepEqual(moved.nativeHook(input), {});
    assert.throws(() => moved.nativeHook({ ...input, model: 'changed-replay' }), /Conflicting native event replay/);
    assert.equal(Object.keys(moved.read().receipts).length, recordCount + 1);
    assert.deepEqual(readFileSync(join(f.privateRoot, 'das-relocation-backup', 'checkpoint.json')), Buffer.from(bytes));
    assert.equal(f.relocate({ ...request, action: 'rollback' }).reason, 'post_migration_changes');
  });
}
