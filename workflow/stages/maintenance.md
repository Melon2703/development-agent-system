# Maintenance and evidence

**ID** `maintenance` · **Owner** Maintenance and evidence triage with the human decision owner

Triage new evidence, maintain consistency, and route the smallest necessary correction.

## Inputs

- **Required** Evidence, an observed problem, a scheduled audit, or a named maintenance request.
- **Optional** Existing work record, relevant product or UX decisions, exact design and code revisions, analytics, and mapping records.

## Preconditions and policies

Bound the audit or investigation. Apply [context and task briefs](../policies/context-and-task.md), [artifact state](../policies/artifact-state.md), and [search and reuse](../policies/search-and-reuse.md).

## Procedure

1. Identify diagnostic authority, scope and evidence. Read and execute [diagnosing-bugs](../../.agents/skills/diagnosing-bugs/SKILL.md) before probing a reported failure or performance regression with unresolved cause. When the symptom requires browser observations, read and apply [browser-testing-with-devtools](../../.agents/skills/browser-testing-with-devtools/SKILL.md) during diagnosis. [Record the cause and closeout disposition](../integrations/methods.md#implementation-and-debugging).
2. Check the affected area. In design assets, look for unused variables, detached instances, overrides, duplicates, obsolete components, and inconsistent naming. In code, look for duplicate primitives, arbitrary tokens, obsolete abstractions, and recurring patterns. Cross-check mappings, component APIs, tokens, and missing states. Find stale or duplicated documentation.
3. Classify findings as product, UX or business rule, visual direction, shared-system, code, mapping, documentation, or unclear drift. Carry the diagnostic feedback loop, cause and required fix checks into the repair. Document the evidence, impact and owner. Apply invalidation if the finding materially challenges an approved decision.
4. Resolve routine documentation fixes within assigned bounds. For other work, use or obtain the smallest approved scope. Use [scoped regression checks](../policies/context-and-task.md#durable-learning) for fixes that need them. Prefer repeatable deterministic checks for recurring audits.

## Outputs

- `maintenance-report` — Evidence and exact affected references, classifications, invalidations, owner, and next action or follow-up.

## Acceptance and approval

The human confirms material conclusions or priorities. The maintenance owner verifies bounded fixes and records the evidence used to close the assignment.

## Stop and parallel work

Do not modify shared sources while the correct intent is in dispute. Design, code, and documentation audits can run independently with pinned references. Coordinate source changes through the responsible owners.

## Routing

| Outcome | Destination |
| --- | --- |
| No material issue, or bounded documentation fixes verified | [Complete](../README.md#complete) |
| Assigned diagnosis or evidence is complete and repair is outside scope | [Complete](../README.md#complete) record the proposed repair |
| Evidence challenges product problem or value | [Product framing](product-framing.md) |
| Evidence challenges UX or an approved business rule | [UX definition](ux-definition.md) |
| Evidence challenges a visual principle | [Visual direction](visual-direction.md) |
| Scoped finding identifies a stable system defect | [Stabilize system](stabilize-system.md) |
| Scoped code defect or refactor belongs to a ready contract-bound unit | [Implement behavior](implement-behavior.md) |
| Scoped local or joined candidate needs a known code correction | [Integrate experience](integrate-experience.md) |
| Mapping stale or missing for eligible stable counterparts | [Connect components](connect-components.md) |
| Design and runtime differ and intent or correction is unclear | [Reconcile design and code](reconcile-design-code.md) |
| Bounded technical finding needs repair scope | [Work scope](work-scope.md) |
| User-facing repair still needs triage or intent | [Feature intake](feature-intake.md) |
| Required evidence, owner or access unavailable | [Blocked](../README.md#blocked) |
