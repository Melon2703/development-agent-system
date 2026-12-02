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

Before accepting a production scope, record the [code review route](../integrations/methods.md#code-review) and [browser testing route](../integrations/methods.md#browser-testing). Plan the required comparison, evidence, capabilities and separate authorities. For routine mode, record the boundary, exact references, authority, risk and checks inline and use the routine route. Use the steps below for other modes.

1. For greenfield, choose one meaningful end-to-end journey that exposes the core action, business behavior, important visuals, responsive behavior, and success and failure. Bound its screens, states, out-of-scope work, temporary simplifications, and acceptance criteria. For existing work, use the smallest scope that exposes the relevant risk.
2. Choose `code-only` for production changes with no user-facing experience decision or change, or `maintenance-only` for mapping, audit, drift investigation, and targeted shared upkeep. For experience work, choose `runtime-first` when the key approval question requires execution. Choose `design-first` when design can answer the key approval question and capture the required states. Bind settled UX as `selected-ux` from the exact existing approval when it covers this scope.
3. If serious UX hypotheses still need evidence after reasoning, specify their invariants and selection criteria. Use matched static alternatives for layout or visible structure and executable prototypes for differences that need interaction. Specify experience deliverables and shared-system coverage. The human may accept a runtime-only reference when it covers the required journeys, visual and interaction states, and responsive behavior and the scope has no separate design, handoff or shared-system consumer. For existing products, confirm approved pattern coverage and whether a durable design update is required. Specify how to reproduce the exact runtime. Keep required design and shared-system deliverables in scope even when runtime evidence comes first.
4. Record covered and missing system assets, ownership, required contracts and production dependencies, and permitted fixtures. State which product evidence gates a particular unit, stabilization or delivery, which checks are required, and whether mappings are release requirements. Identify the producer of each check. When evidence needs an executable unit, arrange a bounded prototype or authorized evidence-producing unit before the gate that consumes it. Use the provisional join in [Integrate experience](integrate-experience.md) when shared coverage itself depends on joined evidence. Apply the [engineering task graph binding](../integrations/methods.md#engineering-task-graph) for separately owned increments or work spanning assignments. Give independent lanes scoped inputs and name their join.
5. Before reopening a consequential scope decision, read and execute [grilling](../../.agents/skills/grilling/SKILL.md) under the [shared decision triggers](../integrations/methods.md#product-decisions). Apply the scope gate below. Where the evidence is ready, present technical trade-offs and draft scope in the same [ordered decision brief](../policies/artifact-state.md#decision-authority). Apply the inputs above in order. If a planning decision changes feasibility, cost, or evidence needs, revise the draft scope before requesting its acceptance.

## Outputs

- `work-scope` — Approved change boundary, evaluation route, comparison and visual deliverables as applicable, lane and dependency requirements, evidence expectations, and release criteria.

## Acceptance and approval

The human accepts consequential scope, evidence needs, and trade-offs. An applicable approval or standing delegation can cover routine scope. Greenfield scope is small enough to finish and substantial enough to expose product and system risks. The scope can be approved with explicitly deferred UX choices and contracts. Dependent construction waits for those selections or ready contracts and their applicable decisions.

## Stop and parallel work

Pause changes that cross the approved boundary. Evaluate decision and evidence blockers for each affected lane. An independent unit can use separately approved scope and contracts while experience decisions remain open. Apply [parallel work](../policies/parallel-work.md) before concurrent launch.

## Routing

| Outcome | Destination |
| --- | --- |
| Routine bounded scope approved with required decisions settled | [Integrate experience](integrate-experience.md) |
| New evidence reopens the behavior basis or hypotheses within an approved product brief | [UX definition](ux-definition.md) |
| Scoped UX hypotheses lack a selection and comparison is missing or stale | [Compare UX](compare-ux.md) |
| Scoped UX hypotheses lack a selection and current comparison is ready | [Select UX](select-ux.md) |
| Runtime-first UX selected and neither a reviewable runtime nor usable approval exists | [Construct experience](construct-experience.md) |
| Runtime-first candidate ready for an approval still needed | [Review experience](review-experience.md) |
| Reusable behavior approval needs reassessment for a changed deliverable | [Review experience](review-experience.md) |
| Design-first selection approved and assembly needs foundation coverage | [Foundations](foundations.md) |
| Design-first assembly has checked foundations and needs component coverage | [Components](components.md) |
| Design-first assembly needed and both coverage sets checked | [Construct experience](construct-experience.md) |
| Reused approved design or runtime and ready inputs for pending evidence | [Validate experience](validate-experience.md) |
| Reused reference and accepted evidence support a pending shared-system release | [Stabilize system](stabilize-system.md) |
| Reused reference and applicable validation, system and contract start inputs ready | [Integrate experience](integrate-experience.md) |
| Independent behavior unit has approved scope and ready contract with decisions accepted | [Implement behavior](implement-behavior.md) |
| Required technical boundary or contract decision missing | [Engineering contracts](engineering-contracts.md) |
| Code-only scope approved, required contract decisions settled and no separate build needed | [Integrate experience](integrate-experience.md) |
| Owner requests a scope revision | [Work scope](work-scope.md) |
| Scope challenges product value or target | [Product framing](product-framing.md) |
| Scope exposes a material behavior choice | [UX definition](ux-definition.md) |
| Scope exposes an open visual principle | [Visual direction](visual-direction.md) |
| Approved mapping-only scope and eligible stable pair | [Connect components](connect-components.md) |
| Approved reconciliation scope and unresolved design or runtime intent | [Reconcile design and code](reconcile-design-code.md) |
| Approved shared-system maintenance scope and ready system inputs | [Stabilize system](stabilize-system.md) |
| Required approval or input unavailable | [Blocked](../README.md#blocked) |
