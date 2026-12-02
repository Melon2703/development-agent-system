# Prepare design

**ID** `prepare-design` · **Owner** Design normalization

Make the selected design systematic and ready to use for validation and production.

## Inputs

- **Required** Approved `design-selection` (or exact `approved-design` covering a mechanical correction), `work-scope` and `selected-ux`, plus applicable ready `foundation-set` and `component-set` with their required decisions accepted.
- **Optional** Exact runtime references, defect evidence, and annotations for behavior that requires clarification.

## Preconditions and policies

Scope work to normalizing the selected direction. Apply [context and task briefs](../policies/context-and-task.md) and [search and reuse](../policies/search-and-reuse.md).

## Procedure

1. Normalize exploratory structures in the project’s design source. For Figma edits, use `figma-use` and `figma-generate-design` for visible changes. Follow the [Figma operation rules](../integrations/methods.md#figma-methods) for exact-node evidence and authoring. Keep intentional visual differentiation, editable layout and coherent system usage.
2. Check component reuse, semantic design tokens, editable responsive layout, useful names, and required states against the approved scope. Apply the [tool-specific acceptance criteria](../integrations/figma.md#canvas-and-libraries) when using that integration. Annotate behavior only where the references leave it unclear.
3. Compare with the selected direction. Record gaps and [bind the exact reviewed design](../policies/artifact-state.md#revision-binding) for downstream work. Keep new shared patterns provisional and bring material differences to the human.

## Outputs

- `approved-design` — Exact normalized design nodes and states, with linked runtime reference where needed and approval for the specified use.

## Acceptance and approval

For mechanical normalization within the accepted use, the design owner can carry forward authority from the selection or exact approved design once checks show unchanged visual and UX semantics, required states, and interface behavior. Record the source decision and revision, the exact normalized revision and equivalence evidence in the existing work record. Use inherited authority for `approved-design`. If equivalence is uncertain or the proposed use or experience materially changes, hold downstream use pending the appropriate decision.

## Stop and parallel work

Pause if normalization changes the approved design intent or requires an unapproved shared abstraction. Normalize separate surfaces under shared conventions and review joined states before recording the final revision.

## Routing

| Outcome | Destination |
| --- | --- |
| Approved design and pending required validation has ready inputs | [Validate experience](validate-experience.md) |
| Approved design and accepted required evidence support pending shared-system work | [Stabilize system](stabilize-system.md) |
| Approved design and all applicable start inputs for a production unit ready | [Integrate experience](integrate-experience.md) |
| Approved design fulfills the current design-only assignment | [Complete](../README.md#complete) record follow-up separately |
| Only mechanical normalization remains | [Prepare design](prepare-design.md) |
| Selected treatment needs provisional foundation coverage | [Foundations](foundations.md) |
| Selected treatment needs provisional component coverage and foundations fit | [Components](components.md) |
| Selected treatment needs an agreed stable-system repair | [Stabilize system](stabilize-system.md) |
| Current reviewable candidate needs a new visual treatment decision | [Review experience](review-experience.md) |
| Normalization exposes a needed behavior change | [UX definition](ux-definition.md) |
| Required input, access or design approval unavailable | [Blocked](../README.md#blocked) |
