export const safe = value => typeof value === 'string' && /^[a-z\d][a-z\d._-]{0,127}$/i.test(value) ? value : null;
const nonnegative = value => Number.isSafeInteger(value) && value >= 0;

export function auditDetail(limit) {
  const records = Object.fromEntries(['nativeUsage', 'legacyUsage', 'turns', 'markers', 'toolCalls', 'failures', 'goalUpdates']
    .map(kind => [kind, { count: 0, rows: [] }]));
  const totals = Object.create(null);
  const missing = Object.create(null);
  const toolNames = Object.create(null);
  const completed = new Set();
  let usageUnits = 0;
  let zeroDeltaLegacyRecords = 0;
  let waitCalls = 0;
  let commandCompletions = 0;
  let mcpCompletions = 0;
  let peakInputTokens = null;
  let toolOutputRows = 0;
  let largestToolOutputRow = null;

  function note(kind, ref, fields) {
    const series = records[kind];
    series.count++;
    if (series.rows.length < limit) series.rows.push({ ...ref, ...fields });
  }

  return {
    event(row, ref, sessionId, inScope, rawLine) {
      const data = row.payload;
      if (row.type === 'event_msg' && data.type === 'item_completed') {
        if (data.thread_id && data.thread_id !== sessionId) return;
        const item = data.item;
        if (!['CommandExecution', 'McpToolCall'].includes(item?.type)) return;
        const key = JSON.stringify([item.type, item.id, data.turn_id]);
        if (item.id && completed.has(key)) return;
        if (item.id) completed.add(key);
        if (!inScope) return;
        const command = item.type === 'CommandExecution';
        if (command) commandCompletions++;
        else mcpCompletions++;
        const exitCode = command && Number.isSafeInteger(item.exit_code) ? item.exit_code : null;
        const resultError = !command && typeof item.result?.isError === 'boolean' ? item.result.isError : null;
        if (item.status === 'failed' || resultError || (exitCode !== null && exitCode !== 0)) {
          note('failures', ref, {
            kind: command ? 'command' : 'mcp', server: safe(item.server), tool: safe(item.tool),
            failedStatus: item.status === 'failed', resultError, exitCode,
            elapsedMs: nonnegative(data.started_at_ms) && nonnegative(data.completed_at_ms) &&
              data.completed_at_ms >= data.started_at_ms ? data.completed_at_ms - data.started_at_ms : null,
          });
        }
      }
      if (!inScope) return;
      if (row.type === 'response_item' && ['function_call_output', 'custom_tool_call_output'].includes(data.type)) {
        toolOutputRows++;
        const bytes = Buffer.byteLength(rawLine);
        if (bytes > (largestToolOutputRow?.bytes ?? 0)) largestToolOutputRow = { ...ref, bytes };
      }
      if ((row.type === 'response_item' && data.type === 'message' && data.role === 'user') ||
        (row.type === 'event_msg' && data.type === 'user_message')) note('markers', ref, { kind: 'user-message' });
      if (row.type === 'compacted') note('markers', ref, { kind: 'compaction' });
      if (row.type === 'turn_context') note('markers', ref, { kind: 'turn-context',
        model: safe(data.model), effort: safe(data.effort ?? data.reasoning_effort) });
      if (row.type === 'response_item' && ['function_call', 'custom_tool_call'].includes(data.type)) {
        const tool = safe(data.name) ?? 'unknown';
        const wait = /^(?:(?:functions|multi_agent_v\d+)[._])?wait$/.test(tool);
        if (wait) waitCalls++;
        toolNames[tool] = (toolNames[tool] ?? 0) + 1;
        note('toolCalls', ref, { tool, wait });
      }
      if (row.type === 'event_msg' && data.type === 'thread_goal_updated' && data.goal?.threadId === sessionId) {
        const goal = data.goal;
        note('goalUpdates', ref, {
          status: ['active', 'paused', 'complete', 'budget_limited', 'usage_limited', 'blocked'].includes(goal.status)
            ? goal.status : 'unknown',
          chargedTokens: nonnegative(goal.tokensUsed) ? goal.tokensUsed : null,
          budgetTokens: nonnegative(goal.tokenBudget) ? goal.tokenBudget : null,
          activeSeconds: nonnegative(goal.timeUsedSeconds) ? goal.timeUsedSeconds : null,
        });
      }
    },
    usage(kind, ref, fields, { id, requestSize } = {}) {
      if (!Object.keys(fields).length) return;
      usageUnits++;
      if (kind === 'legacyUsage' && Object.values(fields).every(value => value === 0)) zeroDeltaLegacyRecords++;
      const input = fields.input_tokens;
      const cached = fields.cached_input_tokens;
      const output = fields.output_tokens;
      const uncached = input >= cached ? input - cached : null;
      const derived = { uncachedInput: uncached, uncachedPlusOutput: uncached !== null && output !== undefined
        ? uncached + output : null };
      for (const [field, value] of Object.entries(derived)) {
        if (value === null) missing[field] = (missing[field] ?? 0) + 1;
        else totals[field] = (totals[field] ?? 0) + value;
      }
      if (nonnegative(requestSize)) peakInputTokens = Math.max(peakInputTokens ?? 0, requestSize);
      note(kind, ref, { response: safe(id), usage: fields, ...derived });
    },
    turn(ref, fields) {
      note('turns', ref, fields);
    },
    report() {
      const derivedUsage = Object.fromEntries(['uncachedInput', 'uncachedPlusOutput'].map(field => [
        field, { count: missing[field] ? null : totals[field] ?? null, missingUnits: missing[field] ?? 0 },
      ]));
      return {
        usageUnits, nativeResponses: records.nativeUsage.count,
        legacyUsageRecords: records.legacyUsage.count, zeroDeltaLegacyRecords,
        derivedUsage, peakInputTokens, toolNames, waitCalls, commandCompletions, mcpCompletions,
        toolOutputRows, largestToolOutputRow,
        records: Object.fromEntries(Object.entries(records).map(([kind, series]) =>
          [kind, { ...series, omitted: series.count - series.rows.length }])),
      };
    },
  };
}

export function rowReference(line, when, turn) {
  return { line, timestamp: new Date(when).toISOString(), turn: safe(turn) };
}
