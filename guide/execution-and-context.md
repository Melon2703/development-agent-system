# Execution and context

## What the work record keeps

An artifact is a specific piece of product work, such as the approved pickup UX, the availability contract, or a release check. The product’s work record keeps its reference, revision, status, and approval when required. Its dependency list identifies exactly which revisions it uses. One record can point to a contract in code, a decision in the tracker, and a design in Figma. Each stays in its canonical home.

| State | What it means for the next step |
| --- | --- |
| `draft` | An explicitly designated review may use it. |
| `ready` | The stated revision is checked and available for a stage that can use it. |
| `approved` | The required decision and its authority are recorded for the exact revision and scope. |
| `blocked` | A specific prerequisite or decision is missing. |
| `stale` | A change or new evidence invalidated an assumption used by this revision. |
| `superseded` | A newer revision has replaced it. |

If the approved pickup design changes how stores are ordered, follow the recorded dependency links. Pause affected work and mark its outputs stale. Send the change back to the stage or owner that can decide it. An independent inventory contract can remain usable. When the replacement is approved, update compatible bindings with the reason, rebuild affected work where needed, and repeat the relevant checks. Where a gate permits mechanical rebinding, record the source approval and equivalence evidence with the new revision. [Artifact state and sources](../workflow/policies/artifact-state.md)

## Who acts when

| Situation | Agent response |
| --- | --- |
| The next step is ready and covered by the current authorized task. | Continue in the current session and keep the record current. One capable agent can own several roles. |
| The task has reached its boundary or cannot progress. | [Checkpoint and stop](../workflow/policies/context-and-task.md#supervised-tasks). Link the result and next ready action or blocker. |
| Review or investigation calls for a separately owned assignment. | Propose a bounded brief, write scope or read-only role, and acceptance checks. Obtain explicit launch authorization. |
| The current tools or permissions cannot meet a requirement. | Record the required capability and evidence. Use a route permitted by the applicable method once its prerequisites and authority are in place. |
| A consequential choice, unknown requirement, permission or decision is needed. | Ask the responsible human, record the answer or blocker, and continue any independent authorized work. |

Parallel work can save elapsed time and add coordination and token costs. Keep one session for in-task iteration and start each separately assigned task in a fresh independent session. [Supervised tasks](../workflow/policies/context-and-task.md#supervised-tasks) · [Parallel work](../workflow/policies/parallel-work.md)

## Keep context recoverable

Start with the assigned stage, exact artifact references and the policies that apply. Fetch design nodes or code only as the current decision needs them. For a failing check, preserve the original output locally and use the relevant failure lines in the working context. If a retry repeats the same failure, change the hypothesis or input.

Before compaction, handoff or a client switch, update the existing work record with the objective, current revisions, accepted decisions, evidence, blockers and the next ready action. A new session validates access and freshness, then resumes there. If a material fact exists only in chat, recover it and put it in the appropriate record. Native compaction and separate sessions can reduce context load where they help. [Context and task briefs](../workflow/policies/context-and-task.md) · [Resume across sessions](../workflow/policies/artifact-state.md#resume-across-sessions-and-environments)
