# Select UX

**ID** `select-ux` · **Owner** Human

Choose the UX behavior before foundations and components constrain the exploration.

## Inputs

- **Required** Approved `ux-spec`, approved `work-scope` with evaluation criteria, and ready `ux-comparison`.
- **Optional** Targeted user observations and feasibility evidence.

## Preconditions and policies

The comparison matches the current decision and its conditions. Apply [context and task briefs](../policies/context-and-task.md) and [artifact state](../policies/artifact-state.md).

## Procedure

1. Judge the intended difference using comprehension, efficiency, discoverability, accessibility, responsive behavior, product fit, and feasibility as applicable.
2. Select a hypothesis and record why. Cite the comparison and its conditions as historical evidence. Use the invariant behavior as the current binding input. Mark rejected alternatives exploratory.
3. Update the canonical flow with the selected behavior. If selection revises the invariant rules that the comparison relied on, return to UX definition with the evidence.
4. Check whether the choice changes visual assumptions, work scope, or pending contracts. Reassess affected artifacts.

## Outputs

- `selected-ux` — Approved chosen behavior and rationale, linked to its current `ux-spec` basis.
- A decision note on insufficient evidence or an invalid hypothesis when selection is deferred.

## Acceptance and approval

The human approves one direction against the agreed criteria, with accepted caveats and explicit uncertainties.

## Stop and parallel work

When evidence is insufficient, stop dependent work and request a better comparison or decision. Independent contract-bound work can continue. Selection has one decision owner.

## Routing

| Outcome | Destination |
| --- | --- |
| Approved, runtime-first, scope and visual principles still fit | [Construct experience](construct-experience.md) for runtime evidence |
| Approved, Design-first, first greenfield system review | [Foundations](foundations.md) to review the exact planned use |
| Approved, Design-first, foundation or component coverage is missing | [Foundations](foundations.md) for foundation gaps, [Components](components.md) if only components are missing |
| Approved, Design-first with approved coverage and any initial system reviews complete | [Construct experience](construct-experience.md) for assembly |
| Choice changes visual assumptions or in/out-of-scope work | [Visual direction](visual-direction.md) or [Work scope](work-scope.md), according to what changed |
| Selection unblocks a contract | [Engineering contracts](engineering-contracts.md) for that boundary |
| Better interaction evidence needed | [Compare UX](compare-ux.md), with revised criteria or medium approved through [Work scope](work-scope.md) if applicable |
| Hypotheses fail on product or UX grounds | [Product framing](product-framing.md) or [UX definition](ux-definition.md) |
| Approval unavailable or work declined | [Blocked](../README.md#blocked) or [Complete](../README.md#complete) |
