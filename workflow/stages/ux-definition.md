# UX definition

**ID** `ux-definition` · **Owner** UX reasoning with the human decision owner

Specify intended product behavior and resolve UX uncertainty through reasoning wherever possible.

## Inputs

- **Required** Approved `product-brief` covering the change.
- **Optional** Existing flows, user evidence, business rules, accessibility requirements, and constraints identified by engineering or runtime.

## Preconditions and policies

Load the relevant flows and constraints. Apply [context and task briefs](../policies/context-and-task.md).

## Procedure

1. Before resolving or reopening material behavior choices, read and execute [grilling](../../.agents/skills/grilling/SKILL.md) under the [shared decision triggers](../integrations/methods.md#product-decisions). During decision work, read and apply [domain-modeling](../../.agents/skills/domain-modeling/SKILL.md) for [material changes to the domain model](../integrations/methods.md#product-decisions). Use current flows and evidence to specify entry, exit, paths, actions, state transitions, validation and permissions.
2. Specify relevant loading, empty, disabled, error, cancellation, recovery and success states. Record responsive, keyboard, and accessibility requirements.
3. Reason through materially different journeys with the owner and recommend a direction within the required interview when it applies. Carry the strongest hypotheses and agreed criteria into scope when selection needs observable layout or interaction evidence.
4. Record the owner’s decision on settled behavior. Keep any unresolved comparison separate from the invariant behavior that dependent work can use.
5. Maintain the canonical flow as decisions are accepted. When revising a decision, record the affected facets and preserve earlier evidence.

## Outputs

- `ux-spec` — Approved invariant behavior and either a resolved UX or a bounded set of unresolved hypotheses.
- `selected-ux` — The approved behavior and rationale when reasoning resolves the question, with an exact reference to the applicable `ux-spec`.

## Acceptance and approval

The human approves the behavior that is settled, the acceptance states, and the explicit boundaries of unresolved behavior. A hypothesis is not approved as selected UX until the human chooses it.

## Stop and parallel work

Pause construction when a missing decision affects the assigned work. Unrelated flow analysis may run independently. A shared behavior decision is made once.

## Routing

| Outcome | Destination |
| --- | --- |
| Greenfield UX basis approved and visual principles needed | [Visual direction](visual-direction.md) |
| Greenfield UX basis approved and initial technical plan needed | [Engineering contracts](engineering-contracts.md) hold contracts tied to unselected hypotheses |
| Existing-product UX basis approved | [Feature intake](feature-intake.md) |
| Evidence challenges product value or target | [Product framing](product-framing.md) |
| Specific feasibility question prevents a UX choice | [Engineering contracts](engineering-contracts.md) assessment mode with the relevant draft or hypothesis |
| No acceptable direction or required decision unavailable | [Blocked](../README.md#blocked) |
| Owner declines further work | [Complete](../README.md#complete) declined |
