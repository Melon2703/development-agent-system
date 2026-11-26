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
3. Classify findings by product, UX, visual direction, open visual treatment, or mechanical/system issue. Record approval, targeted corrections, or the decision that needs reconsideration.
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
| Runtime approved, design deliverable required, planned foundation or component use needs an initial check or coverage | [Foundations](foundations.md) or [Components](components.md) according to the missing input |
| Runtime approved, design deliverable required, checked coverage and required decisions in place | [Construct experience](construct-experience.md) for design assembly |
| Runtime-only reference approved | [Validate experience](validate-experience.md) for the greenfield golden slice or other scoped validation. [Integrate experience](integrate-experience.md) may begin independently where approved inputs and dependencies allow |
| Assembled design direction approved | [Prepare design](prepare-design.md) to record the checked handoff revision, then [Validate experience](validate-experience.md) when required |
| UX correct and open visual treatment needs exploration | [Visual exploration](visual-exploration.md) |
| Local prototype or assembly issue | [Construct experience](construct-experience.md) |
| Shared design issue | [Foundations](foundations.md) or [Components](components.md) for provisional work, [Stabilize system](stabilize-system.md) for a repair to a stable asset |
| Material product, UX, or visual principle issue | [Product framing](product-framing.md), [UX definition](ux-definition.md), or [Visual direction](visual-direction.md), according to the decision |
| Runtime-only deliverable proves insufficient or required evidence cannot be produced at current scope | [Work scope](work-scope.md) to revise the deliverable, or [Blocked](../README.md#blocked) |
