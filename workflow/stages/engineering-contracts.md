# Engineering contracts

**ID** `engineering-contracts` · **Owner** Technical design and repository investigation with the relevant decision owner

Develop the technical specification and approve boundaries that allow implementation and design to progress independently.

## Inputs

- **Required for a plan or contract** Approved `product-brief` and `ux-spec` for the relevant behavior. A contract that depends on a chosen hypothesis also requires approved `selected-ux`.
- **Required for assessment only** A specific feasibility question and the relevant requirement or hypothesis. A draft UX can be inspected for this mode.
- **Optional** Existing `engineering-plan`, `engineering-contract` revisions, `work-scope`, repository conventions, data models, interfaces, runtime evidence, and constraints.

## Preconditions and policies

Identify the contract owner and the consumer of each boundary. Apply [context and task briefs](../policies/context-and-task.md), [search and reuse](../policies/search-and-reuse.md), and [parallel work](../policies/parallel-work.md) for multiple lanes.

## Procedure

1. Inspect relevant architecture, data and interfaces. Use feasibility evidence, alternatives and UX impact to inform the specification and the human decision. Use [engineering design methods](../integrations/methods.md#engineering-design) for meaningful domain, seam, API or quality questions.
2. For initial planning, specify architecture and deployment constraints, ownership, relevant data and interface shapes, integration points, risk, and verification strategy. Plan the [minimum product harness](../policies/verification.md#product-harness) for the first runnable increment. Identify the reusable checks, input and fixture boundaries, and intended entrypoints. Use the existing checks or CI for applicable executable constraints. Identify decisions deferred pending UX or evidence.
3. For each independently implementable unit or integration boundary, specify relevant inputs/outputs, domain rules and invariants, errors, state changes, authorization, persistence, compatibility, and acceptance examples. Cover retries, migrations, or rollback where applicable.
4. Identify which interface facts may change with UX. Qualify invariant units separately. Name the pending decision for each deferred contract.
5. Apply the decision gate below. Share exact contract revisions and acceptable fixtures with the affected producers and consumers.

## Outputs

- `engineering-plan` — Ready scoped technical specification, known constraints, and deferred decisions, with links to required approvals.
- `engineering-contract` — Ready contract for one owned unit or boundary, with links to required approvals. Several may be issued independently.
- `feasibility-note` — Constraint, evidence, and implications for a decision under assessment.

## Acceptance and approval

Record a plan or contract as ready when its behavior, dependencies, error semantics, and checks are specific enough for its intended use. The engineering owner decides routine choices such as a local implementation stack, module seam, or test mechanism within approved constraints. Reuse applicable contracts and their authority for the verified scope.

Obtain the required [decision](../policies/artifact-state.md#decision-authority) before relying on a trade-off that materially affects user value, risk, cost, shared interfaces or ownership, or commitments. This includes consequential business or architecture decisions. Link those approvals to the ready plan or contract. A ready revision with an outstanding required decision cannot unblock a lane. Present those choices with [Work scope](work-scope.md) in an ordered review when supported by current evidence.

## Stop and parallel work

Keep a contract that depends on unresolved UX or architecture out of dependent work. Independent contracts may be drafted in parallel under one architecture owner. Coordinate shared interfaces before publication.

## Routing

| Outcome | Destination |
| --- | --- |
| Initial technical plan ready with any required decisions accepted | [Work scope](work-scope.md) once greenfield visual and UX inputs are ready |
| Greenfield initial technical and visual-direction proposals have current evidence for one ordered review | [Work scope](work-scope.md) in draft review mode |
| Independent unit contract ready with any required decisions accepted | [Implement behavior](implement-behavior.md) once the unit belongs to approved work scope |
| UI-facing boundary ready with any required decisions accepted | [Integrate experience](integrate-experience.md) when its other inputs are ready |
| Contract needs a selected hypothesis | Wait on [Select UX](select-ux.md) if comparison is planned, or [UX definition](ux-definition.md) for reasoning, then return here |
| Feasibility assessment complete or constraint changes UX | [UX definition](ux-definition.md) with the constraint and evidence |
| Existing feature plan changes scope or ownership | [Feature intake](feature-intake.md) |
| Product rule or value is unresolved | [UX definition](ux-definition.md) for behavior, [Product framing](product-framing.md) for value |
| Required architecture or contract decision, or access, unavailable | [Blocked](../README.md#blocked) |
