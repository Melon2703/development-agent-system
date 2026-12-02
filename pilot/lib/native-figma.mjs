import { comparisonScope } from './design-evidence.mjs';
import { digest, hash, id, note, requireThat, shape } from './validation.mjs';

export const figmaTool = 'mcp__figma__use_figma';
const nodeId = value => typeof value === 'string' && /^\d+:\d+$/.test(value);

export function figmaScope(policy) {
  shape(policy, ['input', 'page', 'roots', 'alternatives', 'controls'], [], 'Figma readback policy');
  const { input, page, roots, alternatives, controls } = policy;
  shape(input, ['fileKey', 'sessionId', 'description', 'code', 'skillNames'], [], 'Figma readback arguments');
  requireThat(/^[A-Za-z0-9]+$/.test(input.fileKey) && /^[a-f0-9-]{36}$/i.test(input.sessionId)
    && input.skillNames === 'figma-use' && nodeId(page), 'Invalid Figma file, session, or page');
  note(input.description, 'Figma readback description');
  requireThat(typeof input.code === 'string' && input.code.length > 0 && input.code.length <= 12000,
    'Use a bounded, owner-reviewed read-only Figma query');
  requireThat(Array.isArray(roots) && roots.length <= 12 && roots.every(nodeId)
    && new Set(roots).size === roots.length && Array.isArray(alternatives)
    && alternatives.length >= 2 && alternatives.length <= 6, 'Invalid Figma comparison scope');
  for (const alternative of alternatives) {
    shape(alternative, ['node', 'label', 'hypothesis']);
    requireThat(roots.includes(alternative.node), 'Alternative is outside the authorized Figma roots');
    id(alternative.label, 'Figma alternative');
    note(alternative.hypothesis, 'Figma hypothesis');
  }
  requireThat(new Set(alternatives.map(item => item.node)).size === alternatives.length
    && new Set(alternatives.map(item => item.label)).size === alternatives.length, 'Duplicate Figma alternative');
  shape(controls, ['content', 'labels', 'style', 'viewport', 'fidelity']);
  for (const value of Object.values(controls)) note(value, 'Figma comparison control');
  const links = alternatives.map(({ node }) => `https://www.figma.com/design/${input.fileKey}?node-id=${node.replace(':', '-')}`);
  return { ...policy, links };
}

export function figmaCall(policy, input) {
  return !input.agent_id && !input.agent_type && input.tool_name === figmaTool
    && hash(JSON.stringify(Object.entries(input.tool_input ?? {}).sort()))
      === hash(JSON.stringify(Object.entries(policy.input).sort()));
}

export function figmaObservation(policy, input, task, retain) {
  requireThat(figmaCall(policy, input), 'Figma call does not match the authorized query');
  const result = input.tool_response;
  requireThat(result && result.isError !== true && Array.isArray(result.content)
    && result.content.length === 1 && result.content[0]?.type === 'text', 'The official Figma readback is incomplete');
  const text = result.content[0].text;
  requireThat(typeof text === 'string' && Buffer.byteLength(text) <= 24 * 1024, 'Figma readback exceeds its scope limit');
  const snapshot = JSON.parse(text);
  requireThat(snapshot?.page === policy.page && Array.isArray(snapshot.roots)
    && snapshot.roots.length === policy.roots.length
    && snapshot.roots.every((root, index) => root?.id === policy.roots[index]
      && typeof root.type === 'string' && typeof root.name === 'string' && Array.isArray(root.children))
    && policy.alternatives.every(item => snapshot.roots.find(root => root.id === item.node)?.children.length),
  'Figma returned different or incomplete authorized nodes');
  return { task: task.id, prepared: task.prepared, turn: input.turn_id, call: input.tool_use_id,
    capturedAt: new Date().toISOString(), snapshot: retain(text) };
}

export function figmaComparison(policy, task, binding, observation, read) {
  const scope = comparisonScope(task, read);
  requireThat(scope.medium === 'figma_static'
    && digest(scope.hypotheses) === digest(policy.alternatives.map(item => item.hypothesis)),
  'The approved static comparison does not match the authorized Figma scope');
  requireThat(observation?.task === task.id && observation.prepared === task.prepared && observation.turn === binding.turn,
    'Read the authorized Figma nodes in the current turn');
  const captured = JSON.parse(read(observation.snapshot.path));
  const scopeId = digest(scope);
  return {
    task: task.id, prepared: task.prepared, thread: binding.thread, turn: binding.turn,
    scope: scopeId, source: 'authorized_capture', capturedAt: observation.capturedAt,
    alternatives: policy.alternatives.map(({ node, label, hypothesis }, index) => ({
      label, hypothesis, controls: policy.controls, reference: policy.links[index],
      snapshot: JSON.stringify(captured.roots.find(root => root.id === node)),
    })),
    figma: { links: policy.links, binding: { type: 'scoped_fingerprint', scope: scopeId,
      revision: observation.snapshot.sha256, capture: `official-figma:${observation.call}` },
    snapshot: { sha256: observation.snapshot.sha256 }, brief: 'Review the exact Figma alternatives.',
    gaps: ['This fingerprint covers the pinned query and authorized nodes. Prototype execution is outside this static comparison.'],
    authoring: 'read_only', methods: [] },
  };
}

export function figmaAcceptance(policy, task, candidate, observation) {
  requireThat(observation?.task === task.id && observation.prepared === task.prepared
    && digest(policy.links) === digest(candidate.links), 'Read back the exact authorized Figma review');
  return {
    task: task.id, prepared: task.prepared, target: task.gate.target, source: 'authorized_capture',
    capturedAt: observation.capturedAt, links: policy.links,
    binding: { ...candidate.binding, type: 'scoped_fingerprint', revision: observation.snapshot.sha256,
      capture: `official-figma:${observation.call}` },
    snapshot: { sha256: observation.snapshot.sha256 },
  };
}
