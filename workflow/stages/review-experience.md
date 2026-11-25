# Review experience

**ID** `review-experience` · **Owner** Human

Review the experience before accepting a runtime reference, finalizing a design, or promoting shared patterns.

## Inputs

- **Required** Approved `work-scope` and `selected-ux`.
- **Required by mode** Ready `runtime-evidence` for behavior review, or ready `experience-candidate` for assembled design review. Reuse an applicable `runtime-approval` and its evidence when the deliverable changes and the approved interaction still applies.
- **Optional** `visual-brief`, runtime checks, user observations, and specific defects or concerns from verification, reconciliation, or exploration. Earlier candidates may serve as evidence for a revised review.

## Preconditions and policies

Choose the review mode and compare against the approved decisions. Apply [context and task briefs](../policies/context-and-task.md).

## Procedure

1. Evaluate fit with the user problem, primary path, recoverability, accessibility, and responsive requirements. Test the interaction in the runtime when its behavior is the question.
2. For a design candidate, assess clarity, visual hierarchy, character, density, content rhythm, and reuse. Identify patterns worth revisiting after validation.
3. Classify findings by product, UX, visual direction, open visual treatment, or mechanical/system issue. Record approval, targeted corrections, or the decision that needs reconsideration.
4. For a runtime-only deliverable, also check visual adequacy, reliance on approved stable patterns, and whether new visual decisions need a durable design reference.

## Outputs

- `runtime-approval` — Human-approved behavior reference and limitations, with explicit visual acceptance if it is the sole approved visual deliverable.
- `design-selection` — Human-approved visual direction and exact candidate for normalization.
- `visual-question` — Human-approved exploration brief for an assembled experience whose UX is sound.

## Acceptance and approval

The human approves the exact artifact and the scope of acceptance. Runtime behavior approval for a design deliverable leaves the later design gate open.

## Stop and parallel work

Stop dependent design preparation or integration pending the relevant decision. Independent reviewers may gather evidence, with one human disposition.

## Routing

| Outcome | Destination |
| --- | --- |
| Runtime approved, design deliverable required, first greenfield system review | [Foundations](foundations.md) to review the exact planned use |
| Runtime approved, design deliverable required, system coverage missing | [Foundations](foundations.md) for foundation gaps or [Components](components.md) for component gaps |
| Runtime approved, design deliverable required, approved coverage and any initial system reviews complete | [Construct experience](construct-experience.md) for design assembly |
| Runtime-only reference approved | [Validate experience](validate-experience.md) if evidence it can provide is required, and [Integrate experience](integrate-experience.md) when dependencies allow |
| Assembled design direction approved | [Prepare design](prepare-design.md) |
| UX correct and open visual treatment needs exploration | [Visual exploration](visual-exploration.md) |
| Local prototype or assembly issue | [Construct experience](construct-experience.md) |
| Shared design issue | [Foundations](foundations.md) or [Components](components.md) for provisional work, [Stabilize system](stabilize-system.md) for a repair to a stable asset |
| Material product, UX, or visual principle issue | [Product framing](product-framing.md), [UX definition](ux-definition.md), or [Visual direction](visual-direction.md), according to the decision |
| Runtime-only deliverable proves insufficient or required evidence cannot be produced at current scope | [Work scope](work-scope.md) to revise the deliverable, or [Blocked](../README.md#blocked) |
