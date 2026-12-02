# Review experience

**ID** `review-experience` · **Owner** Human

Review the experience before accepting a runtime reference, finalizing a design, or promoting shared patterns.

## Inputs

- **Required** Approved `work-scope` and `selected-ux`.
- **Required by mode** Ready `runtime-evidence` for runtime review, or ready `experience-candidate` for assembled design review. Reuse an applicable `runtime-approval` and its evidence when the deliverable changes and the approved interaction still applies.
- **Optional** `visual-brief`, runtime checks, user observations, and specific defects or concerns from verification, reconciliation, or exploration. Earlier candidates may serve as evidence for a revised review.

## Preconditions and policies

Choose the review mode and compare against the approved decisions. Apply [context and task briefs](../policies/context-and-task.md).

## Procedure

1. Evaluate fit with the user problem, primary path, recoverability, accessibility, and responsive requirements. Test the interaction in the runtime when its behavior is the question.
2. For a design candidate or a runtime-only visual reference, assess clarity, visual hierarchy, character, density, content rhythm, and reuse. Review the effect of provisional foundations and components in context. Identify patterns worth revisiting after validation.
3. Before reopening a consequential decision owned here, read and execute [grilling](../../.agents/skills/grilling/SKILL.md) under the [shared decision triggers](../integrations/methods.md#product-decisions). Discuss material findings and viable corrections against the reviewed states during the applicable owner decision procedure. Record the owner's disposition on the exact candidate. Route unresolved intent to its decision stage and mechanical corrections within accepted intent.
4. For a runtime-only deliverable, verify that the exact durable runtime revision can be reproduced and represents all scope-required journeys, visual and interaction states, and responsive behavior. Check that no separate design deliverable, handoff or shared-system consumer is required. For existing products, confirm fit with approved patterns and the absence of a required design update.

## Outputs

- `runtime-approval` — Human-approved behavior reference and limitations. When this is the sole canonical experience reference, record the exact reproducible runtime revision, review steps and states, accepted visual and behavioral scope, and known gaps.
- `design-selection` — Human-approved visual direction and exact candidate for normalization.
- `visual-question` — Human-approved exploration brief for an assembled experience whose UX is sound.

## Acceptance and approval

The human approves the exact artifact and the scope of acceptance. Reuse a recorded approval where its revision and scope still cover the decision. Runtime behavior approval for a design deliverable leaves the later design gate open. A single ordered review may settle selection, handoff and evidence disposition only when the evidence already meets the respective [preparation](prepare-design.md) and [validation](validate-experience.md) requirements and is bound to the exact revisions and intended use. If preparation or validation needs prior approval to produce evidence, settle that prerequisite first and review the resulting evidence separately.

## Stop and parallel work

Stop dependent design preparation or integration pending the relevant decision. Independent reviewers may gather evidence, with one human disposition.

## Routing

| Outcome | Destination |
| --- | --- |
| Behavior approved and a design deliverable still needs foundation coverage | [Foundations](foundations.md) |
| Behavior approved and pending design still needs component coverage with foundations ready | [Components](components.md) |
| Behavior approved and both design coverage sets ready, with assembly pending | [Construct experience](construct-experience.md) |
| Canonical runtime reference approved and required evidence can be collected from ready inputs | [Validate experience](validate-experience.md) |
| Canonical runtime reference approved and the production unit has its required start inputs | [Integrate experience](integrate-experience.md) |
| Assembled design selection approved | [Prepare design](prepare-design.md) |
| Owner approves an exploration brief for a material visual question while UX holds | [Visual exploration](visual-exploration.md) |
| Local prototype or assembly defect within approved intent | [Construct experience](construct-experience.md) |
| Provisional foundation defect | [Foundations](foundations.md) |
| Provisional component defect with current foundations | [Components](components.md) |
| Established system asset defect in approved repair scope | [Stabilize system](stabilize-system.md) |
| Evidence challenges product intent | [Product framing](product-framing.md) |
| Evidence challenges approved behavior | [UX definition](ux-definition.md) |
| Evidence challenges visual principles | [Visual direction](visual-direction.md) |
| Runtime-only deliverable inadequate and scope must change | [Work scope](work-scope.md) |
| Required evidence, asset or decision cannot be obtained | [Blocked](../README.md#blocked) |
