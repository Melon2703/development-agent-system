# Development Agent System

A portable product workflow organized by capabilities. A single capable agent can carry the work across product, design, and engineering stages. People approve consequential changes. Each product keeps its own decisions, work records, workflow snapshot, and skill lock.

## Quick Start

Use Node.js 22.20 or newer with npm, and Git 2.28 or newer. Set up HTTPS GitHub access once with an account that can read the private repository. If your Git credential helper already works, use it. With GitHub CLI, run:

```sh
gh auth login --hostname github.com --git-protocol https --web
gh auth setup-git --hostname github.com
```

Run one of these commands from the **product directory**. Each installation includes the workflow, the managed routing block in `AGENTS.md`, and the selected skills.

```sh
# New product in a fresh directory
npx --yes --prefer-online 'git+https://github.com/Melon2703/development-agent-system.git#main' init

# Adopt an existing product from its Git root
npx --yes --prefer-online 'git+https://github.com/Melon2703/development-agent-system.git#main' adopt

# Update the workflow and managed skills
npx --yes --prefer-online 'git+https://github.com/Melon2703/development-agent-system.git#main' update
```

### Choose an update

| Command | Workflow | Managed skills |
| --- | --- | --- |
| `update` | Installs the workflow bundled with the requested Git ref. | Applies that workflow’s reviewed seed, including additions or removals. A workflow-only installation stays workflow-only. |
| `update --workflow` | Installs the workflow bundled with the requested Git ref. | Leaves the installed lock and skill files in place. A managed installation must already satisfy the incoming profile and pass integrity checks, or the update stops. |
| `update --skills` | Keeps the installed workflow version. | Applies the seed bundled in the **installed** workflow, even if the CLI came from a newer ref. It enrolls a workflow-only installation and can restore missing managed files. |

`#main` requests the current official snapshot. A release tag or commit requests a specific snapshot. A full update is the path to a newly released skill profile. Everyday updates use reviewed pins and never resolve upstream default-branch tips. Add `--workflow` to `init` or `adopt` to skip managed skills. Commit the installed workflow, instructions, receipts, and managed skills with the product. The CLI adds a rule for `/.workflow-transaction/` to the product’s `.gitignore`. Git applies the rule to untracked files.

## Restore on another device

Open your product checkout at its committed revision and run:

```sh
npx --yes --prefer-online 'git+https://github.com/Melon2703/development-agent-system.git#main' restore
```

This recreates the skills at their recorded commits. Use a release tag, or a full Git commit hash for an immutable CLI pin, in place of `main` when you want a specific version of the CLI and its bundled snapshot. Use `validate` as a standalone check where useful. If the CLI reports an interrupted transaction, follow [Resolve installation conflicts](workflow/setup/product.md#resolve-installation-conflicts). Native Figma authentication and browser tooling are configured separately. See [client setup and starter prompts](workflow/setup/clients.md).

## Maintainers

For a read-only execution audit, ask `Audit the last execution of test-proj`, `Audit execution <session-id>`, `Audit <product> for <date range>`, or `Compare execution A and B`. Open the central checkout in a separate local session with access to the product and its evidence. [Focused execution audit](maintenance/execution-audit.md)

For transport between devices, open the central checkout and ask `Export execution evidence for <product and execution> to <local directory>`. On the receiving device, ask `Audit evidence <package path>` in the central checkout. [Portable evidence](maintenance/execution-evidence.md)

Open the central repository and ask **“Run the periodic system audit.”** The agent follows the [central maintenance procedure](https://github.com/Melon2703/development-agent-system/blob/main/maintenance/periodic-audit.md). Ask **“Update upstream skills”** to run only the [focused procedure](https://github.com/Melon2703/development-agent-system/blob/main/maintenance/periodic-audit.md#update-upstream-skills). The fitting cadence depends on how much comparable work is available, and the audit runs on request.

Run `npm ci --ignore-scripts`, `npm test`, and `npm pack --dry-run`. Before publishing, verify the actual private-GitHub `npx` path and all eight skills in an isolated product. Check restoration from its committed lock, full and selective updates, any changed dependencies, and a failed update followed by a successful retry. Validate the prior release and install the candidate from an authorized private release ref. Publish the reviewed snapshot to `main` and tag the release when the checks pass. The package version is recorded in each installed workflow receipt. See the [changelog](https://github.com/Melon2703/development-agent-system/blob/main/CHANGELOG.md) and [human guide](https://github.com/Melon2703/development-agent-system/tree/main/guide).
