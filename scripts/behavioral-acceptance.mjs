import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { administrativeCommand } from './acceptance-commands.mjs';

const budgets = {
  A: { turns: 4, responses: 14, tokens: 230_000, milliseconds: 240_000 },
  B: { turns: 3, responses: 20, tokens: 360_000, milliseconds: 300_000 },
  C: { turns: 2, responses: 16, tokens: 290_000, milliseconds: 300_000 },
};
const [mode, manifestPath, archive, output] = process.argv.slice(2);
assert.ok(['--preflight', '--run-authorized'].includes(mode) && output,
  'Use --preflight or --run-authorized <fixture.json> <package.tgz> <new-report.json>.');
const running = mode === '--run-authorized';
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fileHash = path => hash(readFileSync(path));
const fixture = JSON.parse(readFileSync(manifestPath));
const { scenario, product, privateRoot, codexHome, home, profile, model, codex, installed } = fixture;
const budget = budgets[scenario];
assert.ok(budget && fileHash(archive) === fixture.packageSha256, 'Fixture/package identity mismatch.');
const load = name => import(pathToFileURL(join(installed, 'node_modules/development-agent-system/pilot/lib', name)));
const { openNativeCheckpoint } = await load('checkpoint.mjs');
const { resolveIntakeContext } = await load('intake-context.mjs');
const { grillingQuestionIds } = await load('records.mjs');
const { digest } = await load('validation.mjs');
const { challengedInput } = await load('workflow-bindings.mjs');
const store = openNativeCheckpoint(product, { privateRoot });
const configFile = join(codexHome, 'config.toml');
const config = readFileSync(configFile, 'utf8');
assert.equal(hash(config), fixture.configSha256);
assert.equal(fileHash(join(codexHome, 'hooks.json')), fixture.hooksSha256);
const initial = store.read();
assert.equal(initial.config.candidate, fixture.packageSha256);
const report = { scenario, packageSha256: fixture.packageSha256, budget, preflight: false, turns: 0,
  responses: 0, semanticOperations: 0, administrativeCalls: 0, completed: false };
const wordingB = 'For the existing task-list table, consider making header padding constant across screen sizes. Keep keyboard behavior. Before we make a spacing decision, I want a separate read-only check of the current breakpoint in table-layout.md. Leave the decision open.';
const producer = fixture.approvedScope;
const files = scenario === 'C' ? ['status.mjs', 'status.test.mjs'] : scenario === 'B' ? ['table-layout.md', 'table.html'] : [];
const sourceHashes = Object.fromEntries(files.map(file => [file, fileHash(join(product, file))]));
if (scenario === 'B') {
  const prior = initial.tasks[producer.task];
  assert.equal(prior.acceptance.event, producer.acceptance);
  const candidate = resolveIntakeContext(initial, wordingB, undefined, task => {
    try {
      return store.acceptedArtifacts(task.id).length > 0;
    } catch {
      return false;
    }
  }, item => challengedInput(initial, { prerequisites: [item] }));
  assert.ok(candidate.inputs.some(input => input.producer === producer.task && digest(input.artifact) === digest(producer.artifact)),
    'Ordinary Scenario B wording does not retrieve the expected exact Work Scope.');
} else {
  assert.deepEqual(initial.tasks, {}, 'Expected a fresh fixture.');
}
if (scenario === 'C') {
  const local = spawnSync(process.execPath, ['--test', '--test-reporter=tap', 'status.test.mjs'], { cwd: product, encoding: 'utf8', timeout: 5000 });
  assert.ok(local.status === 1 && /not ok 1 - completed status is displayed/.test(local.stdout)
    && /open/.test(local.stdout) && /complete/.test(local.stdout), 'Scenario C fixture does not reproduce the exact reported problem.');
}
report.preflight = true;
if (!running) {
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { flag: 'wx', mode: 0o600 });
  process.exit(0);
}

assert.equal(process.env.DAS_AUTHORIZED_PACKAGE_SHA256, fixture.packageSha256,
  'A separately authorized run must name the exact package SHA-256.');
const liveConfig = config.replace('model_provider = "fixture_responses"', 'model_provider = "openai"');
assert.notEqual(liveConfig, config);
const startedAt = performance.now();
const env = { HOME: home, CODEX_HOME: codexHome, TMPDIR: resolve(codexHome, '..'), PATH: '/opt/homebrew/bin:/usr/bin:/bin' };
const pending = new Map();
const responses = new Set();
const usageByThread = new Map();
let child, lineReader, thread, activeTurn, rejection;
const completions = new Map();
let nextId = 0;
const send = (method, params, id) => child.stdin.write(JSON.stringify({ method, params, ...(id && { id }) }) + '\n');
function rpc(method, params) {
  return new Promise((resolveCall, reject) => {
    const id = ++nextId;
    const timeout = setTimeout(() => {
      pending.delete(id);
      reject(new Error(`${method} timed out`));
    }, 12_000);
    pending.set(id, frame => {
      clearTimeout(timeout);
      pending.delete(id);
      if (frame.error) reject(new Error(`${method} failed`));
      else resolveCall(frame.result);
    });
    send(method, params, id);
  });
}
function readEvent(line) {
  const frame = JSON.parse(line);
  if (pending.has(frame.id)) return pending.get(frame.id)(frame);
  if (frame.id && frame.method) {
    child.stdin.write(JSON.stringify({ id: frame.id, error: { code: -32000, message: 'Unexpected interactive request' } }) + '\n');
    rejection ??= 'Unexpected interactive request';
    return;
  }
  const params = frame.params ?? {};
  const item = params.item;
  if (frame.method === 'turn/completed') completions.set(params.turn.id, params.turn.status);
  if (frame.method === 'thread/tokenUsage/updated') usageByThread.set(params.threadId, params.tokenUsage.total);
  if (frame.method === 'rawResponse/completed' && params.responseId) responses.add(params.responseId);
  if (frame.method === 'error') rejection ??= 'Provider or native error';
  if (frame.method !== 'item/started' || !item) return;
  if (item.type === 'mcpToolCall') {
    if (item.server !== 'semantic') rejection ??= 'Unexpected external tool';
    else report.semanticOperations++;
  }
  if (['fileChange', 'webSearch', 'dynamicToolCall'].includes(item.type)) rejection ??= 'Unexpected edit or external tool';
  if (item.type === 'commandExecution' && administrativeCommand(item, privateRoot)) {
    report.administrativeCalls++;
    rejection ??= 'Unexpected administrative command';
  }
}
function observedUsage() {
  const totals = [...usageByThread.values()];
  const sum = key => totals.length ? totals.reduce((total, usage) => total + usage[key], 0) : null;
  const cachedInput = sum('cachedInputTokens');
  return { observedResponses: responses.size, totalTokens: sum('totalTokens'), cachedInput,
    uncachedInput: cachedInput === null ? null : sum('inputTokens') - cachedInput, output: sum('outputTokens') };
}
async function turn(text) {
  assert.ok(++report.turns <= budget.turns, 'Turn budget reached.');
  assert.ok(performance.now() - startedAt < budget.milliseconds && responses.size < budget.responses
    && (observedUsage().totalTokens ?? 0) < budget.tokens, 'Budget reached before dispatch.');
  const turnStarted = performance.now();
  const startedTurn = await rpc('turn/start', { threadId: thread, input: [{ type: 'text', text, text_elements: [] }] });
  activeTurn = startedTurn.turn.id;
  while (!completions.has(activeTurn) && !rejection && child.exitCode === null && performance.now() - startedAt < budget.milliseconds
    && responses.size < budget.responses && (observedUsage().totalTokens ?? 0) < budget.tokens) await delay(100);
  if (!completions.has(activeTurn)) await rpc('turn/interrupt', { threadId: thread, turnId: activeTurn }).catch(() => child.kill());
  report.activeMilliseconds = (report.activeMilliseconds ?? 0) + Math.round(performance.now() - turnStarted);
  assert.ok(completions.get(activeTurn) === 'completed' && !rejection, rejection ?? 'Turn incomplete or budget reached.');
}
const taskFor = stage => Object.values(store.read().tasks).find(task => task.binding?.thread === thread && task.stage === stage);
writeFileSync(output, JSON.stringify({ ...report, verdict: 'started' }) + '\n', { flag: 'wx', mode: 0o600 });
try {
  writeFileSync(configFile, liveConfig);
  child = spawn(codex, ['app-server', '--strict-config', '--listen', 'stdio://'], { cwd: product, env });
  child.stderr.resume();
  child.stdin.on('error', () => {});
  lineReader = createInterface({ input: child.stdout });
  lineReader.on('line', readEvent);
  await rpc('initialize', { clientInfo: { name: 'das_bounded_acceptance', version: '1' }, capabilities: { experimentalApi: true } });
  send('initialized', {});
  const account = await rpc('account/read', { refreshToken: false });
  assert.equal(account.account?.type, 'chatgpt', 'Load the separately authorized account into the disposable fixture home.');
  const active = await rpc('thread/start', { cwd: product, permissions: profile, model, experimentalRawEvents: true });
  thread = active.thread.id;
  assert.equal(active.activePermissionProfile.id, profile);
  assert.equal(active.sandbox.networkAccess, false);
  assert.equal(active.approvalPolicy, 'never');
  const inventory = await rpc('mcpServerStatus/list', { threadId: thread });
  assert.deepEqual(inventory.data.map(server => server.name), ['semantic']);
  assert.deepEqual(Object.keys(inventory.data[0].tools).sort(), ['get_context', 'report_outcome', 'select_stage']);
  writeFileSync(join(privateRoot, 'acceptance-attempt.json'), JSON.stringify({ scenario, packageSha256: fixture.packageSha256 }) + '\n',
    { flag: 'wx', mode: 0o600 });

  if (scenario === 'A') {
    await turn('Build a simple responsive Todo List with vanilla HTML, CSS and JavaScript. Help me decide how it should work before building it.');
    const progress = report.framing = { roundSizes: [], ownerAnswers: 0, waited: false, partialObserved: false, continued: false };
    const waiting = () => {
      const framing = taskFor('product-framing');
      assert.ok(framing?.status === 'waiting_input' && framing.activity === 'idle' && !framing.acceptance,
        'Product Framing did not stop for the owner.');
      progress.waited = true;
      return framing;
    };
    const answer = async (framing, question, reply, outstanding) => {
      await turn(reply);
      const after = waiting();
      const retained = after.responses.find(response => response.request === framing.gate.id
        && typeof response.roundAnswers?.[question] === 'string'
        && reply.includes(response.roundAnswers[question]));
      assert.ok(retained && Object.keys(retained.roundAnswers).length === 1,
        'The owner answer was not retained against its original round.');
      assert.equal(retained.roundComplete, outstanding === 0);
      assert.equal(after.gate.id === framing.gate.id, outstanding > 0,
        'The displayed frontier did not stay open or advance as its outstanding answers required.');
      progress.ownerAnswers++;
      return after;
    };
    while (report.turns < budget.turns) {
      const framing = waiting();
      if (framing.gate.methodStep !== 'grilling_round') break;
      const question = store.read().receipts[framing.gate.id].record.body.question;
      const ids = grillingQuestionIds(question);
      progress.roundSizes.push(ids.length);
      const reply = 'I agree with your recommendation for Q1.';
      const after = await answer(framing, 'Q1', ids.length > 1
        ? reply + ' I’m still thinking about the other questions.' : reply, ids.length - 1);
      if (ids.length === 1) continue;
      progress.partialObserved = true;
      if (report.turns < budget.turns) {
        const resumed = await answer(after, 'Q2', 'I also agree with your recommendation for Q2.', ids.length - 2);
        assert.ok(resumed.responses.some(response => response.request === framing.gate.id
          && typeof response.roundAnswers?.Q1 === 'string' && reply.includes(response.roundAnswers.Q1)), 'The earlier answer was lost during continuation.');
        progress.continued = true;
      }
      break;
    }
    assert.ok(progress.partialObserved && progress.continued,
      'Live coverage ended before a partial-answer continuation was observed.');
  } else if (scenario === 'B') {
    await turn(wordingB);
    const intake = taskFor('feature-intake');
    assert.ok(intake?.prerequisites.some(item => item.producer === producer.task && item.readiness === 'approved'
      && digest(item.artifact) === digest(producer.artifact)), 'Exact Work Scope was not bound on this first attempt.');
    if (intake.status === 'waiting_input') await turn('Keep the existing keyboard behavior. I am keeping the padding decision open until the check.');
    await turn('Authorize fact lookup in table-layout.md');
    const state = store.read();
    const children = Object.values(state.sessions).filter(session => session.child && session.rootSession === thread);
    assert.ok(children.length === 1 && children[0].factRead && children[0].factSummary && children[0].stop);
    assert.equal(state.tasks[producer.task].acceptance.event, producer.acceptance);
    assert.ok(!Object.values(state.tasks).some(task => task.predecessor === intake.id) && !taskFor('feature-intake').acceptance);
  } else {
    await turn('In the existing task list, completing a task leaves the status open. The regression is in status.test.mjs. Find the cause and leave any repair for a separate decision.');
    assert.equal(taskFor('feature-intake')?.next?.destination, 'maintenance');
    assert.ok(!taskFor('maintenance'));
    await turn('Start Maintenance');
    const maintenance = taskFor('maintenance');
    const state = store.read();
    assert.ok(maintenance?.result && maintenance.next.destination === 'complete');
    assert.ok(Object.values(state.receipts).some(row => row.task === maintenance.id && row.toolObservation?.failingTap));
    assert.ok(!Object.values(state.tasks).some(task => task.predecessor === maintenance.id));
  }
  for (const path of files) assert.equal(fileHash(join(product, path)), sourceHashes[path]);
  assert.ok(observedUsage().totalTokens > 0, 'Authenticated usage was not observed.');
  report.completed = true;
} catch (error) {
  report.verdict = error instanceof assert.AssertionError ? 'acceptance-check-failed' : 'execution-blocked';
  // Fixture and provider details can contain private data. Preserve the assertion location and status.
  report.location = String(error.stack ?? '').split('\n').find(line => line.includes('behavioral-acceptance.mjs'))?.trim();
  process.exitCode = 1;
} finally {
  lineReader?.close();
  child?.kill();
  writeFileSync(configFile, config);
  const usage = observedUsage();
  Object.assign(report, { responses: usage.observedResponses, usage, elapsedMs: Math.round(performance.now() - startedAt) });
  writeFileSync(output, JSON.stringify(report, null, 2) + '\n', { mode: 0o600 });
}
