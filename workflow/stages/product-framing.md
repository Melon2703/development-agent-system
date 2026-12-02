# Product framing

**ID** `product-framing` · **Owner** Product reasoning with the human decision owner

Define the user problem, value, and evidence before designing the solution.

## Inputs

- **Required** A product idea, requested change, or evidence challenging an existing decision.
- **Optional** Results of user research, analytics, support feedback, business constraints, and technical constraints that bound the problem.

## Preconditions and policies

Identify the human decision owner and the affected user or product area. Apply [context and task briefs](../policies/context-and-task.md).

## Procedure

1. For greenfield discovery, including a supplied brief, read and execute [grilling](../../.agents/skills/grilling/SKILL.md) with the actual owner. Apply it also under the [shared decision triggers](../integrations/methods.md#product-decisions).
2. Research the segment, problem, desired outcome, business objective and constraints. Separate findings from assumptions and identify success and disconfirming evidence. Use a small authorized experiment when it can resolve uncertainty. Carry experiments needing later scope or authority forward as questions.
3. During decision work, read and apply [domain-modeling](../../.agents/skills/domain-modeling/SKILL.md) for [material domain changes](../integrations/methods.md#product-decisions). Outside the interview route, use the [focused owner decision procedure](../policies/artifact-state.md#decision-authority) for unresolved choices. Record confirmed decisions and their rationale, then write the canonical brief for artifact acceptance.

## Outputs

- `product-brief` — A scoped problem, outcomes, constraints, evidence, assumptions, and unresolved risks.

## Acceptance and approval

The human confirms that the problem is worth pursuing, the desired outcome is testable, and the description leaves room to evaluate solutions.

## Stop and parallel work

Stop before UX construction until the problem is approved. Evidence collection can be split by source. The human decides from the combined evidence.

## Routing

| Outcome | Destination |
| --- | --- |
| Owner accepts the current product brief for UX work | [UX definition](ux-definition.md) with the approved brief |
| Owner accepts the brief for a bounded existing-product change | [Feature intake](feature-intake.md) |
| Critical evidence unavailable | [Blocked](../README.md#blocked) record the evidence needed |
| Previously missing evidence becomes available | [Product framing](product-framing.md) after rechecking task authority |
| Owner requests revision of scope or value | [Product framing](product-framing.md) |
| Owner declines further work | [Complete](../README.md#complete) declined |
