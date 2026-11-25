# How product development works

The Development Agent System gives agents a small set of decisions, evidence, and checks to work from. It preserves the product’s agreed behavior across tools and sessions. Each product owns its specifications, work records, and verification commands.

A new idea starts with product framing. Clarify the user, problem, and success criterion. Establish UX, visual direction, and technical boundaries, then approve a small end-to-end slice. A static design helps compare layout. A runnable prototype is better for testing complex interaction. Use the cheaper experiment when it can settle the question.

| Work | Typical path |
| --- | --- |
| Routine | A bounded copy or styling change can be scoped, made, and checked in one pass using the existing issue or work record. |
| Standard | A feature reuses the relevant design, code, and approvals. Reopen decisions affected by the change. |
| Major | A new product or consequential change needs explicit evidence, scope, integration checks, and approval. |

Size and risk are separate. A small permission change can require independent review and real integration evidence. A broad but reversible design exploration may need a prototype and human selection before any production work.

```mermaid
flowchart TD
  A["Approved scope"] --> B["Design evidence"]
  A --> C["Approved engineering boundary"]
  B --> D["Integration"]
  C --> D
  D --> E["Verification and delivery gate"]
```

Design and engineering can overlap once their inputs are approved and independent. For example, a team can design a catalog while implementing a stable inventory interface. A fixture can help verify the frontend early. The real system still needs to pass integration checks. The human owns consequential decisions. Changing an approved upstream input makes affected outputs stale while other lanes can continue.

See [execution and context](execution-and-context.md) and [harness maintenance](harness-and-improvement.md).
