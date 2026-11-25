# Context and task briefs

1. Start with the current stage, its linked policies, and the assigned slice of the work record. Use the relevant product, design, or engineering index if exact inputs have yet to be located.
2. Read exact document sections, repo paths, contracts, and Figma nodes. Search within large files or libraries before broad reads. Expand only to resolve a relevant dependency.
3. Hand off durable references and decisions. A reasoning or exploration agent should receive the question, necessary evidence, and constraints. Keep unrelated flows, entire libraries, and chat history out of its context.
4. Author and maintain records and specifications for the user. Keep current intended behavior in its canonical source and use Git or linked decisions for history. Record approvals only when granted. Use [artifact outlines](../templates/artifacts.md) if useful.

For a delegated task, record the goal, exact inputs and revisions, constraints and reuse targets, in/out-of-scope work with ownership and write targets, and observable completion criteria. Add the relevant gate or integration point. A short assignment in the work record is sufficient.

## Stop and continue

Pause affected work and identify the decision owner when a missing or contradicted product, UX, visual, or architectural decision materially changes the result, a shared contract or published system needs material change, a destructive migration needs authorization, or a required input, tool, or approval is unavailable. Surface the evidence, possible consequences, and the smallest decision needed. Use the current stage's route or the router's [blocked state](../README.md#blocked).

Search for existing patterns, solve local implementation details, correct defects within approved intent, and rerun affected checks within the assigned scope.

## Durable learning

After significant work or maintenance, capture new reusable learning in the smallest durable form that will prevent a recurrence. Use a regression check, contract, glossary entry, ADR or existing reference. Skip capture when the check reveals nothing reusable.
