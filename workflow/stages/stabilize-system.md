# Stabilize system

**ID** `stabilize-system` · **Owner** Design-system stabilization with the human and shared-library owner

Promote durable patterns after experience validation or make a scoped repair to an established system.

## Inputs

- **Required for initial greenfield stabilization** Approved `work-scope`, `approved-design` and `validation-record`, plus the affected ready `foundation-set` and `component-set` with any required prior decisions accepted.
- **Required for a later promotion** Approved `work-scope`, approved design or runtime reference showing use, relevant existing or provisional sets, and accepted `validation-record` when the scope calls for it.
- **Required for stable maintenance** Approved `work-scope`, the current stable assets, and a specific finding or approved change decision. A bounded, equivalent repair can use targeted checks as evidence.
- **Optional** Connected mappings, code consumers, audit evidence, and decisions about rollout or migration.

## Preconditions and policies

Identify publication and shared ownership. Use the project’s shared library tooling or the applicable [library integration](../integrations/figma.md#canvas-and-libraries) for technical changes. Apply [context and task briefs](../policies/context-and-task.md), [search and reuse](../policies/search-and-reuse.md), [artifact state](../policies/artifact-state.md), and [verification](../policies/verification.md#review-depth).

## Procedure

1. Review affected tokens, modes, styles, components, variants, and responsive conventions in real usage. Keep, simplify, merge, rename, generalize, retire, or leave provisional based on the evidence and consumers.
2. Check existing instances and planned code counterparts. Record compatibility, migration or deprecation needs, and any change to mappings. Keep one-off compositions local.
3. Check planned changes against the approved experience and available implementation references. If they change an evaluated visual or behavioral condition, prepare and validate the revised experience with provisional assets first.
4. Verify the smallest stable release against affected usages. Obtain applicable independent review and review the exact release with the human and library owner before publication. Publish approved changes only under publication authority through the library's normal process. Verify the published revisions, record compatibility and renew affected bindings or approvals, then record the stable coverage.

## Outputs

- `system-release` — Approved stable coverage, published revisions, and disposition of remaining provisional assets.
- `foundation-set` and `component-set` — Updated scoped references when affected, with stable coverage identified.

## Acceptance and approval

The human approves shared foundations and component changes. The publication owner confirms that the required assets are available and the experience or repair checks still hold.

## Stop and parallel work

Hold publication if the required evidence, independent review, or decision is missing. Pause affected uses if stabilization changes their design, interface, or behavior. Apply [parallel work](../policies/parallel-work.md) for independent asset audits or updates. Serialize shared conventions, approval, and publication.

## Routing

| Outcome | Destination |
| --- | --- |
| Stable coverage approved and production work remains | [Integrate experience](integrate-experience.md) when production inputs are ready |
| Repairs need design or code alignment | [Reconcile design and code](reconcile-design-code.md) when the resolution is unclear, [Prepare design](prepare-design.md) or [Integrate experience](integrate-experience.md) for an approved correction |
| Stable counterparts ready to map | [Connect components](connect-components.md) when targeted component checks are available |
| Provisional foundation or component model needs revision | [Foundations](foundations.md) or [Components](components.md), then reassess downstream approval |
| Established system repair needs a different shared design decision | [Stabilize system](stabilize-system.md) with revised scope, or [Visual direction](visual-direction.md) for a product-wide principle |
| Change invalidates the product or UX decision | [Product framing](product-framing.md) or [UX definition](ux-definition.md) |
| Proposed changes alter the visual conditions used for validation | [Foundations](foundations.md) or [Components](components.md) for affected provisional revisions, then rebuild, [Review experience](review-experience.md), and [Validate experience](validate-experience.md) before publishing |
| Scoped system-only work approved and checked | [Complete](../README.md#complete) |
| Required approval or publication access unavailable | [Blocked](../README.md#blocked) |
