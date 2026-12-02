# Compare UX

**ID** `compare-ux` · **Owner** UX comparison through visual or functional prototyping

Make a small set of already-defined UX alternatives comparable before building around one.

## Inputs

- **Required** Approved `ux-spec` with unresolved hypotheses and approved `work-scope` with comparison criteria and medium.
- **Optional** Relevant `visual-brief` excerpts, fixture data, existing patterns, and feasibility notes.

## Preconditions and policies

Hypotheses differ on a decision that could change the product experience. Apply [context and task briefs](../policies/context-and-task.md) and, if splitting alternatives, [parallel work](../policies/parallel-work.md).

## Procedure

1. Identify the variable under test and expected interaction difference. Pause before building if the hypotheses, criteria or medium need a new decision.
2. Create matched static views for visible structure, density, hierarchy or conventional navigation. Use functional prototypes when selection needs evidence of gestures, filters, keyboard flow, scrolling, motion, live feedback or other executable behavior. For Figma authoring, invoke the client-managed `figma-use` and, for visible changes, `figma-generate-design` under the [Figma operation rules](../integrations/methods.md#figma-methods).
3. Hold content, labels, viewport, rough style, and fidelity constant where they are outside the question. Test that each prototype demonstrates its intended behavior.
4. Record exact references, comparison conditions, caveats, and observed differences.

## Outputs

- `ux-comparison` — Ready alternatives and evidence tied to the hypotheses and evaluation criteria.

## Acceptance and approval

The alternatives are comparable at a fidelity sufficient to answer the question. Record the comparison evidence for human selection in the next stage.

## Stop and parallel work

Stop when sufficient evidence is ready or the experiment cannot distinguish the hypotheses. Alternatives can be built in separate spaces with matched inputs.

## Routing

| Outcome | Destination |
| --- | --- |
| Current matched comparison ready for owner selection | [Select UX](select-ux.md) |
| Reasoning resolves the question before artifacts are needed | [UX definition](ux-definition.md) for the owner’s decision |
| Hypotheses need revision before they can be compared | [UX definition](ux-definition.md) with the ambiguity |
| Evidence challenges the product problem or value | [Product framing](product-framing.md) |
| Evidence challenges the underlying behavior assumptions | [UX definition](ux-definition.md) |
| Approved criteria or medium no longer fit unchanged hypotheses | [Blocked](../README.md#blocked) pending a revised work scope |
| Required evidence or tool unavailable | [Blocked](../README.md#blocked) |
