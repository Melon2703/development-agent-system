# Context and task briefs

1. Start with the current stage, its linked policies, and the assigned slice of the work record. Use the relevant product, design, or engineering index if exact inputs have yet to be located.
2. Read exact document sections, repo paths, contracts, and design references. Read required skills in full through the supported mechanism. Load the supporting references the skill requires and scope optional material to the current operation. Keep large reads separate. If a required read is truncated, retrieve the missing content in supported pages or bounded sections before the dependent work. Reuse unchanged material where the client and method allow it.
3. Resume from the [work record](artifact-state.md#resume-across-sessions-and-environments). Prefer native continuation while the current context and tools remain suitable. After a pause, use the checkpoint to compare continuation with a fresh session if context is large, a cache may be cold, or recovery can be isolated. Consider the cost of rebuilding context and rechecking access and evidence. Elapsed time or context fill alone does not determine the choice.
4. Author and maintain records and specifications for the user. Keep current intended behavior in its canonical source and use Git or linked decisions for history. Record the applicable [decision authority](artifact-state.md#decision-authority) alongside evidence and readiness. Use [artifact outlines](../templates/artifacts.md) if useful.

## Adaptive execution

At a meaningful change in task, stage, risk, or access, choose the lowest-total-cost strategy that reliably meets required quality. Consider complexity, verification requirements, context size, available tools, and permissions. Discover capabilities through the current client's tool and skill listings or a scoped access check when supported. Refer to [client setup](../setup/clients.md) only for environment-specific details.

- **Continue directly.** Keep the current agent, model, reasoning level, and session while they can meet the required quality. One agent may fill several roles. A ready stage proceeds within existing authority.
- **Delegate selectively.** Use the smallest useful number of native subagents when supported and allowed. Delegate an isolated task to a lower-cost model only when its result is reliable and easy to verify, or to a stronger model or higher reasoning level when the task warrants it. Other reasons include independent review, independent work that benefits from concurrency, and research whose larger context would burden the main session. Compare total cost including duplicate context, coordination, verification, integration, and rework. Parallel work can trade more tokens for less elapsed time.
- **Escalate for consequential gaps.** If a stronger delegated task cannot resolve the gap, change active settings only through an explicitly supported and authorized control. Otherwise persist progress and request a model, reasoning, or environment change only when it would materially improve the outcome. Without subagents, run suitable work sequentially or hand off the scoped task. Follow the [review gate](verification.md#review-depth) when independent judgment is required.
- **Ask for human input** when a consequential decision, required approval, material ambiguity, or genuine blocker needs the human. Apply the existing [stop conditions](#stop-and-continue).

For a delegated task, give the objective, scope, exact input revisions, constraints, expected result, completion checks, and ownership with explicit write targets or read-only scope. Ask for concise findings, evidence links, and blockers. The coordinating agent validates and integrates the result. Use [parallel work](parallel-work.md) when assignments overlap in time. A short assignment in the existing work record is sufficient when it needs to persist.

## Deterministic execution and context health

Use existing commands for search, structured data extraction, mechanical edits, tests, and log filtering. Surface status, useful measurements, warnings, and errors. Keep raw evidence available locally and retrieve relevant sections when needed.

For long operations, use a supported completion notification, blocking wait, or a yield suited to expected progress and the next meaningful checkpoint. If only status checks are available, space them based on observed progress and native limits. Preserve cancellation and user interruption. Batch independent operations or use bounded loops for mechanical work where supported. Keep each result and failure visible, respect output limits, and stop at dependencies or decisions.

For visual checks, prefer supported image results, references, or local paths. Check transfer limits before moving image data and keep base64 out of scripts and chat. Use a crop or thumbnail when it resolves the question. Retain full-resolution evidence and all required states where detail matters, and keep the applicable accessibility checks. If export is unavailable, use supported inline captures and record what cannot be retained or reproduced.

Use available native context signals with evidence of actual degradation, such as forgotten constraints, repetitive tool calls, or excessively large results. If an attempt fails, retry only with a changed hypothesis, input, or environment, or after a transient cause has cleared. Narrow the search, run a small test, or surface the blocker.

When context degrades materially, checkpoint the objective, decisions, constraints, open issues, evidence, and next action in the existing work record. Use supported native compaction if helpful. Start a fresh session or hand off only when needed, then verify the recorded state and continue. [Client setup](../setup/clients.md) lists native controls.

At meaningful checkpoints, compare verified progress with available resource measurements across the task, including paused recovery and related sessions or delegated work where attributable. Check what a native budget covers and when it takes effect. Keep cached and uncached input, output (including its reasoning subset when available), native budget charges, billed credits, active time, and elapsed time distinct. Mark gaps and escalate material cost or delivery risk through the existing stop conditions.

## Stop and continue

Pause affected work and identify the decision owner when a missing or contradicted product, UX, visual, or architectural decision materially changes the result, a shared contract or published system needs material change, a destructive migration needs authorization, or a required input, tool, or approval is unavailable. Surface the evidence, possible consequences, and the smallest decision needed. Use the current stage's route or the router's [blocked state](../README.md#blocked).

Search for existing patterns, solve local implementation details, correct defects within approved intent, and rerun affected checks within the assigned scope.

## Durable learning

After significant work or maintenance, capture new reusable learning in the smallest durable form that will prevent a recurrence. Use a regression check, contract, glossary entry, ADR or existing reference. Refine execution decisions when actual work reveals recurring costs in tokens or credits, elapsed time, rework, result quality, or coordination. Use observations already available from the client or work. Capture only lessons that change future decisions.
