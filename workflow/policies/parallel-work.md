# Parallel work and integration

Parallelize independent execution. Serialize dependent decisions.

1. The coordinator owns cross-track bindings in the work record. The engineering owner owns any internal task graph in its existing tracker. Name the shared ready inputs and applicable approvals and pin the revisions each lane actually consumes. Split only when each lane can make progress without guessing a pending decision. Use the [adaptive execution policy](context-and-task.md#adaptive-execution) to decide whether concurrent execution is worthwhile.
2. Assign an owner, acceptance checks, and write targets per lane. Use separate branches, worktrees, or design areas when tools allow. Appoint one writer for shared contracts, foundations, and conventions. Serialize conflicting changes and shared publication.
3. Record the integration owner and join. Authorize branch, worktree, tracker, merge and publication actions explicitly or by standing delegation. Verify that delegated tools respect those boundaries before use. Use contract fixtures or stubs when the agreed boundary permits them. Identify stubbed paths explicitly and test the production boundary before release. Recheck approved revisions at review, merge, publication, and integration.
4. If a decision changes, apply [invalidation](artifact-state.md#invalidation-and-resume). Keep affected outputs separate until reconciled. Proceed with lanes whose inputs remain valid.

Examples include equal-fidelity alternatives, independent visual explorations, business logic and design, disjoint components under approved conventions, and independent verification checks. Alternatives may execute concurrently. Selection, shared convention updates, and final acceptance have one decision owner.
