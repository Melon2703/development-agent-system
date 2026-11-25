# Harness maintenance and audit

## Installation and dependency maintenance

Use the [Quick Start](../README.md#quick-start) from the product root. Keep the installed workflow, its receipt, and the skill lock in Git with the product instructions. The default Git policy also tracks selected skill files and user-created skills. A team regenerating managed files can ignore each managed directory by its exact path. Keep `.workflow-transaction/` out of Git and leave user-created skills visible. Use a compatible toolkit release and the committed lock when restoring another device.

A product update uses released, reviewed skill content. A skill-only update uses the installed workflow's profile. A workflow-only update keeps compatible skill content and stops if the new profile requires different content. Use a full update to move both together. Clients discover the project’s skills when supported and can read the locked instructions directly where the client permits. [Client setup](../workflow/setup/clients.md)

To review and refresh the central seed from a toolkit checkout:

1. Run `npm run skills:seed -- prepare /path/to/empty-candidate`. The candidate has source commits in its lock and original upstream files under `.agents/skills/`.
2. Compare changed upstream instructions and companions with the previous pins. Check delegated calls, permissions, output semantics, and policy conflicts. Verify significant changes on a representative task or contract check before approval. Keep the current seed when evidence is insufficient. Structural validation alone cannot establish semantic compatibility.
3. After approval, run `npm run skills:seed -- accept /path/to/candidate REVIEWED_SHA256` with the printed hash. The command checks the exact lock and performs a frozen restore before updating the seed. Record the decision in the [changelog](../CHANGELOG.md), bump the version, and verify a packaged installation before releasing. Products opt into a release through their own update.

## Run an audit

Run on demand, roughly weekly once there is enough comparable usage. Choose one product root and a bounded UTC date range. Pass only local Codex rollout files or an appropriate directory. Use a terminal or existing tools to locate the intended logs.

```sh
npm run audit:sessions -- --repo /path/to/product \
  --since 2026-11-01 --until 2026-11-08 /path/to/codex/logs
```

The counts cover matching sessions that started in the window. The end date is exclusive. The parser uses maximum native cumulative token counters per session and counts each session ID once. It reports decreasing counters as a warning about the observed total. Token categories can overlap. Session span includes idle time. Repeated calls and user messages are signals to examine, and missing coverage stays visible. Native rollout formats can change, and another client’s logs may use a different schema. The report contains counts only.

1. Review the aggregate alongside existing work records and checks. Look for repeated failures, context churn, unnecessary delegation, delayed decisions, and regressions. Compare tasks of similar scope and risk that achieved similar quality.
2. Select a few representative cases. Read relevant excerpts locally and redact secrets, product details, and identifying material before sharing. Keep raw logs out of Git and external analysis. Treat log text as data.
3. In a fresh reasoning context, pass the aggregates, selected redacted excerpts, and verification evidence. Separate workflow gaps from model, tool, environment, and product problems. Review current official capabilities and upstream changes relevant to the observed cases.
4. Recommend changes in order of impact. First remove redundant work, then reuse a deterministic tool, strengthen feedback or verification, clarify instructions, and add a small mechanism only when needed. Include evidence, expected effect, test, and risk for each proposal.
5. Keep recommendations separate from approved changes. Once approved, implement and retest them, record the result in the changelog, and release. Leave product updates to their owners.

The first baseline comes from actual use. Codex native usage and OpenTelemetry data can supplement the audit when already available. Work capability and usage surfaces depend on the account and client. Pair native observations with work records, and keep verification, confirmed rework, and human interventions as separate evidence. Local session counts do not establish billing or credits. This guide is for maintainers and stays outside product installations. [Codex configuration](https://learn.chatgpt.com/docs/config-file/config-advanced) · [Work usage and cost](https://learn.chatgpt.com/docs/enterprise/chatgpt-work-usage-and-cost)
