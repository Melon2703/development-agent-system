# Feature intake

**ID** `feature-intake` · **Owner** Codex for intake, ChatGPT Work for conceptual decisions, and the human for approval

Qualify a change in an existing product and reuse the artifacts that still apply.

## Inputs

- **Required** Requested change, accepted finding, or a revised upstream decision, plus enough product context to identify the area.
- **Optional** Existing `product-brief`, `ux-spec`, `selected-ux`, `visual-brief`, `approved-design` or `runtime-approval`, system coverage, `engineering-contract`, `work-scope`, code and evidence.

## Preconditions and policies

Identify the feature owner and likely user and technical boundaries. Apply [context and task briefs](../policies/context-and-task.md), [artifact state](../policies/artifact-state.md), and [search and reuse](../policies/search-and-reuse.md).

## Procedure

1. Classify [execution depth](../README.md#execution-depth) and assess [verification risk](../policies/verification.md#review-depth) separately. Check whether the user problem and outcome, required behavior, and visual principles are understood. Identify the lowest-cost way to resolve any uncertainty. Record whether known alternatives need static or runtime comparison.
2. Locate exact applicable decisions, approved designs or runtime references, Figma and code components, and contract versions. Bind existing product, UX, visual and system artifacts at their verified scope. Existing conventions may satisfy a visual brief when their applicability is confirmed.
3. For routine work, capture the bounded authorization, references and checks inline in the work record. This can serve as the intake note and scope. If existing evidence is inadequate, identify the first decision or producer that needs attention.
4. Hand off the intended change, gaps, candidate evaluation route, and evidence needed for scope approval. Reuse a current approved `work-scope` when its bounds and acceptance still match.

## Outputs

- `intake-note` — The intended change, reusable artifact bindings, open decisions and gaps, and suggested next stage.

## Acceptance and approval

The human confirms consequential changes to intent, or a standing delegation covers bounded routine classification. Inherited approvals must cover the actual change.

## Stop and parallel work

Pause construction when context, ownership, or prior approval is uncertain. Independent searches may run in parallel. Scope and readiness are decided from the combined result.

## Routing

| Outcome | Destination |
| --- | --- |
| Routine intent, boundaries and authorization verified | [Work scope](work-scope.md) using its routine mode and the separate verification risk assessment |
| Problem or outcome unclear | [Product framing](product-framing.md) |
| Behavior unclear or hypotheses need definition | [UX definition](ux-definition.md) |
| Product-wide visual principles need revision | [Visual direction](visual-direction.md) |
| Intent sufficiently understood, including any defined hypotheses | [Work scope](work-scope.md) for the smallest applicable loop and its ready lanes |
| Current approved work scope and decisions already fit | [Work scope](work-scope.md), apply its outcome table using the existing approval |
| Evidence, mapping, or drift investigation only | [Maintenance and evidence](maintenance.md) |
| Scope, required evidence, or owner unavailable | [Blocked](../README.md#blocked), or [Complete](../README.md#complete) if declined |
