# Visual exploration

**ID** `visual-exploration` · **Owner** Open-ended visual exploration with the human decision owner

Resolve a genuinely open visual question through a bounded exploration.

## Inputs

- **Required** Approved `visual-question` from foundations, components, or experience review, with exact frames or calibration surfaces, originating gate, fixed UX or behavior, and decision criteria.
- **Optional** Relevant component library, approved visual principles, and comparable examples.

## Preconditions and policies

The originating human gate confirms that the question is visual, open-ended, and valuable enough to explore. Apply [context and task briefs](../policies/context-and-task.md).

## Procedure

1. Use an available visual exploration capability, such as the applicable [specialist integration](../integrations/figma.md#visual-exploration), only when it adds value. Scope the brief to the selected surfaces, fixed behavior and component semantics, editable visual details, and the comparison criteria. Use a separate context only if earlier exploration would bias the result.
2. Produce a small set of distinct directions. For calibration, constrain work to the relevant type, density, hierarchy, imagery relationship, or component treatment. For an experience, explore the approved composition while preserving the UX.
3. Compare options and let the human select a treatment, retain the existing design, or reconsider the question. Record the selected direction and rationale. Keep raw output exploratory.

## Outputs

- `visual-study` — Alternatives, selection or disposition, and rationale for normalization at the originating system gate or experience stage.
- `design-selection` — For experience exploration only, the human-approved direction and exact reference to normalize.

## Acceptance and approval

The human approves the selected treatment or explicitly retains the existing one. Check that the approved product behavior still holds and record any issues that require a separate decision.

## Stop and parallel work

End exploration once the decision can be made or the question proves unproductive. Independent directions can use separate areas and a shared brief under [parallel work](../policies/parallel-work.md).

## Routing

| Outcome | Destination |
| --- | --- |
| Calibration requires foundation changes | [Foundations](foundations.md) for normalization and review |
| Calibration supports a component treatment with current foundations | [Components](components.md) when its inputs are approved, otherwise [Foundations](foundations.md) to establish foundation coverage first |
| Calibration confirms current basis or yields no useful option | Return with the evidence to the originating [Foundations](foundations.md) or [Components](components.md) gate |
| Experience direction selected or existing design retained | [Prepare design](prepare-design.md) |
| Experience exploration inconclusive | [Review experience](review-experience.md) to reassess the brief or proceed with an acceptable existing candidate |
| Evidence changes a visual principle, UX decision, or product assumption | [Visual direction](visual-direction.md), [UX definition](ux-definition.md), or [Product framing](product-framing.md), according to scope |
| Required exploration capability unavailable or equivalent evidence insufficient | Return to the originating [Foundations](foundations.md), [Components](components.md), or [Review experience](review-experience.md) gate to decide whether a bounded alternative is credible, or [Blocked](../README.md#blocked) |
