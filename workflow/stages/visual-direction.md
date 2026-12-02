# Visual direction

**ID** `visual-direction` · **Owner** Visual direction with the human decision owner

Define visual principles that guide design decisions and leave room for the first experience to test them.

## Inputs

- **Required** Approved `product-brief` and `ux-spec` relevant to visual direction.
- **Optional** `selected-ux`, `visual-study`, brand and accessibility constraints, visual references, existing foundations, and evidence from design or runtime review.

## Preconditions and policies

Identify the intended character and affected surfaces. Apply [context and task briefs](../policies/context-and-task.md).

## Procedure

1. Review approved product and UX intent, existing visual references and constraints. When a consequential decision is reopened, read and execute [grilling](../../.agents/skills/grilling/SKILL.md) under the [shared decision triggers](../integrations/methods.md#product-decisions).
2. Discuss distinct directions, references, trade-offs and your recommendation with the owner when visual identity or a material principle is open. Use the required interview when it applies. If discussion and references cannot resolve the choice, obtain approval of a `visual-question` with fixed constraints, surface, medium and criteria.
3. Use any returned study as evidence for the owner’s direction decision. Record the decision and translate it into actionable principles for hierarchy, typography, contrast, density, imagery, motion and responsive behavior as applicable. Keep detailed tokens provisional until needed.

## Outputs

- `visual-brief` — Approved visual principles, constraints, and any remaining questions outside the approved decision.
- `visual-question` — Owner-approved open creative question and evidence brief when early exploration is needed.

## Acceptance and approval

The human approves a direction specific enough to guide execution. Record open visual questions and what is fixed while exploring them.

## Stop and parallel work

Pause work affected by unsettled visual principles. Engineering can proceed against approved inputs that are independent of those principles.

## Routing

| Outcome | Destination |
| --- | --- |
| Greenfield visual brief approved and initial engineering plan ready with required decisions accepted | [Work scope](work-scope.md) |
| Greenfield visual brief approved and initial plan needs producing or revision | [Engineering contracts](engineering-contracts.md) |
| Current visual and initial technical proposals ready for one ordered review, and a required decision is open | [Work scope](work-scope.md) draft review mode |
| Existing-product visual brief approved | [Feature intake](feature-intake.md) |
| Owner approves an open visual question whose resolution needs comparison | [Visual exploration](visual-exploration.md) early direction mode |
| Owner requests refinement with available evidence | [Visual direction](visual-direction.md) |
| Evidence challenges positioning or value | [Product framing](product-framing.md) |
| Evidence challenges approved behavior | [UX definition](ux-definition.md) |
| Required approval or evidence unavailable | [Blocked](../README.md#blocked) |
