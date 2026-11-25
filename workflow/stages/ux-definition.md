# UX definition

**ID** `ux-definition` · **Owner** UX reasoning with the human decision owner

Specify intended product behavior and resolve UX uncertainty through reasoning wherever possible.

## Inputs

- **Required** Approved `product-brief` covering the change.
- **Optional** Existing flows, user evidence, business rules, accessibility requirements, and constraints identified by engineering or runtime.

## Preconditions and policies

Load the relevant flows and constraints. Apply [context and task briefs](../policies/context-and-task.md).

## Procedure

1. Read the existing flow and evidence. Use [product decision methods](../integrations/methods.md#product-decisions) when unresolved decisions or domain language warrant it. Define entry and exit conditions, primary and alternate paths, information and actions at each step, navigation, state transitions, validation, and permissions.
2. Specify relevant loading, empty, disabled, error, cancellation, recovery and success states. Record responsive, keyboard, and accessibility requirements.
3. Evaluate serious competing behaviors in text until a low-cost experiment would yield better evidence. Capture the trade-offs and the comparison or prototype needed in scope.
4. Select a clear winner with the human. If needed, carry forward only the strongest hypotheses and isolate the invariant behavior.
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
| Greenfield UX basis approved, with or without hypotheses | [Visual direction](visual-direction.md) and [Engineering contracts](engineering-contracts.md) for their ready portions |
| Existing-product UX basis approved | [Feature intake](feature-intake.md) to use the revised behavior |
| Product problem or value changed | [Product framing](product-framing.md) |
| Feasibility needs a bounded investigation | [Engineering contracts](engineering-contracts.md) for an assessment of the constraint, then [UX definition](ux-definition.md) |
| No acceptable direction or required decision unavailable | [Blocked](../README.md#blocked), or [Complete](../README.md#complete) if declined |
