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

1. Inspect exact UX, design, code and contract references. For approved Figma input, invoke the client-managed `figma-design-to-code` before `get_design_context` under the [Figma method binding](../integrations/methods.md#figma-methods). For runtime-only work, use its exact approved reference and applicable [browser checks](../integrations/methods.md#browser-testing).
2. Read and execute [diagnosing-bugs](../../.agents/skills/diagnosing-bugs/SKILL.md) before investigating a reported failure with unresolved cause. Read and apply [browser-testing-with-devtools](../../.agents/skills/browser-testing-with-devtools/SKILL.md) for applicable [browser diagnostics or runtime verification](../integrations/methods.md#browser-testing), including required pre-change observations.
3. Before non-trivial production behavior or a reproducible regression fix, including at the join, read and execute [tdd](../../.agents/skills/tdd/SKILL.md). Use its required Skill mechanism for [codebase-design](../../.agents/skills/codebase-design/SKILL.md) when the interface is open. Record [required method evidence](../integrations/methods.md#implementation-and-debugging).
4. Implement incrementally in production architecture, including agreed state transitions, responsive behavior, accessibility, and failure and recovery paths. Document any temporary fixtures and exercise the affected states.
5. Join actual dependencies and smoke-test their exact versions against the approved contracts. Run required browser verification under the bound method. On a provisional join, record evidence for its approved validation question. After stabilization, join the approved stable assets and repeat affected checks.
6. With the first runnable increment, run and document the applicable [product harness](../policies/verification.md#product-harness). Record exact candidate and dependency revisions, incremental evidence, remaining release checks, and design drift observations.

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
| Routine candidate ready with scoped checks and no earlier evidence dependency | [Verify release](verify-release.md) |
| Routine work exposes consequential change requiring revised intent or scope | [Feature intake](feature-intake.md) |
| Authorized provisional join produced the scoped runtime evidence | [Validate experience](validate-experience.md) |
| Ready real candidate is required for pending product evidence | [Validate experience](validate-experience.md) |
| Real candidate ready and no product evidence must precede verification | [Verify release](verify-release.md) |
| Fixture-backed unit awaits a separate contract-bound behavior build | [Implement behavior](implement-behavior.md) join when the real build is ready |
| Local assembly or production UI defect within approved intent | [Integrate experience](integrate-experience.md) |
| Defect confined to an independent behavior unit | [Implement behavior](implement-behavior.md) |
| Interface, architecture or test seam needs a decision | [Engineering contracts](engineering-contracts.md) |
| Evidence challenges approved behavior | [UX definition](ux-definition.md) |
| Provisional component coverage missing with foundations ready | [Components](components.md) |
| Required stable coverage missing with stabilization inputs ready | [Stabilize system](stabilize-system.md) |
| Shared-system change lacks approved scope | [Work scope](work-scope.md) |
| Design and runtime diverge and intent or correction is unclear | [Reconcile design and code](reconcile-design-code.md) |
| Required authorization, dependency, access or runtime unavailable | [Blocked](../README.md#blocked) |
