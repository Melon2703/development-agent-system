# Visual direction

**ID** `visual-direction` · **Owner** Visual direction with the human decision owner

Define visual principles that guide design decisions and leave room for the first experience to test them.

## Inputs

- **Required** Approved `product-brief` and `ux-spec` relevant to visual direction.
- **Optional** `selected-ux`, brand and accessibility constraints, visual references, existing foundations, and evidence from design or runtime review.

## Preconditions and policies

Identify the intended character and affected surfaces. Apply [context and task briefs](../policies/context-and-task.md).

## Procedure

1. Translate positioning into visual choices for hierarchy, typography, semantic color and contrast, density, spacing, radii, elevation, imagery, iconography, motion, and responsive behavior as applicable.
2. Include actionable constraints and visual anti-patterns. For instance, keep primary actions legible over image-heavy content.
3. Note questions that require concrete visual evidence. Leave detailed tokens provisional until needed by the experience.

## Outputs

- `visual-brief` — Approved visual principles, constraints, and open visual questions.

## Acceptance and approval

The human approves a direction specific enough to guide execution. Record open visual questions and what is fixed while exploring them.

## Stop and parallel work

Pause work affected by unsettled visual principles. Engineering can proceed against approved inputs that are independent of those principles.

## Routing

| Outcome | Destination |
| --- | --- |
| Greenfield visual brief approved, including any open questions | [Work scope](work-scope.md) once the initial technical plan is ready and its required decisions are accepted |
| Greenfield direction and initial technical proposals have current evidence for one ordered review | [Work scope](work-scope.md) in draft review mode |
| Existing-product visual brief approved | [Feature intake](feature-intake.md) to reassess scope and reuse |
| Principles need refinement | [Visual direction](visual-direction.md) |
| Positioning or UX changed | [Product framing](product-framing.md) for value or positioning, [UX definition](ux-definition.md) for behavior |
| Approval or evidence unavailable | [Blocked](../README.md#blocked) |
