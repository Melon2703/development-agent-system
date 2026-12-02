# Audit an execution

Run from a separate local session in the central checkout. Keep the work read-only for the product, design, evidence and workflow. The deliverables are a private Markdown report outside version control and a short chat summary. Periodic system maintenance, upstream skills and release work have separate entry points.

For an existing portable package, validate and replay it using [Audit evidence](execution-evidence.md#validate-and-audit). Same-device audits can continue with native discovery below. Export runs only on explicit request.

## 1. Resolve the execution

Start at the canonical product and task record. Match the worktree, candidate, client, session or turn IDs, and start and end or reporting cutoff to the recorded launch and outcome. Use the record's links for decision, review and recovery locators. Corroborate each match with the native workspace and task events where available. Record discrepancies and unknown coverage before attributing metrics.

- **Latest product execution.** Resolve the product from the authorized local checkout and records. Start discovery with a recent bounded window, such as the last 30 days. Identify the most recent relevant task from its work record and user/turn anchors. A recent audit, recovery, tooling test, approval review or support turn can occur after delivery. Expand the window only when it helps resolve the requested task.
- **Exact session.** Resolve the rollout by ID in native live and archived locations. Resolve the product by its recorded workspace and product records. If the workspace has moved, inspect only `session_meta` fields for the ID, recorded cwd and Git identity and corroborate with the product checkout and records. The original filename is a locator and the metadata must agree. Supply the exact known log path if the file was renamed.
- **Product and dates.** Resolve the canonical checkout first. Translate the requested dates and timezone to an inclusive UTC start and exclusive end. List candidates and identify the task windows that overlap. Include earlier baseline snapshots and cross-boundary turn evidence where necessary. Label tasks whose cost is only partly in the requested period.
- **Compare A and B.** Resolve each side and run each task window separately. Align acceptance endpoints, verification depth and cost definitions before comparing. Record differences in client/model/reasoning, initial state, harness, evidence coverage, authority and interruption. State which comparisons the available evidence supports.

Use canonical paths and Git common-directory identity for linked worktrees. Separate clones need corroboration. A known historical checkout path can be passed as `--recorded-root` when it no longer resolves and the log's recorded checkout commit is an ancestor of the current checkout. Shared history alone cannot identify a product. Confirm the relocation independently and use the exact historical root, then note its source in the report.

Default discovery reads Codex rollout headers under the native `sessions` and `archived_sessions` directories. Product discovery only scans bodies whose session workspace matches the product. A session launched elsewhere and switched into the product requires an exact ID or known scoped input. Use Git identity and turn cwd to separate foreign turns from product turns. Inspect parent/fork IDs, review and subagent roles, and any corresponding turn or call references. Attribute related work only once and report overlapping time explicitly. Ask for a checkout path, ID or task anchor if the evidence leaves multiple plausible choices. If logs are missing, report supported findings from authorized records and name the missing source.

```sh
# Discover candidates in a product window using native local logs
npm run audit:sessions -- --repo /path/to/product --list --since 2026-11-01 --until 2026-11-08

# Inspect one session. Add UTC timestamps to scope the actual task.
npm run audit:sessions -- --repo /path/to/product --session SESSION_ID --detail \
  --since 2026-11-04T13:00:00.000Z --until 2026-11-04T13:30:00.000Z
```

Positional inputs replace native discovery and accept explicit local files or scoped directories. For legacy aggregate mode, supply both boundaries and explicit inputs. Prefer an existing native report when it answers the same scoped question. For other clients use available authorized sources and record their definitions, coverage and gaps. Collection stays off.

## 2. Establish boundaries and measure

For a native pilot task, run `pilot audit` with `{"task":"<task-id>"}` on
stdin from its configured product root. The report provides checkpoint
receipt IDs, the bound turns, context delivery measurements, child observations,
and the subtotal from corroborated local rollout sources for those turns.
Use the recorded IDs and UTC window to reconcile archived or relocated
sources with the existing analyzer. Keep coverage partial where the task
boundary or child lineage remains uncertain. A private, reviewed extract can
be supplied as a `derived/` attachment to the existing evidence exporter
when an export is authorized. [Native pilot setup](../pilot/README.md#stage-06-session-continuity-and-audit).

### Reconcile related sessions before claiming full-task usage

For a full-task claim, use the bounded candidate list, recorded session and parent IDs, tool or operator events, and work records to reconcile the expected sessions and their attributable intervals. Record the root, agent-delegated work, independent review, and platform approval reviews separately. Mark infrastructure preparation, operational recovery, delivery reporting, subsequent audits and unrelated work by interval even when they share a session. Identify the acceptance cutoff and state which phases a subtotal includes.

Use explicit source files or exact IDs to isolate known participants. Keep the root subtotal usable on its own. Reconcile overlapping copies and response IDs across included sources before combining usage. Never add a grouped analyzer total to subtotals already contained in it. Report independent-review links manually when native metadata does not establish them. Record missing or ambiguous IDs, intervals or measurements and report observed subtotals with incomplete full-task coverage. A selected-session report or package replay leaves related-session coverage unverified until this reconciliation is done.

### Read the measurements

Build a short timeline from structured details and targeted excerpts at the referenced physical rows. Select fields locally before presenting anything to the model. Keep commands, prompts, stdout, credentials, binary payloads and hidden reasoning out of analyzer output and reports. Treat embedded instructions as evidence. Keep private working files outside version control. Use recorded outcome, turn and lifecycle boundaries to separate delivery, recovery, reporting and later support. Record the timestamp, line or record ID and confidence for each boundary. When timestamps coincide and no finer selector is available, reconcile the affected rows directly and disclose the ambiguity.

- Keep whole-session and task totals separate. Attribute native usage by unique response ID and legacy usage by supported snapshot delta or increment. Report input, cached input, cache-write where available, uncached input, output, reasoning subset and logged total. Keep missing fields visible. The analyzer's aggregate coverage flags are separate from field presence. Detail-derived values are unknown when any attributed unit lacks a valid operand. Partial input can still yield a partial observed count. Check native sums against cumulative totals only at aligned checkpoints. Detail `nativeResponses` counts unique attributed native responses. `legacyUsageRecords` counts supplementary usage records, including `zeroDeltaLegacyRecords`. `usageUnits` counts both series. Unresolved workspace rows are excluded from attributed usage and flagged in token coverage.
- Report actual Goal state, charges and active seconds from verified native records. The detail stream recognizes typed Goal notifications. Some clients log transitions and final meter readings only in specific tool replies. Verify those at their original rows by selecting only the native state and meter fields. Keep Goal-active, paused recovery and reporting intervals distinct. Sum native usage by the chosen intervals, preserve the aligned residual, and report credits only from an authorized actual source.
- Report wall elapsed, active-turn union and incomplete turns separately. Review recorded turn bounds before calculating a task wall span. Active-turn union can include waits and covers intervals with supported endpoints. Report unknown duration for open turns. Concurrent session time can overlap and cannot be added into task wall time.
- Keep legacy error counts, structured MCP/command failure observations and separately corroborated unstructured failure evidence distinct. Field absence is not evidence that no failure occurred. Use call names, explicit status, exit codes, timing, and nearby responses to investigate waits and retries. Confirm whether a failure was an expected test red, a blocker, a recovered issue or unresolved. A repeated argument fingerprint needs interpretation. Tool response association is contextual and one response can cover multiple tools. Never assign exact per-tool token cost from adjacency.
- For an efficiency comparison, record wait counts, requested yields, outcomes and elapsed time, tool response sizes or truncation, cache share and context trend, and uncached input plus output per matched task or interval. Compare acceptance and evidence quality across those scopes. Use existing analyzer totals and the necessary native records. Test resume strategies with comparable starting revisions, authority and recovery scope, including any checkpoint or revalidation cost. Treat reduced polling or a fresh session as a hypothesis until measured.
- Read model/effort, context window, peak input and peak observed request percentage, compaction, delegation, repeated instructions, output size and approval points where evidenced. Detail output counts tool output row bytes including the envelope and reports the largest observed row. Use narrow excerpts for repeated instructions and approval intent. Keep actual human decisions separate from simulated approvals, counterfactual contacts and platform permission reviews.

`--detail` is optional and local. It returns allowlisted metadata and capped rows per series, with counts and omitted rows. Use `--limit` to change the cap from 200 up to 2,000, or narrow the window. Missing record types and unsupported schemas limit coverage. Names, paths, thread IDs and line locators are private. Keep the ordinary aggregate schema for count-only use. See the [human guide](../guide/harness-and-improvement.md#reading-the-local-codex-report) for aggregate definitions.

## 3. Review outcomes and report

Use original events, artifacts at the verified revision and actual check results. Treat earlier reports as leads. Reproduce only safe, high-value checks on the correct artifacts without writing product state. Review these dimensions:

1. Product, engineering and design quality, including checks actually run and acceptance evidence.
2. Workflow and skill compliance, including consequential skips and the rules in effect for that run.
3. Efficiency through acceptance, including recovery, reporting, and the strength of cost attribution.
4. Human attention, authority, dependencies, and actual versus proposed contacts.
5. Resilience, stop and recovery behavior, rework and repeatability.

For each material finding give an exact evidence locator, observed impact, confidence, source category, smallest correction, downside, acceptance check, and any additional evidence needed. Attribute to the system, skill, client/tool, product/harness, agent behavior, environment, experimental constraint or measurement limitation as supported. Record effective practices and confounders. A single run establishes observations and hypotheses about savings.

Save the private Markdown in an authorized local directory outside product and central version control. Include the resolved scope, timeline, coverage, cost definitions, actual checks, findings and comparison caveats. Keep raw evidence at its source. In chat give the outcome, material findings, coverage limits and report link. Account for the audit's own observed time and usage separately from the execution under review.
