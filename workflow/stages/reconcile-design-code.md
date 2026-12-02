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
2. If design guides the correction, hand off approved nodes, states, and connected components to the code owner. If runtime informs design, capture or recreate the relevant state as evidence. Route durable corrections through the responsible producer. For scoped Figma capture or edits, use `figma-use` before any `use_figma` call and `figma-generate-design` for visible changes under the [Figma operation rules](../integrations/methods.md#figma-methods).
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
| Evidence challenges the product problem or value | [Product framing](product-framing.md) |
| Evidence challenges approved behavior | [UX definition](ux-definition.md) |
| Evidence challenges visual principles | [Visual direction](visual-direction.md) |
| Visual treatment needs a decision and a current candidate is ready | [Review experience](review-experience.md) |
| Visual treatment needs a candidate under approved UX and assembly scope | [Construct experience](construct-experience.md) |
| Exact selection or approved design covers a mechanical correction | [Prepare design](prepare-design.md) |
| Known defect in an established system asset | [Stabilize system](stabilize-system.md) |
| Known defect in provisional foundations | [Foundations](foundations.md) |
| Known defect in provisional components with current foundations | [Components](components.md) |
| Known implementation defect in a separate contract-bound unit | [Implement behavior](implement-behavior.md) |
| Known production UI or assembly defect in approved scope | [Integrate experience](integrate-experience.md) |
| Mapping alone needs correction and exact pair is verified | [Connect components](connect-components.md) |
| Aligned candidate ready and release gate pending | [Verify release](verify-release.md) |
| Aligned and scoped maintenance checks finished | [Complete](../README.md#complete) |
| Required decision, evidence or source access unavailable | [Blocked](../README.md#blocked) |
