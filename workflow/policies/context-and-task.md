# Context and task briefs

Retrieve only the product sections, code paths or design nodes needed by the active step. Use the relevant product, design or engineering index when a locator is missing, and bounded ranges for large reads. Maintain records and specifications for the user in their [canonical homes](artifact-state.md#canonical-homes).

## Supervised tasks

1. Start each standalone task in a fresh independent execution session with no inherited conversation. A general request to build a product authorizes only its applicable entry task. Greenfield discovery and UX definition are separate assignments. For greenfield or major work, treat each later material stage transition or independently owned unit as a new task unless the owner expressly groups named sequential steps into one bounded assignment. Independent review has its own fresh context. An authorized routine change can cover intake through verification in one session. Record objective, scope, stop condition, resources and action permissions in the work record. At a boundary, present readiness and any product approval separately from the request to launch the next task.
2. Continue in the same task and session for covered stage transitions, owner clarification, test and fix cycles, and bounded recovery. Pause steps that depend on missing decisions, inputs or capabilities. If the session must be replaced, checkpoint and obtain authority for the replacement. A fork copies conversation history and requires a specific owner-authorized reason. Freshness is independent of worktree, tool and resource isolation.
3. On completion, decline or a blocker that halts the assignment, [checkpoint the work record](artifact-state.md#resume-across-sessions-and-environments) and stop. Report the disposition and link the exact record entries the successor needs. If a new task is ready, provide a launch prompt with the project, work record, exact inputs, scope, stop condition and grant needed. When independent native launch is unavailable or unverified, give the prompt to the owner.
4. At the stop, end owned automatic continuation through supported controls and check the state of active turns and delegated work where visible. Report any unverified state. Use [the human-input procedure](artifact-state.md#decision-authority) for explicit owner authorization before launching another task, reviewer, subagent or parallel batch, even when required by a method. Future delegated authority uses the same readiness and method gates.

## Adaptive execution

At a meaningful change in task, stage, risk, or access, choose the lowest-total-cost strategy that reliably meets required quality. Consider complexity, verification requirements, context size, available tools, and permissions. Discover capabilities through the current client's tool and skill listings or a scoped access check when supported. Refer to [client setup](../setup/clients.md) only for environment-specific details.

- **Continue directly.** Keep the current agent, model, reasoning level, and session while they meet required quality within the authorized task. One agent may fill several roles.
- **Propose delegation selectively.** Specify the smallest useful grant for independent review, work that benefits from concurrency, or specialized investigation. Compare context, coordination, verification, integration and rework costs before requesting launch authority.
- **Escalate for consequential gaps.** Checkpoint the blocker and request a supported, authorized capability change when it would resolve the gap. Use serial execution or owner-launched sessions where the bound method permits them. Follow the [review gate](verification.md#review-depth) when independent judgment is required.
- **Ask for human input** through [decision authority](artifact-state.md#decision-authority) when an owner response is required.

Before seeking any delegation or reviewer launch, give the objective, exact inputs, expected result and checks, dependency or independence, and write, access and resource boundaries. Obtain explicit authorization for that assignment. The coordinator checks and integrates its findings. Use [parallel work](parallel-work.md) for concurrent tasks.

## Deterministic execution and context health

Use existing commands for search, structured data extraction, mechanical edits, tests, and log filtering. Surface status, useful measurements, warnings, and errors. Keep raw evidence available locally and retrieve relevant sections when needed.

For long operations, use a supported completion notification, blocking wait, or a yield suited to expected progress and the next meaningful checkpoint. If only status checks are available, space them based on observed progress and native limits. Preserve cancellation and user interruption. Batch independent operations or use bounded loops for mechanical work where supported. Keep each result and failure visible, respect output limits, and stop at dependencies or decisions.

For visual checks, prefer supported image results, references, or local paths. Check transfer limits before moving image data and keep base64 out of scripts and chat. Use a crop or thumbnail when it resolves the question. Retain full-resolution evidence and all required states where detail matters, and keep the applicable accessibility checks. If export is unavailable, use supported inline captures and record what cannot be retained or reproduced.

Use available native context signals with evidence of actual degradation, such as forgotten constraints, repetitive tool calls, or excessively large results. If an attempt fails, retry only with a changed hypothesis, input, or environment, or after a transient cause has cleared. Narrow the search, run a small test, or surface the blocker.

When context degrades materially, checkpoint the objective, decisions, constraints, open issues, evidence, and next action in the existing work record. Use supported native compaction within the same task if helpful. Apply the [supervised task boundary](#supervised-tasks) if a replacement session is needed. [Client setup](../setup/clients.md) lists native controls.

At meaningful checkpoints, compare verified progress with available resource measurements across the task, including paused recovery and related sessions or delegated work where attributable. Check what a native budget covers and when it takes effect. Keep cached and uncached input, output (including its reasoning subset when available), native budget charges, billed credits, active time, and elapsed time distinct. Mark gaps and escalate material cost or delivery risk through the existing stop conditions.

## Stop and continue

Search for existing patterns, solve local implementation details, correct defects within approved intent, and rerun affected checks within the assigned scope.

For a missing or challenged material decision, apply [decision authority](artifact-state.md#decision-authority).

| Observation | Action |
| --- | --- |
| Expected development feedback, such as an intentional test red for the specified behavior | Confirm the failure reason and continue the test cycle. An unexpected failure needs diagnosis before progress or acceptance. |
| Known transient infrastructure failure with an observable or documented cause and remedy | Use bounded recovery only within the conditions below. For a browser profile conflict, use the [browser setup and lifecycle checks](../setup/clients.md#browser-verification). |
| Missing decision, access, approval, or required evidence, uncertain ownership or cause, or unsuccessful bounded recovery | Stop the affected scope. Preserve the checkpoint and use the stage's outcome route or the router's [blocked state](../README.md#blocked). Give the owner the evidence, possible consequences, and smallest decision or action needed. |

Before recovery, confirm the affected scope and resource ownership, the authority for the specific action, reversibility, and proportionate time and resource cost. Honor stricter task or experiment stop conditions and all native permission, approval, and security controls. Obtain separate authorization before recovery changes workflow, global settings, credentials, or another session's process. Prefer one targeted correction followed by the smallest smoke check that proves the missing capability. Follow documented retry semantics within that approved scope. If the failure persists or a required condition is uncertain, stop and escalate with the checkpoint intact.

Pause when an agreed resource threshold is reached or the next action would cross it. Use supported native controls for active work and automatic continuation where available. Check the resulting turn and task state and surface any unverified stop or pause. Ending a reply alone leaves continuation unverified. Treat resource limits as advisory during an active turn unless the environment demonstrates enforcement. Account for recovery, delegated work, and work outside a native budget within the full task boundary. Refer any limit increase to the owner.

Checkpoint before material recovery and record the result in the [existing work record](artifact-state.md#resume-across-sessions-and-environments). Authorization to recover while paused covers only the specified recovery and its checks. Resume the paused task only with separate owner authority and after rechecking readiness. Confirm effective continuation at the checkpoint. See [client controls](../setup/clients.md#codex) for a concrete example.

## Durable learning

Keep verified decisions and scoped corrections in their [canonical homes](artifact-state.md#canonical-homes). When the assigned fix needs recurrence protection, use a targeted regression check and link it to the affected behavior and evidence.
