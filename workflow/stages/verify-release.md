# Verify release

**ID** `verify-release` · **Owner** Verification with the human delivery decision owner

Verify the actual release candidate against approved product, design, engineering, and scope criteria.

## Inputs

- **Required** Approved `work-scope`, the exact ready `production-build` or standalone code-only `behavior-build`, and its applicable approved `selected-ux`, `approved-design` or `runtime-approval` references, plus applicable ready `engineering-contract` revisions with their required decisions accepted.
- **Required for a greenfield golden slice** Approved `validation-record` bound to the applicable experience evidence.
- **Required as scoped** Real dependencies, approved `validation-record` for other work needing validation, ready `mapping-record` for components delivery explicitly depends on, and relevant rollout or migration checks. A first verification pass can proceed while outstanding gate requirements are completed.
- **Optional** Incremental check evidence, earlier findings, existing release checklist, and customer validation caveats.

## Preconditions and policies

Agree on the candidate revision, environment, approvals and [review depth](../policies/verification.md#review-depth). For routine work use the inline scope and existing approvals. Apply [verification](../policies/verification.md) and [context and task briefs](../policies/context-and-task.md).

## Procedure

1. Apply the [review and runtime methods](../integrations/methods.md#review-and-runtime) when warranted. Run relevant executable quality checks and exercise the real application or entry point where applicable.
2. Where applicable, review responsive, accessibility and interaction behavior, visual fidelity, required states, and runtime errors. Compare exact design or runtime references and [recheck mutable bindings](../policies/artifact-state.md#revision-binding).
3. Classify failures. Fix local defects and re-run affected checks. Route material decision failures to the responsible stage with the evidence.
4. Record review ownership and results, unresolved risks, skipped checks, and dispositions. Ask the human to accept readiness or use an explicitly delegated gate for a bounded routine release.
5. Deliver only within existing authorization. Record delivery or hand off the approved candidate to the release owner.

## Outputs

- `release-evidence` — Exact candidate, checks and results, evidence, outstanding issues and their disposition, and the delivery decision at approval.

## Acceptance and approval

Required checks pass on the scoped candidate, required product evidence is accepted, and material drift or blocking issues are resolved. Record acceptance of any permissible exception and its owner. The human accepts material releases and exceptions on the verified revision. For bounded routine delivery, apply existing standing authority only within its recorded scope. Readiness and independent review evidence support the decision. Execute delivery or publication only with the applicable authority and permissions. The release decision is independent of optional mappings.

## Stop and parallel work

Hold delivery while a required check, required independent review, approval, or release-required mapping is unresolved. Independent checks can run against the same immutable candidate under [parallel work](../policies/parallel-work.md). Consolidate the gate on one revision after fixes.

## Routing

| Outcome | Destination |
| --- | --- |
| Approved and ready for authorized delivery or handoff | [Complete](../README.md#complete). Use [Connect components](connect-components.md) for remaining in-scope mappings and [Maintenance and evidence](maintenance.md) for new upkeep |
| Implementation or contract defect | [Implement behavior](implement-behavior.md), [Integrate experience](integrate-experience.md), or [Engineering contracts](engineering-contracts.md), according to source, then repeat affected checks |
| Evidence invalidates product value or UX | [Product framing](product-framing.md) or [UX definition](ux-definition.md) |
| Visual direction or expression needs a decision | [Visual direction](visual-direction.md) for principles, [Review experience](review-experience.md) for treatment with an existing candidate, or [Construct experience](construct-experience.md) to assemble a candidate |
| Mechanical design discrepancy or an established interaction needs annotation | [Prepare design](prepare-design.md) when the approved selection or an exact approved design covers the correction. Use [Reconcile design and code](reconcile-design-code.md) when the governing intent or correction is unclear |
| Shared design-system defect | [Stabilize system](stabilize-system.md) for stable assets, or [Foundations](foundations.md) or [Components](components.md) for provisional assets |
| Required product evidence or mapping remains | [Validate experience](validate-experience.md) or [Connect components](connect-components.md), then [Verify release](verify-release.md) for the gate |
| Blocked check, decision, or delivery authority | [Blocked](../README.md#blocked) for a required check or decision, or [Complete](../README.md#complete) after an approved handoff to the authorized release owner |
