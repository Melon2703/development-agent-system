# Scoped methods

Open the section linked by the current stage. Use the stage's native procedure for straightforward work when it meets the required outcome and no specialized method is required. When a skill applies, follow its upstream instructions unchanged, including required reads, companions and invocation, when the version, permissions and client match. A method cannot expand its assignment or approve a decision. Use a verified equivalent when the method choice is open. See [client setup](../setup/clients.md) for invocation.

## Product decisions

Use Matt Pocock's `grilling` when its interview rounds and final confirmation fit the assigned decisions. Check the repository and evidence first. Ask about currently decidable choices and wait for the required answers. Use `domain-modeling` when terminology or invariants genuinely need agreement and its glossary and ADR conventions fit. Together they cover documentation-aware grilling without depending on the wrapper's nested Skill calls. Apply approved decisions to the current spec and established glossary or ADRs. If those upstream instructions would force a new home, unsupported delegation, or a broader interview, use the stage's focused native discussion.

## Engineering design

Use Matt's `codebase-design` for meaningful module seams and `domain-modeling` for ambiguous business terms. Use Addy Osmani's `api-and-interface-design` for complex shared or public contracts. Express meaningful quality constraints as measurable checks in the team's existing [enforcement mechanisms](../policies/verification.md). If an upstream method would create a competing file or requires unavailable tools, keep the team's existing representation and follow the stage outputs. Maintain one technical plan, record required decisions through [Engineering contracts](../stages/engineering-contracts.md), and explicitly version shared contracts.

## Engineering task graph

For complex work adopt the useful parts of Matt's `to-tickets` method: small demonstrable increments and explicit blocking edges in the existing tracker. The implementation owner maintains that graph. A backend-only increment may prove its contract through a public service interface. Use the shared work record for cross-track dependencies, owners and integration checkpoints. Use [parallel work](../policies/parallel-work.md) for Git and integration authority. A full executor needs a verified fit with these boundaries before use.

## Implementation and debugging

Use Matt's `tdd` when the public seam, required user confirmation and companion method invocation fit the assignment. The human sets acceptance and consequential interface decisions. Record an explicit user confirmation of the scoped seams before writing tests with that method. An existing confirmation can cover the same named seams and bounds, including approval given in the planning review. For each seam, state what it can catch and what it leaves open.

Within approved acceptance and interfaces, the implementation owner may choose technical test boundaries for the repository's behavior-first loop. For new seams or unavailable companion invocation, obtain the required input or use the [verification policy's test loop](../policies/verification.md) when method choice is open. If the upstream method is specifically required, take any incompatible or missing input to the decision owner before proceeding. Use `diagnosing-bugs` for permitted defensive defect investigation when reproduction and hypothesis testing help. Keep tests proportional and follow repository conventions.

## Review and runtime

Use Matt's `code-review` for a committed candidate when its comparison point, spec source, tracker context and fresh reviewer contexts are available and in scope. Use a fresh reviewer directed by the [verification policy](../policies/verification.md) for uncommitted diffs or when tracker or delegation requirements are incompatible. Keep one review owner. Use Addy's `browser-testing-with-devtools` with an isolated browser and compatible MCP when targeted browser evidence is needed. Use the product's own tests and an available browser as the fallback. Keep tool-specific permissions in force. If an optional method requires confirmation for a test side effect, seek it for the defined fixture in an applicable review or use an authorized check that preserves the needed evidence. Required runtime evidence and independent review remain explicit gates where applicable.
