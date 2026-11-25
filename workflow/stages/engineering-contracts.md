# Engineering contracts

**ID** `engineering-contracts` · **Owner** Technical design and repository investigation with the human architecture or contract owner

Develop the technical specification and approve boundaries that allow implementation and design to progress independently.

## Inputs

- **Required for a plan or contract** Approved `product-brief` and `ux-spec` for the relevant behavior. A contract that depends on a chosen hypothesis also requires approved `selected-ux`.
- **Required for assessment only** A specific feasibility question and the relevant requirement or hypothesis. A draft UX can be inspected for this mode.
- **Optional** Existing `engineering-plan`, `engineering-contract` revisions, `work-scope`, repository conventions, data models, interfaces, runtime evidence, and constraints.

## Preconditions and policies

Identify the contract owner and the consumer of each boundary. Apply [context and task briefs](../policies/context-and-task.md), [search and reuse](../policies/search-and-reuse.md), and [parallel work](../policies/parallel-work.md) for multiple lanes.

## Procedure

1. Inspect relevant architecture, data and interfaces. Use feasibility evidence, alternatives and UX impact to inform the specification and the human decision. Use [engineering design methods](../integrations/methods.md#engineering-design) for meaningful domain, seam, API or quality questions.
2. For initial planning, specify architecture and deployment constraints, ownership, relevant data and interface shapes, integration points, risk, and verification strategy. Plan the [minimum product harness](../policies/verification.md) for the first runnable increment. Use the existing checks or CI for applicable executable constraints. Identify decisions deferred pending UX or evidence.
3. For each independently implementable unit or integration boundary, specify relevant inputs/outputs, domain rules and invariants, errors, state changes, authorization, persistence, compatibility, and acceptance examples. Cover retries, migrations, or rollback where applicable.
4. Identify which interface facts may change with UX. Approve invariant units separately. Name the pending decision for each deferred contract.
5. Get architectural and contract approval. Share exact contract revisions and acceptable fixtures with the affected producers and consumers.

## Outputs

- `engineering-plan` — Approved scoped technical specification, known constraints, and deferred decisions.
- `engineering-contract` — Approved contract for one owned unit or boundary. Several may be issued independently.
- `feasibility-note` — Constraint, evidence, and implications for a decision under assessment.

## Acceptance and approval

The human approves consequential architecture, business rules, and shared boundary changes. Existing approved contracts can be adopted for their verified scope. A bounded delegated owner can confirm implementation details within those constraints. A contract is ready for a lane only when its behavior, dependencies, error semantics, and checks are specific enough to execute.

## Stop and parallel work

Stop before approving a contract that depends on unresolved UX or architecture. Independent contracts may be drafted in parallel under one architecture owner. Coordinate shared interfaces before publication.

## Routing

| Outcome | Destination |
| --- | --- |
| Initial technical plan approved | [Work scope](work-scope.md) once greenfield visual and UX inputs are ready |
| Independent unit contract approved | [Implement behavior](implement-behavior.md) once the unit belongs to approved work scope |
| UI-facing boundary approved | [Integrate experience](integrate-experience.md) when its other inputs are ready |
| Contract needs a selected hypothesis | Wait on [Select UX](select-ux.md) if comparison is planned, or [UX definition](ux-definition.md) for reasoning, then return here |
| Feasibility assessment complete or constraint changes UX | [UX definition](ux-definition.md) with the constraint and evidence |
| Existing feature plan changes scope or ownership | [Feature intake](feature-intake.md) |
| Product rule or value is unresolved | [UX definition](ux-definition.md) for behavior, [Product framing](product-framing.md) for value |
| Architecture decision, access, or contract approval unavailable | [Blocked](../README.md#blocked) |
