# Product framing

**ID** `product-framing` · **Owner** Product reasoning with the human decision owner

Define the user problem, value, and evidence before designing the solution.

## Inputs

- **Required** A product idea, requested change, or evidence challenging an existing decision.
- **Optional** Results of user research, analytics, support feedback, business constraints, and technical constraints that bound the problem.

## Preconditions and policies

Identify the human decision owner and the affected user or product area. Apply [context and task briefs](../policies/context-and-task.md).

## Procedure

1. Read available evidence. For consequential open questions, use [product decision methods](../integrations/methods.md#product-decisions). Identify the user segment, problem and circumstances, desired user outcome, business objective, and known constraints.
2. Separate observations from assumptions. Identify the assumptions most likely to reverse the decision and what would count as success or disconfirming evidence. Run a small authorized discovery experiment here when it can resolve the uncertainty. Carry any experiment that needs a later scope or approval forward as an explicit question.
3. Propose a direction with its trade-offs. Draft the compact product brief in the canonical docs and record approval after the human decides.

## Outputs

- `product-brief` — A scoped problem, outcomes, constraints, evidence, assumptions, and unresolved risks.

## Acceptance and approval

The human confirms that the problem is worth pursuing, the desired outcome is testable, and the description leaves room to evaluate solutions.

## Stop and parallel work

Stop before UX construction until the problem is approved. Evidence collection can be split by source. The human decides from the combined evidence.

## Routing

| Outcome | Destination |
| --- | --- |
| Problem approved for UX work | [UX definition](ux-definition.md) |
| Existing product and a bounded, already understood change | [Feature intake](feature-intake.md) with the approved brief |
| Critical evidence unavailable | [Blocked](../README.md#blocked) on evidence, then [Product framing](product-framing.md) |
| Scope or value needs rethinking | [Product framing](product-framing.md) for revision, or [Complete](../README.md#complete) if the human declines the work |
