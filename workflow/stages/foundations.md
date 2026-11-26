# Foundations

**ID** `foundations` · **Owner** Visual foundations construction

Establish the smallest set of visual primitives the selected experience needs.

## Inputs

- **Required** Approved `work-scope`, `selected-ux`, and `visual-brief`. Runtime-first work also requires `runtime-approval` when new visual foundations are needed.
- **Optional** Existing library coverage, visual studies, and exact notes from previous review or maintenance.

## Preconditions and policies

Identify the design file or shared library and who owns its changes. Apply [context and task briefs](../policies/context-and-task.md) and [search and reuse](../policies/search-and-reuse.md).

## Procedure

1. Reuse suitable foundations and draft only missing primitives. Use the project’s library tooling or the applicable [library integration](../integrations/figma.md#canvas-and-libraries).
2. Use semantic color roles and variables, essential typography, spacing, radii, elevation, grids, and responsive modes as needed. Leave unused token families, modes, and variants out.
3. Check a small representative surface and the relevant variables and styles. Keep the specimen as evidence for experience review or any separate decision required here.
4. Review hierarchy, density, contrast, naming, consistency, library conflicts, and missing or gratuitous primitives. Classify remaining issues as mechanical, open visual, or fundamental.

## Outputs

- `foundation-set` — Exact foundation revisions and coverage. Record checked coverage as ready, including the scope of any provisional use and any required approval.
- `visual-question` — Human-authorized open question with candidate references, fixed decisions, and evaluation criteria when exploration is warranted.

## Acceptance and approval

The foundations owner checks fit to the approved visual brief and scope, including the first use of reused assets. Within those bounds the owner can mark reversible, local foundations ready for provisional use and bring their effect to the composed experience review. Refer material changes to visual intent or a shared consumer's existing commitments to the applicable [decision owner](../policies/artifact-state.md#decision-authority). Stable shared coverage requires [Stabilize system](stabilize-system.md).

## Stop and parallel work

Pause dependent component work for missing coverage or an unresolved decision it consumes. Keep one writer for shared token definitions. Separate visual samples may be built with approved assumptions and reviewed together.

## Routing

| Outcome | Destination |
| --- | --- |
| Required foundation coverage ready for this use with applicable decisions settled | [Components](components.md) for initial component coverage or gaps, otherwise [Construct experience](construct-experience.md) for design assembly |
| Mechanical corrections or a resolvable library conflict | [Foundations](foundations.md), edit and repeat review |
| Genuinely open visual question | [Visual exploration](visual-exploration.md) for calibration |
| Visual brief, UX, or product intent fails | [Visual direction](visual-direction.md), [UX definition](ux-definition.md), or [Product framing](product-framing.md), according to the decision |
| Shared conflict, access, or approval unavailable | [Blocked](../README.md#blocked) |
