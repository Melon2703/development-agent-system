import { receiptAt, taskReceipts } from './checkpoint-history.mjs';
import { evidenceLines } from './record-evidence.mjs';

const inline = text => JSON.stringify(text).replace(/[&<>]/g, character => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;',
})[character]).replace(/[\x60|*_\[\]~]/g, '\\$&');

const artifactLine = item => `${inline(item.kind)} ${inline(item.path)} @ ${inline(item.revision)} sha256 ${item.sha256}`;

function outputChanges(previous, outputs) {
  const prior = new Map(previous.map(item => [item.path, item]));
  const changes = outputs.map(item => {
    const before = prior.get(item.path);
    prior.delete(item.path);
    const change = !before ? 'first recorded' : before.sha256 === item.sha256
      ? 'bytes unchanged' : `previous SHA-256 ${before.sha256}`;
    return `- Output ${artifactLine(item)} · ${change}`;
  });
  return [...changes, ...Array.from(prior.values(), item => `- Previous output omitted ${artifactLine(item)}`)];
}

export function renderRecord(state, task, rows, remainder, current) {
  const lines = [
    `# Managed work record — ${task.id}`, '',
    `- Project ${state.config.project} · task ${task.id} · stage ${task.stage} · scope ${task.scope} · lane ${task.lane}`,
    `- Candidate ${state.config.candidate} · contract ${task.contract} · checkpoint revision ${state.revision}`,
    `- Namespace ${state.config.mode}${state.config.fixture ? ` (${state.config.fixture})` : ''}`,
    `- Task status ${task.status} · input ${artifactLine(task.input)}`,
    '- Native observations and token counters unavailable',
    '',
  ];
  const results = taskReceipts(state, task.id)
    .filter(row => row.task === task.id && row.record?.kind === 'result')
    .sort((left, right) => left.revision - right.revision);
  for (const { id, revision, record } of rows) {
    lines.push(`## ${record.id}`, '',
      `- Recorded ${record.at} · event ${id} · revision ${revision} · ${record.via}`,
      `- Bound thread ${record.binding.thread} · turn ${record.binding.turn}`);
    if (record.kind === 'decision') {
      const { body } = record;
      const answers = task.responses.filter(response => response.request === id);
      const answer = answers.at(-1);
      lines.push(`- Question ${inline(body.question)}`, `- Alternatives ${body.alternatives.map(inline).join(', ')}`,
        `- Recommendation ${inline(body.recommendation)} · ${inline(body.reasons)}`,
        `- Proposed outcome ${inline(body.proposedOutcome)}`, ...body.sources.map(item => `- Source ${artifactLine(item)}`));
      for (const { tool, id, node, revision } of body.locators ?? []) {
        lines.push(`- ${tool} locator ${inline([id, node, revision].filter(Boolean).join(' / '))} · readback unavailable`);
      }
      if (answer?.roundAnswers) {
        lines.push(answer.roundComplete ? '- Confirmed Grilling round' : '- Grilling round awaiting more owner answers');
        for (const owner of answers) {
          lines.push(...Object.entries(owner.roundAnswers).map(([question, quote]) => `- ${question} ${inline(quote)}`),
            `- ${owner.actor} · ${owner.source} · response ${owner.event} · revision ${owner.revision + 1} · ${owner.at}`);
        }
      } else if (answer) {
        const disposition = answer.choice ?? answer.disposition;
        lines.push(answer.choice !== undefined ? '- Confirmed fixture decision' : `- Fixture decision ${answer.disposition}`,
          `- Owner response ${inline(answer.response)}${disposition === undefined ? '' : ` · ${inline(disposition)}`}`,
          `- Owner rationale ${answer.rationale === undefined ? 'not supplied' : inline(answer.rationale)}`,
          `- fixture-owner ${answer.actor} · ${answer.source} · response ${answer.event} · revision ${answer.revision + 1} · ${answer.at}`);
      } else {
        lines.push(task.gate?.id === id ? '- Pending owner response' : '- Closed without owner response');
      }
      lines.push(`- Local sources ${current([record.input, ...body.sources]) ? 'current' : 'stale or unavailable'}`);
    } else if (record.kind === 'result') {
      const { body } = record;
      const artifacts = [...body.outputs, ...body.evidence, ...Object.values(body.methods)];
      const previous = results.findLast(row => row.revision < revision);
      const decisions = body.decisionRefs.map(operation => receiptAt(state, operation).record);
      const fresh = current([record.input, ...artifacts, ...decisions.flatMap(decision => decision.body.sources)], id);
      lines.push(`- Outcome ${body.outcome} · route ${body.routes[0]}`, `- Handoff ${inline(body.handoff)}`,
        ...outputChanges(previous?.record.body.outputs ?? [], body.outputs),
        ...body.evidence.map(item => `- Agent evidence reference ${artifactLine(item)}`),
        ...Object.entries(body.methods).map(([name, item]) => `- Agent method reference ${name} · ${artifactLine(item)}`),
        ...decisions.map(decision => `- Decision ${decision.id}`),
        ...[...new Set([...(body.reason ? [body.reason] : []), ...body.blockers])].map(text => `- Blocker ${inline(text)}`),
        `- Local sources ${fresh ? 'current' : 'stale or unavailable'}`,
        ...evidenceLines(state, body.observation, inline, artifactLine));
      if (body.review) {
        const { binding, capturedAt, links, snapshot, brief, gaps } = body.review;
        lines.push(`- Figma review · ${inline(binding.revision)} · ${inline(binding.scope)} · captured ${capturedAt}`,
          ...links.map(link => `- [Figma file and node](<${encodeURI(link)}>)`),
          `- Retained capture .das-pilot/artifact-${snapshot.sha256}.snapshot`,
          `- Review brief ${inline(brief)}`, ...gaps.map(gap => `- Review gap ${inline(gap)}`));
      }
      if (task.acceptance?.result === id) {
        const { event, actor, source, at, rationale } = task.acceptance;
        lines.push(`- ${state.config.native ? 'Native owner' : 'Fixture'} artifact acceptance ${event} · ${actor} · ${source} · ${at} · ${fresh ? 'current' : 'stale'}`,
          `- Acceptance rationale ${rationale === undefined ? 'not supplied' : inline(rationale)}`);
      }
    }
    lines.push('');
  }
  if (remainder !== null) lines.push(`- Next page after checkpoint revision ${remainder}`, '');
  return lines.join('\n');
}
