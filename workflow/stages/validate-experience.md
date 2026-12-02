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

1. Choose credible evidence for the question. Use clickable designs, functional prototypes, usability sessions, customer conversations, observed task failures, analytics, or dogfooding as appropriate. When verifying a browser product or journey, read and apply [browser-testing-with-devtools](../../.agents/skills/browser-testing-with-devtools/SKILL.md) if the [DevTools trigger](../integrations/methods.md#browser-testing) holds.
2. Observe users where feasible and identify the source and limits of every result. Synthesize observations and label AI critique separately as a source of questions to test.
3. Record observations, confusion, supported or invalidated assumptions, and unresolved risks. Identify the smallest decision or deliverable that needs revision.
4. When observations threaten an accepted assumption or introduce a material choice, pause dependent work and bring the findings and options to the owner. Record the outcome or route it to the responsible decision stage before affected work resumes.

## Outputs

- `validation-record` — Evaluated assumptions and results by evidence source, limitations, and human disposition.

## Acceptance and approval

The human decides whether the evidence is sufficient for the intended use and explicitly accepts any permissible residual risk with a follow-up owner. Reuse a recorded evidence disposition only when its approved use, tested assumptions and conditions, evidence sufficiency and limits, and residual risk still hold at the current revision. Bind the current evidence and explain why the disposition still applies. AI critique can inform the disposition. Label it by source and keep any missing user evidence visible. Hold dependent work when evidence is insufficient or a new decision is required.

## Stop and parallel work

Pause affected work when evidence contradicts a binding decision or the decision owner rejects the evidence or its residual risk. Independent evidence collection can run against the same artifact revision under [parallel work](../policies/parallel-work.md).

## Routing

| Outcome | Destination |
| --- | --- |
| Accepted evidence supplies a pending shared-system release or promotion | [Stabilize system](stabilize-system.md) |
| Evidence accepted and a production unit still needs integration, with start inputs ready | [Integrate experience](integrate-experience.md) |
| Evidence accepted and exact production or standalone code candidate ready | [Verify release](verify-release.md) |
| Accepted evidence fulfills the validation-only assignment | [Complete](../README.md#complete) |
| Product assumption fails | [Product framing](product-framing.md) |
| UX or feasible interaction fails | [UX definition](ux-definition.md) |
| Visual expression fails with UX intact and a reviewable candidate | [Review experience](review-experience.md) |
| Visual expression fails and approved scope calls for rebuilding the candidate | [Construct experience](construct-experience.md) |
| Runtime-only reference insufficient for the intended deliverable | [Work scope](work-scope.md) |
| Shared-system approval needs joined runtime evidence and the isolated provisional join is ready and expressly authorized | [Integrate experience](integrate-experience.md) provisional validation mode |
| More evidence needed and revised evidence plan approved with inputs ready | [Validate experience](validate-experience.md) |
| Required evidence, provisional join authority or owner disposition unavailable | [Blocked](../README.md#blocked) |
