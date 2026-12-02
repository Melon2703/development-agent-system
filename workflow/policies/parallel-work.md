# Parallel work and integration

Parallelize independent execution. Serialize dependent decisions.

1. The coordinator pins shared ready inputs and accepted decisions in the work record and names the exact revisions each lane consumes. The engineering owner uses the existing tracker for any task graph. Split only where each lane can progress without guessing a pending decision.
2. Record each lane's owner, objective, end condition, acceptance checks, and allowed writes and resources. Isolate conflicting repositories, design areas, browser profiles or other tool resources before starting. Appoint one writer for shared contracts, foundations, and conventions. Serialize shared changes and publication.
3. Name the integration owner, exact required outputs and checks for the join. Record permitted fixtures, identify stubbed paths and test the production boundary before release. Recheck bindings and separate action permissions at review, merge, publication and integration.
4. If a decision changes, apply [invalidation](artifact-state.md#invalidation-and-resume). Keep affected outputs separate until reconciled. Proceed with lanes whose inputs remain valid.

If launch authority is missing, hand off the named task proposals and stop before launch. Once authorized, verify that each session or subagent can observe its write and resource boundaries. Use [fresh independent contexts](context-and-task.md#supervised-tasks), or an explicitly authorized fork where the method permits it. Verify context provenance separately from worktree and tool isolation. Use the [bound review route](../integrations/methods.md#code-review) for independent review. Offer owner-launched sessions or run lanes serially only when the method permits that launch mode.

Examples include equal-fidelity alternatives, independent visual explorations, business logic and design, disjoint components under approved conventions, and independent verification checks. Alternatives may execute concurrently. Selection, shared convention updates, and final acceptance have one decision owner.
