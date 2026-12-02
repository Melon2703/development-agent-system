import { figmaReview, sameReview } from './figma-review.mjs';
import { digest, id, note, requireThat, sha, shape } from './validation.mjs';

export function designInput(task, kind, readiness) {
  const candidates = task.prerequisites.filter(item => item.artifact.kind === kind
    && (!readiness || item.readiness === readiness));
  requireThat(candidates.length === 1, `Bind one exact ${kind}${readiness ? ` (${readiness})` : ''}`);
  return candidates[0];
}

export function comparisonScope(task, readText) {
  const basis = designInput(task, 'ux-spec', 'approved').artifact;
  const scope = designInput(task, 'work-scope', 'approved').artifact;
  const data = JSON.parse(readText(scope.path)).comparison;
  shape(data, ['hypotheses', 'criteria', 'medium', 'delivery', 'requiresExecution']);
  requireThat(['static', 'functional', 'figma_static', 'figma_functional'].includes(data.medium)
    && ['design_first', 'runtime_first'].includes(data.delivery)
    && typeof data.requiresExecution === 'boolean' && data.requiresExecution === data.medium.endsWith('functional'), 'Set the comparison medium and delivery order in approved scope');
  requireThat(Array.isArray(data.hypotheses) && data.hypotheses.length >= 2 && data.hypotheses.length <= 6
    && new Set(data.hypotheses).size === data.hypotheses.length, 'Comparison requires distinct unresolved hypotheses');
  requireThat(Array.isArray(data.criteria) && data.criteria.length && data.criteria.length <= 8, 'Comparison requires evaluation criteria');
  const spec = readText(basis.path);
  const open = spec.split(/^## Unresolved hypotheses\s*$/m)[1]?.split(/^## /m)[0] ?? '';
  for (const hypothesis of data.hypotheses) {
    note(hypothesis, 'comparison hypothesis');
    requireThat(open.split(/\r?\n/).includes(`- ${hypothesis}`), 'The approved UX basis must record each hypothesis as unresolved');
  }
  for (const criterion of data.criteria) note(criterion, 'evaluation criterion');
  return { ...data, basis, scope };
}

export function snapshotRef(snapshot, retain, readBlob) {
  if (typeof snapshot === 'string') {
    note(snapshot, 'inline scoped snapshot');
    return retain(snapshot, 'evidence');
  }
  shape(snapshot, ['sha256']);
  sha(snapshot.sha256);
  return retain(readBlob(snapshot.sha256), 'evidence');
}

// The hook obtains this envelope exclusively from the owner-controlled private runtime.
// Tool arguments and product files cannot supply or override it.
export function comparisonCapture({ capture, task, binding, scope, controls, retain, readBlob, now = new Date() }) {
  shape(capture, ['task', 'prepared', 'thread', 'turn', 'scope', 'source', 'capturedAt', 'alternatives'],
    ['figma']);
  requireThat(capture.task === task.id && capture.prepared === task.prepared && capture.thread === binding.thread
    && capture.turn === binding.turn && capture.scope === digest(scope)
    && ['synthetic', 'authorized_capture'].includes(capture.source), 'Evidence belongs to a different assignment, turn or comparison');
  const time = Date.parse(capture.capturedAt);
  requireThat(Number.isFinite(time) && new Date(time).toISOString() === capture.capturedAt
    && time <= now.getTime() && now.getTime() - time < 15 * 60 * 1000, 'Current scoped evidence is required');
  const functional = scope.medium.endsWith('functional');
  const figma = scope.medium.startsWith('figma_');
  requireThat(Boolean(capture.figma) === figma, 'Evidence must match the approved comparison medium');
  requireThat(Array.isArray(capture.alternatives) && capture.alternatives.length >= 2 && capture.alternatives.length <= 6,
    'Capture each alternative at the intended fidelity');
  const alternatives = capture.alternatives.map(item => {
    shape(item, ['label', 'hypothesis', 'reference', 'snapshot', 'controls'], ['execution']);
    requireThat(scope.hypotheses.includes(item.hypothesis) && digest(item.controls) === digest(controls),
      'Observed alternatives must bind the scoped hypotheses and matched controls');
    id(item.label, 'alternative');
    note(item.reference, 'prototype reference');
    requireThat(Boolean(item.execution) === functional, 'Functional evidence requires an observed executable check for each alternative');
    if (item.execution) {
      shape(item.execution, ['environment', 'steps', 'observed']);
      for (const field of Object.values(item.execution)) note(field, 'executable comparison evidence');
    }
    const { snapshot, ...observed } = item;
    return { ...observed, snapshot: snapshotRef(snapshot, retain, readBlob) };
  });
  requireThat(new Set(alternatives.map(item => item.label)).size === alternatives.length
    && new Set(alternatives.map(item => item.reference)).size === alternatives.length
    && new Set(alternatives.map(item => item.hypothesis)).size === scope.hypotheses.length
    && alternatives.length === scope.hypotheses.length, 'Capture distinct alternatives covering the exact scoped hypotheses');
  const envelope = retain(JSON.stringify({ ...capture, alternatives }), 'evidence');
  if (!figma) return { alternatives, envelope };
  const { binding: revision, snapshot: raw, links, gaps, brief, authoring, methods } = capture.figma;
  shape(capture.figma, ['binding', 'snapshot', 'links', 'gaps', 'brief', 'authoring', 'methods']);
  requireThat(['read_only', 'canvas', 'visible'].includes(authoring)
    && Array.isArray(methods) && (authoring === 'read_only' || methods.includes('figma-use'))
    && (authoring !== 'visible' || methods.includes('figma-generate-design')), 'Required Figma authoring methods must be observed');
  requireThat(links.length === alternatives.length && alternatives.every(item => links.includes(item.reference)),
    'Figma review must link each exact compared node');
  const review = figmaReview({ links, gaps, brief, binding: revision, capturedAt: capture.capturedAt,
    snapshot: snapshotRef(raw, retain, readBlob) });
  requireThat(review.binding.scope === digest(scope), 'Figma revision must be scoped to the exact comparison');
  return { alternatives, envelope, review };
}

// A capture taken for a displayed acceptance target is independently read at the owner gate.
export function currentFigmaReadback({ capture, task, target, candidate, retain, readBlob, now = new Date(), expectedSource }) {
  shape(capture, ['task', 'prepared', 'target', 'source', 'capturedAt', 'links', 'binding', 'snapshot']);
  requireThat(capture.task === task.id && capture.prepared === task.prepared && capture.target === target
    && ['synthetic', 'authorized_capture'].includes(capture.source)
    && (!expectedSource || capture.source === expectedSource), 'Current Figma readback must bind this exact pending owner decision');
  const { capturedAt, binding, links, snapshot } = capture;
  const time = Date.parse(capturedAt);
  requireThat(capturedAt > candidate.capturedAt && time <= now.getTime() && now.getTime() - time < 15 * 60 * 1000,
    'Fresh Figma readback is required for this owner decision');
  const current = figmaReview({ ...candidate, binding, links, capturedAt, snapshot: snapshotRef(snapshot, retain, readBlob) });
  requireThat(sameReview(candidate, current), 'The Figma candidate changed. Review and bind the revised candidate first.');
  return retain(JSON.stringify({ task: task.id, prepared: task.prepared, target, source: capture.source, current }), 'evidence');
}
