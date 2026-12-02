import { receiptAt, sessionAt, taskReceipts } from './checkpoint-history.mjs';
import { productionStage } from './semantic-production.mjs';
import { experienceStage } from './semantic-experience.mjs';
import { decisionStage } from './session-policy.mjs';
import { isAbsolute, relative } from 'node:path';
import { taskForThread } from './state.mjs';
import { taskChildren } from './native-observations.mjs';
import { ExecutionHold } from './execution.mjs';
import { displayedGrillingRound, grillingRoundAnswers } from './records.mjs';
import { digest, hash, literalCommand, requireThat, shape } from './validation.mjs';

const evidenceVersion = 'codex-grilling-v1';

export function supportsGrilling(task) {
  return task.stage === 'product-framing' && task.track === 'greenfield' || task.semantic && (['product-framing', 'ux-definition'].includes(task.stage) || decisionStage(task.stage)
    || experienceStage(task.stage) && (task.nativeFacts ?? task.execution?.context.facts)?.materialDecision === true);
}

export function methodReadPath(root, command) {
  const [tool, ...args] = literalCommand(command) ?? [];
  let path;
  if (['cat', '/bin/cat'].includes(tool)) {
    path = (args.length === 1 ? args : args[0] === '--' && args.length === 2 ? args.slice(1) : [])[0];
  } else if (['sed', '/usr/bin/sed'].includes(tool) && args.length === 3
    && args[0] === '-n' && /^1,(?:\$|[1-9]\d{0,5})p$/.test(args[1])) {
    path = args[2];
  }
  if (!path || path.startsWith('-') || path.split('/').includes('..')) return null;
  return isAbsolute(path) ? relative(root, path) : path.replace(/^\.\//, '');
}

export function observeMethodRead(root, state, input, recheckPrepared) {
  const task = taskForThread(state, input.session_id);
  if (!task || task.semantic || !supportsGrilling(task) || input.tool_name !== 'Bash') return null;
  const { tool_input: args, tool_response: output, tool_use_id: call } = input;
  if (!args || Object.keys(args).length !== 1 || typeof args.command !== 'string') return null;
  const methods = task.execution.context.methods.filter(locator => locator.id === 'grilling');
  const path = methodReadPath(root, args.command);
  const matches = file => path === file.path;
  const method = methods.find(locator => [locator, ...locator.companions].some(matches));
  if (!method) return null;
  const file = [method, ...method.companions].find(matches);
  const binding = { thread: input.session_id, turn: input.turn_id };
  const id = `method-read-${digest([binding.thread, call])}`;
  const prior = receiptAt(state, id);
  const sha256 = typeof output === 'string' ? hash(output) : null;
  const data = { version: evidenceVersion, prepared: task.prepared, binding, method: method.id, path: file.path, sha256, call };
  if (prior) {
    if (prior.type !== 'native_method_read' || prior.task !== task.id || digest(prior.methodRead) !== digest(data)) {
      hold('native_method_observation_conflict', call, 'Use a new native tool call for a fresh read.',
        'Conflicting replay of an observed method read');
    }
    return null;
  }
  const session = sessionAt(state, binding.thread);
  if (task.status !== 'running' || task.activity !== 'active' || task.binding.turn !== binding.turn
    || session?.turn !== binding.turn || session.closed || session.hold) return null;
  recheckPrepared(task);
  if (typeof output !== 'string' || Buffer.byteLength(output) !== file.bytes || sha256 !== file.sha256) {
    throw new ExecutionHold('native_method_read_incomplete', file.path, 'Read the whole pinned file with the assigned command.',
      'The native tool output does not match the complete pinned file');
  }
  return { id, task: task.id, data };
}

export function methodQuestion(task, state, message) {
  if (!(supportsGrilling(task) || task.semantic && (['ordered_scope', 'tdd_seam'].includes(task.gate?.methodStep)
    || task.stage === 'feature-intake' && task.gate?.methodStep === 'ux_question')) || task.status !== 'waiting_input' || typeof message !== 'string') return null;
  const request = task.gate.id;
  const { body } = receiptAt(state, request)?.record ?? {};
  if (!body?.methodStep) return null;
  const text = task.semantic && ['grilling_round', 'ux_question'].includes(body.methodStep)
    ? displayedGrillingRound(message) : message.trim();
  if (text !== body.question.trim()) return null;
  return { request, prepared: task.prepared, sha256: hash(text) };
}

export function shownMethodQuestion(state, task, decision, before = Infinity) {
  if (!decision?.record?.body.methodStep) return undefined;
  const questionHash = hash(decision.record.body.question.trim());
  return taskReceipts(state, task.id).find(row => row.via === 'native-runtime'
    && row.hook?.kind === 'Stop' && row.hook.task === task.id && row.hook.thread === task.binding.thread
    && row.hook.methodQuestion?.request === decision.id && row.hook.methodQuestion.prepared === task.prepared
    && row.hook.methodQuestion.sha256 === questionHash && row.revision > decision.revision && row.revision < before);
}

function hold(code, evidence, action, message) {
  throw new ExecutionHold(code, evidence, action, message);
}

export function currentDecisionReceipts(state, task) {
  const revised = task.responses.findLast(item => item.feedback);
  const cutoff = revised ? receiptAt(state, revised.event).revision : 0;
  return taskReceipts(state, task.id).filter(row => row.task === task.id && row.record?.kind === 'decision'
    && row.revision > cutoff);
}

export function grillingReadEvidence(state, task, locator, allowPending = false) {
  const children = taskChildren(state, task);
  if (children.some(([, child]) => child.factLookup?.task !== task.id)) {
    hold('native_method_fact_lookup_unobserved', 'grilling', 'Reconcile the independently observed fact-lookup method in a supported client.',
      'This Grilling evidence path does not corroborate delegated fact lookup');
  }
  const decisions = currentDecisionReceipts(state, task)
    .filter(row => ['grilling_round', 'grilling_confirmation'].includes(row.record.body.methodStep))
    .sort((left, right) => left.revision - right.revision);
  const method = methodReadEvidence(state, task, locator, decisions[0]?.revision);
  if (allowPending) return { ...method, decisions, factLookups: [] };
  const lookups = new Map(children.filter(([, child]) => child.factLookup?.prepared === task.prepared)
    .map(([, child]) => [child.factLookup.path, child]));
  const pending = sessionAt(state, task.binding.thread)?.factLookup;
  if (pending?.task === task.id && lookups.get(pending.path)?.factLookup.authority !== pending.authority
    || [...lookups.values()].some(child => !child.stop || !child.factRead || !child.factSummary)) {
    hold('native_method_fact_lookup_unobserved', 'grilling', 'Complete the scoped lookup before confirming shared understanding.',
      'An authorized fact lookup is still unresolved');
  }
  const factLookups = [...lookups.values()].map(child => ({
    path: child.factLookup.path, sha256: child.factLookup.sha256, authority: child.factLookup.authority,
    start: child.start, read: child.factRead, stop: child.stop, summary: child.factSummary,
  }));
  return { ...method, decisions, factLookups };
}

export function methodReadEvidence(state, task, locator, beforeRevision = Infinity, afterRevision = -Infinity) {
  const rows = taskReceipts(state, task.id);
  const files = [locator, ...locator.companions].map(file => file.sha256);
  const delivered = task.semantic && rows.find(row => row.via === 'native-runtime'
    && row.hook?.task === task.id && row.hook.thread === task.binding.thread
    && row.revision < beforeRevision && row.revision > afterRevision
    && row.hook.context?.assignedMethods?.some(method => method.id === locator.id
      && method.sha256 === locator.sha256 && method.files && digest(method.files) === digest(files)));
  if (delivered) return { delivery: delivered, reads: [], at: [delivered.id] };

  const delivery = rows.find(row => ['UserPromptSubmit', 'PostToolUse'].includes(row.hook?.kind) && row.hook.task === task.id
    && row.hook.thread === task.binding.thread && task.usedTurns.includes(row.hook.turn)
    && row.hook.context?.assignedMethods?.some(method => method.id === locator.id && method.sha256 === locator.sha256));
  if (!delivery) hold('native_method_delivery_missing', locator.id, 'Resume the task with the configured hooks after restoring the reviewed skills.',
    'Delivery of the exact assigned method is missing');
  const reads = [locator, ...locator.companions].map(file => {
    const row = rows.find(row => {
      const read = row.methodRead;
      return row.task === task.id && row.via === 'native-runtime' && read?.version === evidenceVersion
        && read.prepared === task.prepared && read.method === locator.id && read.path === file.path && read.sha256 === file.sha256
        && read.binding.thread === task.binding.thread && task.usedTurns.includes(read.binding.turn)
        && row.revision > Math.max(delivery.revision, afterRevision) && row.revision < beforeRevision;
    });
    if (!row) {
      if (task.semantic) hold('native_method_delivery_missing', locator.id,
        'Resume through the configured hooks to receive the exact pinned skill and companions.', 'Exact instruction delivery is missing');
      hold('native_method_read_missing', file.path, 'Read the exact assigned original and companions before the applicable work.',
        'Complete native read evidence is missing for the pinned method file');
    }
    return row.id;
  });
  return { delivery, reads, at: reads };
}

export function domainModelReadEvidence(state, task, locator) {
  const firstDecision = taskReceipts(state, task.id).find(row => row.task === task.id && row.record?.kind === 'decision'
    && row.record.body.methodFacts?.materialDomainChange);
  return methodReadEvidence(state, task, locator, firstDecision?.revision);
}

export function domainModelCoverage(state, task, locator, output) {
  const { delivery, reads } = domainModelReadEvidence(state, task, locator);
  return { method: locator.id, activation: 'unknown', read: reads.length ? 'complete' : 'unknown',
    companions: locator.companions.length ? reads.length ? 'complete' : 'unknown' : 'inapplicable', output,
    native: { version: 'codex-domain-modeling-v1', prepared: task.prepared, delivery: delivery.id, reads } };
}

export const observedProcedure = (task, name) => task.semantic && (
  task.stage === 'maintenance' && ['diagnosing-bugs', 'browser-testing-with-devtools'].includes(name)
  || productionStage(task.stage) && ['tdd', 'codebase-design', 'diagnosing-bugs', 'code-review', 'browser-testing-with-devtools'].includes(name)
  || task.stage === 'engineering-contracts' && ['codebase-design', 'api-and-interface-design'].includes(name)
  || task.stage === 'validate-experience' && name === 'browser-testing-with-devtools');

export function engineeringMethodCoverage(state, task, locator, output) {
  let afterRevision;
  if (locator.id === 'api-and-interface-design') {
    const codebase = (task.nativeMethods ?? task.execution.context.methods).find(method => method.id === 'codebase-design');
    requireThat(codebase, 'Assign Codebase Design before API and Interface Design');
    const earlier = methodReadEvidence(state, task, codebase);
    if (earlier.reads.length) afterRevision = Math.max(...earlier.reads.map(read => receiptAt(state, read).revision));
  }
  const { delivery, reads } = methodReadEvidence(state, task, locator, Infinity, afterRevision);
  return { method: locator.id, activation: 'invoked', read: reads.length ? 'complete' : 'unknown',
    companions: locator.companions.length ? reads.length ? 'complete' : 'unknown' : 'inapplicable', output,
    native: { version: 'codex-engineering-procedure-v1', prepared: task.prepared, delivery: delivery.id, reads } };
}

export function grillingCoverage(state, task, content, locator, inline = !task.semantic) {
  const { delivery, decisions, reads, factLookups } = grillingReadEvidence(state, task, locator);
  const rounds = decisions.filter(row => row.record.body.methodStep === 'grilling_round');
  const final = decisions.at(-1);
  if (!rounds.length || final?.record.body.methodStep !== 'grilling_confirmation') {
    hold('native_method_exchange_missing', 'grilling', 'Record a displayed interview round and a separate exact owner confirmation.',
      'The Grilling interview and shared-understanding confirmation are required');
  }
  const output = content.methods.grilling;
  const question = `Confirm shared understanding of the settled design tree in ${output.path} @ ${output.revision} (SHA-256 ${output.sha256}).`;
  if ((!task.semantic && final.record.body.question !== question) || !final.record.body.sources.some(source => digest(source) === digest(output))) {
    hold('native_method_output_mismatch', output, 'Ask the owner to confirm the exact current method output.',
      'The submitted method output differs from the scope of the owner confirmation');
  }
  const exchanges = [...rounds, final].flatMap(row => {
    const responses = task.responses.filter(item => item.request === row.id);
    const last = responses.at(-1);
    if (row === final ? last?.choice !== 'Confirm shared understanding' : last?.roundComplete !== true) {
      hold('native_method_exchange_unconfirmed', row.id, 'Obtain the remaining owner answers.',
        'The Grilling round or shared-understanding confirmation is incomplete');
    }
    return responses.map(response => {
      const answer = receiptAt(state, response.event);
      const prompt = receiptAt(state, response.message);
      const shown = answer && shownMethodQuestion(state, task, row, answer.revision);
      const exact = response.wording?.startsWith(`answer: ${task.id} ${response.revision} ${row.id}\n`)
        && task.usedTurns.includes(response.binding?.turn);
      const interpreted = answer?.answerSubmission && response.wording === response.response;
      const reported = row === final || (exact
        ? response.roundAnswers && digest(response.roundAnswers) === digest(grillingRoundAnswers(row.record.body.question, response.response))
        : Object.values(response.roundAnswers ?? {}).length > 0
          && Object.values(response.roundAnswers).every(quote => response.response.includes(quote)));
      if ((!task.semantic || row === final) && !content.decisionRefs.includes(row.id) || row.record.binding.thread !== task.binding.thread
        || !task.usedTurns.includes(row.record.binding.turn) || !shown || answer?.via !== 'native-owner'
        || answer.type !== 'answer' || answer.task !== task.id || !prompt?.nativeInput
        || prompt.hook?.kind !== 'UserPromptSubmit' || prompt.hook.task !== task.id || prompt.hook.thread !== task.binding.thread
        || prompt.hook.turn !== response.binding?.turn || (!exact && !interpreted) || !reported) {
        hold('native_method_exchange_unconfirmed', row.id, 'Record an observed owner reply after displaying each question.',
          'Observed question or exact owner confirmation is missing for a Grilling exchange');
      }
      return { decision: row.id, shown: shown.id, answer: answer.id, prompt: prompt.id };
    });
  });
  return { method: locator.id, activation: 'unknown', read: reads.length ? 'complete' : 'unknown',
    companions: locator.companions.length ? reads.length ? 'complete' : 'unknown' : 'inapplicable', output,
    native: { version: evidenceVersion, prepared: task.prepared, delivery: delivery.id, reads,
      ...(factLookups.length > 0 && { factLookupsDigest: digest(factLookups) }),
      ...(inline ? { exchanges } : {
        exchangeCount: exchanges.length, exchangesDigest: digest(exchanges), finalDecision: final.id,
        roundsDigest: digest(rounds.map(row => row.id)),
      }) } };
}

export function validateGrillingReport(bytes, coverage, semanticSummary) {
  const output = coverage.output;
  try {
    requireThat(hash(bytes) === output.sha256, 'Method output digest changed');
    requireThat(bytes.length <= 16 * 1024, 'Method output is too large');
    const report = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(bytes));
    shape(report, ['version', 'rounds', 'frontier', 'designTree', 'factLookups'], [], 'Grilling report');
    const expectedRounds = coverage.native.roundsDigest
      ?? digest([...new Set(coverage.native.exchanges.slice(0, -1).map(item => item.decision))]);
    requireThat(report.version === 1 && (semanticSummary === undefined ? report.factLookups === 'none'
      : report.factLookups === (coverage.native.factLookupsDigest ?? 'unobserved') && report.designTree === semanticSummary) && Array.isArray(report.frontier) && report.frontier.length === 0
      && typeof report.designTree === 'string' && report.designTree.trim().length > 0
      && (typeof report.rounds === 'string' ? report.rounds === expectedRounds : digest(report.rounds) === expectedRounds),
    'The report must cover the confirmed interview rounds and settled design tree');
  } catch {
    hold('native_method_output_mismatch', output, 'Record the exact settled design tree and round decisions, then obtain owner confirmation.',
      'The Grilling report does not match the confirmed method evidence');
  }
}
