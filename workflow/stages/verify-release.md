# Verify release

**ID** `verify-release` · **Owner** Verification with the human delivery decision owner

Verify the actual release candidate against approved product, design, engineering, and scope criteria.

## Inputs

- **Required** Approved `work-scope`, the exact ready `production-build` or standalone code-only `behavior-build`, and its applicable approved `selected-ux`, `approved-design` or `runtime-approval` references, plus applicable ready `engineering-contract` revisions with their required decisions accepted.
- **Required for each check** The real dependencies and exact state needed for that check. Record checks whose dependencies are unavailable as open.
- **Required to close the gate** Real dependency evidence and all scoped checks, including relevant rollout or migration checks. Require approved `validation-record` for a greenfield golden slice and other work requiring validation, and ready `mapping-record` satisfying each release-required mapping. A first pass can collect checks whose inputs are ready while those gate dependencies are pending.
- **Optional** Incremental check evidence, earlier findings, existing release checklist, and customer validation caveats.

## Preconditions and policies

Agree on the candidate revision, environment, approvals and [review depth](../policies/verification.md#review-depth). For routine work use the inline scope and existing approvals. Apply [verification](../policies/verification.md) and [context and task briefs](../policies/context-and-task.md).

## Procedure

1. Recheck the planned routes on the exact candidate. For [required two-axis review](../integrations/methods.md#code-review), read and execute [code-review](../../.agents/skills/code-review/SKILL.md) before preflight and authorized reviewer launch. When [DevTools is required](../integrations/methods.md#browser-testing), read and execute [browser-testing-with-devtools](../../.agents/skills/browser-testing-with-devtools/SKILL.md) before browser checks. Verify the real entry point and retain exact candidate evidence.
2. Where applicable, review responsive, accessibility and interaction behavior, visual fidelity, required states, and runtime errors. Compare exact design or runtime references and [recheck mutable bindings](../policies/artifact-state.md#revision-binding).
3. Classify failures by the routing table. Fix local defects in this session only within explicit repair scope. Re-pin a changed candidate and repeat affected checks and required review before approval.
4. Record review ownership and results, unresolved risks, skipped checks, and dispositions. Ask the human to accept readiness or use an explicitly delegated gate for a bounded routine release.
5. Deliver within existing authorization or hand off the approved candidate to the authorized release owner. Record optional [mapping](connect-components.md) and [upkeep](maintenance.md) as separate follow-ups.

## Outputs

- `release-evidence` — Exact candidate, checks and results, evidence, outstanding issues and their disposition, and the delivery decision at approval.

## Acceptance and approval

Required checks pass on the scoped candidate, required product evidence is accepted, and material drift or blocking issues are resolved. Record acceptance of any permissible exception and its owner. The human accepts material releases and exceptions on the verified revision. For bounded routine delivery, apply existing standing authority only within its recorded scope. Readiness and independent review evidence support the decision. Execute delivery or publication only with the applicable authority and permissions. The release decision is independent of optional mappings.

## Stop and parallel work

Hold delivery while a required check, required independent review, approval, or release-required mapping is unresolved. Independent checks can run against the same immutable candidate under [parallel work](../policies/parallel-work.md). Consolidate the gate on one revision after fixes.

## Routing

| Outcome | Destination |
| --- | --- |
| Gate closed with authorized delivery or approved handoff | [Complete](../README.md#complete) record optional follow-ups separately |
| Defect confined to an independently owned behavior unit | [Implement behavior](implement-behavior.md) |
| Defect in assembly or a production UI unit | [Integrate experience](integrate-experience.md) |
| Contract or architecture no longer holds | [Engineering contracts](engineering-contracts.md) |
| Evidence challenges product problem or value | [Product framing](product-framing.md) |
| Evidence challenges approved UX while product intent holds | [UX definition](ux-definition.md) |
| Visual principles need a decision | [Visual direction](visual-direction.md) |
| Visual treatment needs a decision and a candidate is ready | [Review experience](review-experience.md) |
| Visual treatment needs a candidate under approved assembly scope | [Construct experience](construct-experience.md) |
| Exact approved selection or design covers mechanical discrepancy or annotation | [Prepare design](prepare-design.md) |
| Governing design or runtime intent or correction unclear | [Reconcile design and code](reconcile-design-code.md) |
| Stable system asset defect in approved repair scope | [Stabilize system](stabilize-system.md) |
| Defect in provisional foundations | [Foundations](foundations.md) |
| Defect in provisional components with foundations still valid | [Components](components.md) |
| Required product evidence remains and its inputs are ready | [Validate experience](validate-experience.md) |
| Required mapping remains and exact pair is eligible | [Connect components](connect-components.md) |
| Required check, method, approval or launch authority unavailable | [Blocked](../README.md#blocked) |
| Delivery unauthorized and no approved handoff to the release owner | [Blocked](../README.md#blocked) |
