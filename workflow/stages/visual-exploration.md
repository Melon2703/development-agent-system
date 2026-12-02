# Visual exploration

**ID** `visual-exploration` · **Owner** Open-ended visual exploration with the human decision owner

Resolve a genuinely open visual question through a bounded exploration.

## Inputs

- **Required** Approved `visual-question` with originating gate, fixed product or UX constraints, comparison criteria and medium.
- **Early direction** A representative surface or reference brief from [Visual direction](visual-direction.md). Existing frames, foundations and components are optional.
- **Later calibration or experience** Exact frames or calibration surfaces from Foundations, Components, or Experience review.
- **Optional** Relevant component library, approved visual principles, and comparable examples.

## Preconditions and policies

The originating human gate confirms that the question is visual, open-ended, and valuable enough to explore. Apply [context and task briefs](../policies/context-and-task.md).

## Procedure

1. Use the least expensive adequate medium in the approved brief. For early direction, use references, static studies or an executable comparison when needed. If authoring in Figma, invoke `figma-use` and, for visible changes, `figma-generate-design` under the [Figma operation rules](../integrations/methods.md#figma-methods).
2. Produce a small set of distinct directions within the fixed constraints. Compare representative surfaces with the owner while feedback can still affect the direction. Later calibration remains scoped to the relevant foundation, component or composition.
3. Recommend a direction and record the owner’s choice, retention or inconclusive disposition. Keep the study exploratory. In early direction mode, return it to Visual direction as evidence for its approval gate.

## Outputs

- `visual-study` — Exact alternatives, owner disposition and evidence for the originating decision gate.
- `design-selection` — For experience exploration only, the human-approved direction and exact reference to normalize.

## Acceptance and approval

Obtain the owner's selection, decision to retain, or confirmation that the study is inconclusive. Check that approved behavior still holds.

## Stop and parallel work

End exploration once the decision can be made or the question proves unproductive. Independent directions can use separate areas and a shared brief under [parallel work](../policies/parallel-work.md).

## Routing

| Outcome | Destination |
| --- | --- |
| Early direction study ready or inconclusive, with owner disposition | [Visual direction](visual-direction.md) use the exact study to settle or reframe the question |
| Calibration shows foundation changes are required | [Foundations](foundations.md) |
| Calibration supports component treatment and current foundations cover it | [Components](components.md) |
| Foundation-origin calibration leaves current basis in place or yields no useful option | [Foundations](foundations.md) |
| Component-origin calibration yields no useful option or retains current treatment with foundation coverage intact | [Components](components.md) |
| Experience option selected or current design retained with exact approved selection | [Prepare design](prepare-design.md) |
| Experience exploration inconclusive and a current candidate remains | [Review experience](review-experience.md) |
| Evidence challenges a visual principle | [Visual direction](visual-direction.md) |
| Evidence challenges behavior | [UX definition](ux-definition.md) |
| Evidence challenges product assumptions | [Product framing](product-framing.md) |
| Approved exploration requires unavailable access, capability or evidence | [Blocked](../README.md#blocked) record the originating gate for any revised brief |
