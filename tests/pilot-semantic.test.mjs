import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { Readable } from 'node:stream';
import { pathToFileURL } from 'node:url';
import test from 'node:test';

const runtime = process.env.DAS_TEST_INSTALLED_CLI
  ? new URL('../pilot/lib/', pathToFileURL(realpathSync(process.env.DAS_TEST_INSTALLED_CLI)))
  : new URL('../pilot/lib/', import.meta.url);
const { initializeCheckpoint } = await import(new URL('checkpoint.mjs', runtime));
const { codexHook, codexProtocol } = await import(new URL('codex-hook.mjs', runtime));

const prompt = 'Build a Todo List with vanilla JS, HTML and CSS. Reference https://www.figma.com/design/example/Tasks?node-id=1-2';
const classify = { stage: 'product-framing', objective: 'Frame the Todo List.' };
const round = '❓ **Q1** - **Persistence**: Should tasks survive reload?\n\n➡️ Yes, keep them in this browser.';
const summary = 'The single-user task list retains tasks across reload in the same browser. Do you confirm this shared understanding?';
const brief = 'Help people remember their tasks. Scope is a single browser with local persistence and a responsive vanilla JS, HTML and CSS UI. Success is restoring tasks on reload. Visual reference https://www.figma.com/design/example/Tasks?node-id=1-2';
const ack = { content: [{ type: 'text', text: 'Proposal received.' }] };
const context = output => JSON.parse(output.hookSpecificOutput?.additionalContext.slice('DAS pilot '.length) ?? '{}');

function setup(t, options = {}) {
  const root = mkdtempSync(join(realpathSync(tmpdir()), 'das-semantic-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const product = join(root, 'product');
  const privateRoot = join(root, 'private');
  mkdirSync(product);
  mkdirSync(privateRoot, { mode: 0o700 });
  cpSync(new URL('./fixtures/pilot-originals/', import.meta.url), join(product, '.agents/skills'), { recursive: true });
  cpSync(new URL('../workflow/integrations/selected-skills-lock.json', import.meta.url), join(product, '.workflow-skills-lock.json'));
  const config = { native: codexProtocol, semantic: { product }, enabled: true, recording: true, project: 'tasks',
    owner: 'owner', mode: 'candidate', candidate: 'a'.repeat(64),
    execution: { runner: 'b'.repeat(64), path: join(privateRoot, 'runner.mjs') } };
  const store = initializeCheckpoint(product, config, { privateRoot });
  const event = (kind, values, session = 'session') => ({ cwd: product, session_id: session, hook_event_name: kind,
    model: 'fixture', permission_mode: 'default', transcript_path: null, ...values });
  const { figma, ...hookOptions } = options;
  let figmaHash;
  if (figma) {
    const bytes = JSON.stringify(figma);
    writeFileSync(join(privateRoot, 'figma-readback.json'), bytes, { mode: 0o600 });
    figmaHash = createHash('sha256').update(bytes).digest('hex');
  }
  const run = input => codexHook(product, codexProtocol, Readable.from([JSON.stringify(input)]), { privateRoot, figmaHash, ...hookOptions });
  const figmaEvent = (kind, turn_id, tool_use_id, tool_input, tool_response) => run(event(kind, {
    turn_id, tool_use_id, tool_name: 'mcp__figma__use_figma', tool_input,
    ...(kind === 'PostToolUse' && { tool_response }),
  }));
  const ask = (turn_id, prompt, session) => run(event('UserPromptSubmit', { turn_id, prompt }, session));
  const stop = (turn_id, last_assistant_message, stop_hook_active = false, session) =>
    run(event('Stop', { turn_id, last_assistant_message, stop_hook_active }, session));
  const call = (turn_id, tool_use_id, name, tool_input, tool_response = ack, session) => run(event('PostToolUse', {
    turn_id, tool_use_id, tool_name: 'mcp__semantic__' + name, tool_input, tool_response }, session));
  const report = (turn, id, proposal, ...rest) => call(turn, id, 'report_outcome', proposal, ...rest);
  const readOriginal = (turn_id, file = 'grilling/SKILL.md', session) => run(event('PostToolUse', { turn_id, tool_use_id: `read-${turn_id}-${file.replaceAll('/', '-')}`, tool_name: 'Bash',
    tool_input: { command: `/bin/cat './.agents/skills/${file}'` },
    tool_response: readFileSync(join(product, '.agents/skills', file), 'utf8') }, session));
  const readGrilling = turn => readOriginal(turn);
  return { store, product, privateRoot, ask, stop, call, report, readGrilling, readOriginal, figmaEvent };

}

test('authorized Project Setup can continue in the native session without a Pilot assignment', async t => {
  const { store, ask, call, stop } = setup(t);
  const first = 'Start Project Setup using the approved repository stack.';
  await ask('setup-first', first);
  const select = turn => call(turn, 'select-' + turn, 'select_stage', { stage: 'none', objective: first });
  const entry = context(await select('setup-first'));
  assert.match(entry.guidance, /authorized Project Setup/);
  assert.equal(entry.proposedStage, undefined);
  assert.deepEqual(store.read().tasks, {});
  await stop('setup-first', 'The local database service is unavailable. The application checks can proceed.');
  await ask('setup-resume', 'The local database is ready. Continue Project Setup.');
  assert.match(context(await select('setup-resume')).guidance, /continue any ready project-local work/);
  assert.deepEqual(store.read().tasks, {});
});

for (const rollover of [false, true]) test(`native semantic hook binds natural intake, records observed Grilling and preserves UX launch authority${rollover ? ' across generations' : ''}`, async t => {
  const { store, product, privateRoot, ask, stop, call, report, readGrilling } = setup(t);
  assert.match(context(await ask('first', prompt)).guidance, /select_stage/);
  assert.deepEqual(store.read().tasks, {});
  const framing = context(await call('first', 'classify', 'select_stage', classify));
  assert.equal(framing.stage, 'product-framing');
  assert.deepEqual(framing.skills, ['grilling']);
  assert.equal(framing.pinnedInstructions[0].text, readFileSync(join(product, framing.pinnedInstructions[0].path), 'utf8'));
  assert.doesNotMatch(JSON.stringify({ ...framing, pinnedInstructions: undefined }), /pilot prepare|checkpoint\.json|contract\.json|sha256/);
  assert.deepEqual(await call('first', 'classify', 'select_stage', classify), {});
  const taskId = Object.keys(store.read().tasks)[0];
  const task = () => store.read().tasks[taskId];
  const checkpoint = join(privateRoot, '.das-pilot', 'checkpoint.json');
  const rolloverNow = (padTo = 3071) => {
    const { state } = JSON.parse(readFileSync(checkpoint));
    for (let i = Object.keys(state.receipts).length; i < padTo; i += 1) {
      state.revision += 1;
      const key = `fixture-receipt-${state.revision}`;
      state.receipts[key] = { id: key, revision: state.revision, task: 'other-fixture', fingerprint: digest(key) };
    }
    writeFileSync(checkpoint, JSON.stringify({ state, sha256: digest(state) }) + '\n');
    return store.nativeHook({ hook_event_name: 'SessionStart', cwd: product, session_id: 'session',
      model: 'fixture', permission_mode: 'default', transcript_path: null, source: 'compact' });
  };
  assert.deepEqual(task().binding, { thread: 'session', turn: 'first' });
  assert.equal(task().grant, null);
  const promptPath = join(privateRoot, '.das-pilot', `semantic-${task().input.sha256}.txt`);
  assert.equal(readFileSync(promptPath, 'utf8'), prompt);
  assert.throws(() => readFileSync(join(product, task().input.path)), { code: 'ENOENT' });
  assert.equal(task().status, 'running');
  assert.notEqual((await stop('first', round)).decision, 'block');
  assert.equal(task().status, 'waiting_input');
  assert.equal(task().activity, 'idle');
  if (rollover) {
    const restored = context(rolloverNow(4095));
    assert.equal(restored.pendingQuestion, round);
    assert.equal(task().status, 'waiting_input');
    assert.equal(task().acceptance, null);
    assert.equal(store.verifyHistory().archivedReceipts, 4096);
    const revision = store.read().revision;
    assert.deepEqual(await call('first', 'classify', 'select_stage', classify), {});
    assert.match((await call('first', 'classify', 'select_stage', { ...classify, objective: 'Conflicting framing scope.' })).systemMessage, /held this operation/i);
    assert.equal(store.read().revision, revision);
  }

  assert.match(context(await ask('second', 'Yes, preserve tasks in this browser.')).guidance, /interpret_answer/);
  const answers = { outcome: 'interpret_answer', answers: [{ question: 'Q1', answer_excerpt: 'preserve tasks in this browser' }] };
  const revision = store.read().revision;
  assert.deepEqual(await report('first', 'stale', answers), {});
  assert.deepEqual(await report('second', 'other', answers, ack, 'other-session'), {});
  assert.equal(store.read().revision, revision);
  assert.match(context(await report('second', 'invalid', { ...answers, task: 'forged' })).guidance, /could not confirm/);
  assert.match(context(await report('second', 'forged-quote', { ...answers, answers: [{ question: 'Q1', answer_excerpt: 'always sync' }] })).guidance, /could not confirm/);
  assert.match(context(await report('second', 'answer', answers)).guidance, /recorded/);
  assert.equal(task().responses.length, 1);
  assert.match(context(await report('second', 'answer-again', answers)).guidance, /could not confirm/);
  assert.ok((await report('second', 'answer', { ...answers, answers: [] })).systemMessage);
  assert.equal(task().responses.length, 1);
  await report('second', 'facts', { outcome: 'method_facts', material_decision: true, material_domain_change: false });
  await report('second', 'summary', { outcome: 'shared_understanding', summary });
  await stop('second', summary);
  assert.equal(task().status, 'waiting_input');

  await ask('confirm', 'I confirm.');
  const outcome = { outcome: 'ready', product_brief: brief, ux_objective: 'Define the Todo user journeys and acceptance states.' };
  assert.match(context(await report('confirm', 'failed-tool', outcome, { ...ack, isError: true })).guidance, /could not confirm/);
  assert.equal(task().status, 'running');
  assert.match(context(await report('confirm', 'prompt-copy', { ...outcome, product_brief: prompt })).guidance, /Revise/);
  assert.equal(task().status, 'recovering');
  assert.equal((await stop('confirm', 'The draft needs correction.')).decision, 'block');
  const review = context(await report('confirm', 'brief', outcome));
  assert.equal(review.brief, brief, JSON.stringify({ review, failure: task().failure }));
  assert.equal(task().acceptance, null);
  assert.notEqual((await stop('confirm', 'The draft did not reach the reply.', true)).decision, 'block');
  const replayedDraft = context(await ask('early-accept', 'I accept'));
  assert.equal(replayedDraft.brief, brief);
  assert.equal(task().acceptance, null);
  await stop('early-accept', brief);
  await ask('unrelated', 'What about keyboard navigation?');
  await stop('unrelated', 'That belongs in UX Definition.');
  assert.equal(task().acceptance, null);

  assert.match(context(await ask('accept', 'I accept')).guidance, /Start UX Definition/);
  assert.equal(task().status, 'completed');
  const ux = () => Object.values(store.read().tasks).find(item => item.stage === 'ux-definition');
  assert.equal(ux().grant, null);
  assert.equal(ux().binding, null);
  await stop('accept', 'The brief is accepted.');
  if (rollover) {
    rolloverNow();
    assert(!Object.hasOwn(JSON.parse(readFileSync(checkpoint)).state.tasks, taskId));
    assert.equal(store.verifyHistory().acceptedTasks, 1);
    const accepted = store.acceptedArtifacts(taskId)[0];
    assert.equal(readFileSync(join(privateRoot, accepted.path), 'utf8'), brief);
    const { auditTask } = await import(new URL('native-audit.mjs', runtime));
    const audit = await auditTask(product, store.read(), taskId);
    assert.equal(audit.coverage.checkpoint, 'observed');
    assert.equal(audit.outcome.acceptance, task().acceptance.event);
    assert.equal(audit.methods.observedReads.length, 0);
    assert(audit.semantic.calls.some(call => call.outcome === 'ready'));
  }
  const packet = context(await ask('launch', 'Start UX Definition'));
  assert.equal(packet.stage, 'ux-definition');
  assert.equal(packet.acceptedBrief, brief);
  assert.equal(ux().binding.thread, 'session');
  assert.equal(ux().grant.status, 'consumed');
  assert.equal(task().attempts, 1);
  assert.ok(store.acceptedArtifacts(taskId)[0].path);
});

test('explicit Framing and missing tool delivery never imply a transition', async t => {
  const { store, ask, stop, call, report } = setup(t);
  await ask('other', 'stage: ux-definition\nDefine missing UX.', 'other');
  assert.deepEqual(store.read().tasks, {});
  assert.equal(context(await ask('explicit', 'stage: product-framing\nFrame a new Todo List.')).stage, 'product-framing');
  assert.match(context(await call('explicit', 'unexpected-classify', 'select_stage', classify)).guidance, /could not confirm/);
  await stop('explicit', 'The requested tool proposal did not run.');
  const task = Object.values(store.read().tasks)[0];
  assert.equal(task.status, 'running');
  assert.equal(task.activity, 'idle');
  assert.deepEqual(await report('explicit', 'late', { outcome: 'awaiting_user', round }), {});
});

test('round-format feedback explains the live numbering rejection and the interview can exceed seven rounds', async t => {
  const { store, ask, stop, call, report, readGrilling } = setup(t);
  const captured = JSON.parse(readFileSync(new URL('./fixtures/semantic-round-numbering.json', import.meta.url)));
  await ask('first', prompt);
  const framing = context(await call('first', 'classify', 'select_stage', classify));
  assert.match(framing.guidance.join(' '), /restart.*Q1/i);
  await readGrilling('first');
  await report('first', 'facts', { outcome: 'method_facts', material_decision: true, material_domain_change: false });
  await report('first', 'round', { outcome: 'awaiting_user', round });
  await stop('first', round);
  await ask('round-2', 'Keep tasks on this browser.');
  await report('round-2', 'answer-1', { outcome: 'interpret_answer', answers: [{ question: 'Q1', answer_excerpt: 'Keep tasks on this browser.' }] });
  const held = context(await report('round-2', 'held-numbering', { outcome: 'awaiting_user', round: captured.held }));
  assert.match(held.feedback, /restart.*Q1/i);
  assert.match(context(await report('round-2', 'correct-numbering', { outcome: 'awaiting_user', round: captured.awaiting_display })).guidance, /exact submitted/);
  await stop('round-2', captured.awaiting_display);
  await ask('round-3', 'A title is enough. Use local storage. Test on phone and desktop.');
  await report('round-3', 'answer-2', { outcome: 'interpret_answer', answers: [
    { question: 'Q1', answer_excerpt: 'A title is enough.' },
    { question: 'Q2', answer_excerpt: 'Use local storage.' },
    { question: 'Q3', answer_excerpt: 'Test on phone and desktop.' },
  ] });
  for (let n = 3; n <= 9; n++) {
    const question = `❓ **Q1** - **Decision ${n}**: Should we preserve behavior ${n}?

➡️ Yes, preserve this behavior.`;
    assert.match(context(await report(`round-${n}`, `question-${n}`, { outcome: 'awaiting_user', round: question })).guidance, /exact submitted/);
    await stop(`round-${n}`, question);
    const reply = `Yes, preserve behavior ${n}.`;
    await ask(`round-${n + 1}`, reply);
    await report(`round-${n + 1}`, `answer-${n}`, { outcome: 'interpret_answer', answers: [{ question: 'Q1', answer_excerpt: reply }] });
  }
  await report('round-10', 'summary', { outcome: 'shared_understanding', summary });
  await stop('round-10', summary);
  await ask('confirmed', 'I confirm.');
  const review = context(await report('confirmed', 'ready', { outcome: 'ready', product_brief: brief, ux_objective: 'Define task behavior.' }));
  assert.equal(review.brief, brief);
  const state = store.read();
  const task = Object.values(state.tasks)[0];
  assert.equal(task.responses.length, 10);
  const result = state.receipts[task.result].record.body;
  assert.equal(result.decisionRefs.length, 1);
  assert.equal(state.receipts[result.observation].record.body.methods[0].native.exchangeCount, 10);
  assert.equal(task.status, 'waiting_acceptance');
});

async function startUx(t) {
  const fixture = setup(t);
  const { ask, call, report, stop, readGrilling } = fixture;
  await ask('intro', prompt);
  await call('intro', 'classify-ux', 'select_stage', classify);
  await readGrilling('intro');
  await report('intro', 'facts', { outcome: 'method_facts', material_decision: true, material_domain_change: false });
  await report('intro', 'round', { outcome: 'awaiting_user', round });
  await stop('intro', round);
  const answer = 'Yes, preserve tasks in this browser.';
  await ask('framing-answer', answer);
  await report('framing-answer', 'answer', { outcome: 'interpret_answer', answers: [{ question: 'Q1', answer_excerpt: answer }] });
  await report('framing-answer', 'summary', { outcome: 'shared_understanding', summary });
  await stop('framing-answer', summary);
  await ask('framing-confirm', 'I confirm.');
  await report('framing-confirm', 'brief', { outcome: 'ready', product_brief: brief, ux_objective: 'Define task behavior.' });
  await stop('framing-confirm', brief);
  const packet = context(await ask('ux', 'I accept and start UX Definition'));
  assert.equal(packet.acceptedBrief, brief);
  return fixture;
}

const uxDraft = {
  outcome: 'ux_ready',
  invariant: {
    flows: 'Open the list, enter a task title, and see the new task in the active list.',
    actions: 'Add tasks, mark them complete, or return them to active status.',
    states: 'Show empty, active, and completed states with distinct text. Announce save errors.',
    permissions: 'The current browser user may manage their own local tasks.',
    validation: 'Reject whitespace-only titles and retain the entered title on error.',
    recovery: 'Retry a failed write while keeping the previous saved list intact.',
    responsive: 'Keep the list and composer in a single column at narrow widths.',
    keyboard: 'Tab to the composer, use Enter to add, and return focus to the title.',
    accessibility: 'Use named controls and announce list changes through a polite live region.',
  },
  hypotheses: ['Compare an inline composer with a separate add action using completion time and errors.'],
  next_need: 'technical_plan',
};

test('semantic UX accepts invariant behavior against the exact review and carries hypotheses as unselected', async t => {
  const { store, ask, stop, report } = await startUx(t);
  assert.match(context(await report('ux', 'unknown-facts', uxDraft)).guidance, /resolve.*method facts/i);
  await report('ux', 'ux-facts', { outcome: 'method_facts', material_decision: false, material_domain_change: false });
  const review = context(await report('ux', 'UX-result', uxDraft));
  assert.match(review.result, /Approved invariant behavior/);
  assert.match(review.result, /Unresolved hypotheses/);
  await stop('ux', review.result + '\n\nAn unreviewed addition.');
  const repeated = context(await ask('ux-early-accept', 'I accept'));
  assert.equal(repeated.result, review.result);
  assert.equal(Object.values(store.read().tasks).find(task => task.stage === 'ux-definition').acceptance, null);
  await stop('ux-early-accept', repeated.result);
  await ask('ux-accept', 'I accept');
  const state = store.read();
  const task = Object.values(state.tasks).find(task => task.stage === 'ux-definition');
  assert.equal(task.status, 'completed');
  assert.equal(task.next.code, 'technical_plan');
  assert.equal(task.next.execution, 'proposal-only');
  assert.deepEqual(state.receipts[task.result].record.body.outputs.map(x => x.kind), ['ux-spec']);
  assert.equal(Object.keys(state.tasks).length, 2);
  assert.equal(store.next(task.id).mode, 'planning');
});

test('visual-principles UX uses the original conditional methods, owner selection and exact linked artifacts', async t => {
  const { store, privateRoot, ask, stop, report, readGrilling, readOriginal } = await startUx(t);
  const selected = {
    ...uxDraft, next_need: 'visual_principles', hypotheses: [],
    selection: { direction: 'Keep capture in one inline composer.', rationale: 'Fast entry and stable focus matter more than a separate route.' },
    domain_model: { glossary: '## Task\n\nAn item with a title and active or completed status.', decisions: 'Completion is reversible and does not delete a task.' },
  };
  const facts = context(await report('ux', 'conditional', { outcome: 'method_facts', material_decision: true, material_domain_change: true }));
  assert.deepEqual(facts.skills, ['grilling', 'domain-modeling']);
  assert.deepEqual(facts.pinnedInstructions.filter(file => file.skill === 'domain-modeling')
    .map(file => file.path.split('/').at(-1)), ['SKILL.md', 'ADR-FORMAT.md', 'GLOSSARY-FORMAT.md']);

  const twoQuestions = round + '\n\n---\n\n❓ **Q2** - **Composer**: Should the composer stay inline?\n\n➡️ Yes, quick entry stays in the list.';
  await stop('ux', twoQuestions);
  await ask('ux-part', 'Keep tasks on this browser. I am undecided on the composer.');
  const first = { question: 'Q1', answer_excerpt: 'Keep tasks on this browser.' };
  const answers = items => ({ outcome: 'interpret_answer', answers: items });
  assert.match(context(await report('ux-part', 'overlap', answers([first,
    { question: 'Q2', answer_excerpt: 'on this browser.' }]))).guidance, /could not confirm/);
  assert.deepEqual(context(await report('ux-part', 'partial', answers([first]))).outstanding, ['Q2']);
  await stop('ux-part', 'Should the composer stay inline?');

  await ask('ux-rest', 'Keep the composer inline for quick entry.');
  assert.match(context(await report('ux-rest', 'forged', answers([{ ...first, answer_excerpt: 'Keep the composer inline' }]))).guidance, /could not confirm/);
  await report('ux-rest', 'answer-other', answers([{ question: 'Q2', answer_excerpt: 'Keep the composer inline for quick entry.' }]));
  assert.match(context(await report('ux-rest', 'ready-too-early', selected)).guidance, /could not confirm/);
  const uxSummary = 'A local task has reversible completion. Keep capture inline. Do you confirm our shared understanding?';
  await report('ux-rest', 'ux-summary', { outcome: 'shared_understanding', summary: uxSummary });
  await stop('ux-rest', uxSummary);
  assert.match(context(await ask('ambiguous', 'Maybe, let me think.')).guidance, /not clearly confirmed/);
  await stop('ambiguous', 'Do you confirm the displayed summary?');

  assert.match(context(await ask('ux-confirm', 'I confirm.')).guidance, /UX result/);
  assert.match(context(await report('ux-confirm', 'failed-ux', selected, { ...ack, isError: true })).guidance, /could not confirm/);
  const review = context(await report('ux-confirm', 'settled', selected));
  assert.match(review.result, /# Selected UX/);
  assert.match(review.result, /## Domain glossary/);
  await stop('ux-confirm', review.result);
  await ask('ux-accept', 'I accept');
  const state = store.read();
  const ux = Object.values(state.tasks).find(task => task.stage === 'ux-definition');
  const result = state.receipts[ux.result].record.body;
  assert.equal(ux.acceptance.result, ux.result);
  assert.equal(ux.next.code, 'visual_principles');
  assert.deepEqual(result.outputs.map(x => x.kind), ['ux-spec', 'selected-ux']);
  const canonical = x => '{' + Object.keys(x).sort().map(key => JSON.stringify(key) + ':' + JSON.stringify(x[key])).join(',') + '}';
  assert.equal(result.outputs[1].basis, createHash('sha256').update(canonical(result.outputs[0])).digest('hex'));
  assert.equal(store.acceptedArtifacts(ux.id).length, 2);
  assert.match(readFileSync(join(privateRoot, '.das-pilot', `semantic-${result.outputs[0].sha256}.txt`), 'utf8'), /Completion is reversible/);
  const coverage = state.receipts[result.observation].record.body.methods;
  assert.equal(coverage.find(method => method.method === 'domain-modeling').native.reads.length, 0);
  assert.equal(coverage.find(method => method.method === 'grilling').native.exchangeCount, 3);
  assert.equal(store.next(ux.id).mode, 'principles');
  assert.equal(Object.keys(state.tasks).length, 2);
});

for (const [issue, reason, draft, destination] of [
  ['value_challenged', 'Interviews show the intended audience already shares a required task system.', undefined, 'product-framing'],
  ['feasibility_question', 'Can local writes be recovered after storage quota is exhausted?', 'Draft: retain the previous saved list after a failed write.', 'engineering-contracts'],
  ['decision_unavailable', 'The owner of the required access policy has not decided who may edit.', undefined, 'blocked'],
]) {
  test(`semantic UX routes ${issue} with the applicable readiness and no launch`, async t => {
    const { store, report, stop } = await startUx(t);
    const proposal = { outcome: 'ux_issue', issue, reason, ...(draft && { draft }) };
    const result = context(await report('ux', 'ux-issue', proposal));
    assert.equal(result.reason, reason);
    if (draft) assert.match(result.draft, /Draft UX for feasibility assessment/);
    await stop('ux', result.draft ?? reason);
    const state = store.read();
    const task = Object.values(state.tasks).find(task => task.stage === 'ux-definition');
    assert.equal(task.next.destination, destination);
    assert.equal(task.acceptance, null);
    assert.equal(Object.keys(state.tasks).length, 2);
    const owned = store.next(task.id);
    assert.equal(owned.launch, issue === 'decision_unavailable' ? 'none' : 'separate_grant');
    if (draft) {
      assert.equal(owned.mode, 'assessment');
      assert.deepEqual(owned.prerequisites.map(item => [item.artifact.kind, item.readiness]),
        [['feasibility-question', 'ready'], ['ux-spec', 'draft']]);
      const prepare = (taskName, prerequisites, mode) => store.prepare({ task: taskName, thread: 'assessment-session',
        intent: { kind: 'assigned', stage: 'engineering-contracts' },
        assignment: { stage: 'engineering-contracts', objective: reason, scope: task.scope,
          lane: 'assessment', track: task.track, depth: task.depth, input: prerequisites[0].artifact,
          predecessor: task.id, prerequisites, mode } });
      assert.throws(() => prepare('invalid-approved', [owned.prerequisites[0], {
        ...owned.prerequisites[1], readiness: 'approved',
      }], 'assessment'), /approval is missing/);
      const prepared = prepare('assessment', owned.prerequisites, 'assessment');
      assert.equal(prepared.status, 'waiting_launch');
      assert.equal(store.read().tasks.assessment.grant, null);

    }
  });
}

test('existing product UX requires exact existing approval, separate launch, and routes to Feature Intake', async t => {
  const { store, product, ask, stop, report } = setup(t);
  const sha = content => createHash('sha256').update(content).digest('hex');
  const retain = (path, kind, content) => {
    writeFileSync(join(product, path), content);
    return { path, kind, sha256: sha(content), revision: 'approved-v1' };
  };
  const input = retain('existing-brief.md', 'product-brief', brief);
  const inputEvidence = retain('owner-approval.txt', 'evidence', 'The owner approved the exact single-browser task brief.');
  await ask('prepare-existing', 'stage: ux-definition');
  const prepared = store.prepare({ task: 'existing-ux', thread: 'session', intent: { kind: 'assigned', stage: 'ux-definition' },
    assignment: { stage: 'ux-definition', objective: 'Improve local task recovery.', scope: 'existing', track: 'existing',
      depth: 'standard', lane: 'product', input, inputEvidence } });
  assert.match(prepared.ownerAction, /^inputs:/);
  await ask('existing-confirm', prepared.ownerAction);
  const launch = store.nativeStatus({ task: 'existing-ux' }).ownerAction;
  assert.match(launch, /^launch:/);
  const started = context(await ask('existing-start', launch));
  assert.equal(started.acceptedBrief, brief);
  await report('existing-start', 'facts', { outcome: 'method_facts', material_decision: false, material_domain_change: false });
  const { next_need: _, ...draft } = uxDraft;
  const result = context(await report('existing-start', 'existing-result', {
    ...draft, existing_change: 'Make task-save retry recover the unchanged list and keep the user’s typed title.',
  }));
  await stop('existing-start', result.result);
  await ask('existing-accept', 'I accept');
  const task = store.read().tasks['existing-ux'];
  assert.equal(task.next.code, 'existing_product');
  assert.equal(task.next.destination, 'feature-intake');
  const handoff = store.next(task.id);
  assert.equal(handoff.mode, 'intake');
  assert.equal(handoff.prerequisites[0].artifact.kind, 'upstream-decision');
  assert.equal(handoff.launch, 'separate_grant');
});

test('unavailable current owner decision and explicit discontinuation produce distinct dispositions', async t => {
  const { store, ask, stop, report } = await startUx(t);
  await report('ux', 'lightweight-facts', { outcome: 'method_facts', material_decision: false, material_domain_change: false });
  assert.match(context(await report('ux', 'lightweight', { outcome: 'awaiting_user', round })).guidance, /exact submitted/);
  assert.match((await stop('ux', round)).systemMessage, /own words/);
  const reply = 'I cannot get a decision on storage this week.';
  assert.match(context(await ask('ux-no-decision', reply)).deferral, /owner_excerpt/);
  const issue = { outcome: 'ux_issue', issue: 'decision_unavailable', reason: 'The storage decision is unavailable this week.' };
  assert.match(context(await report('ux-no-decision', 'fabricated-deferral', { ...issue, owner_excerpt: 'Stop working' })).guidance, /could not confirm/);
  const blocked = context(await report('ux-no-decision', 'honest-deferral', { ...issue, owner_excerpt: reply }));
  assert.equal(blocked.reason, issue.reason);
  await stop('ux-no-decision', issue.reason);
  const task = () => Object.values(store.read().tasks).find(task => task.stage === 'ux-definition');
  assert.equal(task().status, 'blocked');
  assert.equal(task().responses.length, 0);
  assert.equal(task().unresolvedDecision.wording, reply);
  await ask('ux-owner-decline', 'I decline further UX work.');
  assert.equal(task().status, 'declined');
  assert.equal(task().next.code, 'declined');
  assert.equal(store.next(task().id).launch, 'none');
});

const { digest } = await import(new URL('validation.mjs', runtime));
const hypotheses = ['Use an inline composer.', 'Use a separate add action.'];
const compared = {
  outcome: 'comparison_ready', hypotheses, variable: 'Composer placement',
  expected_difference: 'A visible inline composer reduces steps.',
  conditions: 'Compare identical empty-list and populated-list states at 390 px.',
  limitations: 'This fixture covers the agreed comparison only.',
  controls: { content: 'Same tasks', labels: 'Same action names', viewport: '390 px', style: 'Same styles', fidelity: 'Same states' },
  alternatives: [{ label: 'Inline', observation: 'The composer is visible beside the list.' },
    { label: 'Separate', observation: 'The list shows the Add action in the header.' }],
};

function localArtifact(product, path, kind, text) {
  writeFileSync(join(product, path), text);
  return { path, kind, sha256: createHash('sha256').update(text).digest('hex'), revision: 'approved-v1' };
}

async function prepareComparison(t, medium = 'static', delivery = 'design_first', options) {
  const fixture = setup(t, options);
  const { store, product, privateRoot, ask } = fixture;
  const basis = localArtifact(product, 'basis.md', 'ux-spec', '# UX specification\n\n## Unresolved hypotheses\n\n'
    + hypotheses.map(item => '- ' + item).join('\n'));
  const settings = { hypotheses, criteria: ['Discoverability of the primary action at 390 px.'], medium, delivery, requiresExecution: medium.endsWith('functional') };
  const scope = localArtifact(product, 'scope.json', 'work-scope', JSON.stringify({ comparison: settings }));
  const approval = localArtifact(product, 'approval.txt', 'evidence', 'Synthetic exact existing approval evidence.');
  const prerequisites = [basis, scope].map(artifact => ({ artifact, readiness: 'approved', evidence: approval }));
  await ask('prepare-comparison', 'stage: compare-ux\nscope: app');
  const prepared = store.prepare({ task: 'comparison', thread: 'session', intent: { kind: 'assigned', stage: 'compare-ux' },
    assignment: { stage: 'compare-ux', objective: 'Choose composer placement from observed evidence.',
      scope: 'app', lane: 'product', track: 'greenfield', depth: 'standard', mode: 'comparison', input: basis, prerequisites } });
  assert.match(prepared.ownerAction, /^inputs:/);
  await ask('confirm-inputs', prepared.ownerAction);
  const started = context(await ask('compare', 'Start Compare UX'));
  assert.equal(started.stage, 'compare-ux');
  assert.deepEqual(started.inputs.map(input => input.kind), ['ux-spec', 'work-scope']);
  function capture(turn, { revision = 'v1', runtime = medium.endsWith('functional'), methods = ['figma-use', 'figma-generate-design'] } = {}) {
    const task = store.read().tasks.comparison;
    const scopeDigest = digest({ ...settings, basis, scope });
    const links = ['https://www.figma.com/design/Example/UX?node-id=1-2', 'https://www.figma.com/design/Example/UX?node-id=1-3'];
    const envelope = { task: task.id, prepared: task.prepared, thread: 'session', turn, scope: scopeDigest, source: 'synthetic',
      capturedAt: new Date().toISOString(),
      alternatives: compared.alternatives.map(({ label }, index) => ({ label, hypothesis: hypotheses[index],
        controls: compared.controls, reference: medium.startsWith('figma') ? links[index] : `fixtures/${label}.html`,
        snapshot: `Synthetic scoped alternative ${label} at ${revision}`,
        ...(runtime && { execution: { environment: 'Synthetic browser fixture', steps: 'Tab to Add and activate.',
          observed: 'The composer shows focus after activation.' } }),
      })),
      ...(medium.startsWith('figma') && { figma: { links, binding: { type: 'native_revision', revision, scope: scopeDigest,
        capture: 'synthetic scoped readback' }, snapshot: `Synthetic node readback at ${revision}`, gaps: [],
        brief: 'Review placement at matched width and fidelity.', authoring: 'visible', methods } }),
    };
    writeFileSync(join(privateRoot, '.das-pilot', `capture-${digest([task.id, 'session', turn])}.json`),
      JSON.stringify(envelope), { mode: 0o600 });
    return envelope;
  }
  return { ...fixture, capture, prerequisites };
}

const selection = {
  outcome: 'selection_ready', route: 'design_first', choice: 'Inline', behavior: 'Keep the composer above the list.',
  evaluation: 'Both states were compared at the agreed width.', rationale: 'Inline exposes the action directly.',
  caveats: 'Keyboard timing is outside the static comparison.', visual_impact: 'Existing styling fits.',
  scope_impact: 'Current scope is unchanged.', contract_impact: 'No deferred contract changes.',
  visual_fit: true, scope_fit: true, runtime_needed: false, deferred_input_supplied: false,
};
const visual = {
  outcome: 'visual_ready', route: 'plan_needed', character: 'Calm and direct', surfaces: 'List and composer',
  constraints: 'Retain content and approved controls', recommendation: 'Prioritize the composer and active tasks',
  remaining_questions: 'Image style can be settled in a later study.',
  principles: { hierarchy: 'Place the composer first.', typography: 'Make headings distinct and readable.',
    contrast: 'Keep text and focus indicators visible.', density: 'Use comfortable row spacing.',
    imagery: 'Reserve imagery for the empty state if needed.', motion: 'Honor reduced motion.',
    responsive: 'Use a single column at narrow widths.' },
};

test('Compare UX records matched static evidence and Select UX waits for an exact displayed choice', async t => {
  const { store, ask, stop, report, capture } = await prepareComparison(t);
  assert.match(context(await report('compare', 'uncaptured', compared)).guidance, /could not confirm/);
  capture('compare');
  const result = context(await report('compare', 'comparison-result', compared));
  assert.match(result.result, /Matched controls/);
  await stop('compare', result.result);
  assert.equal(store.read().tasks.comparison.status, 'completed');
  assert.equal(store.read().tasks.comparison.acceptance, null);
  assert.equal(Object.keys(store.read().tasks).length, 1);
  const ambiguous = context(await ask('ambiguous', 'Maybe Select UX would be useful.'));
  assert.equal(ambiguous.stage, undefined);
  assert.equal(Object.keys(store.read().tasks).length, 1);
  assert.equal(context(await ask('select', 'Start Select UX')).stage, 'select-ux');
  const task = () => Object.values(store.read().tasks).find(task => task.stage === 'select-ux');
  assert.equal(task().binding.thread, 'session');
  assert.match(context(await report('select', 'selection-unresolved', selection)).guidance, /method facts/);
  await report('select', 'selection-facts', { outcome: 'method_facts', material_decision: false });
  const review = context(await report('select', 'selection-review', selection));
  assert.match(review.result, /Exploratory alternatives\n\n- Separate/);
  assert.equal(task().acceptance, null);
  await stop('select', review.result);
  await ask('choose', 'I accept');
  assert.equal(task().next.code, 'design_first');
  assert.equal(store.acceptedArtifacts(task().id).length, 1);
  assert.equal(Object.keys(store.read().tasks).length, 2);
});

test('Compare UX requires executable observations in the approved functional medium', async t => {
  const { store, report, capture } = await prepareComparison(t, 'functional', 'runtime_first');
  capture('compare', { runtime: false });
  assert.match(context(await report('compare', 'static-only', compared)).guidance, /could not confirm/);
  assert.equal(store.read().tasks.comparison.result, null);
  capture('compare');
  assert.match(context(await report('compare', 'runtime-observed', compared)).result, /Composer placement/);
});

test('same-session Visual Direction requires separate launch and exact visual review', async t => {
  const { store, ask, stop, report } = await startUx(t);
  await report('ux', 'ux-facts', { outcome: 'method_facts', material_decision: false, material_domain_change: false });
  const ux = context(await report('ux', 'ux-result', { ...uxDraft, next_need: 'visual_principles' }));
  await stop('ux', ux.result);
  await ask('accept-ux', 'I accept');
  assert.equal(Object.keys(store.read().tasks).length, 2);
  assert.equal(context(await ask('visual', 'Start Visual Direction')).stage, 'visual-direction');
  await report('visual', 'visual-facts', { outcome: 'method_facts', material_decision: false });
  const result = context(await report('visual', 'visual-result', visual));
  assert.match(result.result, /Honor reduced motion/);
  await stop('visual', result.result);
  await ask('visual-accept', 'I accept');
  const task = Object.values(store.read().tasks).find(task => task.stage === 'visual-direction');
  assert.equal(task.binding.thread, 'session');
  assert.equal(task.next.code, 'plan_needed');
  assert.equal(task.next.destination, 'engineering-contracts');
  assert.equal(store.acceptedArtifacts(task.id).length, 1);
  assert.equal(Object.keys(store.read().tasks).length, 3);
});

test('native Figma accepts only a matching read on the actual owner turn', async t => {
  const input = { fileKey: 'Example', sessionId: '12345678-1234-1234-1234-123456789abc',
    description: 'Read the authorized nodes', code: 'Owner reviewed read-only query', skillNames: 'figma-use' };
  const figma = { input, page: '0:1', roots: ['1:2', '1:3'], controls: compared.controls,
    alternatives: compared.alternatives.map(({ label }, index) => ({ label, node: `1:${index + 2}`,
      hypothesis: hypotheses[index] })) };
  const { store, ask, stop, report, figmaEvent, capture } =
    await prepareComparison(t, 'figma_static', 'design_first', { figma });
  const task = () => store.read().tasks.comparison;
  const snapshot = (label, second = '1:3') => ({ content: [{ type: 'text', text: JSON.stringify({
    page: '0:1', roots: [{ id: '1:2', type: 'FRAME', name: label, children: [{ text: 'Inline' }] },
      { id: second, type: 'FRAME', name: 'Separate', children: [{ text: 'Separate' }] }],
  }) }] });
  const post = (turn, call, label = 'Inline', args = input, second) => figmaEvent('PostToolUse', turn, call, args, snapshot(label, second));
  const wrong = { ...input, code: 'return a model-generated copy of the expected response' };
  assert.equal((await figmaEvent('PreToolUse', 'compare', 'wrong', wrong)).hookSpecificOutput.permissionDecision, 'deny');
  assert.deepEqual(await figmaEvent('PreToolUse', 'compare', 'read-initial', input), {});
  await post('compare', 'forged', 'Inline', wrong);
  await post('compare', 'out-of-scope', 'Inline', input, '1:4');
  capture('compare');
  await report('compare', 'without-read', compared);
  assert.equal(task().result, null);
  await post('compare', 'read-initial');
  const first = context(await report('compare', 'candidate', compared));
  assert.ok(first.result);
  await stop('compare', first.result);
  await ask('refresh', 'Check the comparison');
  await new Promise(resolve => setTimeout(resolve, 5));
  await post('refresh', 'read-refresh');
  const fresh = context(await report('refresh', 'candidate-current', compared));
  await stop('refresh', fresh.result);
  assert.equal(task().gate.current, true);
  await ask('changed', 'I accept');
  await post('changed', 'read-changed', 'Changed');
  assert.equal(task().acceptance, null);
  await stop('changed', 'The design changed.');
  await ask('matching', 'I accept');
  assert.equal(task().acceptance, null);
  await post('matching', 'old-read');
  const state = store.read();
  const receipt = state.receipts[task().acceptance.event];
  assert.equal(receipt.via, 'native-owner');
  assert.equal(state.receipts[receipt.message].hook.kind, 'UserPromptSubmit');
  assert.equal(state.receipts[receipt.message].hook.turn, 'matching');
  assert.ok(task().acceptance.readback);
  const revision = store.read().revision;
  await post('matching', 'old-read');
  assert.equal(store.read().revision, revision);
});

test('synthetic Figma review retains revisions and holds stale or absent readback', async t => {
  const { store, privateRoot, ask, stop, report, capture } = await prepareComparison(t, 'figma_static');
  const get = () => store.read().tasks.comparison;
  const advanceClock = () => new Promise(resolve => setTimeout(resolve, 5));
  capture('compare', { methods: ['figma-use'] });
  assert.match(context(await report('compare', 'method-missing', compared)).guidance, /could not confirm/);
  const oldCapture = capture('compare');
  const first = context(await report('compare', 'candidate-one', compared));
  assert.match(first.result, /https:\/\/www.figma.com\/design\/Example\/UX\?node-id=1-2/);
  assert.equal(get().gate.current, false);
  assert.equal(get().acceptance, null);
  assert.notEqual((await stop('compare', first.result)).decision, 'block');
  const original = get().result;
  const target = get().gate.target;
  await ask('premature', 'Start Select UX');
  assert.equal(Object.keys(store.read().tasks).length, 1);
  await ask('read-changed', 'Check the comparison');
  assert.equal(get().reviewRefresh.result, original);
  assert.match(context(await report('read-changed', 'old-evidence', compared)).guidance, /could not confirm/);
  await advanceClock();
  const revisedCapture = capture('read-changed', { revision: 'v2' });
  const revised = context(await report('read-changed', 'candidate-two', compared));
  assert.equal(get().gate.current, false);
  assert.equal(get().gate.revisedFrom, target);
  await stop('read-changed', revised.result);
  await ask('old-approval', `accept: comparison ${store.read().revision} ${target}`);
  assert.equal(get().acceptance, null);
  await ask('check-new', 'Check the comparison');
  await advanceClock();
  const sameCapture = capture('check-new', { revision: 'v2' });
  const same = context(await report('check-new', 'candidate-two-current', compared));
  await stop('check-new', same.result);
  assert.equal(get().gate.current, true);
  assert.equal(get().acceptance, null);
  const readback = (task, envelope) => {
    const target = task.gate.target;
    writeFileSync(join(privateRoot, '.das-pilot', `readback-${digest([task.id, task.prepared, target])}.json`),
      JSON.stringify({ task: task.id, prepared: task.prepared, target, source: 'synthetic',
        capturedAt: new Date().toISOString(), links: envelope.figma.links, binding: envelope.figma.binding,
        snapshot: envelope.figma.snapshot }), { mode: 0o600 });
  };
  await ask('no-final-capture', 'I accept');
  assert.equal(get().acceptance, null);
  await advanceClock();
  readback(get(), oldCapture);
  await ask('stale-final-capture', 'I accept');
  assert.equal(get().acceptance, null);
  readback(get(), sameCapture);
  assert.equal(context(await ask('accept-and-select', 'I accept and start Select UX')).stage, 'select-ux');
  assert.equal(get().status, 'completed');
  assert.ok(get().acceptance.readback);
  assert.equal(store.read().receipts[original].record.body.review.binding.revision, 'v1');
  const task = () => Object.values(store.read().tasks).find(item => item.stage === 'select-ux');
  await report('accept-and-select', 'selection-facts', { outcome: 'method_facts', material_decision: false });
  const selected = context(await report('accept-and-select', 'selection-current', selection));
  await stop('accept-and-select', selected.result);
  await ask('no-selection-capture', 'I accept');
  assert.equal(task().acceptance, null);
  readback(task(), revisedCapture);
  await ask('select-accepted', 'I accept');
  assert.ok(task().acceptance.readback);
});

const compareRoutes = [
  ['reasoning_sufficient', 'ux-definition', 'No prototype is needed to resolve the question.'],
  ['revise_hypotheses', 'ux-definition', 'The alternatives mix placement with validation behavior.'],
  ['value_challenged', 'product-framing', 'Observation challenges the value of quick task entry.'],
  ['behavior_challenged', 'ux-definition', 'The assumed single-entry sequence did not occur.'],
  ['criteria_changed', 'blocked', 'The same hypotheses now require measuring keyboard activation.'],
  ['evidence_unavailable', 'blocked', 'The required prototype cannot be captured.'],
];
for (const [route, destination, reason] of compareRoutes) {
  test(`Compare UX frozen route ${route}`, async t => {
    const { store, report } = await prepareComparison(t);
    await report('compare', route, { outcome: 'design_issue', route, reason,
      finding: 'The comparison is incomplete under the approved conditions.',
      ...(route === 'criteria_changed' && { revised_medium: 'functional' }) });
    const state = store.read();
    const task = state.tasks.comparison;
    assert.equal(task.next?.code, route);
    assert.equal(task.next.destination, destination);
    assert.deepEqual(state.receipts[task.result].record.body.outputs, []);
    assert.equal(Object.keys(state.tasks).length, 1);
  });
}

const selectionRoutes = [
  ['runtime_build_needed', 'accept', 'construct-experience', 'runtime_first'],
  ['runtime_reusable', 'accept', 'work-scope', 'runtime_first'],
  ['visual_assumptions_changed', 'accept', 'visual-direction'],
  ['scope_changed', 'accept', 'work-scope'],
  ['deferred_contract_ready', 'accept', 'engineering-contracts'],
  ['comparison_insufficient', 'result', 'compare-ux'],
  ['value_challenged', 'result', 'product-framing'],
  ['behavior_challenged', 'result', 'ux-definition'],
  ['invariant_behavior_changed', 'result', 'ux-definition'],
  ['selection_unavailable', 'result', 'blocked'],
  ['declined', 'decline', 'complete'],
];
for (const [route, gate, destination, delivery] of selectionRoutes) {
  test(`Select UX frozen route ${route}`, async t => {
    const { store, product, ask, stop, report, capture, prerequisites } = await prepareComparison(t, 'static', delivery);
    capture('compare');
    const result = context(await report('compare', 'comparison-result', compared));
    await stop('compare', result.result);
    const producer = store.read().tasks.comparison;
    if (['runtime_reusable', 'deferred_contract_ready'].includes(route)) {
      const artifact = store.read().receipts[producer.result].record.body.outputs[0];
      const scopedEvidence = route === 'runtime_reusable'
        ? localArtifact(product, 'runtime.json', 'runtime-approval', JSON.stringify({
          comparison: digest(artifact), scope: digest(prerequisites[1].artifact), alternative: 'Inline',
        }))
        : localArtifact(product, 'deferred.json', 'engineering-contract', JSON.stringify({ scope: 'app', missingAlternative: 'Inline' }));
      const ready = { artifact, readiness: 'ready', producer: producer.id };
      await ask('selection-assignment', 'stage: select-ux\nscope: app', 'selection-session');
      const prepared = store.prepare({ task: 'selection', thread: 'selection-session', intent: { kind: 'assigned', stage: 'select-ux' },
        assignment: { stage: 'select-ux', objective: 'Choose with the attached current evidence.', scope: 'app',
          lane: 'product', track: 'greenfield', depth: 'standard', mode: 'selection', input: artifact, predecessor: producer.id,
          prerequisites: [...prerequisites, ready, { artifact: scopedEvidence, readiness: 'approved', evidence: prerequisites[0].evidence }] } });
      assert.match(prepared.ownerAction, /^inputs:/);
      await ask('confirm-selection-inputs', prepared.ownerAction, 'selection-session');
      const launch = store.nativeStatus({ task: 'selection' }).ownerAction;
      assert.equal(context(await ask('select', launch, 'selection-session')).stage, 'select-ux');
    } else {
      assert.equal(context(await ask('select', 'Start Select UX')).stage, 'select-ux');
    }
    const task = () => Object.values(store.read().tasks).find(item => item.stage === 'select-ux');
    const thread = task().binding.thread;
    const end = (turn, message) => stop(turn, message, false, thread);
    await report('select', 'facts', { outcome: 'method_facts', material_decision: false }, ack, thread);
    let turn = 'select';
    if (['invariant_behavior_changed', 'selection_unavailable'].includes(route)) {
      const decision = context(await report(turn, 'decision', { outcome: 'design_decision', question: 'Which composer should be used?',
        alternatives: ['Inline', 'Separate'], recommendation: 'Inline' }, ack, thread));
      await end(turn, decision.result);
      turn = 'choice';
      await ask(turn, route === 'selection_unavailable' ? 'I defer selection' : 'I choose Inline', thread);
    }
    if (gate === 'accept') {
      const proposal = { ...selection, route, runtime_needed: route === 'runtime_build_needed',
        visual_fit: route !== 'visual_assumptions_changed', scope_fit: route !== 'scope_changed',
        deferred_input_supplied: route === 'deferred_contract_ready' };
      const packet = context(await report(turn, route, proposal, ack, thread));
      assert.equal(task().acceptance, null);
      assert.match(packet.result, /Selected UX/);
      await end(turn, packet.result);
      await ask('selection-accept', 'I accept', thread);
    } else if (gate === 'decline') {
      await end(turn, 'The options remain open.');
      await ask('decline-selection', 'I decline further work.', thread);
    } else {
      await report(turn, route, { outcome: 'design_issue', route, reason: 'The qualification for this route is recorded.',
        finding: 'Observed comparison and the current decision require this disposition.',
        ...(route === 'comparison_insufficient' && { conditions_still_fit: true }) }, ack, thread);
    }
    assert.equal(task().next?.code, route);
    assert.equal(task().next.destination, destination);
    assert.equal(Object.keys(store.read().tasks).length, 2);
    if (gate !== 'decline') {
      const outputs = store.read().receipts[task().result].record.body.outputs;
      assert.deepEqual(outputs.map(item => item.kind), gate === 'accept' ? ['selected-ux'] : []);
    }
  });
}

async function prepareVisual(t, route) {
  const fixture = setup(t);
  const { store, product, ask } = fixture;
  const input = localArtifact(product, 'brief.md', 'product-brief', 'Let people manage their own tasks easily.');
  const ux = localArtifact(product, 'ux.md', 'ux-spec', '# UX specification\n\nThe list exposes add and complete.');
  const evidence = localArtifact(product, 'approved.txt', 'evidence', 'Synthetic exact existing approval evidence.');
  const prerequisites = [input, ux].map(artifact => ({ artifact, readiness: 'approved', evidence }));
  if (['ordered_review', 'plan_ready'].includes(route)) {
    const approved = route === 'plan_ready';
    const artifact = localArtifact(product, 'initial-plan.json', 'engineering-plan',
      JSON.stringify({ scope: 'visual', ux: digest(ux), requiredDecisions: approved ? 'accepted' : 'open' }));
    prerequisites.push({ artifact, readiness: approved ? 'approved' : 'ready', evidence });
  }
  await ask('visual-explicit', 'stage: visual-direction\nscope: visual');
  const prepared = store.prepare({ task: 'visual', thread: 'session', intent: { kind: 'assigned', stage: 'visual-direction' },
    assignment: { stage: 'visual-direction', objective: 'Agree on scoped visual principles.', scope: 'visual',
      lane: 'product', track: route === 'existing_feature' ? 'existing' : 'greenfield',
      depth: 'standard', mode: 'principles', input, prerequisites } });
  await ask('visual-confirm-inputs', prepared.ownerAction);
  const started = context(await ask('visual', 'Start Visual Direction'));
  assert.equal(started.stage, 'visual-direction');
  return fixture;
}

const visualRoutes = [
  ['plan_ready', 'accept', 'work-scope', 'visual-brief'],
  ['ordered_review', 'ready', 'work-scope', 'visual-brief'],
  ['existing_feature', 'accept', 'feature-intake', 'visual-brief'],
  ['exploration_approved', 'accept', 'visual-exploration', 'visual-question'],
  ['refinement_requested', 'revise', 'visual-direction', null],
  ['value_challenged', 'result', 'product-framing', null],
  ['behavior_challenged', 'result', 'ux-definition', null],
  ['prerequisite_unavailable', 'result', 'blocked', null],
];
const visualQuestion = {
  outcome: 'visual_question', question: 'Should the composer have equal prominence to the list?', constraints: 'Preserve approved keyboard flow.',
  surfaces: 'Task list and composer', medium: 'Matched static study', criteria: 'Action discoverability and text legibility',
  reason: 'Both options fit the discussion and need a visual comparison.',
};
for (const [route, gate, destination, kind] of visualRoutes) {
  test(`Visual Direction frozen route ${route}`, async t => {
    const { store, ask, stop, report, readGrilling } = await prepareVisual(t, route);
    let turn = 'visual';
    if (route === 'exploration_approved') {
      await report(turn, 'grilling-facts', { outcome: 'method_facts', material_decision: true });
      assert.match(context(await report(turn, 'before-grilling', visualQuestion)).guidance, /could not confirm/);
      await readGrilling(turn);
      const visualRound = '❓ **Q1** - **Hierarchy**: Should both surfaces get equal prominence?\n\n➡️ Compare both treatments under fixed accessibility requirements.';
      await report(turn, 'grilling-round', { outcome: 'awaiting_user', round: visualRound });
      await stop(turn, visualRound);
      turn = 'visual-answer';
      const answer = 'Keep the accessibility requirements and present both.';
      await ask(turn, answer);
      await report(turn, 'grilling-answer', { outcome: 'interpret_answer', answers: [{ question: 'Q1', answer_excerpt: answer }] });
      const understanding = 'We agree to keep the approved accessibility constraints and compare two hierarchy treatments. Do you confirm this understanding?';
      await report(turn, 'grilling-summary', { outcome: 'shared_understanding', summary: understanding });
      await stop(turn, understanding);
      turn = 'visual-understood';
      await ask(turn, 'I confirm.');
    } else {
      await report(turn, 'settled-visual-facts', { outcome: 'method_facts', material_decision: false });
    }
    if (gate === 'result') {
      await report(turn, route, { outcome: 'design_issue', route,
        reason: 'A prerequisite or affected decision needs resolution.', finding: 'The current evidence does not support continuing this direction.' });
    } else {
      const proposal = route === 'exploration_approved' ? visualQuestion
        : { ...visual, route: gate === 'revise' ? 'plan_needed' : route };
      const result = context(await report(turn, 'visual-review', proposal));
      assert.ok(result.result, result.guidance);
      assert.match(result.result, route === 'exploration_approved' ? /Visual exploration question/ : /Visual brief/);
      assert.equal(store.read().tasks.visual.acceptance, null);
      await stop(turn, result.result);
      if (gate === 'accept') await ask('visual-accept', 'I accept');
      if (gate === 'revise') await ask('refine', 'Please refine: Make the focus treatment clearer.');
    }
    const state = store.read();
    const task = state.tasks.visual;
    assert.equal(task.next?.code, route);
    assert.equal(task.next.destination, destination);
    assert.equal(Object.keys(state.tasks).length, 1);
    if (kind) assert.equal(state.receipts[task.result].record.body.outputs[0].kind, kind);
    if (gate === 'revise') {
      assert.equal(task.status, 'running');
      assert.ok(Object.values(state.receipts).some(row => row.record?.body.outputs?.[0]?.kind === 'visual-brief'));
    }
    if (gate === 'ready') {
      assert.equal(task.acceptance, null);
      assert.equal(store.next(task.id).mode, 'ordered');
    }
    if (route === 'exploration_approved') assert.equal(store.next(task.id).mode, 'early');
  });
}

test('a changed scope prevents acceptance of the previous comparison-based selection', async t => {
  const { store, product, ask, stop, report, capture } = await prepareComparison(t);
  capture('compare');
  const result = context(await report('compare', 'comparison-result', compared));
  await stop('compare', result.result);
  await ask('select', 'Start Select UX');
  await report('select', 'selection-facts', { outcome: 'method_facts', material_decision: false });
  const review = context(await report('select', 'selection-review', selection));
  await stop('select', review.result);
  writeFileSync(join(product, 'scope.json'), '{"comparison":{"medium":"functional"}}');
  await ask('stale-selection', 'I accept');
  const task = Object.values(store.read().tasks).find(item => item.stage === 'select-ux');
  assert.equal(task.acceptance, null);
  assert.equal(store.next(task.id).code, 'stale_input');
});

test('a pending Figma comparison holds dependent construction and leaves an independent lane usable', async t => {
  const { store, product, ask, stop, report, capture, prerequisites } = await prepareComparison(t, 'figma_static');
  capture('compare');
  const result = context(await report('compare', 'figma-candidate', compared));
  await stop('compare', result.result);
  const approved = prerequisites[0];
  const selected = { ...localArtifact(product, 'existing-selection.md', 'selected-ux', 'Earlier scoped selection'),
    basis: digest(approved.artifact) };
  assert.throws(() => store.prepare({ task: 'dependent', thread: 'separate-runtime',
    intent: { kind: 'assigned', stage: 'construct-experience' }, assignment: { stage: 'construct-experience',
      objective: 'Construct from the comparison scope', scope: 'app', track: 'greenfield', lane: 'runtime',
      depth: 'standard', input: prerequisites[1].artifact, mode: 'runtime',
      prerequisites: [prerequisites[1], { artifact: selected, readiness: 'approved', evidence: approved.evidence }] } }),
  /awaiting current human review/);
  await ask('independent-assignment', 'stage: work-scope\nscope: app', 'separate-planning');
  const independent = localArtifact(product, 'independent-intent.md', 'intent-basis', 'Archive unrelated meeting notes.');
  const prepared = store.prepare({ task: 'independent', thread: 'separate-planning',
    intent: { kind: 'assigned', stage: 'work-scope' }, assignment: { stage: 'work-scope',
      objective: 'Scope unrelated archival maintenance.', scope: 'app', track: 'greenfield', lane: 'archive',
      depth: 'standard', input: independent, mode: 'routine',
      prerequisites: [{ artifact: independent, readiness: 'approved', evidence: approved.evidence }] } });
  await ask('independent-confirm', prepared.ownerAction, 'separate-planning');
  await ask('independent-launch', store.nativeStatus({ task: 'independent' }).ownerAction, 'separate-planning');
  assert.equal(store.read().tasks.independent.grant.status, 'consumed');
  assert.equal(store.read().tasks.comparison.status, 'waiting_acceptance');
});

test('semantic design proposals reject exact replay, modified duplicates, stale turns and another session', async t => {
  const { store, ask, stop, report, capture } = await prepareComparison(t);
  capture('compare');
  const result = await report('compare', 'comparison-call', compared);
  const revision = store.read().revision;
  assert.deepEqual(await report('compare', 'comparison-call', compared), {});
  assert.ok((await report('compare', 'comparison-call', { ...compared, limitations: 'Changed payload' })).systemMessage);
  assert.deepEqual(await report('compare', 'comparison-call', compared, ack, 'wrong-session'), {});
  assert.equal(store.read().revision, revision);
  await stop('compare', context(result).result);
  await ask('select', 'Start Select UX');
  assert.deepEqual(await report('compare', 'stale-result', compared), {});
  assert.equal(store.read().tasks.comparison.next.code, 'matched_comparison');
});

test('an accepted visual iteration is retained until an explicitly scoped revisit is accepted', async t => {
  const { store, ask, stop, report } = await prepareVisual(t, 'plan_needed');
  await report('visual', 'visual-facts', { outcome: 'method_facts', material_decision: false });
  const original = context(await report('visual', 'visual-result', visual));
  await stop('visual', original.result);
  await ask('visual-accept', 'I accept');
  const accepted = store.read().tasks.visual;
  await ask('revisit-selection', 'stage: visual-direction\ntask: visual', 'revisit-session');
  const prepared = store.prepare({ task: 'visual-revisit', thread: 'revisit-session',
    intent: { kind: 'assigned', stage: 'visual-direction' }, assignment: { stage: accepted.stage,
      scope: accepted.scope, lane: accepted.lane, track: accepted.track, depth: accepted.depth, input: accepted.input,
      prerequisites: accepted.prerequisites, mode: accepted.mode, revisit: accepted.id, objective: 'Revisit focus styling.' } });
  await ask('revisit-inputs', prepared.ownerAction, 'revisit-session');
  await ask('revisit-launch', store.nativeStatus({ task: 'visual-revisit' }).ownerAction, 'revisit-session');
  await report('revisit-launch', 'no-material-change', { outcome: 'method_facts', material_decision: false }, ack, 'revisit-session');
  const draft = context(await report('revisit-launch', 'revisited-visual', { ...visual, character: 'Quiet with stronger focus.' },
    ack, 'revisit-session'));
  await stop('revisit-launch', draft.result, false, 'revisit-session');
  assert.equal(store.read().tasks.visual.supersededBy, undefined);
  await ask('revisit-accept', 'I accept', 'revisit-session');
  assert.equal(store.read().tasks.visual.supersededBy, 'visual-revisit');
  assert.equal(store.acceptedArtifacts('visual').length, 1);
  assert.equal(store.acceptedArtifacts('visual-revisit').length, 1);
});

test('checked provisional coverage leads to exact assembly and a separate Figma owner disposition', async t => {
  const { store, product, privateRoot, ask, stop, report } = setup(t);
  const scopeId = 'experience';
  const artifact = (path, kind, content) => localArtifact(product, path, kind, content);
  const approvedEvidence = artifact('scope-authority.md', 'evidence', 'The owner authorizes these exact scoped fixtures.');
  const external = item => ({ artifact: item, readiness: 'approved', evidence: approvedEvidence });
  const ux = artifact('experience-ux.md', 'ux-spec', 'Show active and done tasks and keep keyboard access.');
  const selected = { ...artifact('experience-selected.md', 'selected-ux', 'Use a visible completion button.'), basis: digest(ux) };
  const scope = artifact('experience-scope.json', 'work-scope', JSON.stringify({ scope: scopeId,
    sections: { execution_route: 'design_first' },
    requirements: { runtimeOnly: false, separateDesign: true } }));
  const basis = [external(scope), external(selected), external(artifact('experience-visual.md', 'visual-brief', 'Keep the status readable.'))];
  const task = key => store.read().tasks[key];
  const output = key => ({ artifact: store.read().receipts[task(key).result].record.body.outputs[0],
    producer: key, readiness: 'ready' });
  let turnNumber = 0;
  const turn = () => `experience-${++turnNumber}`;
  async function launch(stage, prerequisites) {
    const session = stage;
    const initial = turn();
    await ask(initial, `stage: ${stage}\nscope: ${scopeId}`, session);
    await stop(initial, 'Waiting for preparation.', false, session);
    const prepared = store.prepare({ task: stage, thread: session, intent: { kind: 'assigned', stage },
      assignment: { stage, objective: 'Check the exact task list assets.', scope: scopeId, lane: stage,
        mode: 'design', track: 'greenfield', depth: 'standard', input: scope, prerequisites } });
    if (prepared.ownerAction.startsWith('inputs:')) {
      const confirm = turn();
      await ask(confirm, prepared.ownerAction, session);
      await stop(confirm, 'Inputs confirmed.', false, session);
    }
    const work = turn();
    const packet = context(await ask(work, store.nativeStatus({ task: stage }).ownerAction, session));
    assert.equal(packet.stage, stage);
    assert.equal(task(stage).activity, 'active');
    return { work, packet };
  }

  const observed = (stage, work, kind, details) => {
    const current = task(stage);
    const refs = [current.input, ...current.prerequisites.flatMap(item => [item.artifact, ...(item.evidence ? [item.evidence] : [])])];
    writeFileSync(join(privateRoot, '.das-pilot', `capture-${digest([stage, stage, work])}.json`), JSON.stringify({
      task: stage, prepared: current.prepared, scope: digest(refs), thread: stage, turn: work,
      source: 'synthetic', capturedAt: new Date().toISOString(), kind, observations: 'Synthetic Figma fixture.', ...details,
    }), { mode: 0o600 });
  };
  const detail = (stage, version, reviewable, extra = {}) => {
    const current = task(stage);
    const refs = [current.input, ...current.prerequisites.flatMap(item => [item.artifact, ...(item.evidence ? [item.evidence] : [])])];
    return { figma: {
      binding: { type: 'native_revision', revision: version, scope: digest(refs), capture: 'synthetic-experience' },
      links: ['https://www.figma.com/design/Fixture/Experience?node-id=9-1'],
      snapshot: `Synthetic exact snapshot ${version}`, brief: 'Review task completion, readable status and narrow layout.',
      gaps: ['Synthetic external revision and nodes.'], operation: 'read_only', methods: [], reviewable,
    }, ...extra };
  };
  function proposal(packet, kind, route) {
    return { outcome: 'stage_result', route, summary: 'Exact scoped fixture outcome.',
      sections: Object.fromEntries(packet.sections[kind].map(key => [key, `Scoped ${key} for the selected task-list surface.`])) };
  }
  for (const [stage, kind, route] of [['foundations', 'foundation-set', 'components_pending'], ['components', 'component-set', 'coverage_checked']]) {
    const { work, packet } = await launch(stage, [...basis, ...(stage === 'components' ? [output('foundations')] : [])]);
    await report(work, 'facts', { outcome: 'stage_facts', facts: { figma: true } }, ack, stage);
    observed(stage, work, kind, detail(stage, 'assets-v1', false, {
      assets: [{ identity: kind, revision: 'assets-v1', sample: 'Checked fixture representative use.' }],
    }));
    const result = context(await report(work, 'coverage', proposal(packet, kind, route), ack, stage));
    assert.equal(result.disposition, route, JSON.stringify(result));
    assert.equal(task(stage).status, 'completed');
    assert.equal(task(stage).acceptance, null);
    await stop(work, 'Provisional coverage checked.', false, stage);
  }
  const construct = 'construct-experience';
  const { work, packet } = await launch(construct, [...basis, output('foundations'), output('components')]);
  await report(work, 'construction-facts', { outcome: 'stage_facts', facts: { figma: true, essentialBoundary: false } }, ack, construct);
  const candidate = proposal(packet, 'experience-candidate', 'exact_candidate');
  assert.match(context(await report(work, 'no-capture', candidate, ack, construct)).guidance, /could not confirm/);
  observed(construct, work, 'experience-candidate', detail(construct, 'candidate-v1', true));
  const initial = context(await report(work, 'candidate', candidate, ack, construct));
  assert.match(initial.result, /Synthetic Figma fixture/);
  assert.match(initial.result, /node-id=9-1/);
  assert.equal(task(construct).status, 'waiting_acceptance');
  assert.equal(task(construct).acceptance, null);
  const oldTarget = task(construct).gate.target;
  const oldResult = task(construct).result;
  await stop(work, initial.result, false, construct);
  const checkpoint = join(privateRoot, '.das-pilot', 'checkpoint.json');
  const { state: reviewState } = JSON.parse(readFileSync(checkpoint));
  while (reviewState.revision < 3071) {
    const key = `review-history-${++reviewState.revision}`;
    reviewState.receipts[key] = { id: key, revision: reviewState.revision, task: 'fixture-history', fingerprint: digest(key) };
  }
  writeFileSync(checkpoint, JSON.stringify({ state: reviewState, sha256: digest(reviewState) }) + '\n');
  store.nativeHook({ hook_event_name: 'SessionStart', cwd: product, session_id: construct,
    model: 'fixture', permission_mode: 'default', transcript_path: null, source: 'compact' });
  assert.equal(store.verifyHistory().archivedReceipts, 3072);
  assert.equal(task(construct).gate.target, oldTarget);

  async function refresh(version) {
    const update = turn();
    await ask(update, 'Check the current revision', construct);
    observed(construct, update, 'experience-candidate', detail(construct, version, true));
    const result = context(await report(update, `refresh-${update}`, candidate, ack, construct));
    assert.match(result.result, new RegExp(version));
    await stop(update, result.result, false, construct);
  }
  await refresh('candidate-v2');
  assert.equal(task(construct).gate.revisedFrom, oldTarget);
  assert.equal(store.read().receipts[oldResult].record.body.review.binding.revision, 'candidate-v1');
  const stale = turn();
  await ask(stale, `accept: ${construct} ${store.read().revision} ${oldTarget}`, construct);
  await stop(stale, 'The old revision remains unaccepted.', false, construct);
  assert.equal(task(construct).acceptance, null);
  await refresh('candidate-v2');
  assert.equal(task(construct).gate.current, true);
  const pending = task(construct);
  const readback = detail(construct, 'candidate-v2', true).figma;
  writeFileSync(join(privateRoot, '.das-pilot', `readback-${digest([construct, pending.prepared, pending.gate.target])}.json`),
    JSON.stringify({ task: construct, prepared: pending.prepared, target: pending.gate.target, source: 'synthetic',
      capturedAt: new Date(Date.now() + 1).toISOString(), links: readback.links, binding: readback.binding, snapshot: readback.snapshot }),
    { mode: 0o600 });
  await new Promise(resolve => setTimeout(resolve, 3));
  const accepted = turn();
  await ask(accepted, 'I accept', construct);
  await stop(accepted, 'The current candidate is confirmed for its separate experience review.', false, construct);
  assert.equal(task(construct).status, 'completed');
  assert.equal(task(construct).acceptance, null);
  assert.ok(task(construct).reviewAcknowledgement.readback);
  assert.equal(task(construct).next.destination, 'review-experience');
  assert.equal(Object.keys(store.read().tasks).length, 3);

  const reviewStage = 'review-experience';
  const reviewTurn = turn();
  const reviewPacket = context(await ask(reviewTurn, 'Start Review Experience', construct));
  assert.equal(reviewPacket.stage, reviewStage);
  const reviewTask = Object.values(store.read().tasks).find(item => item.stage === reviewStage);
  assert.equal(reviewTask.binding.thread, construct);
  assert.equal(reviewTask.acceptance, null);
});

test('ordered scope keeps draft assumptions linked without approving scope, even after owner disposition', async t => {
  const { store, product, ask, stop, report } = setup(t);
  const stage = 'work-scope';
  const evidence = localArtifact(product, 'ordered-review.md', 'evidence', 'Owner checks the exact reviewed proposals.');
  const prerequisites = [
    ['product-brief', 'approved'], ['ux-spec', 'approved'], ['visual-brief', 'draft'],
    ['engineering-plan', 'draft'], ['ordered-review-evidence', 'ready'], ['selected-ux', 'approved'],
  ].map(([kind, readiness]) => ({
    artifact: localArtifact(product, `${kind}.md`, kind, `Exact ${kind} proposal.`), readiness,
    ...(readiness !== 'draft' && { evidence }),
  }));
  prerequisites.at(-1).artifact.basis = digest(prerequisites[1].artifact);
  await ask('ordered-select', 'stage: work-scope\nscope: ordered');
  const prepared = store.prepare({ task: 'draft-scope', thread: 'session', intent: { kind: 'assigned', stage },
    assignment: { stage, objective: 'Draft scope against explicit visual and technical assumptions.', scope: 'ordered',
      lane: 'product', depth: 'standard', track: 'greenfield', mode: 'ordered', input: prerequisites[0].artifact, prerequisites } });
  await ask('ordered-confirm', prepared.ownerAction);
  const packet = context(await ask('ordered-launch', store.nativeStatus({ task: 'draft-scope' }).ownerAction));
  const scope = () => store.read().tasks['draft-scope'];
  await report('ordered-launch', 'scope-facts', { outcome: 'stage_facts', facts: { materialDecision: false, contractInputs: false,
    validationRequired: false, productionCoverage: false, independentUnit: false, figma: false } });
  const draft = { outcome: 'stage_result', route: 'foundations_needed', summary: 'Draft scope assumes local design coverage',
    sections: { ...Object.fromEntries(packet.sections['work-scope'].map(key => [key, 'Current explicit draft assumption.'])),
      execution_route: 'design_first' },
    requirements: { runtimeOnly: false, separateDesign: true, handoff: false, sharedSystem: false, validation: false, essentialBoundary: false },
  };
  assert.match(context(await report('ordered-launch', 'premature', draft)).guidance, /could not confirm/);
  const review = context(await report('ordered-launch', 'record-draft', { ...draft, draft: true }));
  await stop('ordered-launch', review.result);
  assert.equal(scope().status, 'waiting_input');
  assert.equal(scope().result, null);
  assert.equal(scope().acceptance, null);
  assert.ok(scope().gate.id);
  assert.match(context(await ask('ordered-choice', 'I choose Revise draft assumptions')).guidance, /exact draft/);
  assert.equal(scope().status, 'running');
  assert.equal(scope().acceptance, null);
  assert.equal(scope().next, null);
});

test('confirmed routine delegation authorizes the exact bounded scope without granting integration', async t => {
  const { store, product, ask, stop, report } = setup(t);
  const objective = 'Archive a bounded set of outdated meeting notes.';
  const intent = localArtifact(product, 'routine-intent.json', 'intent-basis', JSON.stringify({
    scope: 'routine', delegation: { delegate: 'codex', lane: 'docs', objective,
      expires: new Date(Date.now() + 60_000).toISOString(), authority: 'routine_scope' },
  }));
  const evidence = localArtifact(product, 'routine-delegation.md', 'evidence', 'Owner explicitly delegates the bounded documentation scope.');
  await ask('routine-select', 'stage: work-scope\nscope: routine');
  const prepared = store.prepare({ task: 'delegated-scope', thread: 'session', intent: { kind: 'assigned', stage: 'work-scope' },
    assignment: { stage: 'work-scope', objective, scope: 'routine', lane: 'docs', depth: 'standard', track: 'existing',
      mode: 'routine', input: intent, prerequisites: [{ artifact: intent, readiness: 'approved', evidence }] } });
  await ask('routine-confirm', prepared.ownerAction);
  const packet = context(await ask('routine-launch', store.nativeStatus({ task: 'delegated-scope' }).ownerAction));
  await report('routine-launch', 'routine-facts', { outcome: 'stage_facts', facts: { materialDecision: false, contractInputs: false,
    validationRequired: false, productionCoverage: false, independentUnit: false, figma: false } });
  const result = context(await report('routine-launch', 'standing-delegation', {
    outcome: 'stage_result', route: 'routine_scope', summary: 'Bound routine document archival.',
    sections: { ...Object.fromEntries(packet.sections['work-scope'].map(key => [key, 'Scoped documentation cleanup authority.'])),
      execution_route: 'routine' },
    requirements: { runtimeOnly: false, separateDesign: false, handoff: false, sharedSystem: false, validation: false, essentialBoundary: false },
  }));
  assert.match(result.guidance, /confirmed standing delegation/);
  await stop('routine-launch', result.result);
  const scope = store.read().tasks['delegated-scope'];
  assert.equal(scope.status, 'completed');
  assert.deepEqual(scope.acceptance.delegation, intent);
  assert.equal(scope.next.destination, 'integrate-experience');
  assert.equal(Object.keys(store.read().tasks).length, 1);
});

test('engineering methods deliver both pinned originals and require captured work and exact seam confirmation',
  { skip: !process.env.DAS_TEST_MANAGED_ORIGINALS && 'Requires the reviewed managed originals' }, async t => {
    const { store, product, privateRoot, ask, stop, report, readOriginal } = setup(t);
    const stage = 'engineering-contracts';
    const seed = process.env.DAS_TEST_MANAGED_ORIGINALS;
    for (const method of ['codebase-design', 'api-and-interface-design']) {
      cpSync(join(seed, '.agents', 'skills', method), join(product, '.agents', 'skills', method), { recursive: true });
    }
    const proof = localArtifact(product, 'approval.md', 'evidence', 'Owner approval for the exact product inputs.');
    const prerequisites = ['product-brief', 'ux-spec', 'visual-brief'].map(kind => ({
      artifact: localArtifact(product, `${kind}.md`, kind, `Scoped approved ${kind}.`), readiness: 'approved', evidence: proof,
    }));
    await ask('method-select', 'stage: engineering-contracts\nscope: engineering');
    const prepared = store.prepare({ task: 'method-plan', thread: 'session', intent: { kind: 'assigned', stage },
      assignment: { stage, objective: 'Plan the task status boundary.', scope: 'engineering', lane: 'engineering',
        mode: 'planning', track: 'greenfield', depth: 'standard', input: prerequisites[0].artifact, prerequisites } });
    await ask('method-confirm', prepared.ownerAction);
    const packet = context(await ask('method-launch', store.nativeStatus({ task: 'method-plan' }).ownerAction));
    await report('method-launch', 'engineering-facts', { outcome: 'stage_facts', facts: {
      materialDecision: false, materialDomainChange: false, interfaceDesign: true, publicInterface: true,
    } });
    const decisions = { outcome: 'design_decision', question: 'Which public seam can exercise task status behavior?',
      recommendation: 'Status handler', alternatives: ['Status handler', 'CLI entrypoint'] };
    const review = context(await report('method-launch', 'exact-seam', decisions));
    await stop('method-launch', review.result);
    assert.match(context(await ask('method-decision', 'I choose Status handler')).guidance, /exact owner choice/);
    const task = () => store.read().tasks['method-plan'];
    const plan = { outcome: 'stage_result', route: 'plan_and_visual_ready', summary: 'Plan uses the owner-confirmed status handler.',
      sections: Object.fromEntries(packet.sections['engineering-plan'].map(field => [field, 'Specific task status handling and scoped checks.'])),
      tdd_seam: 'Status handler' };
    assert.match(context(await report('method-decision', 'read-alone', plan)).guidance, /could not confirm/);
    function observedProcedures() {
      const current = task();
      const artifacts = [current.input, ...current.prerequisites.flatMap(item => [item.artifact, item.evidence])];
      writeFileSync(join(privateRoot, '.das-pilot', `capture-${digest([current.id, 'session', 'method-decision'])}.json`),
        JSON.stringify({ task: current.id, prepared: current.prepared, thread: 'session', turn: 'method-decision',
          scope: digest(artifacts), source: 'authorized_capture', kind: 'engineering-plan', capturedAt: new Date().toISOString(),
          observations: 'Deterministic test-only engineering collector envelope.',
          procedures: [
            { method: 'codebase-design', outcome: 'Compared two boundary designs and chose the deeper status handler.',
              artifact: 'Scoped comparison of status handler versus CLI entrypoint.' },
            { method: 'api-and-interface-design', outcome: 'Established caller-facing status and authorization rules.',
              artifact: 'Acceptance examples for status codes and bounded errors.' },
          ] }), { mode: 0o600 });
    }
    observedProcedures();
    const outcome = context(await report('method-decision', 'scoped-plan', plan));
    assert.equal(outcome.disposition, 'plan_and_visual_ready', JSON.stringify(outcome));
    assert.equal(task().status, 'completed');
    const result = store.read().receipts[task().result].record.body;
    assert.deepEqual(Object.keys(result.methods), ['codebase-design', 'api-and-interface-design']);
    assert.equal(result.decisionRefs.length, 1);
    await stop('method-decision', 'The plan is ready. Implementation still requires its own authorization.');
  });

test('an approved calibration question yields an exact inconclusive study for its originating gate', async t => {
  const { store, product, privateRoot, ask, stop, report } = setup(t);
  const artifact = (kind, text) => localArtifact(product, `${kind}.md`, kind, text);
  const proof = artifact('evidence', 'Exact approved input fixture.');
  const accepted = artifact('ux-spec', 'Clear primary control and keyboard access.');
  const selected = { ...artifact('selected-ux', 'Use the visible control.'), basis: digest(accepted) };
  const workScope = artifact('work-scope', JSON.stringify({ scope: 'calibration',
    sections: { execution_route: 'design_first' } }));
  const brief = artifact('visual-brief', 'Readable status and adequate contrast.');
  const refs = [workScope, selected, brief].map(artifact => ({ artifact, readiness: 'approved', evidence: proof }));
  async function launch(stage, mode, prerequisites, thread) {
    await ask(`${stage}-select`, `stage: ${stage}\nscope: calibration`, thread);
    const prepared = store.prepare({ task: stage, thread, intent: { kind: 'assigned', stage },
      assignment: { stage, objective: 'Resolve spacing on the approved surface.', scope: 'calibration',
        lane: 'design', track: 'greenfield', depth: 'standard', mode, input: prerequisites[0].artifact, prerequisites } });
    if (prepared.ownerAction.startsWith('inputs:')) await ask(`${stage}-inputs`, prepared.ownerAction, thread);
    return context(await ask(`${stage}-work`, store.nativeStatus({ task: stage }).ownerAction, thread));
  }
  await launch('foundations', 'design', refs, 'session');
  await report('foundations-work', 'foundation-facts', { outcome: 'stage_facts', facts: { figma: false } });
  const question = context(await report('foundations-work', 'question', { outcome: 'stage_result', route: 'calibration_approved',
    summary: 'Approve a static spacing calibration question.', sections: { question: 'Should status spacing be larger?',
      origin: 'foundations', surface: 'Approved task-list specimen.', fixed_constraints: 'Keep behavior and contrast fixed.',
      criteria: 'Readable status and unambiguous grouping.', medium: 'static', rationale: 'Both treatments fit the brief.' } }));
  await stop('foundations-work', question.result);
  await ask('foundations-accept', 'I accept');
  await stop('foundations-accept', 'Exact visual question approved.');
  const foundations = store.read().tasks.foundations;
  const visualQuestion = store.read().receipts[foundations.result].record.body.outputs[0];
  const visual = await launch('visual-exploration', 'calibration', [
    { artifact: visualQuestion, producer: foundations.id, readiness: 'approved' },
    { artifact: artifact('calibration-surface', 'Approved task-list specimen with a status and primary control.'), readiness: 'ready' },
  ], 'exploration-session');
  const task = () => store.read().tasks['visual-exploration'];
  await report('visual-exploration-work', 'explore-facts', { outcome: 'stage_facts', facts: { figma: false } }, ack, 'exploration-session');
  const current = task();
  const inputs = [current.input, ...current.prerequisites.map(item => item.artifact)];
  writeFileSync(join(privateRoot, '.das-pilot',
    `capture-${digest([current.id, 'exploration-session', 'visual-exploration-work'])}.json`),
    JSON.stringify({ task: current.id, prepared: current.prepared, thread: 'exploration-session', turn: 'visual-exploration-work',
      scope: digest(inputs), kind: 'visual-study', source: 'authorized_capture', capturedAt: new Date().toISOString(),
      observations: 'Deterministic collector fixture for matched static alternatives.',
      alternatives: [{ label: 'Current', reference: 'fixture/current', snapshot: 'Current visual specimen.' },
        { label: 'Larger', reference: 'fixture/larger', snapshot: 'Visual specimen with larger spacing.' }] }), { mode: 0o600 });
  const proposal = { outcome: 'stage_result', route: 'retain_foundations', summary: 'The scoped study is inconclusive.',
    sections: { ...Object.fromEntries(visual.sections['visual-study'].map(key => [key, 'Compared exact spacing treatments under fixed behavior.'])),
      disposition: 'inconclusive' } };
  const result = context(await report('visual-exploration-work', 'study', proposal, ack, 'exploration-session'));
  assert.match(result.result, /inconclusive/);
  assert.equal(task().acceptance, null);
  await stop('visual-exploration-work', result.result, false, 'exploration-session');
  await ask('study-owner', 'I accept', 'exploration-session');
  assert.equal(task().next.destination, 'foundations');
  assert.deepEqual(store.read().receipts[task().result].record.body.outputs.map(item => item.kind), ['visual-study']);
  assert.equal(Object.keys(store.read().tasks).length, 2);
});

test('an ordinary existing-product request opens collaborative intake and can be declined by its owner', async t => {
  const { store, ask, stop, call, report } = setup(t);
  const wording = 'Our existing task list needs a clearer completion label.';
  assert.match(context(await ask('feature', wording)).guidance, /Feature Intake/);
  const packet = context(await call('feature', 'classify', 'select_stage', {
    stage: 'feature-intake', objective: 'Qualify a clearer completion label.',
  }));
  assert.equal(packet.stage, 'feature-intake');
  assert.equal(packet.inputs[0].preview, wording);
  assert.doesNotMatch(JSON.stringify(packet), /pilot prepare|checkpoint\.json|contract\.json/);
  const current = () => Object.values(store.read().tasks).find(row => row.stage === 'feature-intake');
  assert.equal(current().grant, null);
  const attempted = context(await report('feature', 'forged-decline', {
    outcome: 'stage_result', route: 'declined', summary: 'Claim that the owner declined.',
  }));
  assert.equal(attempted.guidance.includes('could not confirm'), true);
  assert.equal(current().status, 'running');
  await stop('feature', 'Is the current completion label approved for the affected surface?');
  await ask('decline', 'I decline further work.');
  assert.equal(current().status, 'declined');
  assert.equal(current().next.destination, 'complete');
});

for (const consequential of [false, true]) {
  test(`Feature Intake ${consequential ? 'reopens consequential UX' : 'reuses exact routine scope in the current session'}`, async t => {
    const { store, product, ask, stop, report } = setup(t);
    const objective = consequential ? 'Decide whether completing a task can notify other users.' : 'Restore the approved completion label.';
    const requested = localArtifact(product, 'request.md', 'requested-change', objective);
    const evidence = localArtifact(product, 'authority.md', 'evidence', 'The owner approved the exact applicable intent.');
    const kind = consequential ? 'product-brief' : 'intent-basis';
    const approved = localArtifact(product, 'intent.json', kind, JSON.stringify({ scope: 'tasks', objective }));
    await ask('assign', 'stage: feature-intake\nscope: tasks');
    const prepared = store.prepare({ task: 'intake', thread: 'session', intent: { kind: 'assigned', stage: 'feature-intake' },
      assignment: { stage: 'feature-intake', objective, scope: 'tasks', lane: 'product', depth: 'standard', track: 'existing',
        mode: 'intake', input: requested,
        prerequisites: [{ artifact: requested, readiness: 'ready' }, { artifact: approved, readiness: 'approved', evidence }] } });
    await ask('confirm', prepared.ownerAction);
    const launch = store.nativeStatus({ task: 'intake' }).ownerAction;
    assert.equal(context(await ask('launch', launch)).stage, 'feature-intake');
    await report('launch', 'facts', { outcome: 'stage_facts', facts: { materialDecision: consequential } });
    const proposal = { outcome: 'stage_result', route: consequential ? 'behavior_unsettled' : 'routine_intent', summary: objective,
      sections: { intended_change: objective, product_context: 'Existing browser task list and completion control.',
        reusable_bindings: 'Exact approved task completion intent.', open_decisions: consequential ? 'Eligibility and notification timing.' : 'None within the existing scope.',
        gaps: consequential ? 'Recipient expectations need an owner decision.' : 'Check the complete and open states.',
        execution_depth: consequential ? 'standard' : 'routine', verification_risk: consequential ? 'independent' : 'targeted',
        evaluation: consequential ? 'reasoning' : 'inline', next_disposition: consequential ? 'behavior_open' : 'bounded_routine' } };
    if (consequential) {
      const blocked = context(await report('launch', 'force-routine', { ...proposal, route: 'routine_intent',
        sections: { ...proposal.sections, execution_depth: 'routine', evaluation: 'inline', next_disposition: 'bounded_routine' } }));
      assert.match(blocked.guidance, /could not confirm/);
      assert.equal(store.read().tasks.intake.result, null);
    }
    const disposition = context(await report('launch', 'intake-result', proposal));
    assert.equal(disposition.proposedSuccessor, consequential ? 'ux-definition' : 'work-scope');
    assert.equal(Object.keys(store.read().tasks).length, 1);
    await stop('launch', objective);
    if (consequential) {
      const handoff = store.next('intake');
      assert.match(handoff.prompt, /^stage: ux-definition\nscope: tasks/);
      assert.equal(handoff.launch, 'separate_grant');
    } else {
      const next = context(await ask('scope-launch', 'Start Work Scope'));
      assert.equal(next.stage, 'work-scope');
      assert.equal(next.mode, 'routine');
      const scope = Object.values(store.read().tasks).find(task => task.stage === 'work-scope');
      assert.deepEqual(scope.input, approved);
      assert.equal(scope.binding.thread, 'session');
      assert.equal(scope.inputConfirmation.inheritedFrom, 'intake');
      assert(!Object.values(store.read().tasks).some(task => ['ux-definition', 'product-framing'].includes(task.stage)));
    }
  });
}

test('a maintenance finding can feed Feature Intake with its exact report after separate owner launch', async t => {
  const { store, product, privateRoot, ask, stop, report } = setup(t);
  const stage = 'maintenance';
  const input = localArtifact(product, 'maintenance.json', 'maintenance-input', JSON.stringify({
    scope: 'tasks', areas: ['ux'], findingType: 'user_facing', repairAuthority: false,
  }));
  const intent = localArtifact(product, 'active-ux.md', 'ux-spec', 'The current task list has one user.');
  const evidence = localArtifact(product, 'approved-ux.md', 'evidence', 'The owner confirms the exact current UX.');
  await ask('select', 'stage: maintenance\nscope: tasks');
  const initial = store.prepare({ task: stage, thread: 'session', intent: { kind: 'assigned', stage },
    assignment: { stage, scope: 'tasks', lane: 'product', mode: 'maintenance', track: 'existing', depth: 'standard',
      objective: 'Triage feedback about shared task lists.', input, prerequisites: [
        { artifact: input, readiness: 'ready' }, { artifact: intent, readiness: 'approved', evidence },
      ], facts: { unresolvedFailure: false, devtools: false, materialDecision: false } } });
  await ask('confirm', initial.ownerAction);
  const work = 'audit';
  const packet = context(await ask(work, store.nativeStatus({ task: stage }).ownerAction));
  assert.equal(packet.stage, stage);
  const { prepared } = store.read().tasks[stage];
  const route = 'user_facing_triage';
  writeFileSync(join(privateRoot, '.das-pilot', `capture-${digest([stage, 'session', work])}.json`), JSON.stringify({
    task: stage, prepared, thread: 'session', turn: work, scope: digest([input, input, intent, evidence]),
    source: 'authorized_capture', capturedAt: new Date().toISOString(), kind: 'maintenance-report',
    observations: 'Audit of the exact shared-list request against current approved UX.',
    continuity: { classification: route, revisions: [digest(input), digest(intent)], inspected: ['ux'],
      evidence: 'Current scope covers one user. Requested collaborators need outcome and permissions triage.' },
  }), { mode: 0o600 });
  const proposal = { outcome: 'stage_result', route, summary: 'Triage the requested collaborative task list.',
    sections: { affected_references: 'Existing single-user interaction spec.', observed_evidence: 'Audit of the collaborator request.',
      findings: 'The affected behavior needs an explicit product decision.', cause_uncertainty: 'No reported runtime failure.',
      impact: 'Potential sharing and permissions change.', ownership_invalidations: 'Product and UX own the open question.',
      fix_checks: 'First settle collaborators and permission states.', next_action: 'Qualify the user outcome in Feature Intake.' } };
  const result = context(await report(work, 'follow-up', proposal));
  assert.equal(result.proposedSuccessor, 'feature-intake');
  const audit = store.read().tasks[stage];
  const output = store.read().receipts[audit.result].record.body.outputs[0];
  assert.equal(output.kind, 'maintenance-report');
  assert.equal(Object.keys(store.read().tasks).length, 1);
  await stop(work, proposal.summary);
  const carried = context(await ask('intake', 'Start Feature Intake'));
  assert.equal(carried.stage, 'feature-intake');
  assert.equal(carried.inputs.find(item => item.kind === 'maintenance-report').revision, output.revision);
  const successor = Object.values(store.read().tasks).find(task => task.stage === 'feature-intake');
  assert.equal(successor.binding.thread, 'session');
  assert.deepEqual(successor.prerequisites.find(item => item.artifact.kind === 'ux-spec').artifact, intent);
  assert.deepEqual(successor.input, output);
  assert.equal(successor.grant.status, 'consumed');
});

test('an archived accepted challenge holds only consumers of the affected revision', async t => {
  const { store, product, privateRoot, ask, stop, report } = setup(t);
  const stage = 'maintenance';
  const scope = 'tasks';
  const input = localArtifact(product, 'maintenance.json', 'maintenance-input', JSON.stringify({ scope, areas: ['ux'] }));
  const intent = localArtifact(product, 'ux-v1.md', 'ux-spec', 'The owner approved single-user completion.');
  const independent = localArtifact(product, 'other-ux.md', 'ux-spec', 'The owner approved independent editing controls.');
  const proof = localArtifact(product, 'approval.md', 'evidence', 'Exact owner approval for these scoped fixtures.');
  const approved = artifact => ({ artifact, readiness: 'approved', evidence: proof });
  await ask('select-maintenance', 'stage: maintenance\nscope: tasks');
  const initial = store.prepare({ task: stage, thread: 'session', intent: { kind: 'assigned', stage },
    assignment: { stage, scope, lane: 'product', mode: 'maintenance', track: 'existing', depth: 'standard',
      objective: 'Check accepted behavior against the observed use.', input,
      prerequisites: [{ artifact: input, readiness: 'ready' }, approved(intent)],
      facts: { unresolvedFailure: false, devtools: false, materialDecision: true } } });
  await ask('confirm-input', initial.ownerAction);
  const work = 'record-finding';
  await ask(work, store.nativeStatus({ task: stage }).ownerAction);
  const { prepared } = store.read().tasks[stage];
  const route = 'behavior_challenged';
  writeFileSync(join(privateRoot, '.das-pilot', `capture-${digest([stage, 'session', work])}.json`), JSON.stringify({
    task: stage, prepared, thread: 'session', turn: work, scope: digest([input, input, intent, proof]),
    source: 'authorized_capture', capturedAt: new Date().toISOString(), kind: 'maintenance-report',
    observations: 'Observed the simulated change in the expected collaborators.',
    continuity: { classification: route, revisions: [digest(input), digest(intent)], inspected: ['ux'],
      evidence: 'The single-user constraint now needs an owner decision for the exact current task experience.' },
  }), { mode: 0o600 });
  const proposal = { outcome: 'stage_result', route, summary: 'Confirm the exact challenge to single-user behavior.',
    sections: { affected_references: 'Current single-user UX revision.', observed_evidence: 'Scoped simulated maintenance review.',
      findings: 'Feedback challenges the single-user model.', cause_uncertainty: 'No unresolved runtime failure.',
      impact: 'The exact behavior requires a renewed decision.', ownership_invalidations: 'UX owner, current single-user revision only.',
      fix_checks: 'Confirm collaborators and permissions with the owner.', next_action: 'Reopen UX Definition.' } };
  const pending = context(await report(work, 'challenge', proposal));
  assert.equal(store.read().tasks[stage].status, 'waiting_acceptance');
  assert.equal(store.read().tasks[stage].challenged, undefined);
  await stop(work, pending.result);
  await ask('accept-challenge', 'I accept');
  await stop('accept-challenge', 'The exact finding is acknowledged.');
  assert.deepEqual(store.read().tasks[stage].challenged, [intent]);
  const checkpoint = join(privateRoot, '.das-pilot', 'checkpoint.json');
  const { state } = JSON.parse(readFileSync(checkpoint));
  for (let i = state.revision; i < 3071; i += 1) {
    const key = `challenge-history-${++state.revision}`;
    state.receipts[key] = { id: key, revision: state.revision, task: 'fixture-history', fingerprint: digest(key) };
  }
  writeFileSync(checkpoint, JSON.stringify({ state, sha256: digest(state) }) + '\n');
  await ask('activate-generation', 'stage: feature-intake\nscope: tasks', 'intake-thread');
  assert.equal(JSON.parse(readFileSync(checkpoint)).state.tasks[stage], undefined);
  const requested = localArtifact(product, 'request.md', 'requested-change', 'Qualify a bounded interface change.');
  const prepare = (task, basis) => store.prepare({ task, thread: 'intake-thread',
    intent: { kind: 'assigned', stage: 'feature-intake' },
    assignment: { stage: 'feature-intake', scope, lane: 'product', mode: 'intake', track: 'existing', depth: 'standard',
      objective: 'Triage the bounded interface change.', input: requested,
      prerequisites: [{ artifact: requested, readiness: 'ready' }, approved(basis)] } });
  assert.throws(() => prepare('stale-consumer', intent), /exact prerequisite has a material challenge/);
  assert.match(prepare('independent-consumer', independent).ownerAction, /^inputs:/);
  assert.equal(store.read().tasks['stale-consumer'], undefined);
  assert.equal(store.read().tasks['independent-consumer'].grant, null);
  assert.equal(store.verifyHistory().acceptedTasks, 1);
});

async function acceptDashboardScope({ store, product, ask, stop, report }, name = 'dashboard', thread = 'planning', suffix = '') {
  const basis = localArtifact(product, `intent-${name}${suffix}.json`, 'intent-basis',
    JSON.stringify({ scope: name, objective: 'Keep the dashboard table behavior and tune its presentation.' }));
  const evidence = localArtifact(product, `approved-${name}${suffix}.md`, 'evidence', 'Exact owner-approved dashboard intent.');
  const id = `${name}-scope${suffix}`;
  await ask(`select${suffix}`, `stage: work-scope\nscope: ${name}`, thread);
  const prepared = store.prepare({ task: id, thread, intent: { kind: 'assigned', stage: 'work-scope' }, assignment: {
    stage: 'work-scope', mode: 'routine', input: basis, prerequisites: [{ artifact: basis, readiness: 'approved', evidence }],
    scope: name, track: 'existing', lane: 'product', depth: 'routine', objective: 'Dashboard table spacing and accessibility.',
    ...(suffix === '-revisit' && { revisit: `${name}-scope` }),
  } });
  await ask(`confirm${suffix}`, prepared.ownerAction, thread);
  const turn = `scope-launch${suffix}`;
  const packet = context(await ask(turn, store.nativeStatus({ task: id }).ownerAction, thread));
  await report(turn, `scope-facts${suffix}`, { outcome: 'stage_facts', facts: {
    materialDecision: false, contractInputs: false, validationRequired: false, productionCoverage: false,
    independentUnit: false, figma: false,
  } }, ack, thread);
  const sections = Object.fromEntries(packet.sections['work-scope'].map(key => [key, 'Keep unchanged behavior and accessibility within the dashboard table.']));
  const outcome = context(await report(turn, `scope-result${suffix}`, { outcome: 'stage_result', route: 'routine_scope',
    summary: `Approve dashboard table spacing within the current routine scope. ${suffix}`,
    sections: { ...sections, execution_route: 'routine' }, requirements: {
      runtimeOnly: false, separateDesign: false, handoff: false, sharedSystem: false, validation: false, essentialBoundary: false,
    } }, ack, thread));
  assert.ok(outcome.result, JSON.stringify(outcome));
  await stop(turn, outcome.result, false, thread);
  await ask(`accept-scope${suffix}`, 'I accept', thread);
  await stop(`accept-scope${suffix}`, 'The dashboard scope is approved.', false, thread);
  const state = store.read();
  assert.ok(state.tasks[id].acceptance);
  return { artifact: state.receipts[state.tasks[id].result].record.body.outputs[0], producer: id, readiness: 'approved' };
}

const dashboardClassification = { stage: 'feature-intake',
  objective: 'Qualify a dashboard table spacing change.' };
const dashboardRequest = 'Make the existing dashboard table header padding match the approved table style.';
const routineIntake = { outcome: 'stage_result', route: 'routine_intent', summary: 'Propose routine scope for dashboard padding.',
  sections: { intended_change: 'Adjust just table header padding.', product_context: 'Dashboard table.',
    reusable_bindings: 'Use the current approved dashboard scope.', open_decisions: 'None within this bounded change.',
    gaps: 'Verify header spacing and keyboard focus.', execution_depth: 'routine', verification_risk: 'targeted',
    evaluation: 'inline', next_disposition: 'bounded_routine' } };

test('intake matches a paraphrased area without requiring the private scope name', async t => {
  const fx = setup(t);
  const approved = await acceptDashboardScope(fx, 'opaque-fixture');
  const request = 'Please adjust spacing between table controls, preserving the dashboard behavior.';
  await fx.ask('request', request);
  const packet = context(await fx.call('request', 'select', 'select_stage', { stage: 'feature-intake' }));
  const task = Object.values(fx.store.read().tasks).find(item => item.stage === 'feature-intake');
  assert.equal(packet.approvedContext, 'current');
  assert.deepEqual(task.prerequisites[1], approved);
  assert.equal(task.grant, null);
  const fetched = context(await fx.call('request', 'context', 'get_context', { kind: 'work-scope' }));
  assert.equal(fetched.persistence, 'read');
  assert.equal(fetched.input.revision, approved.artifact.revision);
  assert.equal(context(await fx.call('request', 'context-missing', 'get_context', { kind: 'ux-spec' })).persistence, 'rejected');
});

test('intake leaves competing paraphrase matches open', async t => {
  const fx = setup(t);
  await acceptDashboardScope(fx, 'first-opaque-scope', 'first-planning');
  await acceptDashboardScope(fx, 'second-opaque-scope', 'second-planning');
  await fx.ask('request', 'Please adjust spacing between table controls, preserving the dashboard behavior.');
  const packet = context(await fx.call('request', 'select', 'select_stage', { stage: 'feature-intake' }));
  const task = Object.values(fx.store.read().tasks).find(item => item.stage === 'feature-intake');
  assert.equal(packet.approvedContext, 'ambiguous');
  assert.equal(task.prerequisites.length, 1);
  assert.equal(task.grant, null);
});

test('Stop retains the entire displayed frontier and waits after a partial reply', async t => {
  const fx = setup(t);
  await fx.ask('framing', prompt);
  await fx.call('framing', 'select', 'select_stage', { stage: 'product-framing' });
  const frontier = Array.from({ length: 21 }, (_, index) =>
    `❓ **Q${index + 1}** - **Decision ${index + 1}**: Evaluate the implications for this independently testable behavior in the Todo List.\n\n➡️ Keep the simplest behavior consistent with the user goal and identify any interaction with the other open decisions.`).join('\n\n---\n\n');
  assert(frontier.length > 4096);
  assert.equal((await fx.stop('framing', 'Here are the decisions we can settle together.\n\n' + frontier)).decision, undefined);
  await fx.ask('partial', 'Keep the first interaction on the home screen.');
  const result = context(await fx.report('partial', 'answer', { outcome: 'interpret_answer',
    answers: [{ question: 'Q1', answer_excerpt: 'Keep the first interaction on the home screen.' }] }));
  assert.deepEqual(result.outstanding, Array.from({ length: 20 }, (_, index) => `Q${index + 2}`));
  const state = fx.store.read();
  const task = Object.values(state.tasks)[0];
  assert.equal(state.receipts[task.gate.id].record.body.question, frontier);
  assert.equal(task.status, 'waiting_input');
  assert.equal(task.acceptance, null);
});

test('ordinary dashboard request reuses the exact accepted scope before proposing bounded routine work', async t => {
  const fx = setup(t);
  const approved = await acceptDashboardScope(fx);
  await fx.ask('dashboard-request', dashboardRequest);
  const stage = context(await fx.call('dashboard-request', 'classify', 'select_stage', dashboardClassification));
  assert.equal(stage.stage, 'feature-intake', JSON.stringify(stage));
  assert.deepEqual(stage.inputs.map(item => item.kind), ['requested-change', 'work-scope']);
  const task = () => Object.values(fx.store.read().tasks).find(item => item.stage === 'feature-intake');
  assert.deepEqual(task().prerequisites[1], approved);
  await fx.report('dashboard-request', 'intake-facts', { outcome: 'stage_facts', facts: { materialDecision: false } });
  const disposition = context(await fx.report('dashboard-request', 'intake-result', routineIntake));
  assert.equal(disposition.proposedSuccessor, 'work-scope');
  assert.equal(task().grant, null);
  assert.equal(task().acceptance, null);
  assert.equal(Object.keys(fx.store.read().tasks).length, 2);
  await fx.stop('dashboard-request', routineIntake.summary);
  const successor = context(await fx.ask('request-scope', 'Start Work Scope'));
  assert.equal(successor.stage, 'work-scope');
  assert.equal(successor.mode, 'routine');
  const next = Object.values(fx.store.read().tasks).find(item => item.predecessor === task().id);
  assert.deepEqual(next.input, approved.artifact);
  assert.equal(next.grant.status, 'consumed');
});

for (const condition of ['missing', 'stale', 'ambiguous', 'superseded', 'incompatible']) {
  test(`ordinary intake handles ${condition} approval without guessing at a historical revision`, async t => {
    const fx = setup(t);
    const original = condition === 'missing' ? null : await acceptDashboardScope(fx);
    if (condition === 'stale') writeFileSync(join(fx.product, 'intent-dashboard.json'), 'Changed previously checked bytes.');
    if (condition === 'ambiguous') await acceptDashboardScope(fx, 'dashboard', 'other-planning', '-other');
    const revised = condition === 'superseded' ? await acceptDashboardScope(fx, 'dashboard', 'revised-planning', '-revisit') : null;
    const wording = condition === 'incompatible' ? 'Tighten the existing calendar spacing for the date selector.' : dashboardRequest;
    await fx.ask('request', wording);
    const packet = context(await fx.call('request', 'classify', 'select_stage', condition === 'incompatible'
      ? { ...dashboardClassification, objective: 'Qualify the calendar date selector', focus: 'dashboard' }
      : dashboardClassification));
    const state = fx.store.read();
    const task = Object.values(state.tasks).find(item => item.stage === 'feature-intake');
    assert.ok(task);
    assert.equal(packet.approvedContext, ({ missing: 'unavailable', stale: 'stale', ambiguous: 'ambiguous',
      superseded: 'current', incompatible: 'unavailable' })[condition]);
    assert.deepEqual(task.prerequisites.slice(1), revised ? [revised] : []);
    assert.equal(task.grant, null);
    if (original) assert.ok(state.tasks[original.producer].acceptance);
    if (revised) assert.equal(state.tasks[original.producer].supersededBy, revised.producer);
    if (!revised) {
      await fx.report('request', 'facts', { outcome: 'stage_facts', facts: { materialDecision: false } });
      const rejected = context(await fx.report('request', 'routine', routineIntake));
      assert.match(rejected.guidance, /could not confirm/);
      assert.equal(fx.store.read().tasks[task.id].result, null);
    }
  });
}

test('ordinary consequential change reuses a brief from a naturally created product scope', async t => {
  const fx = setup(t);
  const planning = 'dashboard-planning';
  await fx.ask('frame', 'Build a dashboard table for the operations team.', planning);
  await fx.call('frame', 'classify', 'select_stage', { ...classify, objective: 'Frame the dashboard table.' }, ack, planning);
  // The operator owns no task import here. The exact original was read in the bound native work turn.
  assert.deepEqual(await fx.readOriginal('frame', 'grilling/SKILL.md', planning), {});
  await fx.report('frame', 'round', { outcome: 'awaiting_user', round }, ack, planning);
  await fx.stop('frame', round, false, planning);
  await fx.ask('answer', 'Yes, preserve tasks in this browser.', planning);
  await fx.report('answer', 'interpret', { outcome: 'interpret_answer',
    answers: [{ question: 'Q1', answer_excerpt: 'preserve tasks in this browser' }] }, ack, planning);
  await fx.report('answer', 'facts', { outcome: 'method_facts', material_decision: true, material_domain_change: false }, ack, planning);
  await fx.report('answer', 'shared', { outcome: 'shared_understanding', summary }, ack, planning);
  await fx.stop('answer', summary, false, planning);
  await fx.ask('confirmed', 'I confirm.', planning);
  const ready = context(await fx.report('confirmed', 'brief', {
    outcome: 'ready', product_brief: 'Operations staff review dashboard table items in one browser. Keep local persistence and role-free access in the first version.',
    ux_objective: 'Define the current dashboard table interaction.',
  }, ack, planning));
  assert.ok(ready.brief, JSON.stringify(ready));
  await fx.stop('confirmed', ready.brief, false, planning);
  await fx.ask('approval', 'I accept', planning);
  const framed = Object.values(fx.store.read().tasks).find(item => item.stage === 'product-framing');
  assert.ok(framed.acceptance);
  await fx.ask('request', 'In our existing dashboard table, decide when other teams should receive updates.');
  const packet = context(await fx.call('request', 'classify', 'select_stage', { ...dashboardClassification,
    objective: 'Assess notifications in the dashboard table.', focus: 'dashboard table' }));
  assert.ok(packet.inputs, JSON.stringify({ packet, tasks: Object.values(fx.store.read().tasks).map(({ stage, status, scope }) => ({ stage, status, scope })) }));
  assert.deepEqual(packet.inputs.map(({ kind }) => kind), ['requested-change', 'product-brief']);
  await fx.report('request', 'facts', { outcome: 'stage_facts', facts: { materialDecision: true } });
  const result = context(await fx.report('request', 'result', { ...routineIntake, route: 'behavior_unsettled',
    sections: { ...routineIntake.sections, next_disposition: 'behavior_open', execution_depth: 'standard',
      evaluation: 'reasoning', open_decisions: 'Recipient eligibility and notification timing.' } }));
  assert.equal(result.proposedSuccessor, 'ux-definition');
  const state = fx.store.read();
  const intake = Object.values(state.tasks).find(item => item.stage === 'feature-intake');
  assert.equal(intake.prerequisites[1].producer, framed.id);
  assert.equal(intake.acceptance, null);
  assert.equal(intake.grant, null);
  assert.equal(Object.values(state.tasks).filter(task => task.stage === 'ux-definition' && task.predecessor === intake.id).length, 0);

  const challengeThread = 'reviewing-value';
  const { artifact } = intake.prerequisites[1];
  const input = localArtifact(fx.product, 'challenge.json', 'maintenance-input', JSON.stringify({ scope: framed.scope, areas: ['value'] }));
  await fx.ask('review-select', `stage: maintenance\nscope: ${framed.scope}`, challengeThread);
  const assignment = fx.store.prepare({ task: 'value-challenge', thread: challengeThread, intent: { kind: 'assigned', stage: 'maintenance' },
    assignment: { stage: 'maintenance', mode: 'maintenance', input, scope: framed.scope,
      lane: 'evidence', track: 'existing', depth: 'standard', objective: 'Verify the value challenge for the dashboard.',
      prerequisites: [{ artifact: input, readiness: 'ready' }, intake.prerequisites[1]],
      facts: { unresolvedFailure: false, devtools: false, materialDecision: true } } });
  await fx.ask('review-launch', assignment.ownerAction, challengeThread);
  const review = fx.store.read().tasks['value-challenge'];
  writeFileSync(join(fx.privateRoot, '.das-pilot', `capture-${digest([review.id, challengeThread, 'review-launch'])}.json`), JSON.stringify({
    task: review.id, prepared: review.prepared, thread: challengeThread, turn: 'review-launch',
    scope: digest([input, input, artifact]), kind: 'maintenance-report', source: 'authorized_capture',
    capturedAt: new Date().toISOString(), observations: 'The fixture dashboard no longer has a current operations use.',
    continuity: { classification: 'value_challenged', revisions: [digest(input), digest(artifact)], inspected: ['value'],
      evidence: 'A changed work practice invalidates the approved target audience.' },
  }), { mode: 0o600 });
  const proposal = context(await fx.report('review-launch', 'challenge', { outcome: 'stage_result',
    route: 'value_challenged', summary: 'Review the reported change in operations work.',
    sections: { affected_references: 'Exact dashboard brief.', observed_evidence: 'Current workflow check.',
      findings: 'Operations now reviews this in a separate tool.', cause_uncertainty: 'Use changed, with no code failure.',
      impact: 'Value needs a fresh decision.', ownership_invalidations: 'Scope the hold to the exact dashboard brief.',
      fix_checks: 'Verify who needs the dashboard now.', next_action: 'Revisit Product Framing.' } }, ack, challengeThread));
  assert.ok(proposal.result);
  await fx.stop('review-launch', proposal.result, false, challengeThread);
  await fx.ask('review-accept', 'I accept', challengeThread);
  assert.deepEqual(fx.store.read().tasks[review.id].challenged, [artifact]);
  await fx.ask('challenged-request', 'Change the existing dashboard table layout.', 'later-request');
  const held = context(await fx.call('challenged-request', 'classify', 'select_stage',
    { ...dashboardClassification, focus: 'dashboard table' }, ack, 'later-request'));
  assert.equal(held.approvedContext, 'stale');
  assert.deepEqual(held.inputs.map(item => item.kind), ['requested-change']);
  assert.deepEqual(fx.store.read().tasks[framed.id].acceptance, framed.acceptance);
});

test('running intake keeps exact approval through compact restore and suppresses unchanged prompt context', async t => {
  const fx = setup(t);
  const approved = await acceptDashboardScope(fx);
  await fx.ask('request', dashboardRequest);
  await fx.call('request', 'classify', 'select_stage', dashboardClassification);
  await fx.report('request', 'facts', { outcome: 'stage_facts', facts: { materialDecision: false } });
  await fx.stop('request', 'Keep the approved scope while I qualify this change.');
  assert.deepEqual(await fx.ask('continue', 'Continue with the same table change.'), {});
  await fx.stop('continue', 'The existing approval is still scoped.');
  const restored = context(fx.store.nativeHook({ hook_event_name: 'SessionStart', cwd: fx.product,
    session_id: 'session', model: 'fixture', permission_mode: 'default', transcript_path: null, source: 'compact' }));
  assert.equal(restored.approvedContext, 'current');
  assert.deepEqual(restored.inputs.map(item => item.kind), ['requested-change', 'work-scope']);
  const task = Object.values(fx.store.read().tasks).find(item => item.stage === 'feature-intake');
  assert.deepEqual(task.prerequisites[1], approved);
  assert.equal(task.grant, null);
});

test('exact owner lookup in Intake uses native authority without a method-fact submission', async t => {
  const fx = setup(t, { factLookup: true });
  const approved = await acceptDashboardScope(fx);
  writeFileSync(join(fx.product, 'layout.md'), 'The approved compact layout is still present.');
  await fx.ask('intake', dashboardRequest);
  const stage = context(await fx.call('intake', 'classify', 'select_stage', dashboardClassification));
  assert.match(stage.intake.join(' '), /fresh native child/);
  await fx.stop('intake', 'An independent lookup is waiting for your authorization.');
  await fx.ask('unrelated', 'Look into the layout when you can.');
  assert.ok(!fx.store.read().sessions.session.factLookup);
  await fx.stop('unrelated', 'The lookup is still waiting.');
  const response = await fx.ask('authorized', 'Authorize fact lookup in layout.md');
  const state = fx.store.read();
  assert.match(response.hookSpecificOutput.additionalContext, /"fork_context":false/);
  assert.equal(state.sessions.session.factLookup.path, 'layout.md');
  const task = Object.values(state.tasks).find(item => item.stage === 'feature-intake');
  assert.equal(task.nativeFacts, undefined);
  assert.deepEqual(task.prerequisites[1], approved);
  assert.equal(task.acceptance, null);
});

test('ordinary reported failure with approved scope still routes to diagnosis before repair', async t => {
  const fx = setup(t);
  const approved = await acceptDashboardScope(fx);
  await fx.ask('failure', 'The existing dashboard table fails when I change the sort order. Please investigate.');
  await fx.call('failure', 'classify', 'select_stage', { ...dashboardClassification, change_kind: 'failure' });
  const diagnostic = { ...routineIntake, route: 'cause_unknown',
    sections: { ...routineIntake.sections, next_disposition: 'unresolved_failure', execution_depth: 'standard',
      evaluation: 'diagnosis', open_decisions: 'The cause is unknown.' } };
  const held = context(await fx.report('failure', 'unknown-fact', diagnostic));
  assert.equal(held.persistence, 'held');
  assert.match(held.guidance, /stage_facts.*materialDecision/);
  await fx.report('failure', 'facts', { outcome: 'stage_facts', facts: { materialDecision: false } });
  const routine = context(await fx.report('failure', 'routine', routineIntake));
  assert.match(routine.guidance, /could not confirm/);
  const result = context(await fx.report('failure', 'diagnose', { ...routineIntake, route: 'cause_unknown',
    sections: { ...routineIntake.sections, next_disposition: 'unresolved_failure', execution_depth: 'standard',
      evaluation: 'diagnosis', open_decisions: 'The cause is unknown.' } }));
  assert.equal(result.proposedSuccessor, 'maintenance');
  const state = fx.store.read();
  const task = Object.values(state.tasks).find(item => item.stage === 'feature-intake');
  assert.deepEqual(task.prerequisites[1], approved);
  assert.equal(task.grant, null);
  assert.ok(!Object.values(state.tasks).some(item => item.predecessor === task.id));
});
