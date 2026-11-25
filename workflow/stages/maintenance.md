# Maintenance and evidence

**ID** `maintenance` · **Owner** Maintenance and evidence triage with the human decision owner

Triage new evidence, maintain consistency, and route the smallest necessary correction.

## Inputs

- **Required** Evidence, an observed problem, a scheduled audit, or a named maintenance request.
- **Optional** Existing work record, relevant product or UX decisions, exact design and code revisions, analytics, and mapping records.

## Preconditions and policies

Bound the audit or investigation. Apply [context and task briefs](../policies/context-and-task.md), [artifact state](../policies/artifact-state.md), and [search and reuse](../policies/search-and-reuse.md).

## Procedure

1. Gather relevant user evidence such as interviews, usability observations, analytics, support feedback, recordings, or repeated failures. Keep evidence sources identifiable.
2. Check the affected area. In design assets, look for unused variables, detached instances, overrides, duplicates, obsolete components, and inconsistent naming. In code, look for duplicate primitives, arbitrary tokens, obsolete abstractions, and recurring patterns. Cross-check mappings, component APIs, tokens, and missing states. Find stale or duplicated documentation.
3. Use [targeted debugging](../integrations/methods.md#implementation-and-debugging) for actual execution defects. Classify findings as product, UX or business rule, visual direction, shared-system, code, mapping, documentation, or unclear drift. Document the evidence, impact and owner. Apply invalidation if the finding materially challenges an approved decision.
4. Resolve routine documentation fixes within assigned bounds. For other work, use or obtain the smallest approved scope. Prefer repeatable deterministic checks for recurring audits.

## Outputs

- `maintenance-report` — Evidence and exact affected references, classifications, invalidations, owner, and next action or follow-up.

## Acceptance and approval

The human confirms material conclusions or priorities. The maintenance owner verifies bounded fixes and records the evidence used to close the assignment.

## Stop and parallel work

Do not modify shared sources while the correct intent is in dispute. Design, code, and documentation audits can run independently with pinned references. Coordinate source changes through the responsible owners.

## Routing

| Outcome | Destination |
| --- | --- |
| No material issue, or bounded documentation fixes checked | [Complete](../README.md#complete) for this assignment |
| Product problem, UX or business rule, or visual principle challenged | [Product framing](product-framing.md), [UX definition](ux-definition.md), or [Visual direction](visual-direction.md), with evidence |
| Stable system defect | [Stabilize system](stabilize-system.md) |
| Known code defect or technical debt | [Implement behavior](implement-behavior.md) for a contract-bound unit, or [Integrate experience](integrate-experience.md) for a local or joined candidate, then verify |
| Stale or missing mappings for stable counterparts | [Connect components](connect-components.md) |
| Design and runtime disagree about intended behavior or visual result | [Reconcile design and code](reconcile-design-code.md) |
| Repair or investigation lacks approved scope | [Work scope](work-scope.md) for a bounded task, or [Feature intake](feature-intake.md) for a user-facing change |
| Required evidence, owner, or access unavailable | [Blocked](../README.md#blocked) |
