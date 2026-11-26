# Implement behavior

**ID** `implement-behavior` · **Owner** Software implementation

Deliver UI-independent domain logic, persistence, services, or API behavior within an approved boundary.

## Inputs

- **Required** Approved `work-scope` including the unit, ready `engineering-contract` for the unit and any touched interfaces, with its required decisions accepted, and its applicable approved product behavior.
- **Optional** Existing implementation, fixtures, feasibility notes, and repository engineering conventions.

## Preconditions and policies

The lane's behavior and write targets are independent of any unresolved visual or UX decision. Apply [context and task briefs](../policies/context-and-task.md), [search and reuse](../policies/search-and-reuse.md), [verification](../policies/verification.md), and [parallel work](../policies/parallel-work.md).

## Procedure

1. Follow the behavior-first test loop in [verification](../policies/verification.md) for non-trivial behavior and reproducible regressions. Use the applicable [implementation method](../integrations/methods.md#implementation-and-debugging). Confirm the permitted testing boundary before invoking a method that requires it. Preserve behavior relied on by existing callers.
2. Deliver the approved behavior through its public interface. Include relevant errors, compatibility, permissions, concurrency, partial failure and retry semantics.
3. Run relevant automated tests and contract checks. Exercise integration points or note where fixtures substitute for real dependencies. If this is the first runnable increment, run and document the applicable [product harness](../policies/verification.md#product-harness).
4. Record the revision, access or rollout requirements, evidence and unresolved checks. Hand off the contract version, runnable service or code reference, and the integration point.

## Outputs

- `behavior-build` — Ready code or service for the assigned unit, contract revision, relevant verification, and remaining integration work.

## Acceptance and approval

The implementation meets the unit's contract and incremental checks. Routine in-contract code follows repo review rules. Route material changes to approved rules or a shared boundary through [Engineering contracts](engineering-contracts.md) before changing the implementation.

## Stop and parallel work

Stop on a material rule or boundary change and surface the exact impact. Run independent units alongside design or one another with pinned contracts and separate write targets.

## Routing

| Outcome | Destination |
| --- | --- |
| Unit ready to join UI or a multi-unit release candidate | [Integrate experience](integrate-experience.md) |
| Standalone code-only candidate ready and no separate assembly needed | [Verify release](verify-release.md), or [Validate experience](validate-experience.md) first if specified product evidence is still required |
| Local implementation or test defect | [Implement behavior](implement-behavior.md) |
| Contract or architecture needs revision | [Engineering contracts](engineering-contracts.md) |
| Business or interaction rule needs a decision | [UX definition](ux-definition.md), or [Product framing](product-framing.md) if value or target changed |
| Dependency, required access, or decision unavailable | [Blocked](../README.md#blocked) |
