# Agent-native product development

## Start here

Read the assigned objective, grant and input locators from the task brief and existing [work record](policies/artifact-state.md#one-work-record). Use the entry below and the [readiness rules](#determine-readiness) to choose the stage and input mode.

- **Greenfield** — Start the discovery assignment at [Product framing](stages/product-framing.md). Its accepted `product-brief` proposes [UX definition](stages/ux-definition.md) as a separate authorized task. Follow the outcome tables for visual and engineering planning, scope and subsequent work.
- **Existing product or new feature** — Start at [Feature intake](stages/feature-intake.md). Reuse applicable approvals, contracts, components, and exact design references.
- **Maintenance, drift, or new evidence** — Start at [Maintenance and evidence](stages/maintenance.md).
- **Installing or adopting** — See [product setup](setup/product.md).
- **Assigned stage** — Read its file in full. Follow applicable policy sections, originals and exact input references as needed. For a producer lookup, search the artifact ID under `## Outputs` in `stages/`.

## Execution depth

- **Routine** — For bounded, authorized work, apply intake, scope, implementation, and verification decisions in one pass. Keep necessary evidence inline where the product already tracks the change. Record material decisions and use the applicable risk and approval gates.
- **Standard** — Reuse applicable artifacts and reopen only the decisions required for the feature. Run the applicable design and engineering steps.
- **Major** — Complete the relevant reasoning, evidence and integration gates. Split execution only when each lane’s inputs are independently ready and its required decisions are settled.

Execution depth sizes the work. [Review depth](policies/verification.md#review-depth) follows risk, method triggers follow the work facts, and [task supervision](policies/context-and-task.md#supervised-tasks) applies at every depth.

## Determine readiness

1. Match applicable outcome rows by affected scope. Check the proposed destination's input mode and preconditions against the work record, using [Revision binding](policies/artifact-state.md#revision-binding) and [Readiness and approval](policies/artifact-state.md#readiness-and-approval). Reuse eligible artifacts.
2. Resolve [invalidations](policies/artifact-state.md#invalidation-and-resume) and missing inputs at their decision owner or producer before affected consumers. Order dependent steps by their actual inputs. Record independent ready tasks without imposing an order. Ask the [decision owner](policies/artifact-state.md#decision-authority) only if a consequential choice remains.
3. Check the [authorized task](policies/context-and-task.md#supervised-tasks). At the assignment boundary, stop and hand off even when the next stage is ready. Propose separate tasks or a [parallel batch](policies/parallel-work.md) and wait for launch authorization.
4. Run ordered steps using [adaptive execution](policies/context-and-task.md#adaptive-execution) within the task. Follow direct skill links using the [loading and evidence rules](integrations/methods.md#activate-a-required-skill). Recheck readiness at transitions and record outcomes. [Resume from the record](policies/artifact-state.md#resume-across-sessions-and-environments) after interruption.

### Blocked

Use [stop and continue](policies/context-and-task.md#stop-and-continue) for execution failures and bounded recovery. Record the missing input, approval, method, capability or authority, its owner and the smallest unblocking action. Checkpoint the affected scope. Continue only unrelated steps covered by the current assignment. If the assignment cannot progress, [stop and hand off](policies/context-and-task.md#supervised-tasks).

### Complete

Close the assigned scope with evidence and accepted deferrals. Use **declined** when the owner explicitly ends the work. Keep unmet prerequisites under [Blocked](#blocked). [Stop at handoff](policies/context-and-task.md#supervised-tasks).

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
