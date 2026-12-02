# Feature intake

**ID** `feature-intake` · **Owner** Scope triage with product or technical reasoning and human approval as needed

Qualify a change in an existing product and reuse the artifacts that still apply.

## Inputs

- **Required** Requested change, accepted finding, or a revised upstream decision, plus enough product context to identify the area.
- **Optional** Existing `product-brief`, `ux-spec`, `selected-ux`, `visual-brief`, `approved-design` or `runtime-approval`, system coverage, `engineering-contract`, `work-scope`, code and evidence.

## Preconditions and policies

Identify the feature owner and likely user and technical boundaries. Apply [context and task briefs](../policies/context-and-task.md), [artifact state](../policies/artifact-state.md), and [search and reuse](../policies/search-and-reuse.md).

## Procedure

1. Classify [execution depth](../README.md#execution-depth) and assess [verification risk](../policies/verification.md#review-depth) separately. Check whether the user problem and outcome, required behavior, and visual principles are understood. Identify the lowest-cost way to resolve any uncertainty. Record whether known alternatives need static or runtime comparison.
2. Locate exact applicable decisions, approved designs or runtime references, design and code components, and contract versions. Bind existing product, UX, visual and system artifacts at their verified scope. Existing conventions may satisfy a visual brief when their applicability is confirmed.
3. Use routine scope when the bounded change fits approved behavior, visual intent and applicable contracts, and its required decisions and deliverables can be met using current references and inline checks. This includes a simple presentational adjustment, a mechanical refactor or restoration of known behavior when those conditions hold. Use the existing record for references, authority, checks and the covered task boundary.
4. For larger or unresolved work, record the intended change, gaps, evaluation route, and evidence needed for scope approval. Reuse a current approved `work-scope` when its bounds and acceptance still match.

## Outputs

- `intake-note` — The intended change, reusable artifact bindings, open decisions and gaps, and suggested next stage.

## Acceptance and approval

The human confirms consequential changes to intent, or a standing delegation covers bounded routine classification. Inherited approvals must cover the actual change.

## Stop and parallel work

Pause construction when context, ownership, or prior approval is uncertain. Combine independent search results before deciding scope. Apply [parallel work](../policies/parallel-work.md) if searches need separately launched assignments.

## Routing

| Outcome | Destination |
| --- | --- |
| Reported defect has unresolved cause | [Maintenance and evidence](maintenance.md) diagnosis before repair |
| Routine intent and bounds covered, any defect cause known | [Work scope](work-scope.md) routine mode |
| Product problem, outcome or required brief missing or challenged | [Product framing](product-framing.md) |
| Approved product brief and behavior undecided or challenged | [UX definition](ux-definition.md) |
| Approved product and UX basis with visual intent still open | [Visual direction](visual-direction.md) |
| All scope inputs current, including any bounded hypotheses | [Work scope](work-scope.md) reuse a fitting approval |
| Evidence, mapping, or drift investigation only | [Maintenance and evidence](maintenance.md) |
| Required scope input or decision owner unavailable | [Blocked](../README.md#blocked) |
| Owner declines further work | [Complete](../README.md#complete) declined |
