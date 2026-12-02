# Implement behavior

**ID** `implement-behavior` · **Owner** Software implementation

Deliver UI-independent domain logic, persistence, services, or API behavior within an approved boundary.

## Inputs

- **Required** Approved `work-scope` including the unit, ready `engineering-contract` for the unit and any touched interfaces, with its required decisions accepted, and its applicable approved product behavior.
- **Optional** Existing implementation, fixtures, feasibility notes, and repository engineering conventions.

## Preconditions and policies

The lane's behavior and write targets are independent of any unresolved visual or UX decision. Apply [context and task briefs](../policies/context-and-task.md), [search and reuse](../policies/search-and-reuse.md), [verification](../policies/verification.md), and [parallel work](../policies/parallel-work.md).

## Procedure

1. For a reported failure with unresolved cause, read and execute [diagnosing-bugs](../../.agents/skills/diagnosing-bugs/SKILL.md) before probing or fixing it. If the symptom needs browser observations, read and apply [browser-testing-with-devtools](../../.agents/skills/browser-testing-with-devtools/SKILL.md) during diagnosis.
2. Before non-trivial production behavior or a reproducible regression fix, read and execute [tdd](../../.agents/skills/tdd/SKILL.md). Use its required Skill mechanism for [codebase-design](../../.agents/skills/codebase-design/SKILL.md) when the interface is open. Record [required method evidence](../integrations/methods.md#implementation-and-debugging). Preserve existing callers’ behavior.
3. Deliver the approved behavior through its public interface. Include relevant errors, compatibility, permissions, concurrency, partial failure and retry semantics.
4. Run relevant automated tests and contract checks. Exercise integration points or note where fixtures substitute for real dependencies. If this is the first runnable increment, run and document the applicable [product harness](../policies/verification.md#product-harness).
5. Record the revision, access or rollout requirements, evidence and unresolved checks. Hand off the contract version, runnable service or code reference, and the integration point.

## Outputs

- `behavior-build` — Ready code or service for the assigned unit, contract revision, relevant verification, and remaining integration work.

## Acceptance and approval

The implementation meets the unit's contract and incremental checks. Routine in-contract code follows repo review rules. Route material changes to approved rules or a shared boundary through [Engineering contracts](engineering-contracts.md) before changing the implementation.

## Stop and parallel work

Stop on a material rule or boundary change and surface the exact impact. Use the [parallel work policy](../policies/parallel-work.md) before launching any independently owned unit alongside design or another unit.

## Routing

| Outcome | Destination |
| --- | --- |
| Ready unit must join UI or a multi-unit candidate | [Integrate experience](integrate-experience.md) |
| Standalone code-only build ready for pending required product evidence | [Validate experience](validate-experience.md) |
| Standalone code-only build ready and no product evidence must precede verification | [Verify release](verify-release.md) |
| Local implementation or test defect within contract | [Implement behavior](implement-behavior.md) |
| Contract, architecture or public seam needs a design decision | [Engineering contracts](engineering-contracts.md) |
| Business rule or interaction needs a decision within accepted product intent | [UX definition](ux-definition.md) |
| Unit evidence challenges product value or target | [Product framing](product-framing.md) |
| Required dependency, access or owner decision unavailable | [Blocked](../README.md#blocked) |
