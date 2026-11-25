# Scoped methods

Open only the section linked by the current stage. Use the applicable upstream instructions unchanged when the version, companion files, permissions and client match. A method cannot expand its assignment or approve a decision. Prefer an already available verified equivalent. See [client setup](../setup/clients.md) for invocation.

## Product decisions

Use Matt Pocock's `grilling` for a bounded batch of consequential open decisions, with the repository and evidence checked first. Use `domain-modeling` when terminology or invariants genuinely need agreement and its glossary and ADR conventions fit. Together they cover documentation-aware grilling without depending on the wrapper's nested Skill calls. Apply approved decisions to the current spec and established glossary or ADRs. If those upstream instructions would force a new home, unsupported delegation, or a broader interview, use the stage's focused native discussion.

## Engineering design

Use Matt's `codebase-design` for meaningful module seams and `domain-modeling` for ambiguous business terms. Use Addy Osmani's `api-and-interface-design` for complex shared or public contracts. Express meaningful quality constraints as measurable checks in the team's existing [enforcement mechanisms](../policies/verification.md). If an upstream method would create a competing file or requires unavailable tools, keep the team's existing representation and follow the stage outputs. Approve one technical plan and explicitly version shared contracts.

## Engineering task graph

For complex work adopt the useful parts of Matt's `to-tickets` method: small demonstrable increments and explicit blocking edges in the existing tracker. The implementation owner maintains that graph. A backend-only increment may prove its contract through a public service interface. Use the shared work record for cross-track dependencies, owners and integration checkpoints. Use [parallel work](../policies/parallel-work.md) for Git and integration authority. A full executor needs a verified fit with these boundaries before use.

## Implementation and debugging

Use Matt's `tdd` when a new behavior or regression can be driven through a public interface and its required seam confirmation and companion invocation fit the assignment. Use the repository's targeted test loop for routine work within established seams. Use `diagnosing-bugs` for permitted defensive defect investigation when reproduction and hypothesis testing help. Keep tests proportional and follow repository conventions.

## Review and runtime

Use Matt's `code-review` for a committed candidate when its comparison point, spec source, tracker context and fresh reviewer contexts are available and in scope. Use a fresh reviewer directed by the [verification policy](../policies/verification.md) for uncommitted diffs or when tracker or delegation requirements are incompatible. Keep one review owner. Use Addy's `browser-testing-with-devtools` with an isolated browser and compatible MCP when targeted browser evidence is needed. Use the product's own tests and an available browser as the fallback. Required runtime evidence and independent review remain explicit gates where applicable.
