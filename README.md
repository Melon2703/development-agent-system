# Development Agent System

A portable product workflow organized by capabilities. A single capable agent can carry the work across product, design, and engineering stages. People approve consequential changes. Each product keeps its own decisions, work records, workflow snapshot, and skill lock.

## Quick Start

Use macOS arm64, Codex CLI 0.173.0, Node.js 22.20 or newer, npm 11.4.2, and Git 2.28 or newer. Installation from GitHub requires HTTPS Git access.

1. From the product directory, install DAS. Use `init` in an empty directory or `adopt` at the Git root of an existing product.

   ```sh
   npx --yes --prefer-online 'git+https://github.com/Melon2703/development-agent-system.git#v3.0.2' init
   ```

2. Launch native Codex from that directory.

   ```sh
   ./das-codex
   ```

3. Review and trust the DAS hooks using Codex's native confirmation. Exit and run `./das-codex` again to start with the trusted profile.
4. Describe what you want to build or improve. For repository bootstrap, start with the authorized [Project Setup](workflow/setup/product.md#prepare-the-development-environment). For example, “Help me plan a simple task list. Start by clarifying the product decisions.”

DAS installs the workflow and pinned skills and prepares the private execution runtime, project checkpoint and Codex profiles. Existing project instructions remain in place. The launcher uses an isolated Codex configuration so unrelated global MCP servers, plugins, hooks and environment variables do not become part of a DAS session. If the normal file-based ChatGPT login is unavailable, run `./das-codex --login` once and sign in with ChatGPT.

### Update and restore

Run the target release with `update` from the product root. Back up the product worktree and the matching private DAS runtime first. Close DAS sessions before updating.

```sh
npx --yes --prefer-online 'git+https://github.com/Melon2703/development-agent-system.git#v3.0.2' update
npx --yes --prefer-online 'git+https://github.com/Melon2703/development-agent-system.git#v3.0.2' validate
./das-codex --doctor
```

Use the installed release for `restore`. For installation from a release asset, verify the tarball against the release's `SHA256SUMS`, then run `npm exec --yes --package=/absolute/path/to/development-agent-system-3.0.2.tgz -- development-agent-system update`.

| Command | Effect |
| --- | --- |
| `update` | Updates the workflow, pinned skills and private runtime together when the current checkpoint supports it. |
| `restore` | Restores the pinned skills and launcher for the installed release. The matching private checkpoint remains in place. |
| `validate` | Validates the managed workflow, skills and private runtime binding. |
| `init --workflow` or `adopt --workflow` | Installs the portable workflow without the managed skills or Codex runtime. |
| `update --workflow` or `update --skills` | Updates only the selected layer. |

DAS holds a release change when an existing protected task history needs reconciliation. Keep that history with its original runtime. The new release uses its own Codex profile and starts a new session. Earlier transcripts remain with their original runtime. Carry forward decisions from the product records, and review the new launcher's native hooks on first use. A checkout restored on another device gets a local private runtime. Transfer any private checkpoint using the existing owner-controlled recovery procedure.

The engineering profile supplies Node 24 LTS, npm, pnpm and Yarn via Corepack, Git from Apple Command Line Tools or Xcode, and scoped network access for routine dependency installs and local development. Codex prompts the owner when the agent requests an additional eligible filesystem permission. Install missing host software through the owner. Docker-dependent checks use a separately operated environment.

Use `./das-codex --resume` for the latest session in the same release and capability profile. See [client setup](workflow/setup/clients.md#codex) for native model settings, scoped Figma and DevTools, and independent lookup.

## Maintainers

For a read-only execution audit, ask `Audit the last execution of test-proj`, `Audit execution <session-id>`, `Audit <product> for <date range>`, or `Compare execution A and B`. Open the central checkout in a separate local session with access to the product and its evidence. [Focused execution audit](https://github.com/Melon2703/development-agent-system/blob/main/maintenance/execution-audit.md)

For transport between devices, open the central checkout and ask `Export execution evidence for <product and execution> to <local directory>`. On the receiving device, ask `Audit evidence <package path>` in the central checkout. [Portable evidence](https://github.com/Melon2703/development-agent-system/blob/main/maintenance/execution-evidence.md)

Open the central repository and ask **“Run the periodic system audit.”** The agent follows the [central maintenance procedure](https://github.com/Melon2703/development-agent-system/blob/main/maintenance/periodic-audit.md). Ask **“Update upstream skills”** to run only the [focused procedure](https://github.com/Melon2703/development-agent-system/blob/main/maintenance/periodic-audit.md#update-upstream-skills). The fitting cadence depends on how much comparable work is available, and the audit runs on request.

Run `npm ci --ignore-scripts`, `npm test`, and `npm pack --dry-run`. Test the exact local candidate in disposable products, covering the previous release, full and selective updates, restoration of all eight reviewed skills, and failure and retry. Check the official GitHub `npx` path with a fresh npm cache and test the moving branch with a warm cache. Record the revisions and Node/npm versions exercised.

Prepare a clean scoped release commit and version tag after the candidate checks pass. The owner must authorize publishing the commit and tag to the official repository. Verify the remote tag resolves to the expected commit, then run the full-commit installation from a fresh directory and cache. The installed workflow receipt records the package version. See the [changelog](CHANGELOG.md) and [human guide](guide/product-development.md).
