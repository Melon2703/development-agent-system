import { receiptAt, scopeNames, scopeTasks } from './checkpoint-history.mjs';
import { digest } from './validation.mjs';

const intakeKinds = new Set(['product-brief', 'ux-spec', 'selected-ux', 'visual-brief', 'work-scope',
  'engineering-contract', 'approved-design', 'runtime-approval']);
const words = value => value.normalize('NFKC').toLowerCase().match(/[\p{L}\p{N}]+/gu)?.join(' ') ?? '';
const generic = new Set(['add', 'adjust', 'approved', 'build', 'change', 'existing', 'fix', 'improve', 'keep',
  'make', 'match', 'new', 'scope', 'update', 'current', 'product', 'the', 'and', 'for', 'our', 'this', 'with']);
const terms = value => new Set(words(value).split(' ').filter(word => word.length >= 3 && !generic.has(word))
  .map(word => word.length > 4 ? word.replace(/ies$/, 'y').replace(/(?<!s)s$/, '') : word));
const mentions = (text, phrase) => Boolean(phrase) && ` ${text} `.includes(` ${phrase} `);
const generated = /^(?:framing|intake)-.+-\d+$/;

function acceptedOutputs(state, task) {
  const approval = task.acceptance ?? task.inheritedApproval;
  if (task.status !== 'completed' || task.supersededBy || !approval || approval.result !== task.result) return [];
  return (receiptAt(state, approval.result)?.record?.body.outputs ?? []).filter(ref => intakeKinds.has(ref.kind));
}

export function resolveIntakeContext(state, request, focus, verify, challenge) {
  const text = words(request);
  const phrase = words(focus ?? '');
  const focused = mentions(text, phrase) ? phrase : '';
  const names = scopeNames(state);
  const named = names.filter(name => !generated.test(name) && mentions(text, words(name)));
  const explicit = named.filter(name => words(name) === focused);
  let scopes = explicit.length ? explicit : named.filter(name =>
    !named.some(other => other !== name && words(other) !== words(name) && mentions(words(other), words(name))));
  if (!scopes.length) {
    const focusedTerms = terms(focused);
    const requested = focusedTerms.size >= 2 ? focusedTerms : terms(text);
    // A match only selects a candidate scope. Exact approval and dependency checks below still govern reuse.
    scopes = names.filter(name => scopeTasks(state, name).some(task => {
      if (task.scope !== name || !acceptedOutputs(state, task).length) return false;
      const outcome = receiptAt(state, task.result)?.record?.body;
      const inScope = terms([task.objective, outcome?.handoff].filter(Boolean).join(' '));
      return [...requested].filter(word => inScope.has(word)).length >= 2;
    }));
  }
  if (scopes.length !== 1) return { status: scopes.length ? 'ambiguous' : 'unavailable', inputs: [] };

  const [scope] = scopes;
  const candidates = new Map();
  let unavailable = false;
  for (const producer of scopeTasks(state, scope)) {
    if (producer.scope !== scope) continue;
    const outputs = acceptedOutputs(state, producer);
    if (!outputs.length) continue;
    if (!verify(producer)) {
      unavailable = true;
      continue;
    }
    for (const artifact of outputs) {
      const item = { artifact, producer: producer.id, readiness: 'approved' };
      if (challenge(item)) {
        unavailable = true;
        continue;
      }
      const choices = candidates.get(artifact.kind) ?? new Map();
      const identity = digest(artifact);
      if (!choices.has(identity)) choices.set(identity, { item, producer });
      candidates.set(artifact.kind, choices);
    }
  }
  const exact = new Map([...candidates].filter(([, choices]) => choices.size === 1)
    .map(([kind, choices]) => [kind, choices.values().next().value]));
  const ambiguous = [...candidates.values()].some(choices => choices.size > 1);
  const inputs = [...exact.values()].filter(({ producer }) => !producer.prerequisites?.some(({ artifact }) => {
    if (!candidates.has(artifact.kind)) return false;
    // A revised scope can consume the prior revision of its own artifact kind.
    if (exact.get(artifact.kind)?.producer === producer) return false;
    return digest(exact.get(artifact.kind)?.item.artifact ?? null) !== digest(artifact);
  })).map(({ item }) => item);
  // Unresolved competing current artifacts cannot serve as a coherent routine basis.
  return { scope, status: ambiguous ? 'ambiguous' : inputs.length ? 'current' : unavailable ? 'stale' : 'unavailable',
    inputs: ambiguous ? [] : inputs };
}

// The original intent-basis and exact accepted work scope serve the same routine input role.
export function routineIntakeBasis(assignment) {
  const row = kind => assignment.prerequisites?.find(({ artifact, readiness }) => artifact.kind === kind && readiness === 'approved');
  return row('intent-basis')?.artifact ?? (row('work-scope')?.producer ? row('work-scope').artifact : undefined);
}
