# Integrate experience

**ID** `integrate-experience` · **Owner** Implementation and integration

Implement the approved production experience or assemble changed code and its dependencies at the real integration boundary.

## Inputs

- **Required for all work** Approved `work-scope` and any ready `engineering-contract` touched or consumed by this integration, with its required decisions accepted.
- **Required for routine work** The inline approved scope or delegation and relevant intent references. Escalate material changes to the appropriate decision stage.
- **Required for other user-facing changes** Approved `selected-ux` and either `approved-design` or a `runtime-approval` explicitly accepted as the production visual and behavioral reference.
- **Required to start a unit** Applicable production components or authority to build them in this unit, approved usage constraints, and any validation explicitly required before that work. Where a unit consumes new shared assets, it needs their approved production coverage.
- **Required to close integration** Ready `behavior-build` for assigned separate behavior lanes and available real dependencies at the candidate revision. Require an approved `system-release` for initial shared-system coverage or new or changed shared assets the scope requires in production. An unblocked unit can start earlier against ready contracts with required decisions accepted and permitted fixtures.
- **Provisional validation only** When validation requires a joined runtime before shared-system coverage can be approved, the human and shared-library owner may authorize an isolated integration of exact provisional asset revisions under the approved scope. Record the question, approved inputs, dependency revisions, allowed consumers and environment. This authorization permits only the evidence-producing unit to start before the validation it enables and before stable asset coverage. Keep all other prerequisites, decisions and access in force.
- **Optional** Exact design references and component mappings, implementation constraints, and prototype code suitable for production reuse.

## Preconditions and policies

Identify each real or fixture dependency and the owner of the final join. Apply [context and task briefs](../policies/context-and-task.md), [search and reuse](../policies/search-and-reuse.md), [parallel work](../policies/parallel-work.md), and [verification](../policies/verification.md).

## Procedure

1. Inspect exact UX, design, code and contract references for the assigned scope. Use the project’s design-to-code tooling or the applicable [design implementation integration](../integrations/figma.md#design-to-code) and follow the relevant [engineering method](../integrations/methods.md#implementation-and-debugging).
2. Implement incrementally in production architecture, including agreed state transitions, responsive behavior, accessibility, and failure and recovery paths. Document any temporary fixtures and exercise the affected states.
3. Join actual dependencies as their outputs become ready. Check compatible inputs, contract versions, agreed production behavior, and smoke tests on the joined candidate.
4. With the first runnable increment, run and document the applicable [product harness](../policies/verification.md#product-harness). Record exact candidate and dependency revisions, incremental evidence, remaining release checks, and design drift observations.

## Outputs

- `production-build` — Ready joined change, runnable where applicable with exact design and contract references, incremental checks, and release verification inputs.
- `runtime-evidence` — For the authorized provisional path, provide the exact runnable revision, asset and dependency bindings, checks, observations and limitations for the scoped validation question. Production integration stays open until required stable coverage is approved and joined. Provisional use gives no release or publication authority.
- In-progress fixture work may be handed off as a draft with named missing dependencies.

## Acceptance and approval

The candidate implements the approved intent and runs with its intended dependencies where applicable. The owner confirms incremental checks and accurate dependency references. Delivery still requires release verification.

## Stop and parallel work

Finish in-contract fixture work when useful. Pause final integration if real dependencies, approved decisions, or required production system coverage are missing. Split independent units by write target and assign one integration owner.

## Routing

| Outcome | Destination |
| --- | --- |
| Routine change ready with scoped checks | [Verify release](verify-release.md) using the applicable risk and authority |
| Routine work reveals a consequential change or lacks prior authorization | [Feature intake](feature-intake.md) to revise scope and route the decision, or [Blocked](../README.md#blocked) while authorization is unavailable |
| Joined provisional runtime available under the validation-only authorization | [Validate experience](validate-experience.md) for the scoped question |
| Real candidate assembled | [Verify release](verify-release.md), or [Validate experience](validate-experience.md) first when product evidence depends on the candidate |
| Fixture-backed implementation ready but real behavior lane pending | [Implement behavior](implement-behavior.md) for the affected lane, then [Integrate experience](integrate-experience.md) to join it |
| Local code or integration defect | [Integrate experience](integrate-experience.md), or [Implement behavior](implement-behavior.md) if confined to that lane |
| Required interface, architecture, or UX no longer holds | [Engineering contracts](engineering-contracts.md) or [UX definition](ux-definition.md), according to the affected decision |
| Missing reusable system coverage | [Components](components.md) for provisional coverage, [Stabilize system](stabilize-system.md) when its inputs are ready, or [Work scope](work-scope.md) if the shared change requires scope approval |
| Runtime and approved design differ and the correct intent is unclear | [Reconcile design and code](reconcile-design-code.md) |
| Unavailable dependency, approval, or runtime | [Blocked](../README.md#blocked) |
