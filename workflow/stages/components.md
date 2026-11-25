# Components

**ID** `components` · **Owner** Design-system construction with human review

Provide only the reusable components needed to assemble the selected experience.

## Inputs

- **Required** Approved `work-scope`, `selected-ux`, and `foundation-set` covering the proposed work. Runtime-first work also requires `runtime-approval` when component changes follow the prototype.
- **Optional** Existing library and connected mappings, a selected visual study, and previous review notes.

## Preconditions and policies

Know the states and visual responsibilities each component needs to cover. Apply [context and task briefs](../policies/context-and-task.md) and [search and reuse](../policies/search-and-reuse.md).

## Procedure

1. Use the project’s library tooling or the applicable [library integration](../integrations/figma.md#canvas-and-libraries) to find reusable instances, legitimate extensions and justified additions.
2. Build the required variants and interactive states using semantic variables, Auto Layout, meaningful names, and responsive behavior where needed.
3. Present exact components and representative usage to the human. Pause assembly pending review.
4. Review boundaries, duplicated patterns, states, scope of variants, visual hierarchy, and likely reuse. Classify remaining issues and record decisions.

## Outputs

- `component-set` — Exact component revisions and scope coverage, initially draft and approved on review.
- `visual-question` — Human-authorized open component question with evidence, fixed behavior, and evaluation criteria when warranted.

## Acceptance and approval

The human approves affected component choices, status, and sufficient state coverage. Review the fit of reused components for the first greenfield experience. Existing products can carry forward approval for the same use.

## Stop and parallel work

Stop before imposing a shared convention or proceeding into assembly with unapproved components. Disjoint components may be built under approved foundations and naming rules using [parallel work](../policies/parallel-work.md). A shared reviewer checks consistency.

## Routing

| Outcome | Destination |
| --- | --- |
| Required coverage approved | [Construct experience](construct-experience.md) for design assembly |
| Mechanical defects, broad variants, or duplicate patterns | [Components](components.md), narrow and repeat review |
| Open-ended treatment question | [Visual exploration](visual-exploration.md) for calibration |
| Foundations need revision | [Foundations](foundations.md) |
| Product or interaction requirement unresolved | [Product framing](product-framing.md) or [UX definition](ux-definition.md) |
| Required input, access, or approval unavailable | [Blocked](../README.md#blocked) |
