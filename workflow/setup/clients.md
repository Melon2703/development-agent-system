# Client and tool setup

Use the product repository and its work record in any environment that can access the required files, artifacts, and tools. Open `AGENTS.md` explicitly when the client has no verified instruction discovery. Inspect the tools, skills, and controls exposed in the current session. Account settings, versions, and permissions can affect availability.

## ChatGPT Work

Open a local project for the product folder and ask Work to read `AGENTS.md`. Check the visible skills and tools. Where local skill discovery is unavailable, read the locked project copy and its relevant companions if the method permits direct reading. Use the stage procedure if it can supply the required result. Otherwise follow the router for the missing capability.

Eligible accounts expose hosted subagents. Verify that a delegated task can reach the specific inputs and tools it needs, especially local files and browser sessions. Choose the available model or reasoning level in the composer when user action is needed. Continue in the same chat when it still has access to the project. For cross-device or cross-client continuation, check project access separately from conversation access and resume from the work record. See [subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents), [model controls](https://learn.chatgpt.com/docs/models), and [projects and chats](https://learn.chatgpt.com/docs/projects).

## Codex

Open Codex at the same product root. Verify the active instruction chain and discover available skills. The managed profile uses `.agents/skills/`. If a duplicate appears in the skill list, use the exact verified project copy where the client supports it. See [repository instructions](https://learn.chatgpt.com/docs/agent-configuration/agents-md) and [skill discovery](https://learn.chatgpt.com/docs/build-skills).

Use native subagents when the assignment warrants them and the client permits delegation. Supported subagent model and reasoning options depend on the client and its configuration. In the interactive CLI, `/subagents` inspects delegated threads, `/model` exposes active model and reasoning controls, and `/resume` reopens a saved session. In the desktop app use its available composer and session controls. Use an authorized worktree for concurrent edits when isolation is needed. See [subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents), [CLI commands](https://learn.chatgpt.com/docs/cli/slash-commands), and [execution environments](https://learn.chatgpt.com/docs/environments/modes).

Use native status or context information when the client exposes it. The supported `/compact` control can condense earlier context after a checkpoint. Current chat access and usage views are client-specific. See [desktop commands](https://learn.chatgpt.com/docs/reference/slash-commands).

Inspect the active tool's return and wait descriptions before using a yielded operation. Use its returned handle and a supported wait or completion mechanism, leaving room for an operator stop and resource checkpoints.

When a Goal is in use, check its state through the client's native controls. Where available in the interactive CLI, inspect with `/goal` and use `/goal pause` or `/goal resume` under the applicable authority. In Desktop use the exposed Goal controls. Check both the Goal state and whether an active turn or delegated operation still needs to be stopped. After an authorized resume, confirm that work actually continues at the saved checkpoint. In the Experiment #001 Desktop records, a brief activation returned to paused before a later resume took effect. Paused recovery consumed session resources outside the Goal meter, and an active turn exceeded its token limit before automatic continuation stopped. Track the full task and mark unverified state or metering coverage. [Codex CLI commands](https://learn.chatgpt.com/docs/developer-commands?surface=cli)

## Browser verification

Choose an available browser tool with lifecycle controls appropriate to the check. Before preflight or parallel verification, determine which session owns the browser process and data directory, how it stops them, and whether a later session needs either resource. A new tab or named browser context can isolate page state within a browser. Independent browser processes need distinct user data directories to avoid profile locks.

### Optional Chrome DevTools MCP setup for Codex CLI

Use this when the assignment calls for Chrome DevTools MCP and you have authority to launch a disposable Chrome instance. Install compatible Node.js and npm, a supported Chrome browser, and a verified version of the MCP package. The example pins 1.14.0, which supports Node 22.12+ in the 22.x line. The toolkit itself requires Node 22.20 or newer. Use an approved package source or an existing local installation. Check the package version and launch options on the current device.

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

For projects that use Figma, connect the official plugin or remote MCP where supported and authenticate to the intended team. Verify node access, permissions, and tool availability in the session before execution. Use the [Figma integration](../integrations/figma.md) for canvas, library, implementation, or mapping work. Plugin installation, browser tools, and authentication are device-specific. See [official setup](https://developers.figma.com/docs/figma-mcp-server/remote-server-installation/).

## Starter prompts

> Read AGENTS.md in this product repository. Start at Product framing for a new product or Feature intake for an existing product. Use available evidence, ask only unresolved consequential questions, and maintain the applicable work record and decisions.

> Read AGENTS.md and resume [scope] from its work record. Recheck required approvals and revisions, then continue at the next ready action using the tools you can access. Record results and any genuine blockers.
