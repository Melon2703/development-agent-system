# Stabilize system

**ID** `stabilize-system` · **Owner** Design-system stabilization with the human and shared-library owner

Promote durable patterns after experience validation or make a scoped repair to an established system.

## Inputs

- **Required for initial greenfield stabilization** Approved `work-scope`, `approved-design` and `validation-record`, plus the affected ready `foundation-set` and `component-set` with any required prior decisions accepted.
- **Required for a later promotion** Approved `work-scope`, approved design or runtime reference showing use, relevant existing or provisional sets, and accepted `validation-record` when the scope calls for it.
- **Required for stable maintenance** Approved `work-scope`, the current stable assets, and a specific finding or approved change decision. A bounded, equivalent repair can use targeted checks as evidence.
- **Optional** Connected mappings, code consumers, audit evidence, and decisions about rollout or migration.

## Preconditions and policies

Identify publication and shared ownership. For Figma library changes, use `figma-use` and `figma-generate-library`, plus `figma-generate-design` for visible changes under the [Figma operation rules](../integrations/methods.md#figma-methods). Apply [context and task briefs](../policies/context-and-task.md), [search and reuse](../policies/search-and-reuse.md), [artifact state](../policies/artifact-state.md), and [verification](../policies/verification.md#review-depth).

## Procedure

1. Review affected tokens, modes, styles, components, variants, and responsive conventions in real usage. Keep, simplify, merge, rename, generalize, retire, or leave provisional based on the evidence and consumers.
2. Check existing instances and planned code counterparts. Record compatibility, migration or deprecation needs, and any change to mappings. Keep one-off compositions local.
3. Check planned changes against the approved experience and implementation references. If they change a tested condition, revise the provisional assets and take the revised experience through [review](review-experience.md) and [validation](validate-experience.md) before publishing.
4. Verify the smallest stable release against affected usages. Apply [review depth](../policies/verification.md#review-depth). If the original two-axis method is explicitly required here, read and execute [code-review](../../.agents/skills/code-review/SKILL.md) and satisfy its committed-candidate and reviewer gates. Review the exact release with the human and library owner before authorized publication. Verify published revisions, record compatibility and renew affected bindings or approvals, then record the stable coverage.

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
| Stable coverage approved and production unit inputs ready | [Integrate experience](integrate-experience.md) |
| Authoritative design or runtime intent unclear | [Reconcile design and code](reconcile-design-code.md) |
| Intent settled and exact selection or approved design covers a mechanical correction | [Prepare design](prepare-design.md) |
| Intent settled and approved production inputs cover a runtime correction | [Integrate experience](integrate-experience.md) |
| Mapping in scope with verified stable published design and real code pair | [Connect components](connect-components.md) |
| Provisional foundation model needs revision, including changes to tested conditions | [Foundations](foundations.md) |
| Provisional component model needs revision and foundations still fit | [Components](components.md) |
| Stable repair needs an owner decision within revised repair scope | [Stabilize system](stabilize-system.md) |
| Product-wide visual principle needs revision | [Visual direction](visual-direction.md) |
| Changes challenge product problem or value | [Product framing](product-framing.md) |
| Changes challenge approved UX | [UX definition](ux-definition.md) |
| Scoped system-only work approved and checked | [Complete](../README.md#complete) |
| Required approval, evidence or publication access unavailable | [Blocked](../README.md#blocked) |
