# Work record outline

Use an existing tracker record or a scoped note. The agent maintains this record through decisions and execution. See [artifact state](../policies/artifact-state.md).

- Scope, goal, coordinator, current stage and outcome. Link the Git change or summarize the change if Git does not describe it.
- Execution depth, verification risk, owner, and next review.
- Current artifacts with the fields below. Link the canonical sources and durable results.
- Active lanes with owner, exact inputs, write targets, checks and integration owner. Link the existing task graph when applicable.
- Acceptance and delivery disposition, skipped or unavailable checks, accepted exceptions, and blockers with owners. Record the next ready action and any applicable session or goal reference.

| Identity | Source | Status | Decision | Uses | Evidence |
| --- | --- | --- | --- | --- | --- |
| scope/artifact-id@revision | [Exact revision or scoped snapshot](../policies/artifact-state.md#revision-binding) | Recorded state | Decision and owner, authority basis (including delegation or inheritance link), scope, conditions and date or decision link. Leave empty for readiness alone. Label experiment-only simulation. | Binding revisions | Result and exact check output, tested revision and environment, and limits when relevant |
