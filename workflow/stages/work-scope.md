# Work scope

**ID** `work-scope` · **Owner** Scope coordination with the human decision owner for conceptual scope, or bounded routine authority

Approve the smallest meaningful change and the evidence needed to proceed.

## Inputs

- **Required for routine work** Bounded approved intent or verified standing delegation, the relevant existing behavior or design references, and enough context to identify risk and affected checks.
- **Required for greenfield** Approved `product-brief`, `ux-spec`, and `visual-brief`, plus a ready initial `engineering-plan` with any required technical decisions accepted.
- **Required for greenfield draft scope in an ordered review** Approved `product-brief` and `ux-spec`, exact visual-direction and initial technical proposals, and current evidence for the pending choices. Draft the scope against explicit assumptions. Apply the greenfield requirements above before accepting it.
- **Required for an existing UI change** Approved applicable `product-brief`, `ux-spec`, and `visual-brief`. Approved visual conventions can supply the brief.
- **Required for code-only or maintenance** Approved intent for the bounded change, such as an accepted finding or requested repair, with applicable behavior decisions.
- **Optional** `selected-ux`, `runtime-approval`, `engineering-contract` revisions, existing system coverage, `intake-note`, or `maintenance-report`.

## Preconditions and policies

Identify the affected product surface or technical boundary. Apply [context and task briefs](../policies/context-and-task.md) and [artifact state](../policies/artifact-state.md). For existing scopes, interpret [earlier route labels](../setup/product.md#existing-work-records) before following their routes.

## Procedure

For routine mode, record the boundary, exact references, authority, risk and checks inline as the approved scope and follow the routine route. Use the steps below for other modes.

1. For greenfield, choose one meaningful end-to-end journey that exposes the core action, business behavior, important visuals, responsive behavior, and success and failure. Bound its screens, states, out-of-scope work, temporary simplifications, and acceptance criteria. For existing work, use the smallest scope that exposes the relevant risk.
2. Choose `design-first` for visual hierarchy, content, and conventional interaction, `runtime-first` for interaction that needs execution, `code-only` for production changes that leave the user-facing surface unchanged, or `maintenance-only` for mapping, audit, drift investigation, and targeted shared-system upkeep.
3. If UX hypotheses remain, define comparison criteria, invariants, and the cheapest faithful medium. Specify the experience deliverables and any shared-system release required by the scope. For runtime-first work, including greenfield, the human may choose a runtime-only reference when no separate design deliverable, independent design handoff, or shared-system consumer is required and the runtime can represent the required journeys, visual and interaction states, and responsive behavior. For existing products, confirm that approved patterns cover the scope and no durable design update is needed. Record what will make the exact runtime revision durable and reproducible. Where a design deliverable or shared system is required, keep its approved design and applicable system reviews.
4. Record covered and missing system assets, ownership, required contracts and production dependencies, and fixtures permitted during integration. Decide what product evidence is needed and when, which checks are required for delivery, and whether mappings or system changes are in scope. Identify the join for separate assignments. Give independent lanes their own scoped bindings when only part of the scope applies. The engineering owner may use the [engineering task graph method](../integrations/methods.md#engineering-task-graph) after required decisions are approved.
5. Apply the scope gate below. Where the evidence is ready, present technical trade-offs and draft scope in the same [ordered decision brief](../policies/artifact-state.md#decision-authority). Apply the inputs above in order. If a planning decision changes feasibility, cost, or evidence needs, revise the draft scope before requesting its acceptance.

## Outputs

- `work-scope` — Approved change boundary, evaluation route, comparison and visual deliverables as applicable, lane and dependency requirements, evidence expectations, and release criteria.

## Acceptance and approval

The human accepts consequential scope, evidence needs, and trade-offs. An applicable approval or standing delegation can cover routine scope. Greenfield scope is small enough to finish and substantial enough to expose product and system risks. The scope can be approved with explicitly deferred UX choices and contracts. Dependent construction waits for those selections or ready contracts and their applicable decisions.

## Stop and parallel work

Scope and acceptance are decided once. Pause changes that cross the approved boundary. After approval, apply [parallel work](../policies/parallel-work.md) to independently ready lanes.

## Routing

| Outcome | Destination |
| --- | --- |
| Routine change fits established intent and scope and its required decisions are settled | [Integrate experience](integrate-experience.md) for bounded execution and applicable checks |
| Serious UX hypotheses remain without a current approved selection and comparison evidence is missing or stale | [Compare UX](compare-ux.md) |
| Serious UX hypotheses remain without a current approved selection and a current comparison is ready | [Select UX](select-ux.md) |
| UX selected, runtime-first, needs runtime approval | [Construct experience](construct-experience.md) for the functional prototype |
| Runtime-first with reusable runtime approval | [Review experience](review-experience.md) to apply the approved disposition to the current deliverable, reassessing only changed acceptance criteria |
| UX selected, design-first, planned foundation use needs an initial check or coverage | [Foundations](foundations.md) |
| UX selected, design-first, foundations cover scope and planned component use needs an initial check or coverage | [Components](components.md) |
| UX selected, design-first, required local or shared coverage ready and applicable decisions accepted | [Construct experience](construct-experience.md) for assembly, or [Integrate experience](integrate-experience.md) when the exact approved design can be reused and production inputs are ready |
| Independent work with a ready contract and its required decisions accepted | [Implement behavior](implement-behavior.md) alongside ready design or runtime work |
| Needed contract or consequential technical decision still missing | [Engineering contracts](engineering-contracts.md) for that boundary |
| Code-only production change with required contract decisions settled and no separate behavior build | [Integrate experience](integrate-experience.md) |
| Scope is too broad or too slight | [Work scope](work-scope.md) |
| Scope exposes a deeper decision | [Product framing](product-framing.md), [UX definition](ux-definition.md), [Visual direction](visual-direction.md), or [Engineering contracts](engineering-contracts.md), according to the decision |
| Mapping-only, drift reconciliation, or shared-system maintenance | [Connect components](connect-components.md), [Reconcile design and code](reconcile-design-code.md), or [Stabilize system](stabilize-system.md), according to scope |
| Required approval or input unavailable | [Blocked](../README.md#blocked) |
