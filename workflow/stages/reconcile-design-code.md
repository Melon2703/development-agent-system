# Reconcile design and code

**ID** `reconcile-design-code` · **Owner** Design and code reconciliation with the affected owners and the human

Resolve differences between intended behavior, approved design, running code, and component mappings.

## Inputs

- **Required** Approved `work-scope` covering the discrepancy and evidence locating it.
- **Optional** Exact design nodes, runtime captures, product and engineering decisions, `mapping-record`, `maintenance-report`, and `release-evidence`.

## Preconditions and policies

Identify both revisions and the owners who can decide which changes to retain. Apply [context and task briefs](../policies/context-and-task.md) and [artifact state](../policies/artifact-state.md).

## Procedure

1. Compare written intent, exact design references, and the running implementation. Identify missing states, token or component differences, and mapping drift. Separate an implementation defect from evidence that the intended behavior or design needs revision.
2. If design guides the correction, hand off approved nodes, states, and connected components to the code owner. If runtime informs design, capture or recreate the relevant state as evidence. Normalize durable results through the design owner in the project’s canonical design source using its tools or the applicable [canvas integration](../integrations/figma.md#canvas-and-libraries).
3. Update current canonical intent after approval. Record source updates, affected revisions, and which downstream checks and mappings to repeat. If the change exceeds approved scope, record the proposed direction and route it for approval.
4. After corrections, confirm agreement at the affected revisions or hand off the exact remaining discrepancy to its owner.

## Outputs

- `drift-decision` — The agreed or pending disposition, affected sources, owners, rechecks, and remaining follow-ups.

## Acceptance and approval

The human approves a material change of intent. Mechanical fixes may follow the existing approval. Only canonical owners approve changes to their sources. Captures remain evidence until reviewed and normalized.

## Stop and parallel work

Pause affected changes when evidence supports materially different outcomes. Design and code comparisons may run independently against pinned references. The owners agree on the resolution before updating shared artifacts.

## Routing

| Outcome | Destination |
| --- | --- |
| Product value, UX, or visual direction needs reconsideration | [Product framing](product-framing.md), [UX definition](ux-definition.md), or [Visual direction](visual-direction.md) |
| Runtime points to a new visual treatment or missing design candidate | [Review experience](review-experience.md) with the candidate, or [Construct experience](construct-experience.md) when one must first be assembled |
| Existing visual decision needs a mechanical design correction | [Prepare design](prepare-design.md) with the approved selection. Reuse an exact approved design as the selection basis when it covers the correction, or use [Review experience](review-experience.md) for a new material decision |
| Known shared asset or implementation defect | [Stabilize system](stabilize-system.md) for established system assets, [Foundations](foundations.md) or [Components](components.md) while provisional, [Implement behavior](implement-behavior.md) for its unit, or [Integrate experience](integrate-experience.md) for production UI |
| Mapping metadata needs correction | [Connect components](connect-components.md) after the pair is verified |
| Aligned and a release gate is pending | [Verify release](verify-release.md) at the affected revision |
| Aligned and scoped maintenance is finished | [Complete](../README.md#complete) |
| Decision, evidence, or source access unavailable | [Blocked](../README.md#blocked) |
