# Select UX

**ID** `select-ux` · **Owner** Human

Choose the UX behavior before foundations and components constrain the exploration.

## Inputs

- **Required** Approved `ux-spec`, approved `work-scope` with evaluation criteria, and ready `ux-comparison`.
- **Optional** Targeted user observations and feasibility evidence.

## Preconditions and policies

The comparison matches the current decision and its conditions. Apply [context and task briefs](../policies/context-and-task.md) and [artifact state](../policies/artifact-state.md). Before resolving a material open choice, read and execute [grilling](../../.agents/skills/grilling/SKILL.md) under the [shared decision triggers](../integrations/methods.md#product-decisions).

## Procedure

1. Judge the intended difference using comprehension, efficiency, discoverability, accessibility, responsive behavior, product fit, and feasibility as applicable.
2. Use the comparison in the applicable owner decision procedure. Record the owner’s selection or deferral against that exact evidence. Keep rejected alternatives exploratory.
3. If selection changes the comparison's invariant rules, return to UX definition with the evidence. Otherwise update the canonical flow with the selected behavior.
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
| Selection approved, runtime-first, scope and principles still fit, and a runtime must be built | [Construct experience](construct-experience.md) |
| Selection approved, design-first, and scope and principles still fit | [Work scope](work-scope.md) |
| Selection approved, runtime-first, and existing runtime evidence or approval is reusable | [Work scope](work-scope.md) recheck its coverage |
| Selection changes consequential visual assumptions | [Visual direction](visual-direction.md) |
| Selection or additional comparison changes approved scope, criteria or medium | [Work scope](work-scope.md) |
| Selected behavior supplies a deferred contract's missing input | [Engineering contracts](engineering-contracts.md) |
| Comparison insufficient and current criteria and medium still fit | [Compare UX](compare-ux.md) |
| Hypotheses fail on product value or target | [Product framing](product-framing.md) |
| Hypotheses fail on behavior with product intent intact | [UX definition](ux-definition.md) |
| Owner selection changes the invariant behavior the comparison relied on | [UX definition](ux-definition.md) with the affected rules |
| Required selection unavailable | [Blocked](../README.md#blocked) |
| Owner declines further work | [Complete](../README.md#complete) declined |
