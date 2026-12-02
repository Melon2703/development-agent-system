# Components

**ID** `components` · **Owner** Component construction

Provide only the reusable components needed to assemble the selected experience.

## Inputs

- **Required** Approved `work-scope` and `selected-ux`, and a ready `foundation-set` covering the proposed use with any required decisions accepted. Runtime-first work also requires `runtime-approval` when component changes follow the prototype.
- **Optional** Existing library and connected mappings, a selected visual study, and previous review notes.

## Preconditions and policies

Know the states and visual responsibilities each component needs to cover. Apply [context and task briefs](../policies/context-and-task.md) and [search and reuse](../policies/search-and-reuse.md).

## Procedure

1. Find reusable instances, legitimate extensions and justified additions. For Figma authoring, use `figma-use`, `figma-generate-design` for visible changes, and `figma-generate-library` for standalone components or library work under the [Figma operation rules](../integrations/methods.md#figma-methods).
2. Build the required variants and interactive states using semantic variables, Auto Layout, meaningful names, and responsive behavior where needed.
3. Capture exact components and representative usage for experience review or any separate decision required here.
4. Review boundaries, duplicated patterns, states, scope of variants, visual hierarchy, and likely reuse. Classify remaining issues and record decisions.

## Outputs

- `component-set` — Exact component revisions and scope coverage, ready when checked, with the scope of provisional use and any required approval.
- `visual-question` — Human-authorized open component question with evidence, fixed behavior, and evaluation criteria when warranted.

## Acceptance and approval

The component owner checks reusable coverage and required states, including the first use of reused assets. Reversible local details within approved UX, visual direction, and foundation coverage can be ready for provisional assembly. Review the result in the composed experience. Refer material deviations and changes to existing shared commitments to the applicable [decision owner](../policies/artifact-state.md#decision-authority). Use [Stabilize system](stabilize-system.md) for stable shared coverage.

## Stop and parallel work

Pause dependent assembly for incomplete coverage or an unresolved decision it consumes. Keep provisional work isolated from shared consumers. Disjoint components may be built under ready foundation coverage with applicable decisions and naming rules settled using [parallel work](../policies/parallel-work.md). A shared reviewer checks consistency.

## Routing

| Outcome | Destination |
| --- | --- |
| Required component coverage checked with applicable decisions accepted | [Construct experience](construct-experience.md) |
| Mechanical defects or excess variants within accepted semantics | [Components](components.md) |
| Owner approves an open component treatment question requiring comparison | [Visual exploration](visual-exploration.md) |
| Foundation coverage fails for the accepted use | [Foundations](foundations.md) |
| Evidence challenges product value or target | [Product framing](product-framing.md) |
| Evidence challenges interaction or behavior | [UX definition](ux-definition.md) |
| Required input, access or approval unavailable | [Blocked](../README.md#blocked) |
