# Engineering contracts

**ID** `engineering-contracts` · **Owner** Technical design and repository investigation with the relevant decision owner

Develop the technical specification and approve boundaries that allow implementation and design to progress independently.

## Inputs

- **Required for a plan or contract** Approved `product-brief` and `ux-spec` for relevant product behavior. For an existing code-only boundary, an approved technical objective and exact governing behavior or caller contract can supply the basis. A contract that depends on a chosen UX hypothesis also requires approved `selected-ux`.
- **Required for assessment only** A specific feasibility question and the relevant requirement or hypothesis. A draft UX can be inspected for this mode.
- **Optional** Existing `engineering-plan`, `engineering-contract` revisions, `work-scope`, repository conventions, data models, interfaces, runtime evidence, and constraints.

## Preconditions and policies

Identify the contract owner and the consumer of each boundary. Apply [context and task briefs](../policies/context-and-task.md), [search and reuse](../policies/search-and-reuse.md), and [parallel work](../policies/parallel-work.md) for multiple lanes.

## Procedure

1. Inspect the relevant architecture, data, interfaces and feasibility evidence. Read and execute [grilling](../../.agents/skills/grilling/SKILL.md) when the [shared decision triggers](../integrations/methods.md#product-decisions) apply. Read and apply [domain-modeling](../../.agents/skills/domain-modeling/SKILL.md) for [material changes to the domain model](../integrations/methods.md#product-decisions).
2. Read and apply [codebase-design](../../.agents/skills/codebase-design/SKILL.md) before designing a new or materially reshaped module interface or seam. Then read and apply [api-and-interface-design](../../.agents/skills/api-and-interface-design/SKILL.md) for a new or materially changed public or cross-lane interface whose callers rely on compatibility, validation, errors or retries.
3. For initial planning, specify architecture and deployment constraints, ownership, relevant data and interface shapes, integration points, risk, and verification strategy. Plan the [minimum product harness](../policies/verification.md#product-harness) for the first runnable increment. Identify the reusable checks, input and fixture boundaries, and intended entrypoints. Use the existing checks or CI for applicable executable constraints. Identify decisions deferred pending UX or evidence.
4. For each independently implementable unit or integration boundary, specify relevant inputs/outputs, domain rules and invariants, errors, state changes, authorization, persistence, compatibility, and acceptance examples. Cover retries, migrations, or rollback where applicable.
5. Identify which interface facts may change with UX. Qualify invariant units separately. Name the pending decision for each deferred contract.
6. Resolve consequential trade-offs with the owner during the required interview, or use [decision authority](../policies/artifact-state.md#decision-authority) for an uncovered choice. Present feasibility and UX impact. Record the decision before sharing a contract or fixture for dependent use.

## Outputs

- `engineering-plan` — Ready scoped technical specification, known constraints, and deferred decisions, with links to required approvals.
- `engineering-contract` — Ready contract for one owned unit or boundary, with links to required approvals. Several may be issued independently.
- `feasibility-note` — Constraint, evidence, and implications for a decision under assessment.

## Acceptance and approval

Record a plan or contract as ready when its behavior, dependencies, error semantics, and checks are specific enough for its intended use. The engineering owner decides routine local choices within approved constraints. Apply the bound interface design and [TDD seam confirmation](../integrations/methods.md#implementation-and-debugging) requirements where they apply. Reuse applicable contracts and their authority for the verified scope.

Obtain the required [decision](../policies/artifact-state.md#decision-authority) before relying on a trade-off that materially affects user value, risk, cost, shared interfaces or ownership, or commitments. This includes consequential business or architecture decisions. Link those approvals to the ready plan or contract. A ready revision with an outstanding required decision cannot unblock a lane. Present those choices with [Work scope](work-scope.md) in an ordered review when supported by current evidence.

## Stop and parallel work

Keep a contract that depends on unresolved UX or architecture out of dependent work. Independent contracts may be drafted in parallel under one architecture owner. Coordinate shared interfaces before publication.

## Routing

| Outcome | Destination |
| --- | --- |
| Greenfield plan ready with decisions accepted and visual and UX inputs approved | [Work scope](work-scope.md) |
| Greenfield plan ready and visual proposal missing, or visual evidence insufficient for ordered review | [Visual direction](visual-direction.md) |
| Current initial technical and visual proposals ready for ordered review, and a required decision is open | [Work scope](work-scope.md) draft review mode |
| Ready independent contract covers an approved unit and required decisions are accepted | [Implement behavior](implement-behavior.md) |
| Ready UI-facing contract and remaining integration inputs current | [Integrate experience](integrate-experience.md) |
| Contract needs a UX selection and the scoped comparison is ready | [Select UX](select-ux.md) |
| Contract needs behavior reasoning and no approved comparison is planned | [UX definition](ux-definition.md) |
| Bounded UX feasibility assessment delivered or constraint challenges approved behavior | [UX definition](ux-definition.md) |
| Existing feature plan changes scope or ownership | [Feature intake](feature-intake.md) |
| Evidence challenges the product problem or value | [Product framing](product-framing.md) |
| Contract exposes an unresolved product behavior rule | [UX definition](ux-definition.md) |
| Required selection, architecture decision or access unavailable | [Blocked](../README.md#blocked) |
