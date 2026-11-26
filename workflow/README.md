# Agent-native product development

Use the smallest set of stages that can produce an approved, verified product change. Stages are reusable instructions. The product repository or its tracker holds decisions, artifacts, and execution state.

## Start here

- **Greenfield** — Open a work record and start at [Product framing](stages/product-framing.md). Settle the problem, UX basis, visual direction, and golden-slice scope and establish a ready technical plan before substantial construction. Use the [decision policy](policies/artifact-state.md#decision-authority) to group decisions supported by current evidence. Record unresolved hypotheses and the evidence needed to select one. The approved scope establishes whether a reproducible runtime can serve as the canonical experience or separate design and shared-system deliverables are needed.
- **Existing product or new feature** — Start at [Feature intake](stages/feature-intake.md). Reuse applicable approvals, contracts, components, and exact design references.
- **Maintenance, drift, or new evidence** — Start at [Maintenance and evidence](stages/maintenance.md).
- **Installing or adopting** — See [product setup](setup/product.md).
- **Assigned stage** — Open its file below and the policies it links. Use the work record and task brief to find exact inputs. For a producer lookup, search the artifact ID under `## Outputs` in `stages/`.

## Execution depth

- **Routine** — For bounded, authorized work, apply intake, scope, implementation, and verification decisions in one pass. Keep necessary evidence inline where the product already tracks the change. Record material decisions and use the applicable risk and approval gates.
- **Standard** — Reuse applicable artifacts and reopen only the decisions required for the feature. Run the applicable design and engineering steps.
- **Major** — Complete the relevant reasoning, evidence and integration gates. Split execution only when each lane’s inputs are independently ready and its required decisions are settled.

Choose [verification depth](policies/verification.md#review-depth) separately. Agents author and maintain specifications, records, tickets and evidence, and ask the human for consequential decisions.

## Determine readiness

1. The person coordinating the work maintains the [work record](policies/artifact-state.md). Use the entry point, an explicitly assigned stage, or the latest stage's outcome table to identify candidate work.
2. For each candidate, check the applicable input branch and preconditions. Match artifact scope, current revision, required approval, and access. Reuse applicable existing artifacts as described in the state policy. For a missing input, schedule its producer if ready or record what blocks it.
3. Run ready work within its assigned boundary. Roles describe responsibilities and one capable agent may fill several. Use [adaptive execution](policies/context-and-task.md#adaptive-execution) at meaningful transitions and [parallel work](policies/parallel-work.md) before splitting ownership.
4. Record the outcome, produced revisions, evidence, and approvals. Follow the matching route and continue directly when the destination is ready and within existing authority. Pause when a gate needs a decision or unavailable evidence, when another prerequisite is blocked, or when the assigned scope ends. When switching sessions or tools, [resume from the work record](policies/artifact-state.md#resume-across-sessions-and-environments).
5. When a decision changes, apply [invalidation](policies/artifact-state.md#invalidation-and-resume). Resume affected work at the earliest decision or producer that needs revision.

Choose reasoning, matched static alternatives, or functional prototypes according to what will answer the question. Reserve open visual exploration for genuinely unresolved visual questions. Keep the first system provisional, search before creating, and verify in the actual runtime where behavior matters. Apply the [decision authority](policies/artifact-state.md#decision-authority) required by each gate. Use accessible equivalents that preserve the approved artifacts and review. See [client and tool setup](setup/clients.md) when an integration is needed.

### Blocked

Use [stop and continue](policies/context-and-task.md#stop-and-continue) for execution failures and bounded recovery. Record the missing input, access, evidence, or decision, its owner, and the next check. Route to the named producer or ask the decision owner. Pause the affected scope, keep unrelated authorized work moving within the effective resource boundary, and recheck prerequisites on resumption.

### Complete

Close the assigned scope with approved outcomes, evidence, and any explicitly accepted deferrals. Capture [durable learning](policies/context-and-task.md#durable-learning) when significant. Record follow-up maintenance separately. When the human declines the work, record the decision and stop the affected scope.

## Stage index

| Stage | Purpose |
| --- | --- |
| [Product framing](stages/product-framing.md) | Establish problem, value, evidence, and risks |
| [UX definition](stages/ux-definition.md) | Specify behavior and decide what needs comparison |
| [Visual direction](stages/visual-direction.md) | Approve visual principles |
| [Engineering contracts](stages/engineering-contracts.md) | Define technical plan and approve scoped contracts |
| [Work scope](stages/work-scope.md) | Bound the golden slice or feature and choose the evaluation route |
| [Compare UX](stages/compare-ux.md) | Materialize known alternatives |
| [Select UX](stages/select-ux.md) | Choose a behavior hypothesis |
| [Foundations](stages/foundations.md) | Build and review the minimum visual foundations |
| [Components](stages/components.md) | Build and review the minimum component set |
| [Visual exploration](stages/visual-exploration.md) | Resolve an open-ended visual question |
| [Construct experience](stages/construct-experience.md) | Build runtime evidence or an assembled experience |
| [Review experience](stages/review-experience.md) | Decide on behavior, visual direction, and corrections |
| [Prepare design](stages/prepare-design.md) | Normalize selected design for validation and implementation |
| [Validate experience](stages/validate-experience.md) | Test important assumptions and decide whether to proceed |
| [Stabilize system](stages/stabilize-system.md) | Promote or repair justified shared design assets |
| [Implement behavior](stages/implement-behavior.md) | Build contract-bound, UI-independent code |
| [Integrate experience](stages/integrate-experience.md) | Build production UI or assemble changed code and dependencies |
| [Verify release](stages/verify-release.md) | Verify the actual change and decide delivery readiness |
| [Connect components](stages/connect-components.md) | Map stable design and production components |
| [Reconcile design and code](stages/reconcile-design-code.md) | Resolve drift and carry approved learning across media |
| [Feature intake](stages/feature-intake.md) | Qualify existing artifacts and route a scoped change |
| [Maintenance and evidence](stages/maintenance.md) | Triage evidence, drift, and system upkeep |

## Shared policies

Read the policies linked by the assigned stage and expand only as needed. [Artifact state](policies/artifact-state.md) defines readiness, canonical sources, and revision handling. [Context and task briefs](policies/context-and-task.md), [parallel work](policies/parallel-work.md), [search and reuse](policies/search-and-reuse.md), and [verification](policies/verification.md) cover recurring execution rules.
