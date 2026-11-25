# Development Agent System — Upgrade and Implementation Assignment

## 0. Mission and execution mandate

Upgrade the existing `development_agent_system` repository into a lean, portable, maintainable development toolkit for a solo product builder. It already contains a modular, artifact-dependent workflow. This is an implementation assignment, not a request for another architecture proposal or a new methodology written from scratch.

The intended operating model is:

- **ChatGPT Work:** interactive product, UX, visual and technical conceptual work; research; writing and maintaining agreed specifications and decisions.
- **Codex:** repository-aware technical investigation, engineering planning and execution, implementation, Figma MCP operations, testing, verification and maintenance.
- **Figma Agent:** optional specialist for genuinely open-ended visual questions; the human chooses among consequential visual alternatives.
- **Human:** provides ideas, constraints and feedback, makes consequential decisions and approves material outcomes. The human is not a documentation author or a manual workflow administrator.
- **The toolkit:** coordinates the tools and delegates specialized work to the most appropriate existing capabilities, without introducing competing sources of truth.

Optimize for accepted product quality, cost of reaching an accepted result, low context usage, low AI-credit usage, reliability, portability and minimal operational burden. Existing files and external frameworks are both open to improvement or replacement. Do not preserve an internal procedure merely because it already exists. Do not adopt a third-party capability merely because it is popular.

**Think thoroughly before changing anything.** Inspect the live repository, verify external dependencies, identify conflicts, design the upgrade, and review the plan against the requirements below. Then implement it. After implementation, perform a separate critical review of the entire affected system, execute the relevant checks, immediately fix every safely resolvable issue, and repeat the affected checks. Do not stop after writing recommendations or listing fixable problems.

Make routine implementation decisions independently within scope. Ask the human only about consequential unresolved decisions, permissions, destructive changes, or incompatible requirements that cannot be safely resolved. Do not fabricate approvals, access, test evidence or successful remote operations.

All resulting toolkit documentation, templates and agent instructions must be in English.

## 1. Inspect the actual repository and protect the baseline

Use the local project root provided to this Work conversation. Read its current `AGENTS.md`, router, all stage and policy files, and any new files that were added since the previous migration. This is a whole-system upgrade, so a complete initial inspection is justified; future product agents should not need to repeat it.

The last reviewed snapshot had:

- `AGENTS.md` and `workflow/README.md`;
- 22 stages under `workflow/stages/`, including `product-framing`, `ux-definition`, `visual-direction`, `engineering-contracts`, `work-scope`, `compare-ux`, `select-ux`, `foundations`, `components`, `visual-exploration`, `construct-experience`, `review-experience`, `prepare-design`, `validate-experience`, `stabilize-system`, `implement-behavior`, `integrate-experience`, `verify-release`, `connect-components`, `reconcile-design-code`, `feature-intake` and `maintenance`;
- five policies: `artifact-state`, `context-and-task`, `parallel-work`, `search-and-reuse` and `verification`;
- historical inputs in `archive/`.

Treat that list as a navigation aid, not as a guarantee of the live directory state or a requirement to preserve the exact number of files. Inspect actual Git status, history, branches, remotes, ignored files, existing skill installations and configuration. Do not overwrite uncommitted user work. Preserve the historical migration materials and an identifiable baseline revision before modifying the active workflow. If the project is not yet a Git repository, initialize it on an appropriate default branch after checking that it is not part of an existing repository. Prepare a suitable `.gitignore` and inspect the staged contents for secrets, credentials, local metadata, private product data and unnecessary generated files before creating a baseline commit. Keep the baseline even though no comparative experiment with it is requested.

Create an internal implementation plan that identifies: existing guarantees; genuine gaps; proposed changes and deletions; selected upstream capabilities and their dependencies; expected files; migration and installation strategy; update semantics; testing and rollback strategy. Check the plan for complexity, duplication and conflicting ownership. Keep this plan lightweight and outside the persistent product workflow; do not ask the user to approve it merely because planning is complete.

## 2. Preserve guarantees, not the current implementation

The following are required outcomes of the upgraded system. The agent may simplify or replace the implementation if it preserves these guarantees:

- Readiness is based on actual scoped artifacts, revisions, approvals and access, not rigid stage numbering. Routes cover success, feedback, blocked and terminal outcomes.
- Keep durable canonical decisions and exact references; chat history is not an essential dependency. Retain the distinction between draft, ready, approved, blocked, stale and superseded. Never inherit approval silently onto a materially changed revision. Preserve scoped invalidation and the ability for unaffected work to continue.
- Maintain a single cross-track work record per scope (or equivalent existing tracker record), and one owner for each engineering task graph. Reference canonical content instead of copying it. Do not require a separate document for every artifact type.
- Preserve human control of consequential product behavior, UX, visual direction, architecture, shared contracts, material risk and release decisions; use bounded delegation for routine details.
- Resolve uncertainty in the cheapest medium that yields credible evidence. Compare known UX alternatives before imposing visual constraints; use functional prototypes when interaction requires runtime evidence. Use Figma Agent selectively for open visual exploration, not for routine Figma construction.
- Keep early design assets provisional. Stabilize reusable patterns after adequate experience evidence; do not force a complete design system before a meaningful vertical slice. Real-user evidence, where feasible, is distinct from AI critique.
- Support both Figma-first and runtime-first paths, including runtime evidence before Figma foundations when appropriate. Keep UI-independent engineering and design able to run concurrently once their own applicable contracts and scopes are approved. Permit incremental integration against agreed fixtures; distinguish fixture verification from real integration.
- Preserve search-before-create, exact Figma/code references, component reuse, design/code reconciliation and optional incremental Code Connect. Optional mappings must not block a release without a specific requirement.
- Preserve progressive disclosure: small root instructions, targeted stage/policy/artifact reads, no automatic loading of the entire workflow or capability catalog for a routine task.

Do not retain duplicated technical execution instructions once a suitable upstream method owns them. A stage should specify what is required, what is delegated, the boundary, evidence, approvals and routing. The delegated method should explain how to perform specialized work. Retain concise domain-specific acceptance requirements even when delegating execution. Keep the system usable without an external skill wherever a safe native procedure is sufficient; block explicitly where a required capability is genuinely missing.

## 3. Verify and select upstream capabilities before integrating them

Use official documentation and primary upstream repositories, not descriptions from earlier chats or stale installation commands. Inspect actual `SKILL.md` files, metadata, companion references, scripts, plugin configuration, transitive skill calls, setup requirements, supported clients and licenses. Record upstream repository, verified revision or version, exact capability name, supported environment and the reason for selecting it. Names below are candidates; verify their current names, behavior and availability rather than blindly installing them. If an upstream method has moved or changed, select the actual equivalent or retain a safe local procedure and explain the decision.

Use these primary starting points:

| Source | URL | Intended role |
| --- | --- | --- |
| Matt Pocock | https://github.com/mattpocock/skills | Core conceptual and engineering methods |
| Addy Osmani | https://github.com/addyosmani/agent-skills | API/interface design, quality constraints, browser verification |
| Figma | https://developers.figma.com/docs/figma-mcp-server/ | Official MCP and design execution capabilities |
| Superpowers | https://github.com/obra/superpowers | Independent review and execution discipline |
| Compound Engineering | https://github.com/EveryInc/compound-engineering-plugin | Durable learning capture, optional specialist review |
| gstack | https://github.com/garrytan/gstack | Optional exploratory QA and live design critique |
| OpenSpec | https://github.com/Fission-AI/OpenSpec | Reference for maintaining canonical requirements as changes accumulate |
| Spec Kit | https://github.com/github/spec-kit | Reference for setup, adoption and templates |
| Vercel Skills CLI | https://github.com/vercel-labs/skills | Existing installation/update/restore tooling |
| OpenAI Codex | https://developers.openai.com/codex/ | Current discovery, skills, plugins, repository instructions and client compatibility |

### 3.1 Selection and replacement policy

Select the smallest coherent set of capabilities that addresses real gaps. Mixing providers is explicitly acceptable; multiple competing lifecycle controllers or duplicate mandatory methods are not. For each selected method choose one of these dispositions:

- **Adopt:** use the original upstream capability unchanged, delegating the relevant specialized procedure to it. Remove redundant local implementation instructions.
- **Conditional adoption:** install or expose the capability only for the scope that needs it, with explicit triggering conditions and compatible boundaries.
- **Borrow a principle:** incorporate a concise idea into an existing policy when installing a whole framework or dependent skill would be disproportionate. This is not an installed skill or a claim that the upstream implementation is being used.
- **Defer or reject:** explain the concrete reason, such as duplication, unsupported tooling, excessive overhead or conflicting ownership.

Do not fork or manually edit third-party skills. Do not copy their full contents into stage files. Do not invent a new skill manager, TDD skill, general code review skill, Figma API guide or orchestration engine when a suitable existing implementation is available. Do not create speculative custom skills before actual use reveals an unmet recurring need. If a third-party skill cannot respect required boundaries, use a compatible lower-level capability or an explicitly documented fallback rather than silently overriding its mandatory instructions.

### 3.2 Integrate the following methods where they add value

| Area | Primary approach | Integration boundary |
| --- | --- | --- |
| Product and UX conceptual work | Matt's grilling and documentation-aware grilling methods | Trigger for consequential unresolved decisions, not for every small request. Preserve stage outputs and human decisions. |
| Domain modeling | Matt's domain-modeling method | Agent maintains glossary and relevant ADRs only as needed; no competing domain documents. |
| Module architecture | Matt's codebase-design method | Deep modules, small interfaces, seams and existing conventions; consequential architecture stays approved. |
| External/shared API contracts | Addy's API/interface design method | Use when boundary complexity warrants it, not for every private function. Retain the workflow's contract approvals and revisions. |
| Quality constraints | Addy's constraint-driven development method or current equivalent | Prefer executable checks and CI where applicable. Do not impose a universal technology stack. |
| Engineering task decomposition | Matt's to-tickets or current equivalent | Use for complex scopes within the approved engineering lane. Respect producer/consumer boundaries; do not force every engineering unit to include UI. |
| Implementation | Matt's TDD and suitable implementation method | Behavior through public interfaces, incremental verification and meaningful tests. One primary TDD methodology. |
| Complex parallel execution | Matt's implement-spec or current equivalent, only if compatible | Delegate an approved bounded engineering task graph, not the whole product lifecycle. Verify issue, Git and integration side effects before enabling. |
| Figma operations | Official Figma skills and MCP | Delegate native construction, library operations, design-to-code and Code Connect. Preserve product/design decisions and system acceptance requirements. |
| Independent review | Matt's code review in a fresh context where warranted; selected Superpowers practices or capability | One review owner, risk-based depth, no competing full execution lifecycle. |
| Runtime/browser verification | Addy's browser-testing method or equivalent plus available browser/test tooling | Verify actual behavior, console, network, responsive states and visual evidence; choose tooling appropriate to the stack. |
| Debugging and maintenance | Matt's debugging and architecture-improvement methods as applicable | Use targeted methods for actual defects and drift. |
| Durable learning | Compound Engineering learning-capture principle; optional compatible upstream skill | Save consequential learning as a test, constraint, contract, ADR or concise reference; no mandatory retrospective on trivial work. |
| Exploratory QA | gstack or equivalent only if targeted checks leave a meaningful gap | Not a default full framework installation. |
| Evolving requirements | OpenSpec delta-spec principle | Update canonical current behavior; do not require historical change records to reconstruct it. A full OpenSpec migration is out of scope unless separately justified and approved. |

Matt is the preferred starting provider, not an exclusive vendor or a proven universal winner. Addy complements rather than duplicates Matt. Do not install full Superpowers, Compound Engineering, gstack, ECC, Spec Kit or OpenSpec by default. If a self-contained capability from another source is genuinely superior for a particular need, it may be selected and documented. No synthetic comparative benchmark is required now: the current workflow has not yet been exercised on a real product.

### 3.3 Resolve client differences and external side effects

Work and Codex must be able to consume the same approved artifacts from the local product repository. Verify skill discovery and invocation separately for each client. Do not assume that installing Codex skills exposes them to Work. When Work cannot natively discover a conceptual skill, use a supported installation or explicitly load the same upstream instructions from a controlled local reference, provided the license and dependencies permit it. Do not maintain a second edited copy. The workflow must still support conceptual work when an optional method is unavailable.

Review Matt's current repository-setup capability, if needed. Reuse existing issue tracker, glossary, ADR and project documentation conventions. Do not allow setup to overwrite `AGENTS.md`, create competing records, duplicate artifacts or impose an unrelated tracker. Never require the human to manually set up each skill in each product.

External capabilities do not grant permissions. Git commits, branches, worktrees, merges, issue creation/closure, PRs, Figma publication and other mutations must respect the assigned write boundary and explicit or standing authorization. Do not publish, merge or release merely because an upstream procedure says to do so. A full external executor must be compatible with the work record, task tracker, revision/invalidation and integration ownership. If not, leave it optional or blocked and use the lower-level methods.

## 4. Implement skill installation, reproducible updates and capability routing

The user must be able to pull upstream improvements without manually editing, copying or reinstalling individual skill files. This is a core acceptance requirement.

Prefer the existing Vercel Skills CLI for selective, project-local installation, update and restore where it reliably supports the required behavior. Use native plugins when their integration is better suited to the capability (in particular the official Figma plugin/MCP), rather than building wrappers around everything. Verify actual commands and options against current official documentation and test the chosen version; do not assume an old `npx skills` command or lockfile format is still valid. If the CLI cannot satisfy an essential requirement, use the simplest supported alternative and document why.

Design a minimal dependency manifest or use an existing standard if sufficient. It must distinguish desired provider/skill selections, required companion dependencies, optional capabilities, client targets, installed/locked revisions and native plugins that are managed separately. Do not duplicate the same metadata across multiple manually maintained files. Keep provider integration guidance concise and load it only when needed. Avoid enabling an entire catalog for convenience: skill discovery metadata also costs context.

Provide a documented, executable **one-command update** for the selected managed skills in the relevant repository. It must pull the current upstream versions of the selected dependencies, update required companion files and lock information, detect renamed/removed skills, conflicting installations or unsupported clients, and run structural/compatibility checks automatically. If an upstream update breaks a required invocation or contract, report the specific incompatibility and retain or restore the last usable installation; do not silently declare success. Do not automatically add new skills simply because an author publishes them. Newly relevant capabilities can be selected as a deliberate toolkit change.

Keep these two operations distinct:

- **Update:** intentionally obtain newer upstream versions and record the resulting resolved revisions. The user should not have to edit a pinned commit manually. This is a one-command operation, not unattended production mutation.
- **Restore:** reproduce the last recorded compatible installation on another device or clean checkout, without silently resolving newer versions.

Use the upstream tool's lockfile if suitable. A pin is for reproducibility, not a permanent freeze that prevents convenient upgrades. If locks, integrity hashes or a verified revision require supplementary metadata, keep it minimal and automatically maintained. Prefer safe staged updates or an equivalent rollback mechanism. Make operations idempotent where practical. Do not claim that a native plugin can be locked or updated by the same command unless verified; document its actual separate lifecycle and any manual authentication.

Clarify the update scope explicitly: a central toolkit update may change the default distribution for future installs, while independent product repositories keep their recorded versions until a user or agent intentionally upgrades them. Provide a straightforward one-command managed dependency update per installed product, and a documented way to upgrade the toolkit snapshot separately. Do not mutate every unrelated product automatically. Avoid a central live symlink or hidden dependence on another repository's latest files. If a supported simpler distribution mechanism offers equivalent isolation, update convenience and portability, prefer it.

Detect potential duplicates between project-local and global/plugin installations where discovery allows it; otherwise document the manual check. Never remove user-managed global skills without permission. Do not assume a skill's script is safe because it comes from a popular repository: review selected executable content, dependencies, licensing and permissions before running it. Do not expose secrets or download/run unrelated code. Record unverified remote behavior as a limitation.

## 5. Refactor the workflow using the selected methods

Apply actual changes to the existing stage/policy files, not just an advisory integration catalog. Use the following as a change map; merge, rename or simplify files if it is genuinely beneficial and all references are updated.

| File or area | Required improvement |
| --- | --- |
| `product-framing.md`, `ux-definition.md` | Conditional critical interviewing and domain terminology; challenge consequential assumptions, reuse known evidence, ask only unresolved questions, record agreed outputs. |
| `visual-direction.md`, `work-scope.md` | Work leads conceptual visual direction and scope; preserve human approval and cheapest credible evaluation route. |
| `engineering-contracts.md` | Work leads conceptual architecture/specification with the human; Codex investigates code, feasibility and implementation details. Delegate applicable architecture/API/domain methods; define project quality constraints and independently approvable boundaries. |
| `work-scope.md`, `parallel-work.md` | Separate cross-track coordination from internal engineering task graphs; explicit delegation, integration owner, disjoint write targets, controlled Git boundaries and stale-input handling. |
| `implement-behavior.md` | Replace generic engineering execution guidance with conditional upstream methods, incremental behavior verification and bounded implementation autonomy. |
| Design construction, normalization and library stages | Delegate Figma technical procedures to official methods; keep accepted UX, minimal provisional foundations, reuse, design quality criteria and human visual gates. |
| `integrate-experience.md` | Preserve partial/fixture and real-integration distinction; use relevant Figma-to-code and engineering capabilities. |
| `connect-components.md` | Delegate technical mapping; preserve stable component prerequisites, mapping scope, publication authorization, evidence and nonblocking optional mappings. |
| `verify-release.md`, `verification.md` | Risk-based independent review, actual runtime/browser evidence, executable quality constraints, revision-specific results and rechecking fixes. |
| `maintenance.md`, `reconcile-design-code.md` | Targeted debugging, drift repair, canonical specification updates and conditional durable learning capture. |
| `feature-intake.md`, router | Explicit routine/standard/major routing with no unnecessary documents, repeated discovery or formal reviews. |
| `artifact-state.md`, `context-and-task.md`, `search-and-reuse.md` | Preserve source-of-truth, approval/invalidation, progressive disclosure and reuse; adjust only where needed for delegated execution and lightweight routing. |
| `AGENTS.md` | Keep concise, with accurate routing and essential conditional capability references; do not turn it into an index of every skill or an implementation manual. |

Keep a single canonical set of instructions per responsibility. If capability guidance needs a separate integration reference, link directly to the relevant section from its stage. Do not make every task read the entire capability manifest or all integration files. Distinguish scope-level stages and their routing from specialized execution methods. Do not duplicate human gates inside multiple layers.

## 6. Make daily execution proportional and agent-owned

### 6.1 Three levels of work, with separate verification risk

Define the smallest applicable path in the router and feature intake. These are execution depths, not three new workflows or a requirement for separate files:

- **Routine:** bounded copy changes, straightforward fixes or local changes under existing authorization. Reuse relevant context and approvals, record intent compactly, execute and verify the affected scope. No new PRD, formal task graph or unrelated Figma work. Escalate if a consequential change is discovered.
- **Standard feature:** qualify existing artifacts, resolve only material gaps, approve changed behavior/scope/contract as needed, execute applicable design and engineering steps, verify and update canonical knowledge.
- **Major:** new product, major journey, significant system change or architecture change. Apply the full relevant reasoning, evidence, dependency, integration and approval discipline; parallelize only ready independent work.

Verification risk is a separate dimension: a tiny authentication or payment change may need enhanced review even though its scope is small. Use local checks and self-review for low risk, fresh-context independent review for meaningful or risky changes, and applicable specialist checks plus real integration evidence for critical security, payments, data integrity, migrations or other high-impact areas. Where a separate reviewer or required evidence is unavailable, state the limitation and follow the applicable gate rather than falsely claiming independence. Avoid automatic expensive multi-agent reviews for trivial changes.

### 6.2 No manual specification writing

Work and Codex create, update and maintain all needed product documents, UX specifications, technical specifications, engineering plans/contracts, glossary, ADRs, tasks, work records, approvals records and evidence summaries. The user communicates naturally, gives feedback and approves decisions; never instruct the user to fill in a template, write a spec, manually synchronize records or prepare engineering tickets. Record approval only after the human actually grants it or within a verified standing delegation. Do not invent missing requirements to make a document look complete.

Conceptual work is interactive when meaningful uncertainty exists. Agents should inspect available context first, ask the highest-impact questions, explain trade-offs and recommend a direction, then write approved decisions to the canonical artifacts. Reopen only affected decisions when evidence changes. Avoid transcribing conversations into permanent docs.

### 6.3 Canonical state and durable learning

Retain one scope-level work record with artifact versions and cross-track bindings. If a ticket graph exists, reference its canonical tracker instead of duplicating every ticket. Product/UX specifications describe current intended behavior, not an accumulation of obsolete delta notes. Update canonical specs after accepted behavior changes and preserve history in Git or linked decision records. Keep actual code behavior, visual intent and verification evidence distinguishable.

At the end of significant work, check for new durable learning. Capture it in the cheapest effective form: regression test, automated check, contract, glossary entry, ADR or short existing reference. Skip if there is no meaningful new learning. Do not update global instructions for a one-off mistake.

Quality constraints must be appropriate to each product and, where feasible, mechanically enforced through its tests, CI, linters or equivalent. Never weaken checks, remove failing tests, substitute fixtures for required live evidence or bypass gates merely to achieve a passing result. Changes to constraints require the appropriate authority.

## 7. Implement portable distribution, new-project setup and existing-project adoption

Keep `development_agent_system` as an independent canonical Git repository. Each product must remain a separate independent repository, not a nested product directory inside the toolkit. The toolkit must not contain real product source code, project-specific execution state or credentials. Installed products must not require access to this Work conversation or a sibling toolkit checkout during normal work.

Prefer a versioned snapshot of the existing `workflow/` tree in each product, keeping relative links intact. Preserve the existing root `AGENTS.md` discovery convention. An example target layout, not a mandate to create every file:

```text
development_agent_system/          # Canonical toolkit repository
  README.md                        # Human-facing quick start
  AGENTS.md                        # Short agent entry point
  workflow/                        # Distributable router, stages and policies
    integrations/                  # Targeted capability guidance, if needed
    templates/                     # Minimal reusable templates
    setup/                         # Setup/adoption procedures
  distribution/                    # Dependency/installation metadata, if needed
  scripts/                         # Minimal install/update/validate entry points
  tests/                           # Structural and installer checks, if useful
  archive/                         # Historical source materials; not installed
```

```text
some-product/                      # Independent Git repository
  AGENTS.md                        # Product-specific rules plus workflow routing
  workflow/                        # Installed, identifiable toolkit snapshot
  .agents/skills/                  # Where supported; selected managed skills only
  docs/                            # Product-specific decisions and work records
  src/                             # Only after needed
  tests/                           # Only after needed
  <installation/lock metadata>     # Actual supported names and locations
```

Choose a minimal versioning mechanism (release tags, explicit version and/or commit identity) with an unambiguous installed version. Keep a short changelog or equivalent release notes. Do not maintain conflicting version values manually. Do not implement a custom package manager.

### 7.1 New product installation

Provide a small executable installer or equivalent supported command with a new-project mode. It must work from a fresh directory, install only distributable methodology and selected capabilities, initialize or extend the root entry instructions, record versions, and validate the result. Do not scaffold a framework, backend, database, dozens of empty files or a sample product. Create product artifacts lazily through the appropriate stages.

Document the exact end-user flow: create an independent product folder/repository; install the toolkit with the appropriate capability selection; create/open a local project in ChatGPT Work pointing at that product root; start greenfield product framing; then open Codex in the same repository when execution is ready. Provide short ready-to-use English starting prompts for Work, Codex engineering and Codex design, and a resume prompt for subsequent sessions. Do not require the human to copy context between sessions. Work reads the root instructions explicitly when automatic discovery is not guaranteed.

### 7.2 Existing product adoption

Provide a safe adoption mode for an existing repository. Inspect current instructions, code, docs, tracker, tests, skills and Figma references as relevant. Preserve existing files, conventions and Git history; detect conflicts before writing. Merge or propose a scoped merge of existing `AGENTS.md` rather than overwriting it. Do not erase unrelated skills, work records or project-specific instructions. Support existing artifacts as equivalents where their scope, revision and approvals actually fit.

The adoption agent should initialize only the necessary work record and identify gaps relevant to the next change. Do not re-run greenfield discovery or rewrite the entire historical product spec. Route to the appropriate feature-intake, maintenance or other ready stage. Installation and adoption should be repeatable without accumulating duplicated instruction blocks or resetting state.

### 7.3 Templates and updates

Provide only useful templates for frequent agent-produced outputs: work record, product brief, UX spec, visual brief, engineering plan/contract and work scope, combined or omitted when appropriate. Derive fields from actual stage output contracts. A template is not a required new file if an existing artifact already satisfies the contract. Keep work record fields aligned with current `artifact-state.md`, including exact revisions, approval scope, dependencies, ownership, evidence and blockers.

Provide an explicit workflow snapshot upgrade path that preserves product-specific state and instructions, checks for local modifications and incompatible artifact/schema changes, and never silently overwrites them. It can be a small documented or automated process, not a complex migration engine. Together with the one-command managed skill update and reproducible restore in Section 4, this must make upkeep simple on multiple devices. Provide a quick-start guide with the actual tested commands, prerequisites, expected files, safe update and recovery instructions.

## 8. Set up GitHub portability

The desired central remote is a **private** GitHub repository, preferably named `development-agent-system` (reuse the existing intended remote if already configured). Keep central methodology independent of individual product remotes. Preserve the initial baseline commit and make the upgrade a separate identifiable commit or series of coherent commits.

Check GitHub access, current account, repository ownership, existing remotes and available tooling. If authorized access to the intended account is available, create or connect the private repository and push the appropriate reviewed commits. Never create a public repository, overwrite an unrelated remote, force-push, expose credentials or use an unverified account. If remote creation or push is blocked by authentication, permissions or required human confirmation, finish all local work, record exactly what remains and provide the minimal verified commands/steps to complete it. Do not claim a remote exists until confirmed.

Ensure a fresh checkout can restore the toolkit and its managed capabilities through the documented process. Product code, project documents and work records belong to their respective independent repositories. Native plugin installation, Figma and Codex/Work authentication, local runtime dependencies and credentials may require device-specific setup; document what is actually required and never commit tokens or secrets. Include licensing/attribution obligations for any redistributed third-party material. Exclude historical/archive files from product distribution, and inspect them before any central remote push.

## 9. Validate, critically review, correct and revalidate

This is not a comparative agent benchmark. The previous workflow has not been used on real products; do not spend resources benchmarking the old implementation or invent success-rate improvements. Real-world evaluation belongs to subsequent product usage. The current assignment does require meaningful structural, installation, compatibility and scenario checks.

### 9.1 Structural and installation validation

Implement or reuse a lightweight validator for actual file links and anchors, stage IDs, referenced policies, routing destinations, artifact producer/consumer identifiers (where mechanically determinable), version metadata, managed skill references and installation integrity. Do not build a generic workflow engine just to validate prose. Distinguish machine-checkable facts from judgment-based routing checks. Check for duplicate canonical instructions, unreachable routes, unintended circular prerequisites, undefined outputs, invalid approvals and accidental removal of valuable baseline guarantees.

Test using isolated temporary directories, not live product repositories. Exercise a clean installation, repeated installation, adoption with existing instructions and unrelated files, conflict handling, restoration, managed updates (including dependency failure or incompatibility), and the workflow snapshot upgrade path. Where possible use actual pinned upstream installation/restore in an isolated environment; use local fixtures for controlled failure cases. Verify that selected skill dependency closure and required references are available, and report any client/tool limitations that prevent end-to-end testing. Test script failure exits and preservation of existing files. Do not use a real product or Figma library as a destructive test target.

### 9.2 Scenario walkthroughs

Walk through each scenario using the implemented files and their actual references, not an idealized flow from this assignment. Check what each agent must load, the produced artifact/approval, next ready stage, blockers and permitted side effects. Fix any discovered routing or ownership inconsistency.

1. Greenfield product: Work creates product/UX/visual/technical artifacts interactively; human approves; Codex receives the appropriate files without chat history.
2. Unresolved UX alternatives: static or runtime comparison, human selection, scoped invalidation and no premature design-system stabilization.
3. Runtime-first interaction-heavy feature: functional evidence before visual finalization; route back if behavior is invalidated.
4. Parallel design and UI-independent engineering: independent approved contracts, scoped task graph, isolated writes, fixture work where allowed, real integration and review.
5. Routine change: no unnecessary spec, tickets, full design loop or costly reviews; relevant checks still run.
6. Existing product adoption: current instructions, docs and unrelated skills remain intact; existing artifacts satisfy eligible prerequisites; next feature can start.
7. Small but high-risk change: risk-based review still applies, and no missing evidence is falsely accepted.
8. Complex delegated engineering execution: one task tracker, compatible worktree/merge authority, external executor cannot bypass workflow approvals or own the full product lifecycle.
9. Figma construction, productionization and Code Connect: correct official capability selection, precise references, stable mapping prerequisites and nonblocking optional mappings.
10. A decision changes mid-execution: dependent revisions are marked stale and unaffected lanes continue; explicit rebind/rebuild and verification before resumption.
11. A third-party skill updates or is unavailable: one-command update or restoration, compatibility check, fallback/blocked path, no manual rewriting of upstream files.
12. A fresh device: clone or restore using the documented steps, with authentication and unsupported client requirements clearly separated from Git-managed content.

### 9.3 Independent critical review and correction

After completing the changes, re-read the resulting system as if you were a fresh agent with no knowledge of this conversation. If independent reviewer context or subagents are available, use one for the system-level review; otherwise explicitly perform a separate review pass and do not label it independent. Check particularly for:

- unnecessary abstractions, extra catalogs, redundant skills, instructions duplicated across stage and skill, and excessive initial context;
- conflicting approvals, skill side effects, competing task graphs, stale revisions, unsafe parallel writes and routes that re-enter a full workflow unnecessarily;
- misleading automation claims, unverified commands, missing companion dependencies, update/restore inconsistency, incompatible client discovery and hidden reliance on the central checkout;
- accidental requests for the human to write specifications, fill templates or synchronize state;
- regressions in greenfield, runtime-first, brownfield, routine and critical paths;
- security, licensing, portability, secrets, Git safety and preservation of existing files.

Fix all safely resolvable findings immediately. Re-run affected automated tests and scenario checks. Do not leave a known fixable defect in a recommendations list. Escalate only genuinely unresolved decisions or missing access. Record what was executed, what was only inspected or walked through, the actual results, and any residual blockers. A structural or scenario check is not proof of real-agent performance.

## 10. Completion criteria and final report

The assignment is complete locally when the actual repository contains a coherent upgraded workflow, concrete capability integration and minimal distribution tooling, and the following are satisfied or explicitly reported as blocked:

- Current workflow guarantees survive the upgrade; duplicated procedures are removed or reduced where upstream methods are adopted.
- Work leads conceptual work; Codex leads technical investigation and execution; all documentation and records are agent-authored, while consequential approvals remain human-owned.
- External capabilities have verified triggers, dependencies, ownership boundaries and fallback behavior; no forked or manually modified upstream skills are required.
- Selected managed dependencies can be updated with one command and restored reproducibly on a clean installation. Actual plugin exceptions are documented. Failed compatibility checks are visible and do not silently replace a working setup.
- New and existing product repositories can install the toolkit without nesting products inside the central repository, overwriting user files, or needing this chat.
- Routine work remains lightweight; major work retains the necessary decision and verification gates. Verification depth is appropriate to risk.
- Canonical state, cross-track dependencies, quality constraints and durable learning do not create unnecessary duplicate artifacts.
- Structural validation, safe installation/update/adoption tests and scenario walkthroughs have been performed, findings fixed and affected checks repeated.
- The central repository has identifiable versions and is ready for private GitHub distribution; remote status is verified or the exact remaining access step is documented.
- All permanent instructions are concise, English, navigable and self-contained for future agents. Historical handoffs are not required reading.

Deliver the implemented files in the local project, not just in the chat. Keep the final report concise but concrete: architecture and file structure; what was retained, removed, replaced or deferred and why; exact chosen skills and upstream revisions; actual installation, update, restore and validation commands; Git commit/remote status; tests and scenarios with outcomes; fixes made during review; remaining limitations and any actions genuinely required from the human. Include the next minimal steps for starting a new product and adopting an existing one.

Do not implement a sample tourism product, create Figma diagrams, run an artificial old-versus-new benchmark, or build a general orchestration service. Do not promise future execution. Finish the work that can be completed in the current assignment.
