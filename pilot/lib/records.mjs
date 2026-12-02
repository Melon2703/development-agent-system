import { experienceStage } from './semantic-experience.mjs';
import { decisionStage } from './session-policy.mjs';
import { ExecutionHold } from './execution.mjs';
import { assertCurrent } from './results.mjs';
import { digest, id, maxWorkflowText, note, ref, requireThat, shape } from './validation.mjs';

export function localRefs(items, kinds, limit, minimum = 0) {
  requireThat(Array.isArray(items) && items.length >= minimum && items.length <= limit,
    'Invalid recording references');
  for (const item of items) {
    requireThat(kinds.includes(item?.kind), 'Unexpected recording artifact type');
    ref(item, item.kind);
  }
  requireThat(new Set(items.map(item => item.path)).size === items.length, 'Duplicate recording reference');
  return items;
}

export function recordingEvent(config, submission) {
  shape(submission, ['kind', 'operation', 'task', 'expectedRevision', 'binding', 'content'], [], 'Recording input');
  requireThat(['decision', 'result'].includes(submission.kind), 'Unknown recording kind');
  const { kind, operation, task, expectedRevision, binding, content } = submission;
  if (kind === 'decision') {
    requireThat(config.execution ? Object.hasOwn(content ?? {}, 'methodFacts') : !Object.hasOwn(content ?? {}, 'methodFacts'),
      'Decision method facts must match the checkpoint execution policy');
  }
  return {
    id: operation, task, expectedRevision, type: `record_${kind}`, project: config.project, mode: config.mode,
    ...(config.mode === 'fixture' ? { fixture: config.fixture } : {}),
    data: { binding, content },
  };
}

export const isQuestionRound = step => step === 'grilling_round' || step === 'ux_question';

export function decisionSources(content, task) {
  shape(content, ['scope', 'question', 'alternatives', 'recommendation', 'reasons', 'proposedOutcome', 'sources'],
    ['locators', 'methodFacts', 'methodStep'], 'Decision content');
  requireThat(content.scope === task.scope, 'Decision scope mismatch');
  if (task.semantic && isQuestionRound(content.methodStep)) {
    requireThat(typeof content.question === 'string' && content.question.length <= maxWorkflowText && content.question.trim(),
      'The interview round exceeded the native context capacity.');
  } else note(content.question, 'decision question');
  if (content.methodStep !== undefined) {
    requireThat(task.semantic && task.stage === 'feature-intake' && content.methodStep === 'ux_question'
      || task.semantic && task.stage === 'work-scope' && task.mode === 'ordered' && content.methodStep === 'ordered_scope'
      || task.semantic && task.stage === 'engineering-contracts' && content.methodStep === 'tdd_seam'
      || (task.stage === 'product-framing' && task.track === 'greenfield' || task.semantic && (['product-framing', 'ux-definition'].includes(task.stage) || decisionStage(task.stage)
      || experienceStage(task.stage) && (task.nativeFacts ?? task.execution?.context.facts)?.materialDecision === true))
      && (['grilling_round', 'grilling_confirmation'].includes(content.methodStep)
        || task.semantic && (['product-framing', 'ux-definition'].includes(task.stage) || decisionStage(task.stage)) && content.methodStep === 'ux_question'
        || task.semantic && decisionStage(task.stage) && content.methodStep === 'design_choice'), 'Unsupported native method decision step');
    if (isQuestionRound(content.methodStep)) grillingQuestions(content.question);
  }
  note(content.reasons, 'recommendation reasons');
  const { alternatives, recommendation, proposedOutcome } = content;
  requireThat(Array.isArray(alternatives) && alternatives.length >= 2 && alternatives.length <= 8,
    'Expected two to eight decision alternatives');
  for (const choice of alternatives) note(choice, 'decision alternative');
  requireThat(new Set(alternatives).size === alternatives.length && alternatives.includes(recommendation)
    && alternatives.includes(proposedOutcome), 'Invalid or duplicate decision alternative');
  const scopes = ['framing-input', 'product-brief', 'ux-spec', 'selected-ux', 'evidence'];
  if (content.locators !== undefined) {
    requireThat(Array.isArray(content.locators) && content.locators.length <= 4, 'Invalid external locators');
    for (const locator of content.locators) {
      shape(locator, ['tool', 'id'], locator?.tool === 'figma' ? ['node', 'revision'] : []);
      requireThat(['figma', 'tracker'].includes(locator.tool), 'Unsupported locator tool');
      for (const key of Object.keys(locator).filter(key => key !== 'tool')) id(locator[key], 'external locator');
    }
    requireThat(new Set(content.locators.map(locator => digest(locator))).size === content.locators.length,
      'Duplicate external locator');
  }
  return localRefs(content.sources, scopes, 8, 1);
}

export function decisionResponse(data, proposal) {
  shape(data, ['request', 'response'], ['rationale', 'choice', 'disposition',
    ...(isQuestionRound(proposal.methodStep) ? ['roundAnswers'] : [])]);
  if (isQuestionRound(proposal.methodStep)) {
    requireThat(!Object.hasOwn(data, 'choice') && !Object.hasOwn(data, 'disposition'), 'Bind each Grilling answer to a question');
    if (Object.hasOwn(data, 'roundAnswers')) {
      const questions = grillingQuestionIds(proposal.question);
      shape(data.roundAnswers, [], questions, 'Grilling answers');
      const answers = Object.values(data.roundAnswers);
      requireThat(answers.length > 0 && new Set(answers).size === answers.length,
        'Use a distinct owner quote for each answered question');
      requireThat(answers.every(quote => typeof quote === 'string' && quote === quote.trim() && quote.length
        && data.response.includes(quote) && !/^(deferred|declined)$/i.test(quote)),
      'Every Grilling answer must quote the current native owner message verbatim');
      const ranges = answers.map(quote => [data.response.indexOf(quote), quote.length]).sort((a, b) => a[0] - b[0]);
      requireThat(ranges.every(([start], index) => index === 0 || ranges[index - 1][0] + ranges[index - 1][1] <= start),
        'Each Grilling answer needs its own nonoverlapping owner quote');
      return data.roundAnswers;
    }
    return grillingRoundAnswers(proposal.question, data.response);
  }
  const selected = Object.hasOwn(data, 'choice');
  requireThat(selected ? proposal.alternatives.includes(data.choice) && !Object.hasOwn(data, 'disposition')
    : ['deferred', 'declined'].includes(data.disposition), 'Expected exact owner choice, deferral or decline');
}

export const grillingRoundFormat = 'Restart question numbering at Q1 in each round and number consecutively. Give each numbered question its own clearly marked recommendation (➡️ or Recommendation).';

export class GrillingFormatError extends Error {}

const plainGrillingLine = line => line.trim().replace(/^#{1,6}\s+/, '').replace(/[*_]/g, '').trim();
const grillingHeading = line => plainGrillingLine(line).match(
  /^(?:❓\s*)?(?:(?:Q(?:uestion)?\s*)(\d+)(?=$|[\s.:)\-–—])|(\d+)[.)])\s*[.:)\-–—]?\s*(.*)$/iu);
const recommendation = /(?:➡[\uFE0F]?[^\S\r\n]*|(?:^|(?<=\?)\s+)(?:[-+•]\s+)?(?:my\s+)?recommend(?:ation|ed\s+answer)[^\S\r\n]*(?:[:.\-–—]\s*|$))/gimu;
const substantive = text => /[\p{L}\p{N}]/u.test(text);

export function displayedGrillingRound(message) {
  if (!message) return null;
  for (const line of message.matchAll(/^.*$/gm)) {
    if (grillingHeading(line[0])) return message.slice(line.index).trim();
  }
  return null;
}

function grillingQuestions(question) {
  const blocks = [];
  for (const line of question.trim().split(/\r?\n/)) {
    const heading = grillingHeading(line);
    if (heading) {
      if ((heading[1] ?? heading[2]) !== String(blocks.length + 1)) throw new GrillingFormatError(grillingRoundFormat);
      blocks.push([heading[3]]);
    } else if (blocks.length) {
      blocks.at(-1).push(plainGrillingLine(line));
    } else {
      throw new GrillingFormatError(grillingRoundFormat);
    }
  }
  for (const block of blocks) {
    const content = block.join('\n');
    const markers = [...content.matchAll(recommendation)];
    if (markers.length !== 1 || !substantive(content.slice(0, markers[0].index))
      || !substantive(content.slice(markers[0].index + markers[0][0].length))) {
      throw new GrillingFormatError(grillingRoundFormat);
    }
  }
  return blocks;
}

export function grillingQuestionIds(question) {
  return grillingQuestions(question).map((_, index) => `Q${index + 1}`);
}

export function confirmsGrillingReport(response) {
  const text = response.trim().toLowerCase().replace(/[.!]+$/u, '').trim().replace(/\s+/gu, ' ');
  const english = /^(?:yes|(?:yes,? )?i confirm(?: (?:the (?:displayed |final )?(?:report|summary)|it))?|confirmed|that['’]s correct)$/u;
  const russian = /^(?:да|(?:да,? )?(?:подтверждаю(?: (?:этот |показанный |итоговый )?(?:отч[её]т|итог|результат|общее понимание))?|вс[её] (?:верно|так|правильно)|согласен|согласна))$/u;
  return english.test(text) || russian.test(text);
}

export function grillingRoundAnswers(question, response) {
  const questions = grillingQuestions(question);
  const lines = response.trim().split(/\r?\n/);
  const incomplete = () => new ExecutionHold('native_method_round_incomplete', 'grilling',
    'Use one line per question in order, for example Q1: Yes, Q2: No on separate lines.',
    'The Grilling round still needs an answer for every question');
  if (lines.length !== questions.length) throw incomplete();
  return Object.fromEntries(lines.map((line, index) => {
    const id = `Q${index + 1}`;
    const prefix = `${id}: `;
    const answer = line.slice(prefix.length).trim();
    if (!line.startsWith(prefix) || !answer || /^(deferred|declined)$/i.test(answer)) throw incomplete();
    note(answer, 'Grilling answer');
    return [id, answer];
  }));
}

export function recordEntry(state, task, event, channel, at, kind, body) {
  requireThat(typeof at === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(at),
    'Use the checkpoint recording API');
  return {
    id: `${{ decision: 'D', result: 'R', observation: 'E' }[kind]}-${digest([state.config, event.id])}`,
    kind, at, binding: structuredClone(task.binding), candidate: state.config.candidate, stage: task.stage,
    scope: task.scope, lane: task.lane, input: task.input, contract: task.contract, via: channel.via,
    ...(channel.actor && { actor: channel.actor, source: channel.source }),
    ...(channel.fixture && { fixture: channel.fixture }),
    body: structuredClone(body),
  };
}

export function assertDecisionSources(content, task, observed) {
  assertCurrent([task.input, ...decisionSources(content, task)], observed);
}
