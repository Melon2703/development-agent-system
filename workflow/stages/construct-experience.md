# Construct experience

**ID** `construct-experience` · **Owner** Functional prototyping or design assembly

Build either the functional experience needed to judge behavior or the assembled design needed to judge the intended experience.

## Inputs

- **Required for both modes** Approved `work-scope` and `selected-ux`.
- **Required for functional prototype** Runtime-first route and any real or simulated interface boundary essential to the test. A fixture is sufficient if it preserves the behavior under evaluation.
- **Required for design assembly** Approved `visual-brief`, ready `foundation-set` and `component-set` covering the surface with any required decisions accepted, and approved `runtime-approval` when runtime-first. Checked provisional assets may be used locally. Reuse approved library coverage where available.
- **Optional** Relevant design nodes or references, applicable contract details with required decisions accepted, comparison prototypes, review feedback, and implementation constraints.

## Preconditions and policies

Select one mode for the current task. In runtime-first mode, verify that any essential real or simulated boundary reflects its approved semantics and permitted fixture scope. For design assembly, record the checked coverage and exact revisions consumed. Apply [context and task briefs](../policies/context-and-task.md), [search and reuse](../policies/search-and-reuse.md), and [verification](../policies/verification.md) for executable work.

## Procedure

1. **Functional prototype** Build the smallest executable path that demonstrates the approved interaction and material states. Use existing comparison code if it still answers the question. Exercise the interaction in the browser or target runtime. Record fixtures, simplifications, and what the prototype establishes. When runtime is the sole experience deliverable, make the required visual and interaction states reviewable and provide a reproducible runtime revision, data or fixture requirements, and launch and review steps. Otherwise add visual detail only where it affects the question.
2. **Design assembly** Assemble the required states in the project’s design source with reusable system assets. For Figma authorship and any applicable runtime-to-design capture, invoke the client-managed `figma-use` and, for visible changes, `figma-generate-design` under the [Figma operation rules](../integrations/methods.md#figma-methods). Use runtime evidence for states and behavior that need it. Capture or reconstruct relevant approved runtime surfaces in the design source when useful, and normalize enough for coherent review.
3. Record missing coverage and discrepancies. Provide exact references and a short review path showing key states, responsive implications, and open issues.

## Outputs

- `runtime-evidence` — Runnable prototype, exercised interaction, observations, and relevant limitations.
- `experience-candidate` — Reviewable assembled design with required states, corresponding runtime evidence where relevant, and system gaps.

## Acceptance and approval

The result demonstrates the approved behavior in the chosen medium and can be reviewed against scope. Record it as ready for the human decision in experience review.

## Stop and parallel work

Stop if construction requires a product, interaction, or shared-system decision. Build independent surfaces only with a shared approved UX and separate write targets. Integrate them before the experience review under [parallel work](../policies/parallel-work.md).

## Routing

| Outcome | Destination |
| --- | --- |
| Exact prototype or assembled design ready for review | [Review experience](review-experience.md) |
| Prototype defect or incomplete assembly stays within accepted intent | [Construct experience](construct-experience.md) |
| Runtime evidence challenges interaction assumptions | [UX definition](ux-definition.md) |
| Runtime evidence challenges the product problem or value | [Product framing](product-framing.md) |
| Foundation coverage fails during assembly | [Foundations](foundations.md) |
| Component coverage fails while foundations still fit | [Components](components.md) |
| Essential fixture or contract needs a boundary decision | [Engineering contracts](engineering-contracts.md) |
| Required access, supported tool or evidence unavailable | [Blocked](../README.md#blocked) |
