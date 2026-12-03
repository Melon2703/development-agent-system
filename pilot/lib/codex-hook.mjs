import { dirname } from 'node:path';
import { scopedRequestAllowed } from '../../lib/approval-policy.mjs';
import { figmaTool } from './native-figma.mjs';
import { methodReadPath } from './native-methods.mjs';
import { denyNativeTool, localTestPath } from './native-execution-evidence.mjs';
import { openNativeCheckpoint } from './checkpoint.mjs';
import { semanticName } from './semantic-protocol.mjs';
import { ExecutionHold } from './execution.mjs';
import { id, requireThat, shape } from './validation.mjs';

export const codexProtocol = 'codex-0.172.0';
const fields = {
  SessionStart: ['model', 'permission_mode', 'source'],
  UserPromptSubmit: ['model', 'permission_mode', 'turn_id', 'prompt'],
  PreToolUse: ['model', 'permission_mode', 'turn_id', 'tool_name', 'tool_use_id', 'tool_input'],
  PostToolUse: ['model', 'permission_mode', 'turn_id', 'tool_name', 'tool_use_id', 'tool_input', 'tool_response'],
  Stop: ['model', 'permission_mode', 'turn_id', 'stop_hook_active', 'last_assistant_message'],
  SessionEnd: ['reason'],
  Interrupt: ['model', 'permission_mode', 'turn_id'],
  SubagentStart: ['model', 'permission_mode', 'turn_id', 'agent_id', 'agent_type'],
  SubagentStop: ['model', 'permission_mode', 'turn_id', 'agent_id', 'agent_type',
    'agent_transcript_path', 'stop_hook_active', 'last_assistant_message'],
};

function locator(path) {
  requireThat(path == null || (typeof path === 'string' && path.startsWith('/') && !path.includes('\0')
    && path.length <= 4096), 'Invalid transcript locator.');
}

function decode(input, root) {
  const kind = input?.hook_event_name;
  requireThat(Object.hasOwn(fields, kind), 'Unsupported Codex hook event.');
  shape(input, ['hook_event_name', 'session_id', 'cwd', ...fields[kind]],
    ['transcript_path', ...(['UserPromptSubmit', 'PreToolUse', 'PostToolUse'].includes(kind) ? ['agent_id', 'agent_type'] : [])], 'Codex 0.172.0 event');
  requireThat(input.cwd === root, 'Hook is outside the configured product scope.');
  id(input.session_id, 'native session');
  if (input.turn_id !== undefined) id(input.turn_id, 'native turn');
  locator(input.transcript_path);
  if (kind !== 'SessionEnd') {
    requireThat(typeof input.model === 'string' && input.model.length > 0 && input.model.length <= 200
      && ['default', 'acceptEdits', 'plan', 'dontAsk', 'bypassPermissions'].includes(input.permission_mode), 'Unsupported hook permission mode.');
  }
  if (kind === 'SessionStart') {
    requireThat(['startup', 'resume', 'clear', 'compact', 'fork'].includes(input.source), 'Unsupported session source.');
  }
  if (kind === 'SessionEnd') requireThat(input.reason === 'other', 'Unsupported session-end reason.');
  if (['PreToolUse', 'PostToolUse'].includes(kind)) {
    id(input.tool_use_id, 'native tool call');
    requireThat(typeof input.tool_name === 'string' && input.tool_name.length <= 200, 'Invalid native tool name.');
  }
  if (kind === 'UserPromptSubmit') requireThat(typeof input.prompt === 'string', 'Invalid native user input.');
  if (kind.startsWith('Subagent')) {
    id(input.agent_id, 'native child');
    id(input.agent_type, 'native child role');
    locator(input.agent_transcript_path);
  }
  if (kind === 'Stop' || kind === 'SubagentStop') {
    requireThat(typeof input.stop_hook_active === 'boolean'
      && (input.last_assistant_message === null || typeof input.last_assistant_message === 'string'), 'Invalid Stop observation.');
  }
  return input;
}

export async function readPilotJson(stdin, limit = 32 * 1024, timeout = 3000) {
  const timer = setTimeout(() => stdin.destroy(new Error('Pilot input deadline exceeded.')), timeout);
  try {
    const chunks = [];
    let size = 0;
    for await (const chunk of stdin) {
      const bytes = Buffer.from(chunk);
      size += bytes.length;
      requireThat(size <= limit, 'Pilot input exceeds size limit.');
      chunks.push(bytes);
    }
    return JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
  } finally {
    clearTimeout(timer);
  }
}

export async function codexHook(root, protocol, stdin, options = {}) {
  let pre = false;
  let permissionRequest = false;
  const denyPermission = () => ({ hookSpecificOutput: {
    hookEventName: 'PermissionRequest',
    decision: { behavior: 'deny', message: 'DAS requires a narrow project write or an eligible read. Protected paths and network escalation are outside this grant.' },
  } });
  const allowed = input => options.approvalsHome && scopedRequestAllowed(input.tool_input, {
    product: root, normalHome: options.approvalsHome, shared: dirname(dirname(options.privateRoot)),
  });
  try {
    requireThat(protocol === codexProtocol, 'Unsupported native hook protocol.');
    const raw = await readPilotJson(stdin, 64 * 1024);
    pre = raw?.hook_event_name === 'PreToolUse';
    permissionRequest = raw?.hook_event_name === 'PermissionRequest';
    if (permissionRequest) {
      return raw.cwd === root && raw.tool_name === 'request_permissions' && allowed(raw) ? {} : denyPermission();
    }
    const input = decode(raw, root);
    if (pre && options.managed && input.tool_name === 'request_permissions') {
      return allowed(input) ? {} : denyNativeTool();
    }
    if (input.hook_event_name === 'UserPromptSubmit' && (input.agent_id !== undefined || input.agent_type !== undefined)) return {};
    if (pre && options.managed && /^mcp__/.test(input.tool_name)
      && !semanticName(input.tool_name) && input.tool_name !== figmaTool
      && !/^mcp__devtools__(?:new_page|navigate_page|list_pages|close_page|take_snapshot|take_screenshot|click|press_key|resize_page)$/.test(input.tool_name)) {
      return denyNativeTool();
    }
    if (pre && input.tool_name !== figmaTool && (!options.privateRoot || !options.factLookup && (input.tool_name !== 'Bash'
      || !localTestPath(input.tool_input?.command)))) return {};
    if (input.hook_event_name === 'PostToolUse' && input.tool_name !== figmaTool && !(options.privateRoot && semanticName(input.tool_name))
      && !(options.factLookup && input.agent_id !== undefined)
      && (input.tool_name !== 'Bash' || typeof input.tool_input?.command !== 'string'
        || !localTestPath(input.tool_input.command) && !methodReadPath(root, input.tool_input.command)?.startsWith('.agents/skills/grilling/'))) return {};
    return openNativeCheckpoint(root, options).nativeHook(input, options);
  } catch (error) {
    if (permissionRequest) return denyPermission();
    if (pre) return denyNativeTool();
    if (options.privateRoot && error instanceof ExecutionHold && error.code === 'checkpoint_writer_busy') {
      return { systemMessage: `${error.message}. ${error.action}` };
    }
    if (options.privateRoot) return { systemMessage: 'The workflow held this operation. Continue only from confirmed workflow context.' };
    if (error instanceof ExecutionHold) {
      return { systemMessage: `DAS pilot held this hook operation (${error.code}). ${error.message}. ${error.action}` };
    }
    // Never echo prompt text, transcript paths, raw tool output, or arbitrary exception values.
    return { systemMessage: 'DAS pilot held this hook operation. Check the configured client, input binding and checkpoint with pilot status.' };
  }
}
