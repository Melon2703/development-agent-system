# Work record outline

Use an existing tracker record or a scoped note. The agent maintains this record through decisions and execution. See [artifact state](../policies/artifact-state.md).

- Product and task identity, objective, scope, coordinator, and stage transitions. Link the separate [launch grant](../policies/context-and-task.md#supervised-tasks) with its action limits and stop condition. Pin inputs and the tested candidate or output revisions.
- Client, session and known related IDs and roles, worktree when relevant, and start and end or reporting cutoff. Mark unavailable evidence explicitly.
- Execution depth, verification risk, owner, and next review.
- Current artifacts with the fields below. Link the canonical sources and durable results.
- Active lanes with owner, exact inputs, write and resource boundaries, checks and integration owner. Link the existing task graph when applicable.
- Applied, reused, inapplicable or blocked methods with [activation and outcome evidence](../integrations/methods.md#activate-a-required-skill). Link actual tests and review results. Keep [consequential decisions](../policies/artifact-state.md#decision-authority) in a single canonical entry and reference it here.
- Material recovery, result, acceptance and delivery disposition, skipped or unavailable checks, and accepted exceptions. Use the [handoff checkpoint](../policies/artifact-state.md#resume-across-sessions-and-environments) for continuation.

| Identity | Source | Status | Decision | Uses | Evidence |
| --- | --- | --- | --- | --- | --- |
| scope/artifact-id@revision | [Exact revision or scoped snapshot](../policies/artifact-state.md#revision-binding) | Recorded state | Link the canonical decision and record any exact artifact acceptance or inherited authority. Leave empty for readiness alone. Label experiment-only simulation. | Binding revisions | Result and exact check output, tested revision and environment, and limits when relevant |
