# Artifact state and sources of truth

## One work record

Use a tracker issue or one Markdown note per scope in the product repository, for example `docs/work/<work-id>.md`. Reuse an existing tracker where practical. The coordinating agent keeps artifact contents in their canonical homes and puts references in the note. Link the existing engineering task graph if there is one. Use the [work record outline](../templates/work-record.md) if helpful. The workflow files describe reusable artifact types under stage outputs. A work record identifies actual instances, which may share a type.

Record the goal, entry stage, coordinator, and current outcomes. Use a compact list or table with these fields as applicable.

| Field | Record |
| --- | --- |
| Identity | `scope/artifact-id@revision`. Add a qualifier for distinct instances, such as `checkout/engineering-contract:quote@2`. |
| Source | Exact file/section, code revision, test result, or design reference with a reviewable version or snapshot. |
| Status | `draft`, `ready`, `approved`, `blocked`, `stale`, or `superseded`. |
| Decision | Approver, date or durable decision link, approved scope, and any conditions. |
| Uses | Exact revisions and, where useful, the sections or interfaces the artifact depends on. |
| Evidence | Exact historical observations or comparisons used to make a decision, when relevant. |

Add the current candidate stage and, for active lanes, their owner, write targets and integration point. Record blockers and the next review or actions in the same place.

## Readiness and approval

- `draft` is editable and may feed a stage that explicitly reviews drafts. `ready` means checked and available at the stated revision. `approved` adds the recorded authority required for that artifact. A stage may require either status as specified. `blocked`, `stale`, and `superseded` cannot satisfy a current dependency.
- Start from a stage's required inputs and mode. An input marked “approved” requires approval. Unqualified inputs require current `ready` or `approved` revisions. Optional inputs become dependencies only if consumed as current constraints. A review may inspect a rejected or stale item as historical evidence where the stage allows it.
- Existing artifacts can satisfy prerequisites. Record the reference, revision, applicable scope, and inherited approval or verification evidence. The coordinator checks fit, including against current behavior and scope. Ask the relevant human to approve material extensions or uncertain applicability. A merge, publication, or chat comment alone does not establish approval.
- Multiple IDs or stages can point at one document or node. Record only changed or independently consumed artifacts. `Uses` tracks currently binding revisions. Where lanes have independent approvals, record separately scoped instances, such as a `work-scope:service` covering accepted service boundaries and checks. Link each to the decisions it consumes. `Evidence` pins observations and their conditions. Reassess a decision based on evidence when its conditions materially change.
- The human approves consequential product, UX, design, contract, and release decisions. A stage can apply a durable human delegation for bounded judgment where its gate allows it. Working notes, comparisons, candidate designs, and prototypes may be `ready` without authorizing production use.

## Resume across sessions and environments

Before a handoff, use the existing record to point to current artifacts, approvals, evidence, next ready action, and any active owner or blocker. Carry forward exact published or otherwise accessible revisions. The receiving agent checks project access, permissions, and freshness, then resumes at the next ready action. Reuse completed work and approvals whose bindings still hold. Consult prior conversation only when a material fact has yet to be recorded. Interpret [older route labels](../setup/product.md#existing-work-records) without changing the approved design source or artifact IDs.

## Invalidation and resume

1. Record the changed facet, evidence, and decision owner. Follow `Uses` across scopes and active assignments, notifying owners of shared consumers. Mark affected dependents `stale` transitively and pause their writes or merges. A material unresolved challenge can make an input stale before a replacement is approved. Preserve the old version and evidence.
2. Return to the responsible producer or decision stage via the applicable outcome row. Publish the replacement revision with its required approval. Mark the prior revision `superseded` when replaced. Lanes with unaffected bindings can continue. For instance, a service lane can keep using an independently approved scope and invariant domain contract while a presentation decision is revised.
3. Review each affected output against the new inputs. Rebind to current revisions with a recorded compatibility rationale and any required approval, or rebuild and repeat affected verification. Recheck historical evidence if its assumptions changed. Resume from the earliest affected stage once its current inputs are ready.
4. If compatibility is unclear, keep the affected work paused. Never silently move a decision or its approval to a changed revision.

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
