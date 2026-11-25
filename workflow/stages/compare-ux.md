# Compare UX

**ID** `compare-ux` · **Owner** UX comparison through visual or functional prototyping

Make a small set of already-defined UX alternatives comparable before building around one.

## Inputs

- **Required** Approved `ux-spec` with unresolved hypotheses and approved `work-scope` with comparison criteria and medium.
- **Optional** Relevant `visual-brief` excerpts, fixture data, existing patterns, and feasibility notes.

## Preconditions and policies

Hypotheses differ on a decision that could change the product experience. Apply [context and task briefs](../policies/context-and-task.md) and, if splitting alternatives, [parallel work](../policies/parallel-work.md).

## Procedure

1. Identify the variable under test and the expected interaction difference.
2. Create comparable design views with the project’s tools or the applicable [canvas integration](../integrations/figma.md#canvas-and-libraries) for structure, density, hierarchy, or conventional navigation. Use functional prototypes for gestures, filters, keyboard flow, scrolling, motion, live feedback, or other behavior that needs execution.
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
| Comparable artifacts ready, with any residual style question recorded | [Select UX](select-ux.md) |
| Reasoning resolves the decision before artifacts are needed, or hypotheses are underspecified | [UX definition](ux-definition.md) to approve the decision or refine hypotheses |
| Comparison exposes a deeper problem | [Product framing](product-framing.md) for value, [UX definition](ux-definition.md) for interaction |
| Required evidence or tool unavailable | [Blocked](../README.md#blocked) |
