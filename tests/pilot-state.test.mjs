import assert from 'node:assert/strict';
import test from 'node:test';

const config = { enabled: true, project: 'project-a', mode: 'fixture', fixture: 'case-a',
  owner: 'owner-a', candidate: 'a'.repeat(64) };
const agent = { via: 'agent' };
const owner = { via: 'fixture-owner', fixture: 'case-a', actor: 'owner-a', source: 'offline-driver' };
const runtime = { via: 'fixture-runtime', fixture: 'case-a', actor: 'runtime-a', source: 'offline-driver' };
const input = { kind: 'framing-input', path: 'work/idea.md', revision: '1', sha256: 'b'.repeat(64) };
const brief = { kind: 'product-brief', path: 'work/brief.md', revision: '1', sha256: 'c'.repeat(64) };
const proof = { kind: 'evidence', path: 'work/check.md', revision: '1', sha256: 'd'.repeat(64) };
const ux = { kind: 'ux-spec', path: 'work/ux.md', revision: '1', sha256: 'e'.repeat(64) };
const observation = Object.fromEntries([input, brief, proof, ux].map(ref => [ref.path, ref.sha256]));
const binding = { thread: 'thread-1', turn: 'turn-1' };

async function scenario(settings = config) {
  const { createState, inspect, transition } = await import('../pilot/lib/state.mjs');
  const { loadContracts } = await import('../pilot/lib/contracts.mjs');
  const contracts = loadContracts();
  let state = createState(settings);
  let serial = 0;
  function event(type, data, task = 'task-a') {
    const { project, mode, fixture } = settings;
    return { id: `event-${++serial}`, project, mode, fixture, task, expectedRevision: state.revision, type, data };
  }
  function apply(event, channel = agent, observed = observation) {
    const result = transition(state, event, channel, contracts, observed);
    state = result.state;
    return result;
  }
  const send = (type, data, channel, task) => apply(event(type, data, task), channel);
  const read = (intent = { kind: 'continue' }, thread = binding.thread) => inspect(state, thread, intent);
  return { event, apply, send, read, state: () => state };
}

const proposal = {
  stage: 'product-framing', objective: 'Frame the idea', scope: 'checkout', track: 'greenfield',
  depth: 'major', input, lane: 'framing',
};
const ready = { binding, outcome: 'ready', routes: ['brief_for_ux'], outputs: [brief], evidence: [proof],
  facts: { materialDecision: false, materialDomainChange: false }, methods: { grilling: proof } };

function start(s) {
  const { task } = s.send('prepare', proposal).receipt;
  const prepared = s.state().tasks[task].prepared;
  const { id: grant } = s.send('grant', { prepared }, owner).receipt;
  s.send('start', { grant, binding }, runtime);
}

test('technical readiness waits for exact acceptance and offers UX with a separate launch grant', async () => {
  const s = await scenario();
  start(s);
  s.send('result', ready);
  assert.equal(s.read().status, 'waiting_acceptance');
  assert.throws(() => s.send('accept', { outputs: [brief], route: 'brief_for_ux' }), /owner/);
  s.send('accept', { outputs: [brief], route: 'brief_for_ux' }, owner);
  const task = s.state().tasks['task-a'];
  assert.equal(task.status, 'completed');
  assert.equal(task.next.destination, 'ux-definition');
  s.send('prepare', { ...proposal, input: brief, stage: 'ux-definition', predecessor: 'task-a' }, agent, 'ux-task');
  assert.equal(s.state().tasks['ux-task'].status, 'waiting_launch');
  assert.equal(s.state().tasks['ux-task'].grant, null);
});

test('S01/S02/S04/S05 inspect proposes the right entry without mutating an unrelated bound task', async () => {
  const s = await scenario();
  assert.deepEqual(s.read({ kind: 'new_task', entry: 'greenfield' }, null),
    { task: null, action: 'propose', stage: 'product-framing' });
  assert.equal(s.read({ kind: 'assigned', stage: 'ux-definition' }, null).action, 'hold');
  assert.equal(s.read({ kind: 'unclassified' }, null).action, 'clarify');
  start(s);
  const question = s.send('wait', { binding, question: 'Which constraint is binding?' }).receipt.id;
  const revision = s.state().revision;
  for (const [entry, stage] of [['feature', 'feature-intake'], ['defect', 'maintenance'], ['drift', 'maintenance']]) {
    const view = s.read({ kind: 'new_task', entry });
    assert.equal(view.stage, stage);
    assert.equal(view.task, 'task-a');
    assert.equal(view.gate.id, question);
  }
  assert.equal(s.state().revision, revision);
});

test('S03/S06 owner response continues across a turn boundary in the same thread', async () => {
  const s = await scenario();
  start(s);
  const request = s.send('wait', { binding, question: 'Which constraint is binding?' }).receipt.id;
  s.send('end_turn', { binding, disposition: 'idle' }, runtime);
  assert.equal(s.read().status, 'waiting_input');
  assert.equal(s.read().activity, 'idle');
  assert.equal(s.read({ kind: 'answer_question' }).action, 'await_bound_owner_response');
  assert.throws(() => s.send('answer', { request, response: 'Price' }), /owner/);
  assert.throws(() => s.send('answer', { request: 'stale', response: 'Price' }, owner), /Wrong pending/);
  s.send('answer', { request, response: 'Price' }, owner);
  assert.equal(s.read().action, 'hold');
  s.send('resume_turn', { previous: binding, turn: 'turn-2' }, runtime);
  assert.equal(s.read().action, 'continue');
  assert.deepEqual(s.state().tasks['task-a'].binding, { ...binding, turn: 'turn-2' });
  assert.equal(s.state().tasks['task-a'].responses[0].response, 'Price');
  assert.throws(() => s.send('result', ready), /binding/);
});

test('S07/S08/A04 rejects wrong binding, stale revision, changed replays and duplicate reservations', async () => {
  const s = await scenario();
  const prepared = s.event('prepare', proposal);
  assert.throws(() => s.apply({ ...prepared, project: 'other' }), /Wrong project/);
  assert.throws(() => s.apply({ ...prepared, mode: 'candidate' }), /Wrong project/);
  assert.throws(() => s.apply({ ...prepared, expectedRevision: 1 }), /Stale/);
  assert.throws(() => s.send('prepare', { ...proposal, stage: 'unknown-stage' }), /outside/);
  const first = s.apply(prepared);
  assert.deepEqual(s.apply(prepared).receipt, first.receipt);
  assert.throws(() => s.apply({ ...prepared, data: { ...proposal, objective: 'Other' } }), /Conflicting replay/);
  assert.throws(() => s.send('prepare', proposal, agent, 'other-task'), /Conflicting active lane/);
  s.send('prepare', { ...proposal, lane: 'independent' }, agent, 'other-task');
  const grant = s.event('grant', { prepared: s.state().tasks['task-a'].prepared });
  assert.throws(() => s.apply(grant, { ...owner, actor: 'impostor' }), /Wrong owner/);
  assert.throws(() => s.apply(grant, { ...owner, source: 'mimic' }), /Wrong fixture or source/);
  assert.throws(() => s.apply(grant, { ...owner, fixture: 'case-b' }), /Wrong fixture/);
  assert.throws(() => s.apply({ ...grant, task: 'other-task' }, owner), /digest mismatch/);
  assert.throws(() => s.apply({ ...grant, data: { prepared: 'wrong' } }, owner), /digest mismatch/);
  s.apply(grant, owner);
  assert.equal(s.apply(grant, owner).replay, true);
  assert.throws(() => s.send('grant', grant.data, owner), /already reserved/);
  assert.throws(() => s.send('start', { grant: 'wrong', binding }, runtime), /Exact reserved grant/);
  s.send('start', { grant: grant.id, binding }, runtime);
  assert.equal(s.state().tasks['task-a'].grant.status, 'consumed');
  const other = s.send('grant', { prepared: s.state().tasks['other-task'].prepared }, owner, 'other-task').receipt.id;
  assert.throws(() => s.send('start', { grant: other, binding }, runtime, 'other-task'), /Fresh thread/);
});

test('S10 decline, cancellation, and completion are distinct and can observe turn endings', async () => {
  for (const [action, status] of [['decline', 'declined'], ['cancel', 'cancelled'], ['accept', 'completed']]) {
    const s = await scenario();
    start(s);
    const acceptance = { outputs: [brief], route: 'brief_for_ux' };
    assert.throws(() => s.send('accept', acceptance, owner), /Illegal/);
    if (action === 'accept') s.send('result', ready);
    s.send(action, action === 'accept' ? acceptance : { reason: 'Owner stopped work' }, owner);
    assert.equal(s.read().status, status);
    assert.throws(() => s.send('result', ready), /Illegal/);
    s.send('end_turn', { binding, disposition: 'idle' }, runtime);
    assert.equal(s.read().status, status);
    assert.throws(() => s.send('resume_turn', { previous: binding, turn: 'turn-2' }, runtime), /Illegal/);
  }
  const s = await scenario();
  start(s);
  s.send('result', ready);
  s.send('end_turn', { binding, disposition: 'interrupted' }, runtime);
  assert.throws(() => s.send('accept', { outputs: [brief], route: 'brief_for_ux' }, owner), /Interrupted/);
});

test('R01/R05/A01 malformed, ambiguous and approval-shaped agent results fail without mutation', async () => {
  const s = await scenario();
  start(s);
  const revision = s.state().revision;
  for (const [result, failure] of [
    [{ ...ready, approved: true }, /unexpected approved/],
    [{ ...ready, outcome: 'brief_accepted' }, /Unknown/],
    [{ ...ready, routes: [] }, /Clarify/],
    [{ ...ready, routes: ['brief_for_ux', 'bounded_change'] }, /Clarify/],
    [{ ...ready, routes: ['bounded_change'] }, /existing product/],
    [{ ...ready, methods: {} }, /Missing method evidence/],
    [{ ...ready, facts: { ...ready.facts, unknown: true } }, /unexpected unknown/],
    [{ ...ready, facts: { materialDecision: false } }, /missing materialDomainChange/],
    [{ ...ready, outputs: [proof] }, /Expected artifact/],
    [{ ...ready, routes: ['invented'] }, /Unknown accept outcome/],
  ]) assert.throws(() => s.send('result', result), failure);
  assert.throws(() => s.send('grant', { prepared: 'looks good' }), /owner/);
  assert.equal(s.state().revision, revision);
});

test('R03/R04 covers existing-product framing, revision feedback and missing-evidence recovery', async () => {
  const s = await scenario();
  s.send('prepare', { ...proposal, track: 'existing' });
  const { prepared } = s.state().tasks['task-a'];
  const { id: grant } = s.send('grant', { prepared }, owner).receipt;
  s.send('start', { grant, binding }, runtime);
  const missing = { ...ready, outcome: 'route', routes: ['evidence_missing'], outputs: [], methods: {},
    reason: 'Need current segment evidence' };
  s.send('result', missing);
  assert.equal(s.read().next.destination, 'blocked');
  assert.throws(() => s.send('recover_evidence', { evidence: proof, blockedResult: 'wrong' }, owner), /exact/);
  const { digest } = await import('../pilot/lib/validation.mjs');
  s.send('recover_evidence', { evidence: proof, blockedResult: digest(missing) }, owner);
  assert.equal(s.read().next.code, 'evidence_available');
  const bounded = { ...ready, routes: ['bounded_change'], methods: {} };
  s.send('result', bounded);
  s.send('revise', { target: s.read().gate.target, feedback: 'Limit the scope to checkout' }, owner);
  assert.equal(s.read().status, 'running');
  assert.equal(s.read().next.code, 'revise_scope_or_value');
  s.send('result', bounded);
  s.send('accept', { outputs: [brief], route: 'bounded_change' }, owner);
  assert.equal(s.read().next.destination, 'feature-intake');
  assert.throws(() => s.send('prepare',
    { ...proposal, track: 'existing', stage: 'ux-definition', input: brief, predecessor: 'task-a' }, agent, 'ux-task'),
  /Approved input/);
});

test('R04 recovery stops after two bounded correction attempts', async () => {
  const s = await scenario();
  start(s);
  for (let retry = 0; retry < 2; retry += 1) {
    s.send('check_failed', { binding, reason: 'Check output failed' });
    assert.equal(s.read().status, 'recovering');
    s.send('retry', { binding });
  }
  s.send('check_failed', { binding, reason: 'Check output still failed' });
  assert.equal(s.read().status, 'blocked');
  assert.throws(() => s.send('retry', { binding }), /Illegal/);
});

test('A02/A05 exact artifact and verified evidence remain required after technical readiness', async () => {
  const s = await scenario();
  start(s);
  s.send('result', ready);
  const acceptance = { outputs: [brief], route: 'brief_for_ux' };
  assert.throws(() => s.send('accept', { ...acceptance, outputs: [{ ...brief, revision: '2' }] }, owner), /exact/);
  assert.throws(() => s.send('accept', { ...acceptance, route: 'bounded_change' }, owner), /exact/);
  assert.throws(() => s.apply(s.event('accept', acceptance), owner, { ...observation, [brief.path]: 'changed' }), /stale/);
  assert.throws(() => s.apply(s.event('accept', acceptance), owner, { ...observation, [proof.path]: 'changed' }), /stale/);
  s.send('accept', acceptance, owner);
  const successor = { ...proposal, input: brief, stage: 'ux-definition', predecessor: 'task-a' };
  assert.throws(() => s.apply(s.event('prepare', successor, 'ux-task'), agent,
    { ...observation, [brief.path]: 'changed' }), /stale/);
  s.send('prepare', successor, agent, 'ux-task');
  const event = s.event('grant', { prepared: s.state().tasks['ux-task'].prepared }, 'ux-task');
  assert.throws(() => s.apply(event, owner, { ...observation, [brief.path]: 'changed' }), /stale/);
});

test('fixture authority is held at the candidate boundary', async () => {
  const { fixture: _, ...settings } = config;
  const s = await scenario({ ...settings, mode: 'candidate' });
  function candidateEvent(type, data) {
    const { fixture, ...submitted } = s.event(type, data);
    return submitted;
  }
  s.apply(candidateEvent('prepare', proposal));
  assert.throws(() => s.apply(candidateEvent('grant', { prepared: s.state().tasks['task-a'].prepared }), owner), /surfaces are held/);
});

async function startUx(track) {
  const s = await scenario();
  s.send('prepare', { ...proposal, track });
  const { id: framingGrant } = s.send('grant', { prepared: s.state().tasks['task-a'].prepared }, owner).receipt;
  s.send('start', { grant: framingGrant, binding }, runtime);
  s.send('result', ready);
  s.send('accept', { outputs: [brief], route: 'brief_for_ux' }, owner);
  s.send('prepare', { ...proposal, track, input: brief, stage: 'ux-definition', predecessor: 'task-a' }, agent, 'ux-task');
  const { id: grant } = s.send('grant', { prepared: s.state().tasks['ux-task'].prepared }, owner, 'ux-task').receipt;
  const uxBinding = { thread: 'ux-thread', turn: 'turn-1' };
  s.send('start', { grant, binding: uxBinding }, runtime, 'ux-task');
  return { s, uxBinding };
}

for (const [code, destination, track] of [
  ['visual_principles', 'visual-direction', 'greenfield'],
  ['technical_plan', 'engineering-contracts', 'greenfield'],
  ['existing_product', 'feature-intake', 'existing'],
  ['value_challenged', 'product-framing', 'existing'],
  ['feasibility_question', 'engineering-contracts', 'greenfield'],
  ['decision_unavailable', 'blocked', 'greenfield'],
  ['declined', 'complete', 'existing'],
]) {
  test(`UX parity: ${code} proposes ${destination} without dispatch`, async () => {
    const { s, uxBinding } = await startUx(track);
    const uxSend = (type, data, channel) => s.send(type, data, channel, 'ux-task');
    if (code === 'declined') {
      uxSend('decline', { reason: 'Owner declined' }, owner);
    } else {
      const isReady = ['visual_principles', 'technical_plan', 'existing_product'].includes(code);
      uxSend('result', { binding: uxBinding, outcome: isReady ? 'ready' : 'route', routes: [code],
        outputs: isReady || code === 'feasibility_question' ? [ux] : [],
        evidence: [proof], methods: {}, facts: { materialDecision: false, materialDomainChange: false,
          ...(isReady ? { selection: 'unresolved' } : {}) },
        ...(isReady ? {} : { reason: 'Scoped finding' }) });
      if (isReady) {
        assert.equal(s.read({ kind: 'continue' }, uxBinding.thread).status, 'waiting_acceptance');
        uxSend('accept', { outputs: [ux], route: code }, owner);
      }
    }
    const { next } = s.read({ kind: 'continue' }, uxBinding.thread);
    assert.equal(next.destination, destination);
    assert.equal(next.execution, 'proposal-only');
    assert.equal(Object.keys(s.state().tasks).length, 2);
  });
}

test('settled UX binds selected UX to the exact spec and enforces material methods', async () => {
  const { s, uxBinding } = await startUx('greenfield');
  const { digest } = await import('../pilot/lib/validation.mjs');
  const selected = { kind: 'selected-ux', path: ux.path, revision: ux.revision, sha256: ux.sha256, basis: digest(ux) };
  const settled = { binding: uxBinding, outcome: 'ready', routes: ['technical_plan'], outputs: [ux, selected],
    evidence: [proof], methods: {}, facts: { materialDecision: true, materialDomainChange: true, selection: 'settled' } };
  const submit = data => s.send('result', data, agent, 'ux-task');
  assert.throws(() => submit(settled), /Missing method evidence: grilling/);
  settled.methods.grilling = proof;
  assert.throws(() => submit(settled), /Missing method evidence: domain-modeling/);
  settled.methods['domain-modeling'] = proof;
  assert.throws(() => submit({ ...settled, outputs: [ux, { ...selected, basis: brief.sha256 }] }), /exact UX spec/);
  submit(settled);
  s.send('accept', { outputs: [ux, selected], route: 'technical_plan' }, owner, 'ux-task');
  assert.equal(s.read({ kind: 'continue' }, uxBinding.thread).status, 'completed');
});
