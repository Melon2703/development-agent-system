# Client and tool setup

Use the product repository and its work record in any environment with the required access. Open `AGENTS.md` explicitly when the client has no verified instruction discovery. Inspect available tools and controls. Read managed originals at the product-local links in the stage. Check any upstream-required invocation against the current client using the [shared loading rules](../integrations/methods.md#activate-a-required-skill).

## ChatGPT Work

Open a local project for the product folder and ask Work to read `AGENTS.md`. Check access to the linked product originals and any required official tool.

Eligible accounts expose hosted subagents. Verify that a delegated task can reach the specific inputs and tools it needs, especially local files and browser sessions. Choose the available model or reasoning level in the composer when user action is needed. Apply the [supervised task boundary](../policies/context-and-task.md#supervised-tasks) when continuing or opening a new chat. For cross-device or cross-client continuation, check project access separately from conversation access and resume from the work record. See [subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents), [model controls](https://learn.chatgpt.com/docs/models), and [projects and chats](https://learn.chatgpt.com/docs/projects).

## Codex

Install DAS in the product root, run `./das-codex`, review the hooks in Codex's native trust prompt, then exit and run `./das-codex` again. Describe the product work in plain language. Run `./das-codex --login` if Codex needs a ChatGPT sign-in. There is no separate Pilot setup in the normal workflow.

The launcher keeps the normal user Codex configuration outside this session. It starts the supported native Codex binary with a restricted project profile, an allowlisted environment, and a private directory for hooks, runtime and checkpoint. It supplies the product root's `AGENTS.md` and the workflow hooks deliver the applicable pinned skills. Read applicable nested `AGENTS.md` before editing in a subdirectory. Project Codex configuration is kept separate and remains available to other clients. The launcher holds startup if Codex loads unexpected configuration or a different MCP inventory. Before hooks are trusted, the initial session has no access to product files or MCP tools.

Use the native model picker or `./das-codex --model <model> --effort <level>`. Use `./das-codex --resume` to resume the latest session under the same mode. The launcher reapplies the current DAS permission profile on resume. Use `./das-codex --doctor` to inspect the effective profile and native hook trust without making a model call.

### Native approvals

The engineering profiles use Codex 0.173.0 with the human approval reviewer. The agent can use `request_permissions` for scoped project writes and eligible reads under the owner's home. Choose the current turn for a one-time grant. DAS blocks requests that overlap protected storage or credentials, use broad path syntax, write outside the project or request unscoped network access. Broad command escalation stays disabled. A recursive native sandbox denial also protects private storage during an approved grant. The initial hook-review session and the Figma and lookup profiles keep their restricted startup policies.

The command proxy has its own destination policy. This layout uses the verified registry, source and documentation destinations and keeps Docker sockets outside the grant. Native per-host review requires a separately managed network policy. Auto-review is available in Codex, but DAS routes scoped requests to the owner. Publication and production actions retain their workflow authorization.

### Scoped capabilities

- The default profile provides the pinned Node 24 LTS, npm and Corepack (including `pnpm` and `yarn`). Pin the package manager in `package.json` and use the project's lockfile. Install project tools as local dependencies and run them through package scripts or the package manager. Git uses Apple Command Line Tools or standard Xcode when available. Status, diffs and public remote reads work by default. For authorized staging and local commits, approve the native request to write the repository Git metadata for the current turn. The shell starts with an isolated tool home and cache and omits host package, Git, proxy and credential settings.
- The native proxy allows npm and Yarn registries, Node downloads, public GitHub HTTPS and release assets, Playwright browser downloads, and selected technical documentation. Exact allowed hosts are in `lib/engineering-environment.mjs`. Private package sources or authenticated Git operations need a separately reviewed channel. The shell supports TCP loopback development servers. Bind project servers to `127.0.0.1`. If macOS file watching reports `EMFILE` under the sandbox, use the project watcher’s polling mode. For Next.js with Webpack, use `WATCHPACK_POLLING=true`. The supported client permits all loopback TCP ports when local binding is enabled, so keep privileged host services, including the Docker API, off TCP loopback while using this profile. Docker's Unix socket is outside the profile. For Docker-dependent checks, use an owner-operated disposable stack or an independently reviewed isolated runner.
- Routine local checks and native diagnosis can run in the default profile. Repair and consequential decisions retain their owner gates. When the workflow requires runnable or release evidence from an independently reviewed verifier, use that verifier. The built-in artifact check verifies readable output bytes. Playwright can install browsers and run HTTP tests in the shell. Chromium’s native macOS IPC can be blocked when Playwright launches it inside Codex. Use the scoped DevTools mode for interactive inspection and an independently reviewed runner for browser-based Playwright tests when Chromium cannot start.
- `./das-codex --browser <port>` enables the reviewed DevTools server for one approved local port. Use the same mode and port on resume.
- `./das-codex --figma` uses the official Remote MCP for an owner-reviewed file, session, and read-only query. Define that policy in the private runtime before opening the mode. Use `./das-codex --figma-login` when the official connection requires OAuth. Review the native hooks before using Figma. The existing review and acceptance rules still apply.
- `./das-codex --lookup` uses the approved read-only role for a fresh independent lookup when the owner authorizes the exact file. It has its own retained native sessions.

Launch commands attach no application state and accept only the documented options. Repository-local model, permission, hook or MCP overrides are outside the managed session.

### Execution harness maintenance

The following sections are operator references for existing checkpoints, verification and recovery. Ordinary product installation and startup use the steps above.

### Prepare an assignment in Codex

When preparation is in scope, run the hook's `prepare.argv` from the product root and pass one JSON object on stdin. Use the hook's `prepare.thread` as `request.thread`. For a new task, classify the request as `greenfield`, `feature`, `defect`, or `drift`. The corresponding stages are `product-framing`, `feature-intake`, `maintenance`, and `maintenance`. Ask for clarification when the entry is ambiguous. Use the selected stage's contract under `pilot/stages/<stage>/contract.json` in the package for its modes, prerequisites, and facts.

The following request prepares an existing-product defect using a local maintenance input. Replace the illustrative values with the current scope and observed input. Use the SHA-256 of the exact file bytes and repeat that artifact as the primary prerequisite. Set each fact from evidence and leave unknown facts unset.

```json
{
  "request": {
    "thread": "<prepare.thread>",
    "task": "inventory-duplicates",
    "intent": { "kind": "new_task", "entry": "defect" },
    "assignment": {
      "stage": "maintenance",
      "mode": "maintenance",
      "objective": "Diagnose duplicate items in the inventory report.",
      "scope": "inventory-report",
      "track": "existing",
      "depth": "standard",
      "lane": "main",
      "input": {
        "kind": "maintenance-input",
        "path": "README.md",
        "revision": "<current input revision>",
        "sha256": "<SHA-256 of README.md>"
      },
      "prerequisites": [{
        "readiness": "ready",
        "artifact": {
          "kind": "maintenance-input",
          "path": "README.md",
          "revision": "<current input revision>",
          "sha256": "<SHA-256 of README.md>"
        }
      }],
      "facts": { "unresolvedFailure": true }
    }
  }
}
```

A `waiting_launch` response contains the current `ownerAction`. Show it to the owner and end the turn. A `blocked` response identifies what to resolve before preparation can proceed. Report the blocker and its evidence. For example, a workflow-only installation cannot prepare an unresolved defect that requires the reviewed project-local `diagnosing-bugs` original.

For Verify release, use one exact build as the primary input. The approved `work-scope` artifact must record the release requirements as JSON. For example, an approved, bounded code-only scope might contain:

```json
{
  "version": 1,
  "scope": "inventory-report",
  "releaseRequirements": {
    "twoAxisReview": false,
    "devtools": false,
    "materialRelease": false,
    "validationRequired": false,
    "mappingRequired": false,
    "contractInputs": false,
    "independentReview": false,
    "userFacing": false
  }
}
```

Set every requirement from the approved scope. The artifact's `scope` must match the assignment. Preparation derives these settings from the exact approved bytes and rejects conflicting submitted facts. An existing prose-only scope needs an approved revision with typed release requirements before Verify release can be prepared.

The pinned Node runner can read the build through `DAS_PILOT_RELEASE_CANDIDATE`. A passing check leaves the release waiting for the owner. Use the exact `handoff:` command reported by `pilot native-status`, or use the same task, revision, and target with `deliver:` when the owner is authorizing delivery. The CLI records that decision and closes the gate. Actual delivery uses the authorized external channel.

When a check is stale, restore the exact pinned operands to reuse its receipt. If the candidate or runtime must change while acceptance is pending, use the exact `revise:` action with the current task, revision, and acceptance target, followed by feedback on the next line. Run a fresh check in the authorized turn. Changed prerequisites or contracts require a fresh prepared binding and launch grant.

### Install a reviewed private runtime

Use a reviewed DAS tarball and its published SHA-256 with Node.js 22.20.0 or newer, npm 11.4.2 and macOS arm64. Keep the new install prefix inside the owner-controlled private runtime and outside the product. Use the reviewed Node executable and npm's `npm-cli.js`. The new prefix must not exist. Its parent and the owner scratch directory must already exist.

```sh
test "$(shasum -a 256 "$DAS_TARBALL" | cut -d' ' -f1)" = "$DAS_REVIEWED_SHA256" || exit 1
tar -xOf "$DAS_TARBALL" package/bin/install-locked.mjs > "$DAS_OWNER_SCRATCH/install-locked.mjs"
"$DAS_NODE" "$DAS_OWNER_SCRATCH/install-locked.mjs" "$DAS_TARBALL" "$DAS_REVIEWED_SHA256" \
  "$DAS_PRIVATE_INSTALL" "$DAS_NPM_CLI" "$DAS_INSTALL_CACHE"
"$DAS_NODE" "$DAS_PRIVATE_INSTALL/node_modules/.bin/development-agent-system" --version
```

The installer verifies the archive again, runs `npm ci` against the packaged shrinkwrap in a staging directory, compares every dependency with the locked version, integrity and source, and checks the executable before publishing the new prefix. Review its `installation.json` alongside the candidate evidence. npm runs without lifecycle scripts and with empty user and global configuration. Supply a separate local cache path. The installer leaves executable selection, project checkpoint, Codex configuration and hook trust under owner control. If installation or activation verification fails, keep the previous selection and state. Run the supported checkpoint relocation or rollback separately if it was already explicitly authorized.

### Private semantic profile

Use the dedicated owner-controlled Codex home, private DAS runtime and separate product directory. Generate only the fixture or deployment configuration via the private `client-config` operation described in the installed DAS pilot guide. Inspect native MCP discovery before sending a user prompt. The profile sets `features.apps = false` as well as disabling plugins, agent network access, and additional agents. The authenticated Codex client can otherwise add its Apps catalog even when plugins are disabled. Only the two `semantic` MCP operations should be registered.

A semantic Grilling round restarts its labels at Q1. Oversize frontiers can be recorded in sequential portions of the same frontier. Keep the unasked and unanswered decisions open until the owner has answered them. The semantic runtime retains the exact exchanges and confirms their combined evidence with bounded references. The existing checkpoint storage and retention safeguards still apply.

For ordinary existing-product requests, Feature Intake resolves current approved references in the named product scope. Classification can supply a phrase from the observed request to disambiguate the scope or identify an earlier naturally created scope. Use the delivered artifact previews and request additional pages only for relevant inputs. If the scope or a current approval is unresolved, clarify applicability or report the affected blocker. A reported failure with an unknown cause goes to diagnosis before any repair is proposed or dispatched.

The owner reviews the exact UX result and approves its invariant behavior, settled selection if any, and explicit boundaries of open hypotheses. Independent execution requires its own launch authority. Investigate relevant authorized project facts through the existing product profile. If an original requires separately authorized fresh-context evidence, hold only the affected method branch while it is unavailable.

### Native local diagnosis and independent fact lookup

For a local, non-browser Maintenance diagnosis, use the reviewed engineering profile and an approved standalone Node executable that runs inside its product permissions. Resolve the method facts and read the pinned Diagnosing Bugs original and applicable companion before running the failing test. The engineering profile exposes the reviewed standalone executable as `node`. Run `node --test path/to/example.test.mjs` from the product root. The hook pins the executable and selects TAP for the one named test file. The trusted hooks correlate the actual tool call and a complete failing TAP result with the current assignment, turn and exact test-file bytes. Submit the diagnostic finding and follow-up checks through the existing outcome tool. The recorded failing feedback loop supports the finding. The finding and its causal interpretation come from the agent. Repair still requires separate authority.

For a Grilling prerequisite that requires a fresh independent lookup of a local fact, use the optional read-only profile. Supply `factLookup: {"catalog":"/absolute/path/in/the/dedicated/codex/home/models.json","sha256":"<reviewed catalog SHA-256>"}` to the private `client-config` operation. Use a fresh dedicated Codex home with a reviewed single-model catalog that declares `multi_agent_version: "v1"` for the intended model. Review and trust the generated hooks and verify the effective permissions before use. The product profile is read-only, with agent network, Apps, plugins and external MCP access disabled. Use one exact visible, non-hidden product file per grant. The owner can say `Authorize fact lookup in path/to/file`. Only the current grant permits one fresh native child for that file. Keep dependent questions and confirmation open until the child finishes and the hook verifies the exact returned bytes. Continue unrelated ready questions. The other profiles keep delegation disabled. If the available client or fact source falls outside this scope, keep the affected branch open.

Operations that require browser interaction, an external service, independent review or publication still require their applicable scoped evidence. A terminal result cannot stand in for any of those observations.

### Observe Grilling with the native hook contract

This adapter supports owner-decision rounds for greenfield Product Framing. Install the pinned project-local Grilling original. The owner can separately configure and trust the template's `PostToolUse` matcher for `Bash`, along with the existing prompt and Stop hooks. Use the exact task assignment and the same root session throughout the exchange.

1. After launch, read each assigned Grilling file in a separate one-shot Bash tool call. Use `/bin/cat '<absolute project-local path>'` from the product root, with normal POSIX single-quote escaping for any apostrophe. Return the complete output. DAS compares its bytes to the prepared pin. The stock original has no operational companion. Its picker metadata is part of the reviewed tree.
2. For each round, use `pilot record` with `kind: decision` and `content.methodStep: "grilling_round"`. Put the original's numbered questions and recommendations for the full current frontier in `content.question`, then send that exact text as the final reply. Once DAS observes it, the owner replies in ordinary language. The agent calls `pilot record` with `kind: answer`, the current request and message references from the hook, and `content.roundAnswers` mapping each clearly answered question ID to a distinct verbatim excerpt from the reply. Ask only about unanswered or ambiguous questions. DAS keeps the round waiting until every question has an answer. If the displayed text did not match, show the exact recorded question again before recording any answers. Up to seven rounds can fit in the existing result reference limit when no other decisions are referenced.
3. Write the method evidence as JSON with `version: 1`, `rounds` containing the ordered round operation IDs, `frontier: []`, `factLookups: "none"`, and `designTree` summarizing the settled tree. Record a separate decision with `methodStep: "grilling_confirmation"`, the exact report reference in `sources`, and `Confirm shared understanding` as one choice. Use the following question as the exact final reply, with the report's actual values.

   ```text
   Confirm shared understanding of the settled design tree in <path> @ <revision> (SHA-256 <digest>).
   ```

4. The owner can confirm the displayed report in ordinary language. Use `pilot record` with `kind: answer`, the observed request and message references, and `choice: "Confirm shared understanding"` for a clear affirmative reply. Ask for clarification if the reply is ambiguous. After confirmation, submit the report in `methods.grilling` with the round and confirmation operation IDs in `decisionRefs` on `pilot check`. A technical pass opens result acceptance. The owner approves the result and any successor launch separately.

`PostToolUse` corroborates the assigned file and full returned bytes. A single literal `cat` command or a supported `sed -n` range covering the whole file can provide the read. `Stop` corroborates the displayed question. `UserPromptSubmit` records the exact owner response. DAS verifies those claims without reading the transcript. It records read coverage and the observed interview separately from native picker activation. The owner confirms the semantic completeness of the tree.

Delegated fact lookup and other required methods remain held on this adapter. A Bash hook response has no process exit field or attestation of the intended test and implementation revisions, so even ordered output alone leaves settled-seam TDD held. Open-seam TDD also needs the original's nested Codebase Design action and independently observed coverage. This path grants no direct-verification exception. Apply the existing workflow rule and owner authorization where such an exception is available.

Offline fixtures cover package execution and simulated hook inputs. Live Codex hook delivery, Figma capability and readback, and native method provenance require separate verification.

## Claude Code

Open the product root and explicitly read `AGENTS.md` and its DAS links unless the effective instruction chain is verified. Before an upstream-required Skill call, check that the live client exposes `Skill` and resolves it to the exact installed original. A matching name or a tool declaration alone leaves exact resolution and complete loading unverified. Use a fresh owner-launched session for a standalone assignment. Reserve resume for same-task continuation and check worktree and tool-resource isolation separately. See [skills](https://code.claude.com/docs/en/skills) and [CLI options](https://code.claude.com/docs/en/cli-reference).

## Browser verification

Choose an available browser tool with lifecycle controls appropriate to the check. Before preflight or parallel verification, determine which session owns the browser process and data directory, how it stops them, and whether a later session needs either resource. A new tab or named browser context can isolate page state within a browser. Independent browser processes need distinct user data directories to avoid profile locks.

### Chrome DevTools MCP setup for Codex CLI

Check [Browser testing](../integrations/methods.md#browser-testing) before choosing a runner. Use this setup when the assignment requires Chrome DevTools MCP and you have authority for a disposable Chrome instance. The example pins 1.14.0, which supports Node 22.12+ in the 22.x line. DAS requires Node 22.20 or newer. Use an approved package source or an existing local installation. Check the package version and launch options on the current device.

With an existing stdio server named `chrome-devtools` using `npx`, start Codex from the product or disposable preflight directory with a one-run override. Retain existing tool approvals and managed settings. The example assumes the server launches its own Chrome and has no other required arguments. Preserve any required, compatible arguments for your installation.

```sh
codex -c 'mcp_servers.chrome-devtools.args=["-y","chrome-devtools-mcp@1.14.0","--isolated"]'
```

Codex CLI reads the user config from `$CODEX_HOME/config.toml` (default `~/.codex/config.toml`) and can read `.codex/config.toml` in a trusted project. The CLI override is scoped to that run. Use `/mcp` to check availability and inspect effective settings with native config inspection where supported. Use a fresh authorized server session for launch-option changes. Client-managed integrations may expose different configuration controls. Leave project and global settings alone unless the owner authorizes a persistent change. [Codex config layers](https://learn.chatgpt.com/docs/config-file/config-basic)

`--isolated` gives each launch a temporary Chrome user data directory that is cleaned up on browser close. Keep the browser launch free of a fixed profile path and attachment flags. For deliberate persistence, `--userDataDir` can point to a distinct authorized automation directory per concurrent browser. That directory persists after exit and needs an owner. `--autoConnect`, `--browserUrl`, and `--wsEndpoint` attach to a running browser whose process, profile, and shutdown remain under its operator's control. Use an authorized automation browser and endpoint. [Chrome DevTools MCP configuration](https://developer.chrome.com/docs/devtools/agents/get-started/configuration/) · [Advanced usage](https://github.com/ChromeDevTools/chrome-devtools-mcp/blob/main/docs/advanced-usage.md)

### Preflight and teardown

1. In an authorized disposable session, open a local fixture or blank page, verify a simple visible result, and close the test tab. A successful `close_page` can leave the initial page and Chrome running. End the owned MCP session through its supported client shutdown. Chrome DevTools MCP 1.14.0 handles stdio EOF with server shutdown. Check whether your client actually closes the server transport when the test session ends.
2. Verify the owned browser process exited and its temporary profile was removed using authorized process and file inspection. A successful server exit alone leaves browser teardown unverified. Launch a second disposable session and repeat the smoke. When concurrent verification matters, check that two independent MCP servers can open pages simultaneously with different browser processes and profiles. Shut down one and check that the other remains usable, then tear it down and verify its resources.
3. If the client cannot shut down the owned server or verify teardown, record the gap and ask the session owner to end the disposable client or gracefully quit its dedicated browser through a supported control. A profile-lock report identifies a resource conflict. Establish ownership independently before taking action on the holder. Use a separate isolated session only within the applicable [recovery authority](../policies/context-and-task.md#stop-and-continue) and retain any required approvals. Leave unknown or unrelated processes and profiles untouched.

## Figma

Connect the official plugin or remote MCP where supported and authenticate to the intended team. Where the surface exposes a required file-session control, create the file session before the first file operation and pass its ID on eligible calls. A returned node or attribution field alone leaves method coverage unverified. See [official setup](https://developers.figma.com/docs/figma-mcp-server/remote-server-installation/).

### Figma instruction conflicts

In the reviewed Codex Figma package 21.0.0, `figma-use` forbids the context call required by `figma-design-to-code`. Keep authoring and implementation scoped at handoff. If both rules govern a required call, hold that operation until the effective scope is resolved or a reviewed official version permits it. Endpoint access and prior exceptions cannot resolve the effective instructions. The owner can authorize a compatible route.

## Starter prompts

> Read AGENTS.md in this product repository. I authorize Product framing for a new product, or Feature intake if the product already exists. Apply the stage bindings, record the outcome and stop at the assignment boundary.

> Read AGENTS.md and [work record] in [project]. I authorize [task and exact scope] through [stop condition]. Recheck required revisions, decisions and capability, then carry out only the authorized task. Record results and any blockers and stop at the task boundary.
