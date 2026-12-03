# DAS execution harness

The 22 stage contracts under `pilot/stages/` bind the original routing rows, applicable methods, artifact requirements and handoff authority. The [workflow router](../workflow/README.md) and original pinned skills guide product work.

## Private semantic path

The integrated launcher uses Codex 0.173.0 with the existing 0.172.0 checkpoint and hook contract. The private profile uses native hooks and three semantic operations. Install outside the product tree in an owner-controlled runtime. Use `pilot private <runtime> init-native` and `client-config` from the product root with a dedicated Codex home, separate home and reviewed Node executable. Verify effective permissions, tools and hook trust on that target before work.

- `select_stage` requires the stage. An optional objective or existing-product focus can refine the request. Natural greenfield and existing-product requests enter Product Framing and Feature Intake. Selection by itself conveys no authority for other assignments.
- `get_context` requires the listed artifact kind. It returns one page of an exact assigned input, starting with page one. The default stage context contains scoped previews and current obligations.
- `report_outcome` requires the outcome and its substantive fields. Use it for interpretations, decisions, facts and results. DAS binds the session, turn, selected prerequisites and exact revision internally. An MCP acknowledgement confirms schema validation. The hook reports whether persistence was confirmed, rejected or awaits an exact display. Continue using the last confirmed state when the hook's result is unavailable.

The hooks deliver verified pinned instructions and companions as the applicable methods become known. They restore pending context after native resume or compaction. A normal final Grilling reply can persist an entire formatted frontier through Stop. An owner may answer any subset in ordinary language. Quote only what the current response explicitly answers and keep the other questions open. Final confirmation, approval of exact revisions and consequential successor work continue to require owner authority.

The checkpoint binds contextual candidates discovered from the request to current accepted producers, dependency checks and exact revisions. Ambiguous or outdated candidates leave affected decisions open. Independent assignments use the appropriate separate native scope. The V1 fact-lookup profile provides fresh, read-only child context after an exact owner grant. Diagnosis and repair have separate authority.

The private core keeps work, artifacts, decisions, authority and evidence in the existing checkpoint and archived generations. The writer bounds contention, reads current state while holding the lock and publishes atomically. Replay protection remains in the state engine. The Node diagnostic adapter can observe a scoped failing test with exact file, tool, assignment and turn identity. Ordinary work may use other formats, with verification limited to observations the current adapter can substantiate. Instruction delivery and procedural evidence are tracked independently.

For Figma work, present exact file and node references and let the owner inspect or edit independently. Recheck the current scoped revision when dependent work resumes. Revision changes and edits do not create acceptance. Code Connect mapping and external publication retain their own authority and verification requirements.

## Internal interfaces

- `lib/contracts.mjs` loads strict version 1 contracts and computes their digests. `requiredMethods(contract, track, facts)` returns direct original bindings for known triggers. Method evidence references establish exact local file bindings in the fixtures. The recording API can bind scoped fixture observations. Native method execution and evidence attribution remain held.
- `lib/state.mjs` exposes pure `createState(config)`, `inspect(state, thread, intent, observations)` and `transition(state, event, channel, contracts, observations)`. Inspection returns a scoped view or proposal. An applied transition returns the next checkpoint and receipt. A rejected transition leaves the prior state intact.
- `lib/checkpoint.mjs` provides `initializeCheckpoint(root, config)` and `openCheckpoint(root, config)`. Both return `read()`, `inspect(thread, intent)` and `apply(event, channel)`. Use an existing canonical absolute local directory for a disposable pilot. The writer reads current artifact bytes and applies the transition under the same lock. Recheck referenced files at the point of use because they remain externally editable.
- Configuration binds project, candidate digest, owner and mode. Fixture mode additionally binds a fixture ID. An event binds its ID, project, mode, task, expected checkpoint revision, type and typed data. Task preparation binds the contract digest, track, depth, scope, lane and exact input. A UX task links the accepted Product Framing producer and exact brief. Candidate mode holds owner and runtime events pending a verified controlling surface.

## Lifecycle

| Disposition | Allowed changes |
| --- | --- |
| Awaiting launch | An exact fixture-owner grant reserves one operation. A fixture runtime start consumes it and binds a fresh thread and first turn. Owner can decline or cancel. |
| Running | Submit scoped results, open a bound owner question, or report a failed check. Owner can decline or cancel. |
| Waiting for owner input | Exact fixture-owner answer returns the same task to authorized work. Owner can decline or cancel. |
| Waiting for acceptance | Exact fixture-owner acceptance records the chosen route. Exact revision feedback returns to the same task. Owner can decline or cancel. |
| Recovering | Retry a scoped correction within the contract limit. Owner can decline or cancel. |
| Blocked | Fixture-owner recovery of missing Framing evidence requires the exact prior blocked result and current evidence. Owner can decline or cancel. |
| Completed, declined or cancelled | An outstanding bound runtime turn can report its end. Any successor uses a separate task ID and launch gate. |

Runtime activity is independent. Same-task resume requires an idle or interrupted prior turn, the running disposition and a fresh turn ID on the same thread. Acceptance after an interrupted turn holds. Contracts propose the next assignment or record feedback. Technical planning based on unresolved UX is limited to invariant behavior. A feasibility assessment retains the exact UX draft.

## Checkpoint and authority limits

The local control directory holds one versioned and checksummed checkpoint. Publication uses an exclusive writer directory, a same-directory temporary file, file flush, rename and directory flush. Matching event ID, channel and canonical payload return the original receipt. A conflicting replay or stale revision fails. An interrupted writer prevents mutations pending independently verified recovery. A validated checkpoint remains readable for diagnosis. Stale locks and corrupt or missing checkpoints hold pending recovery.

The checkpoint is bounded to 64 tasks, 4,096 applied events and 4 MiB. Artifact observations are limited to local regular files up to 1 MiB each. The store assumes cooperative access on a local filesystem. Its checksums and channel arguments provide consistency within a controlled driver. Equivalent OS-user privileges remain outside that model. Stage 02 uses in-process fixture authority and local subprocesses for checkpoint verification. Retention, migration, projection, native owner and runtime attribution, and native reconciliation remain later-stage work.

## Offline recording

Enable recording when initializing a fresh pilot checkpoint by including `recording: true` in
the configuration. Stage 02 checkpoints continue to use their original interface. The option
is part of the checkpoint identity. There is no in-place migration. Keep legacy work notes
and trackers as the canonical homes for their existing decisions. The owner can review
adoption and migration after the pilot. Figma and tracker IDs are locator-only in this API,
with readback unavailable.

The checkpoint is authoritative for the managed lifecycle, new pilot decisions, result
submissions, fixture observations and exact acceptance. Canonical artifact bodies and
pre-existing human-authored decisions remain in their product-owned sources. Each operation
returns a compact receipt with its stable record ID, checkpoint locator, UTC timestamp and
revision. Replaying the same operation and normalized payload returns the original receipt.
A changed payload under the same operation ID or a stale new operation fails. Use a new
checkpoint per fixture namespace. The existing 64-task, 4,096-event, 4 MiB checkpoint and
1 MiB per-artifact limits apply. A recording-enabled event is also limited to 24 KiB and
512 canonical JSON values or containers.

### Agent submission

Call `store.record({ kind, operation, task, expectedRevision, binding, content })` with
plain JSON data. The driver owns the project root and configuration. `binding` refers to
the current thread and turn. Code validates it against the assigned task and generates
the record identity, time, ordering, scope, candidate and contract bindings. Source and
output references use the Stage 02 `{kind, path, revision, sha256}` format with `basis`
for selected UX. Code reads and hashes the current files under the canonical project root.
Comparison against the earlier recorded result derives the output change list. It covers
the scoped output references and their bytes at recording time.

- `decision` content takes `scope`, `question`, `alternatives`, `recommendation`,
  `reasons`, `proposedOutcome` and typed local `sources`. Optional `locators` take
  `{tool: 'tracker', id}` or `{tool: 'figma', id, node?, revision?}`. A proposal opens a
  bound owner question. In fixture mode the separate owner `answer` event binds the
  operation ID in `request`. It supplies the exact `response` and either a `choice`
  from the proposed alternatives or a `disposition` of `deferred` or `declined`.
  `rationale` is optional and the view reports its absence as “not supplied”.
- `result` content takes the Stage 02 result fields except `binding`, plus
  `decisionRefs`, `blockers`, `handoff` and optional `observation`. Use decision
  operation IDs for confirmed decisions in this task. A ready result that declares a
  material decision requires one. For Framing readiness for UX, use `outcome: 'ready'`
  and `routes: ['brief_for_ux']`. Readiness opens the original exact artifact acceptance
  gate. Owner acceptance can propose the next assignment and its separate launch gate.

### Fixture observations and generated view

The fixture driver supplies `fixture_observe` through the Stage 02 fixture-runtime
channel. The event data contains `binding`, `environment` (a scoped identifier),
`target` (canonical SHA-256 of result content before adding `observation`),
`methods` and `checks`. Methods carry their pilot method ID, activation, read and
applicable companion coverage, and an exact output reference. Checks carry the allowlisted
tool `node-test` or `review`, the observed exit code and exact output reference. The
result points to the observation by operation ID. The test runner's exit and captured
output are fixture driver inputs. A ready result requires a passing observed test, no
failing observed check, and complete required method coverage. Partial coverage or
absence holds readiness and stays distinct from native evidence, which is unavailable.

Run `store.renderRecord(taskId, { after, limit })` for a Markdown view. It defaults to
the first eight records. Use the emitted checkpoint revision to continue. A view can be
regenerated from the validated checkpoint and current file readback. It includes
decision and result links plus scoped evidence; raw tool output remains in its source.
Only the checkpoint is published. Rendering does not touch a tracker, work-note file
or any other output path. A writer interrupted around publication holds mutations and
dependent inspection pending reconciliation. Diagnostic readback can show a complete
previous or committed revision. Changed evidence or artifacts appear as stale and hold
dependent pilot activity. Fixture authority remains confined to the fixture checkpoint.

Use the existing [portable evidence procedure](../maintenance/execution-evidence.md)
to attach a deliberately scoped view when an offline audit needs it. Native metrics
and token coverage remain with the existing maintenance tools. This API makes no
native calls, executes no submitted commands, and copies no raw logs into records.
A supplied environment label and fixture channel describe scripted provenance within
the test driver; the local process and files share the original cooperative trust model.

From the candidate root run `node --test tests/pilot*.test.mjs` for pilot verification and `npm test` for full regression coverage.

## Offline task execution

Initialize a fresh recording checkpoint with `execution: { runner: '<sha256>' }` in its
configuration. The trusted local fixture driver passes `{ runner: '/absolute/path/to/check.mjs' }`
as the third argument to `initializeCheckpoint` or `openCheckpoint`. The path identifies
a standalone, driver-owned Node test module outside the product. Supply its exact SHA-256
in the configuration. The fixture driver controls the module, checkpoint configuration,
and fixture owner and runtime channels.

- `store.prepare({ task, thread, intent, assignment })` reads the current binding and
  classifies only the provided structured intent. Use `thread: null` for an unbound
  request, with `{ kind: 'new_task', entry: 'greenfield' }` or
  `{ kind: 'assigned', stage }`. The assignment uses the existing stage, objective, scope,
  track, depth, input and lane fields, with optional predecessor and boolean method facts.
  Preparation identifies direct product-local originals against the reviewed lock and
  reports path, exact bytes, digest and applicable companion locators. Instruction
  locators are relative to the harness checkout. Method and artifact locators are relative
  to the product. A locator conveys availability. The agent must read the appropriate
  original to EOF and satisfy its operation-level requirements.
- `store.methods(task, binding, facts)` checks conditional method availability for the
  active bound turn. Classify `materialDecision` and `materialDomainChange` from the
  actual operation. `nativeRequired: true` holds the operation. Include
  `content.methodFacts` in an execution-mode decision submission so the writer can gate
  the decision on the declared triggers. Fixture evidence still represents scripted
  observations of method coverage.
- `store.check(submission, methods, fixtureRuntimeChannel)` takes the existing result
  submission and scripted method coverage rows. The driver supplies the check observation.
  For a ready result the API runs the pinned Node test with fixed arguments, a four-second
  deadline and bounded output. The module reads absolute output paths from
  `DAS_PILOT_OUTPUTS`. It runs in a disposable directory with Node permissions restricting
  filesystem reads to the bound files and scratch directory, and preventing filesystem writes
  and child launches. The module must be trusted and offline. One pre-spawn resource failure
  can be retried. A missing runner holds, and an interrupted run requires reconciliation.
  Non-ready route results report the check as inapplicable.
- A passing check records the exact result and opens the existing acceptance gate.
  Fixture-owner acceptance chooses the route. `store.next(task)` returns a scoped
  disposition or proposed assignment with the exact handoff and separate launch gate.
  A stale input identifies the producer and holds dependent work. Fresh scripted starts
  recheck the digest-bound inputs and methods before consuming the one-use grant.
- A schema, artifact or objective failure reports the evidence and remaining same-task
  correction allowance. Retry through the existing bound `retry` event. Two corrections
  are available, and a repeated identical failure stops earlier. Check output stays in
  content-addressed local files under `.das-pilot/`. The observation and result are
  committed together in the checkpoint. An interrupted publication can leave an
  unreferenced log and holds writes pending reconciliation.

The existing checkout CLI accepts one JSON object on stdin for `pilot prepare`,
`pilot methods`, `pilot status`, `pilot next`, and `pilot record`. Each request
includes `config` and, respectively, `request`, `task/binding/facts`,
`thread/intent`, `task`, or `submission`. Use the fixture driver API for check
execution, owner events and scripted starts. The legacy distribution excludes the
development pilot and its fixtures. Native owner response attribution, method execution,
and client launch remain held.

## Stage 05 Codex candidate

The native path uses a fresh version 2 candidate checkpoint. Existing Stage 04
checkpoints retain their schema, fixture channels and two-attempt policy. The
candidate does not write hook configuration, grant trust, or open a Codex session.

### Setup and entry points

From the canonical product root, run the checkout's `bin/cli.mjs pilot init-native`
with one JSON object on stdin. Supply `config` with `enabled: true`,
`recording: true`, `mode: "candidate"`, `native: "codex-0.172.0"`, the existing
`project`, `owner` and `candidate` bindings, and `execution: { "runner":
"<sha256>", "path": "<absolute owner-pinned Node test module outside the product>" }`.
Use the same pinned offline runner contract documented above. Initialization fails
if a checkpoint already exists. Neither the agent nor a check submission selects
a command or changes the runner binding.

In an explicitly authorized fixture, review and add one project-local command hook
for each of `SessionStart`, `UserPromptSubmit`, `Stop` and `SessionEnd`. Each calls
`/absolute/node /absolute/harness/bin/cli.mjs pilot hook codex-0.172.0` from the
product root. Set `timeout` to five seconds. Keep native configuration, review and
trust in Codex. The hook never reads transcripts. The stdin timeout is three
seconds, and the hook accepts at most 64 KiB of JSON. If Codex skips a hook,
DAS cannot manufacture the missing observation. An active turn without a known
Stop holds a later prompt for reconciliation. Session records retain the latest
non-null transcript locator for their bound task. A missing locator leaves the
previous one intact. SessionEnd records closure without completing or
interrupting the task.

On the first nonblank line use `stage: product-framing` or `stage: ux-definition`.
An optional second line `scope: <scope>` or `task: <task>` narrows the selection.
The remaining text is the user's objective. An explicit selection takes
precedence over the recommended stage. Other known stages are held outside the
pilot. Without a selector, the existing structured `prepare` intent handles
natural-language proposals. Retain an existing task until the user makes an
explicit bound decision. Preparation and selection supply no launch authority.

- For native `prepare`, `methods`, `status`, `next` and `record`, keep the same
  request shapes and omit `config`. The native `check` takes only `{ submission }`
  and invokes the checkpoint's pinned runner. Use `pilot native-status` with
  `{ request: { task } }` or `{ request: { thread } }` for the current revision,
  binding and owner command. Operation receipts may be historical, so consult
  status before acting on a replay.
- In a manually opened independent session, the user says `Start` or
  `Начинаем` to launch a unique pending assignment prepared in that session
  or identified by its selected scope or task. DAS binds that already-open
  session. `I accept` or `Утверждаю` accepts the one current validated result
  in the bound session. Case and surrounding whitespace are ignored. Technical
  fallbacks remain available as `launch: <task> <revision> <prepared-digest>`,
  `accept: <task> <revision> <outputs-digest>`, and
  `answer: <task> <revision> <question-id>` with the exact choice or answer
  on its next line and optional rationale after a blank line starting with
  `Rationale: `. `revise` uses the acceptance target and
  feedback on the next line. `cancel` and `decline` use task and revision followed
  by a reason. A correctable hold can expose `correct: <task> <revision>`.
  Missing Framing evidence can expose an exact `recover` target and accepts a
  typed local evidence reference on the next line.
  Only actual UserPromptSubmit events on the configured hook path carry these
  actions into state. Decision, artifact acceptance and launch remain distinct.
- For a natural-language answer, the hook captures the exact wording and gives
  the agent a reference to the observed message and pending question. Use
  `pilot record` with `submission` containing `kind: "answer"`, the usual
  operation, task, revision and binding, and `content: { request, message, choice }`
  for a decision choice. An explicit deferral or decline uses `disposition`
  instead of `choice`. A generic question needs only the two references.
  `rationale` is optional. Submit only when the message answers the question.
  DAS validates the observation and records its wording from the checkpoint,
  independently of the agent's structured interpretation. Unrelated messages
  remain unanswered when the agent makes no interpretation submission.
- Use `revisit` on a newly prepared assignment linked to the current accepted
  iteration. Use new draft artifact paths. Accepted outputs are retained under
  digest-addressed paths in the existing checkpoint directory, verified by
  `pilot accepted` with `{ task }`. An abandoned draft leaves the prior
  acceptance applicable. New acceptance holds consumers of a mismatched exact
  revision, while prior acceptance records and snapshots remain available.
- A structured `check` returns the actual pinned-runner outcome before acceptance.
  Stop checks the freshness of the pending receipt and continues at most once
  after an actionable check failure. Discussion and owner waits end normally.
  Acceptance renders an editable prompt using the recorded handoff. The owner
  opens the next session manually and the new selector is evaluated against
  current prerequisites before any separate launch.

### Verified scope and holds

The new tests synthesize Codex payloads and run local Node checks. They do not
establish live hook invocation, context consumption, identity or tool veto.
Prompt provenance relies on the reviewed hook path in the cooperative local
same-user model. A process with equivalent OS privileges can impersonate that
path. The routine agent CLI accepts proposals and checks without accepting
native-authority fields.

The packet records attempted context delivery. Unchanged turns emit no context,
and changed facts emit a delta. Resume prepares restoration on the next prompt.
A compaction SessionStart restores the bound task immediately from checkpoint
references, including any pending decision. The next unchanged prompt does not
repeat that packet. The wire does not identify distinct identical
start events within the same generation, so those events are deduplicated.
Method facts distinguish unknown from false. Verified local pins expose
originals and companions. Required method execution or complete reading still
needs independently observed coverage. The native readiness check supports
[scoped greenfield Grilling evidence](../workflow/setup/clients.md#observe-grilling-in-codex-cli-01720).
Other required methods remain held until supported observations are available.
The existing offline fixture channels remain isolated.
External locator readback, Desktop, other clients and session orchestration
remain held.

## Stage 06 session continuity and audit

The adapter also reads the Codex CLI 0.172.0 command-hook schemas for
`Interrupt`, `SubagentStart` and `SubagentStop`. Point these project-local hooks
at the same command as the Stage 05 hooks if the owner enables and trusts them.
Select child roles with the native `agent_type` matcher. Use a timeout of up
to three seconds for `Interrupt` and `SessionEnd`. The adapter can process
existing version 2 checkpoints. Audit coverage begins with the new observations
and any recoverable earlier records.

- Resume on the same native thread. A reported interruption or missing turn
  closure holds the next managed turn. After checking the status of prior
  side effects, artifacts and children, the owner can send the exact
  `reconcile: <task> <revision> <previous-turn>` from `pilot native-status`.
  It retains the task and launch grant. A new prompt arriving before Stop
  holds that prompt while the previously bound turn can still report its exact
  Stop. SessionEnd preserves the task disposition and records the last known
  turn, child relationships and transcript locator coverage. Close and reopen
  through native resume. Keep the task held if the original thread cannot be
  resumed or its identity is uncertain.
- A compact restore attempts one delivery per distinguishable SessionStart.
  Audit records its generation, payload fingerprint and bytes. The pinned
  wire has no unique compaction ID for identical callbacks within a turn.
  Unchanged ordinary prompts reuse the effective packet.
- Codex groups spawned threads under a shared `session_id`. The `agent_id` and
  `turn_id` identify the child and its own turn. SubagentStop can supply the
  immediate parent's transcript locator. A unique matching locator supports
  that relationship. Child start/stop observations leave the parent turn,
  scope, outcome and runtime settlement unknown where evidence is absent.
  A related child can hold continuation, automatic correction and acceptance.
  The child hook emits an empty response on success.

The [existing delegation policy](../workflow/policies/context-and-task.md#supervised-tasks)
governs preparing a proposal and obtaining a separate launch grant before
any native launch. Record the objective, exact inputs, expected result and
checks, dependency or independence, and access and write boundaries in the
authorized work record. Once a child has been observed, the owner may attach
that record in the bound parent session with
`child: <task> <revision> <agent-id>` and a JSON object on the next line. The
object has `scope`, `lane`, an `authorization` evidence reference to the
prior owner grant and its scoped assignment, `inputs` with one to eight
exact typed references, and `disposition`. Use `active`, `unknown`,
`proposal`, or `failed`. The last two require an `evidence` reference to
the scoped outcome and settlement readback. DAS checks the referenced local
bytes and records the owner's attestation. Child outputs remain proposals
subject to the parent task's ordinary review and exact acceptance.

Run the private audit from the connected product checkout.

```sh
printf '%s\n' '{"task":"framing"}' | node /absolute/harness/bin/cli.mjs pilot audit
```

Read `coverage` and `participants` before comparing costs. The report combines
checkpoint receipts with the existing native analyzer on demand. It measures
observed native usage and unique responses in the exact selected turns, within
the launch and acceptance or reporting window. Without an owner-scoped child
assignment, a child usage row also needs a matching native root turn and
corroborated log lineage. Per-session rows already contribute to the grouped
subtotal. Missing sources, missing turn attribution, unsupported log data,
unrecorded waits, actual human turn counts and billing can leave the totals
partial. The report contains private paths and IDs. Use the
[existing private audit and evidence procedure](../maintenance/execution-audit.md)
for retained or archived sources and explicit export.

Stage 06 verification uses synthetic callbacks and local rollout fixtures.
Native invocation, trust, prompt consumption, child settlement and completeness
remain unverified. The hooks have no session or worker launcher. Observation
cannot veto native delegation or establish independent method coverage.

## Stage 07 workflow assignments

The checkout CLI loads all 22 frozen stage IDs. Select a stage using `stage: <id>` in the first nonblank line of an owner prompt. An optional `scope: <id>` or `task: <id>` on the next line binds that selection. The stage packet points to the scoped procedure, pinned original methods and applicable companions, and the adjacent outcome codes. The frozen procedure governs judgment, operational permissions, evidence and method use.

The expanded assignments use `mode` and `prerequisites` alongside the existing assignment fields. A prerequisite has an exact `artifact` reference, `readiness` of `draft`, `ready` or `approved`, and either the managed `producer` or, for an existing approval, an exact local `evidence` reference. Include `input` in the prerequisites. Use the applicable mode and include additional dependencies that the assignment actually consumes. An existing approval must cover the recorded use. Prepare in the session where the owner will confirm that evidence with the exact `inputs:` action. For UX Definition, use `inputEvidence` when the existing approved product brief has no managed predecessor. This acknowledgement has its own receipt. Give the owner the separate launch action for a manually opened session once all bindings are current.

`next` returns the recommended route and exact result source. If the owner chooses another stage, prepare it against its own prerequisites and link the current predecessor when the choice uses that handoff. An unresolved design decision, missing prerequisite or stale producer holds affected work. Repeat an accepted stage as a separately selected revisit with a new task ID. The prior accepted iteration stays current until its replacement is accepted.

Use `methods` to resolve operation-specific facts and pin the required originals before the operation. Unknown facts remain open. The check reads the actual local refs and uses the pinned Node runner where the selected verification requires it. Browser observations, Figma skill use, nested invocation, independent review, publication and delivery follow the original method and authority rules. The local check records observed scope. A local readback establishes byte identity. Native method claims still require supported provenance.

### Figma prototype review

At a reviewable Figma UI boundary, submit the exact file/node links, scoped local evidence, review brief and known gaps in the result's `review`. Include its evidence reference with the result evidence. Use a retrievable native revision where available. Otherwise keep a scoped snapshot and use its SHA-256 as the fingerprint. Capture the material states and properties required for the decision and record the capture steps, scope, time and any limits using the [artifact-state policy](../workflow/policies/artifact-state.md#revision-binding).

```json
{
  "links": ["https://www.figma.com/design/EXAMPLE/Prototype?node-id=1-2"],
  "binding": {
    "type": "native_revision",
    "revision": "actual-revision",
    "scope": "Reviewed prototype states and applicable components",
    "capture": "Scoped official retrieval and recorded checks"
  },
  "snapshot": { "kind": "evidence", "path": "evidence/prototype.json", "revision": "capture-1", "sha256": "<sha256>" },
  "capturedAt": "2026-11-27T12:00:00.000Z",
  "brief": "Compare the two variants against the agreed decision criteria.",
  "gaps": []
}
```

When `pilot check` returns the pending review, show the clickable node links, revision or fingerprint, brief, gaps and exact `review:` action from `pilot native-status`. End the turn. The owner inspects the prototype and may edit it directly or use Figma Agent. Wait for the owner to return control. In that same task, the exact `review:` action opens a scoped readback turn. Retrieve the current evidence through an authorized official method, recheck the constraints, and submit the current result again. If any material facet is missing, hold the affected gate. The checkpoint retains prior capture bytes. When the candidate changes, show the revised candidate and end the turn for fresh human review. When the recheck matches, present the explicit `accept:` action for that current result. Only that bound owner action accepts it. Use a distinct launch grant for follow-on work. Keep independent authorized assignments moving when their bindings do not consume the prototype.

Stage 07 used local fixtures for capture, direct edits and owner prompts. Live Figma retrieval, feature capability, native hook delivery and reviewer behavior are unverified. The checkpoint verifies local evidence identity and exact owner action binding under the existing cooperative model. A real scoped readback and approved client access are required before relying on a mutable Figma locator.
