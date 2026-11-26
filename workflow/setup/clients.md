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

In the tested Codex Desktop Goal runs, a paused recovery turn used session resources outside the Goal meter and an active turn exceeded its budget before automatic continuation stopped. Verify the current client's behavior and delegated coverage. Track related work separately when coverage is unknown.

## Figma

For projects that use Figma, connect the official plugin or remote MCP where supported and authenticate to the intended team. Verify node access, permissions, and tool availability in the session before execution. Use the [Figma integration](../integrations/figma.md) for canvas, library, implementation, or mapping work. Plugin installation, browser tools, and authentication are device-specific. See [official setup](https://developers.figma.com/docs/figma-mcp-server/remote-server-installation/).

## Starter prompts

> Read AGENTS.md in this product repository. Start at Product framing for a new product or Feature intake for an existing product. Use available evidence, ask only unresolved consequential questions, and maintain the applicable work record and decisions.

> Read AGENTS.md and resume [scope] from its work record. Recheck required approvals and revisions, then continue at the next ready action using the tools you can access. Record results and any genuine blockers.
