# Artifact state and sources of truth

## One work record

Use a tracker issue or one Markdown note per scope in the product repository, for example `docs/work/<work-id>.md`. Reuse an existing tracker where practical. The coordinating agent keeps artifact contents in their canonical homes and puts references in the note. Link the existing engineering task graph if there is one. Use the [work record outline](../templates/work-record.md) if helpful. The workflow files describe reusable artifact types under stage outputs. A work record identifies actual instances, which may share a type.

Record the goal, entry stage, coordinator, and current outcomes. Use a compact list or table with these fields as applicable.

| Field | Record |
| --- | --- |
| Identity | `scope/artifact-id@revision`. Add a qualifier for distinct instances, such as `checkout/engineering-contract:quote@2`. |
| Source | Exact file/section, code revision, test result, or design reference with a reviewable version or snapshot. |
| Status | `draft`, `ready`, `approved`, `blocked`, `stale`, or `superseded`. |
| Decision | Link the canonical decision entry. Record artifact acceptance against the exact revision and conditions when required. |
| Uses | Exact revisions and, where useful, the sections or interfaces the artifact depends on. |
| Evidence | Exact historical observations or comparisons used to make a decision, when relevant. |

Add the current candidate stage and, for active lanes, their owner, write targets and integration point. Record blockers and the next review or actions in the same place.

At launch, bind the product and task to the grant and exact inputs. At meaningful checkpoints and handoff, update the same record with changed bindings, observed methods and checks, transitions, decisions, material recovery, and the result and coverage. Record the client, session and known related IDs, start and end or reporting cutoff, and worktree when relevant. Mark unavailable locators and measurements explicitly. Link canonical decisions, exact accepted snapshots and check outputs at durable, access-appropriate references. A routine task can use a few lines. Use the later audit for final native usage.

## Revision binding

- Pin code and runtime to a commit or a reproducible snapshot or manifest of the exact tested files. Record any local changes, build inputs, dependencies, or environment details that can affect reproduction. Use a run or result reference to bind observations to that candidate and its applicable decision revisions.
- For a design, record the exact file, node and state plus a retrievable native version or revision when the tool exposes one. Where exact revision retrieval is unavailable, keep a timestamped scoped snapshot or reproducible fingerprint of the reviewed material. Record its scope, retrieval or capture steps, and limits. A fingerprint identifies the captured material. For example, an image digest cannot verify editable properties, variant bindings or offscreen states.
- Recheck mutable references against the reviewed evidence before release. If a material facet cannot be tied to the reviewed source, record the gap and hold the affected gate pending verification or an authorized decision on a permissible exception. Route material drift through [invalidation](#invalidation-and-resume). Use the same binding rules for an approved runtime-only reference.

## Readiness and approval

- `draft` is editable and may feed a stage that explicitly reviews drafts. `ready` means checked and available at the stated revision. `approved` adds a recorded acceptance by the authority required for that decision. The decision record identifies whether that authority was exercised by a human, exercised under explicit delegation, or inherited for the stated use. A stage may require either status as specified. `blocked`, `stale`, and `superseded` cannot satisfy a current dependency.
- Start from a stage's required inputs and mode. An input marked “approved” requires approval. Unqualified inputs require current `ready` or `approved` revisions. Optional inputs become dependencies only if consumed as current constraints. A review may inspect a rejected or stale item as historical evidence where the stage allows it.
- Existing artifacts can satisfy prerequisites. Record the reference, revision, applicable scope, and inherited approval or verification evidence. The coordinator checks fit, including against current behavior and scope. Ask the relevant human to approve material extensions or uncertain applicability. A merge, publication, or chat comment alone does not establish approval.
- Multiple IDs or stages can point at one document or node. Record only changed or independently consumed artifacts. `Uses` tracks currently binding revisions. Where lanes have independent approvals, record separately scoped instances, such as a `work-scope:service` covering accepted service boundaries and checks. Link each to the decisions it consumes. `Evidence` pins observations and their conditions. Reassess a decision based on evidence when its conditions materially change.
- Technical readiness records a check. When a gate calls for approval, a technical check alone cannot satisfy it. Working notes, comparisons, candidate designs, and prototypes can be ready for review or other explicitly permitted use.
- Evaluate readiness per use. Where a stage defines separate draft, start and close inputs, apply each condition at its boundary. A fixture or provisional result qualifies only for its recorded consumers and evidence question. Recheck current bindings and approval conditions before dependent work or delivery.

## Decision authority

- The human owns consequential product intent, UX and visual direction, scope, architecture, business and contract decisions, material deviations, unresolved residual risk, irreversible or shared-system commitments, external delivery, and required security, privacy and permission decisions. Use explicit standing delegation only within its recorded boundary and where the gate permits it. Routine technical choices within approved intent and contracts belong to the assigned owner. Native permissions, required security reviews and publication authority still apply.
- Record the decision, exact artifact revision, scope and conditions, and the owner and basis of authority in the existing work record or linked decision. Record who acted under a delegation and link its source. Require an affirmative decision where a gate calls for approval. Record [task launch and action authority](context-and-task.md#supervised-tasks) separately. Label simulated decisions in expressly designated experiments. Real work requires actual authority.
- For required human input, including a material decision found mid-stage, pause dependent work. Present the evidence, viable alternatives and recommendation. Request the owner's actual response through a supported native interaction, or end the turn with the question and wait. Keep the authorized session for the exchange. Silence leaves the decision open. Record the response before resuming authorized dependent work. Unrelated authorized work may continue. Batch only evidence-ready choices, settle prerequisites first and reassess later decisions if their basis changes.
- For a consequential reopened decision, follow the owning stage and read and execute [grilling](../../.agents/skills/grilling/SKILL.md) under the [shared decision triggers](../integrations/methods.md#product-decisions).
- Keep one durable entry per consequential decision in the canonical product document or existing work record. Capture the question and context, material alternatives, agent recommendation and reasons, actual owner decision, owner rationale if supplied (otherwise “not supplied”), exact evidence and artifact references, applicability, authority, status, and relevant consequences, risks or superseded decisions. Link that entry from handoffs. Keep artifact approval and task launch authority separate. Reuse applicable decisions and omit incidental clarifications and transcripts.

## Resume across sessions and environments

At pause or handoff, update the [existing record](#one-work-record). Link the exact inputs and candidate, canonical decisions, separate task authority and resource limits, method and check evidence with limits, and the next ready action or blocker and owner. Record observed stop state and native goal ID when applicable. Link a replacement session to the original task.

For a material incident, record its evidence, authorized recovery scope, actions and checks, outcome, elapsed and active time where available, and observed usage. Include same-session recovery and related work outside the native goal meter. Keep token usage, native goal charges, and billed credits distinct and label missing measurements. Link scoped evidence from the existing record.

On resumption, check project access, permissions, freshness, and the applicable [stop and continue conditions](context-and-task.md#stop-and-continue). Reuse completed work and approvals whose bindings still hold. Recover missing material facts from their canonical sources or the owner. Interpret [older route labels](../setup/product.md#existing-work-records) with the existing design source and artifact IDs.

## Invalidation and resume

1. Record the changed facet, evidence, and decision owner. Follow `Uses` across scopes and active assignments, notifying owners of shared consumers. Mark affected dependents `stale` transitively and pause their writes or merges. A material unresolved challenge can make an input stale before a replacement is approved. Preserve the old version and evidence.
2. Return to the responsible producer or decision stage via the applicable outcome row. Publish the replacement revision with its required approval. Mark the prior revision `superseded` when replaced. Lanes with unaffected bindings can continue. For instance, a service lane can keep using an independently approved scope and invariant domain contract while a presentation decision is revised.
3. Review each affected output against the new inputs. Rebind to current revisions with a recorded compatibility rationale and any required approval, or rebuild and repeat affected verification. Recheck historical evidence if its assumptions changed. Resume from the earliest affected stage once its current inputs are ready.
4. If compatibility is unclear, keep the affected work paused. Where a stage explicitly permits a mechanical rebind, record the source decision, exact old and new revisions, and the checks establishing equivalence. Keep this as inherited authority and obtain a new disposition for material changes.

## Canonical homes

| Knowledge | Home |
| --- | --- |
| Product behavior, UX and decision rationale | Repository product docs or linked durable decision record |
| Architecture, data, business rules and interface contracts | Engineering docs and versioned contract definitions |
| Actual production behavior | Running production code at an identified revision |
| Stable visual foundations, components and patterns | Published library or designated design-system source |
| Approved experience design | Exact approved nodes or approved runtime reference |
| Design/code component identity and prop mapping | The project's configured component mappings |
| Explorations and captured runtime frames | Evidence referenced in the work record |
| Chat or agent transcripts | Working material used to update the relevant durable source |

When canonical intent and actual behavior disagree, use [reconciliation](../stages/reconcile-design-code.md) and update the relevant source through its owner. Stage inputs can reference repository sections, equivalent project artifacts, or exact tool references.
