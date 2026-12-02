import { transaction } from '../../lib/core.mjs';
import { initializeCheckpoint, openCheckpoint, openNativeCheckpoint } from './checkpoint.mjs';
import { codexHook, readPilotJson } from './codex-hook.mjs';
import { requireThat, sha, shape } from './validation.mjs';

export async function pilotCommand(root, flags, stdin = process.stdin) {
  const options = flags[0] === 'private' ? { privateRoot: flags[1] } : {};
  if (flags[0] === 'private') {
    requireThat(typeof options.privateRoot === 'string' && options.privateRoot.startsWith('/'), 'Use the private runtime absolute path');
    flags = flags.slice(2);
  }
  const [command] = flags;
  if (command === 'hook' && flags.length === 2) return codexHook(root, flags[1], stdin, options);
  requireThat(flags.length === 1, 'Use one pilot command with one JSON object on stdin');
  if (command === 'client-config' && options.privateRoot) {
    const input = await readPilotJson(stdin);
    shape(input, ['codexHome', 'home', 'node'], ['browser', 'engineering', 'factLookup']);
    const { semanticClient } = await import('./semantic-client.mjs');
    return semanticClient({ ...input, product: root, ...options });
  }
  if (command === 'relocate' && options.privateRoot) {
    const { relocateCheckpoint } = await import('./relocation.mjs');
    return relocateCheckpoint(root, options.privateRoot, await readPilotJson(stdin));
  }
  if (command === 'recover-writer' && options.privateRoot) {
    const input = await readPilotJson(stdin);
    shape(input, ['checkpointSha256']);
    sha(input.checkpointSha256);
    return openNativeCheckpoint(root, options).recoverWriter(input.checkpointSha256);
  }
  const fields = {
    prepare: ['request'], methods: ['task', 'binding', 'facts'], next: ['task'],
    status: ['thread', 'intent'], record: ['submission'],
    check: ['submission'], accepted: ['task'],
    'native-status': ['request'], 'init-native': ['config'], audit: ['task'], 'verify-history': [],
  };
  requireThat(Object.hasOwn(fields, command), 'Unknown pilot command');
  const data = await readPilotJson(stdin);
  if (command === 'init-native') {
    shape(data, fields[command], [], 'Native initialization');
    requireThat(data.config?.native, 'Native initialization requires an exact client protocol');
    const initialize = () => {
      const store = initializeCheckpoint(root, data.config, options);
      return { status: 'initialized', revision: store.read().revision };
    };
    return options.privateRoot ? initialize() : transaction(root, initialize);
  }
  const legacy = Object.hasOwn(data, 'config');
  shape(data, [...fields[command], ...(legacy ? ['config'] : [])], [], 'Pilot command');
  const store = legacy ? openCheckpoint(root, data.config, options) : openNativeCheckpoint(root, options);
  requireThat(!legacy || data.config.execution, 'Execution is disabled');
  switch (command) {
    case 'prepare': return store.prepare(data.request);
    case 'methods': return store.methods(data.task, data.binding, data.facts);
    case 'next': return store.next(data.task);
    case 'status': return store.inspect(data.thread, data.intent);
    case 'record': return store.record(data.submission);
    case 'check': return store.check(data.submission, []);
    case 'accepted': return store.acceptedArtifacts(data.task);
    case 'verify-history': return store.verifyHistory();
    case 'audit': {
      const { auditTask } = await import('./native-audit.mjs');
      return auditTask(root, store.read(), data.task);
    }
    case 'native-status':
      shape(data.request, [], ['task', 'thread'], 'Native status');
      return store.nativeStatus(data.request);
  }
}
