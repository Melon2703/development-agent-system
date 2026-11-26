# Validate experience

**ID** `validate-experience` · **Owner** Human, with real users where feasible

Test consequential assumptions before broad implementation or shared-system commitment.

## Inputs

- **Required** Approved `work-scope`, relevant product or UX assumptions, and a reviewable artifact capable of testing them.
- **Required by question** Approved `approved-design` for a separate design deliverable, approved `runtime-approval` for runtime-only visual validation or interaction validation, or ready `behavior-build` or `production-build` when the question requires production-like behavior. Initial greenfield stabilization requires evidence on the approved design, alongside runtime evidence for applicable behaviors.
- **Provisional joined runtime** For the [authorized validation-only path](integrate-experience.md#inputs), ready `runtime-evidence` may satisfy the production-like behavior input if it can test the question. Keep the required design or runtime approvals for the intended use. Bind the disposition to the exact tested inputs. Recheck affected evidence if stabilization changes a tested condition.
- **Optional** User observations, analytics, prior validation, support evidence, accessibility feedback, and AI critique.

## Preconditions and policies

State what would uphold or invalidate each consequential assumption. Apply [context and task briefs](../policies/context-and-task.md) and [verification](../policies/verification.md).

## Procedure

1. Choose credible evidence for the question. Use clickable designs, functional prototypes, usability sessions, customer conversations, observed task failures, analytics, or dogfooding as appropriate.
2. Observe users where feasible and identify the source and limits of every result. Synthesize observations and label AI critique separately as a source of questions to test.
3. Record observations, confusion, supported or invalidated assumptions, and unresolved risks. Identify the smallest decision or deliverable that needs revision.
4. Apply the evidence disposition below. If a new decision is required, present the evidence and remaining risk, or route the finding to the responsible decision stage.

## Outputs

- `validation-record` — Evaluated assumptions and results by evidence source, limitations, and human disposition.

## Acceptance and approval

The human decides whether the evidence is sufficient for the intended use and explicitly accepts any permissible residual risk with a follow-up owner. Reuse a recorded evidence disposition only when its approved use, tested assumptions and conditions, evidence sufficiency and limits, and residual risk still hold at the current revision. Bind the current evidence and explain why the disposition still applies. AI critique can inform the disposition. Label it by source and keep any missing user evidence visible. Hold dependent work when evidence is insufficient or a new decision is required.

## Stop and parallel work

Pause affected work when evidence contradicts a binding decision or the decision owner rejects the evidence or its residual risk. Independent evidence collection can run against the same artifact revision under [parallel work](../policies/parallel-work.md).

## Routing

| Outcome | Destination |
| --- | --- |
| Evidence accepted and scope requires an initial shared-system release or a scoped system promotion | [Stabilize system](stabilize-system.md) |
| Evidence accepted and production integration is ready to proceed | [Integrate experience](integrate-experience.md) |
| Evidence accepted and production candidate is assembled | [Verify release](verify-release.md) |
| Approved evidence fulfills the current validation-only assignment | [Complete](../README.md#complete) for that assignment, with any follow-on work recorded separately |
| Product assumption fails | [Product framing](product-framing.md) |
| UX or feasible interaction fails | [UX definition](ux-definition.md) |
| Visual expression fails while UX holds | [Review experience](review-experience.md) with a current candidate, [Construct experience](construct-experience.md) if a candidate needs rebuilding, or [Work scope](work-scope.md) if a runtime-only reference proves insufficient |
| Joined runtime evidence is needed before required shared-system coverage can be approved | [Integrate experience](integrate-experience.md#inputs) when the provisional validation inputs and authorization are in place, or [Blocked](../README.md#blocked) if they are unavailable |
| More evidence is needed | [Validate experience](validate-experience.md) with a revised method, or [Blocked](../README.md#blocked) if required evidence is unavailable |
