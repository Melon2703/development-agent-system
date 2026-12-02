# How product development works

The Development Agent System gives an agent the decisions, evidence, and checks it needs for the work at hand. You approve consequential choices. The agent records those choices and keeps the product’s own specifications and work record current. You can change agents or clients and continue from the same record.

## From idea to production

Suppose you want customers to reserve an item online and pick it up in a store. The agent first identifies who needs this, what makes pickup difficult today, and how you will tell whether the change helps. Product framing records the value, evidence and risks. UX definition specifies the behavior, visual direction captures how it should feel and communicate, and the engineering plan establishes technical boundaries. Approve the smallest end-to-end scope that can answer the important questions. For pickup, that might be one item, one store, and one complete reservation with clear failure feedback. The workflow calls this first representative experience the **golden slice**.

Once UX is settled, the agent can present visual direction, consequential engineering trade-offs, and scope for one ordered review if the evidence is ready. Routine technical choices stay with the engineer. The agent constructs and reviews the slice in the chosen design or runtime medium. It validates the risky assumptions, such as whether a customer can recover when inventory changes. After the relevant approvals, it integrates production code and design, checks the actual assembled runtime, and presents the evidence at the release gate. Where the scope requires it, verification covers accessibility, error handling, responsiveness and real dependency behavior. The release owner can accept the verified candidate and separately authorize delivery. The workflow also routes follow-up evidence and differences between design and production. [Workflow router](../workflow/README.md)

| Work | Example | How it proceeds |
| --- | --- | --- |
| Routine | Correct a misleading label on an existing screen. | In one pass, confirm the scope, make the change, and run the applicable checks. Keep necessary evidence in the existing issue or work record. |
| Standard | Add a pickup location to an existing checkout. | Reuse the current design and contracts where the work fits their approval. Run the design and engineering steps needed for the changed scope. |
| Major | Launch pickup or change who can reserve stock. | Establish evidence and explicit scope, then run the relevant design, engineering, integration and approval gates. |

Work size and verification depth are separate. A change to critical authorization behavior requires the original two-axis review and real integration evidence. [Code review routes](../workflow/integrations/methods.md#code-review)

## Decision authority

| Decision | Authority and evidence |
| --- | --- |
| Correct a label within approved meaning | The assigned owner checks the visible and accessible name. Use a standing delegation for delivery only if it covers that action and candidate. |
| Change who can reserve stock | The human decision owner accepts the eligibility rule and residual risk. Record the exact decision and contract revisions. Independent review and real integration checks inform the release decision. |
| Choose between visual directions and accept the slice scope | Review pinned visual and technical evidence in order. Settle the prerequisite choices before accepting scope. If a choice changes feasibility or evidence needs, revise the draft scope. |
| Publish a shared library or product release | The release owner checks the verified revision, accepted disposition and publication authority. The client or deployment tool also requires its own permissions. |

Record one disposition per consequential decision, including owner, authority, exact revision, scope and conditions. Technical readiness allows work to proceed where the applicable decisions are already settled. [Decision policy](../workflow/policies/artifact-state.md#decision-authority)

## Choose where to learn

Use **design-first** when a design artifact can settle the important questions about structure, visual hierarchy or layout. Review the selected design, prepare its states and responsive behavior for implementation, then validate it in the medium required by the scope. Use **runtime-first** when timing, keyboard flow, live feedback, gestures or state changes determine whether the experience works. Review a reproducible runtime revision and preserve the human approval and the steps to revisit its important states. A greenfield slice may use that revision as its canonical experience when it supplies the required evidence and no separate design deliverable, independent design handoff, or shared-system consumer is needed. It still requires golden-slice validation and production release checks. Both routes still lead through relevant evidence, production integration and verification. Design tools can be used on either route when they add evidence. [Work scope](../workflow/stages/work-scope.md)

A UX hypothesis is an answer you can test. For pickup, one hypothesis might be that people choose a store first. Another might be that they choose an item first and then see nearby stock. Compare the known alternatives against the same tasks, constraints and success criteria. Static views may settle information hierarchy. Use a functional prototype when the comparison depends on actual filtering or navigation. Record the evidence and ask for the selection when the choice is consequential. Open-ended visual exploration is a separate step for questions without meaningful ready-made alternatives. [Compare UX](../workflow/stages/compare-ux.md) · [Select UX](../workflow/stages/select-ux.md)

## Grow a design system from use

Start with the minimum foundations and components needed by the golden slice. A pickup experience might need a type scale, feedback colors, a store selector and a stock status. The agent checks them for the slice and records reversible local assets as provisional. The human reviews their effect in the composed experience. Provisional assets can supply a reviewed experience under the approved scope. Stabilization considers actual use, which parts generalize and who consumes them. Review the proposed stable set with its owner, including compatibility and consumer evidence, before authorized publication. If a proposed token or component change alters a condition that was already tested, revise and revalidate the affected experience before publishing. [Foundations](../workflow/stages/foundations.md) · [Components](../workflow/stages/components.md) · [Stabilize the system](../workflow/stages/stabilize-system.md)

## Overlap work with independent inputs

```mermaid
flowchart TD
  A["Approved slice scope"] --> B["Design and experience evidence"]
  A --> C["Engineering with a ready contract and required decisions accepted"]
  B --> D["Production integration"]
  C --> D
  D --> E["Verification and release decision"]
```

For pickup, a designer can test how stores are presented while engineering implements an independently approved availability interface. Each lane needs its own ready inputs, write boundary, and integration point. A fixture can exercise the front end before the service is ready. At integration, the actual service and UI must pass the required checks together. If service semantics are still being decided, work that consumes them waits. [Parallel work](../workflow/policies/parallel-work.md)

## Figma and Code Connect

With authorized official Figma tools, the agent can use specific file and node references for design review, library reuse and implementation. Record the approved revision and confirm the write scope before changing shared design artifacts. Products can use other tools if they can preserve the same references, approvals and evidence.

Code Connect links stable Figma component variants and properties to real production components and their props. For example, an approved pickup status component can point to the existing component and show how to represent availability. Make or update the mapping when the design and implementation have stable identities and the project has access. Verify the mapping and the rendered result. The product’s configured mappings remain the reference for component identity. [Figma integration](../workflow/integrations/figma.md) · [Connect components](../workflow/stages/connect-components.md)

Continue with [execution and context](execution-and-context.md) or [harness maintenance](harness-and-improvement.md).
