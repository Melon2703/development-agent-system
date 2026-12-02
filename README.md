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

The 3.0.0 CLI accepts in-place workflow updates from 2.2.2 and 2.3.0 after verifying the installed workflow and managed routing block against their receipt. Existing workflow-only products stay in that mode. Products with managed skills can use `update --workflow` when their installed skills satisfy the incoming reviewed profile. See [existing work records](workflow/setup/product.md#existing-work-records) for earlier route labels.

### Execution harness

The package includes the `development-agent-system pilot` CLI and reviewed contracts for all 22 stages. Workflow installation preserves the current product records. See [execution harness setup](workflow/setup/clients.md#execution-harness) for the separate, owner-directed setup and the scope of offline verification. Install a reviewed private runtime through the [locked package installer](workflow/setup/clients.md#install-a-reviewed-private-runtime) before generating or trusting its Codex hooks.

### Short and reproducible Git commands

npm supports the shorter GitHub spec `Melon2703/development-agent-system`. Verify it with a fresh npm cache and the intended private Git credentials before using it in a product. Keep the explicit HTTPS command above as the fallback. `--prefer-online` requests a freshness check for a moving branch.

```sh
# Short candidate for an authenticated environment
npx --yes --prefer-online Melon2703/development-agent-system update

# Replace the placeholder with the full published commit from the release record
npx --yes --prefer-online 'git+https://github.com/Melon2703/development-agent-system.git#FULL_COMMIT_SHA' update
```

Use the same package spec with `init`, `adopt` or `restore` as needed. For reproducibility use a full commit SHA. Each product chooses when to update from its own Git root.

## Restore on another device

Open your product checkout at its committed revision and run:

```sh
npx --yes --prefer-online 'git+https://github.com/Melon2703/development-agent-system.git#main' restore
```

This recreates the skills at their recorded commits. Use a release tag, or a full Git commit hash for an immutable CLI pin, in place of `main` when you want a specific version of the CLI and its bundled snapshot. Use `validate` as a standalone check where useful. If the CLI reports an interrupted transaction, follow [Resolve installation conflicts](workflow/setup/product.md#resolve-installation-conflicts). Native Figma authentication and browser tooling are configured separately. See [client setup and starter prompts](workflow/setup/clients.md).

## Maintainers

For a read-only execution audit, ask `Audit the last execution of test-proj`, `Audit execution <session-id>`, `Audit <product> for <date range>`, or `Compare execution A and B`. Open the central checkout in a separate local session with access to the product and its evidence. [Focused execution audit](https://github.com/Melon2703/development-agent-system/blob/main/maintenance/execution-audit.md)

For transport between devices, open the central checkout and ask `Export execution evidence for <product and execution> to <local directory>`. On the receiving device, ask `Audit evidence <package path>` in the central checkout. [Portable evidence](https://github.com/Melon2703/development-agent-system/blob/main/maintenance/execution-evidence.md)

Open the central repository and ask **“Run the periodic system audit.”** The agent follows the [central maintenance procedure](https://github.com/Melon2703/development-agent-system/blob/main/maintenance/periodic-audit.md). Ask **“Update upstream skills”** to run only the [focused procedure](https://github.com/Melon2703/development-agent-system/blob/main/maintenance/periodic-audit.md#update-upstream-skills). The fitting cadence depends on how much comparable work is available, and the audit runs on request.

Run `npm ci --ignore-scripts`, `npm test`, and `npm pack --dry-run`. Test the exact local candidate in disposable products, covering the previous release, full and selective updates, restoration of all eight reviewed skills, and failure and retry. Check the actual private GitHub `npx` path with a fresh npm cache and test the moving branch with a warm cache. Record the revisions and Node/npm versions exercised.

Prepare a clean scoped release commit and version tag after the candidate checks pass. The owner must authorize publishing the commit and tag to the private repository. Verify the remote tag resolves to the expected commit, then run the full-commit installation from a fresh directory and cache. The installed workflow receipt records the package version. See the [changelog](CHANGELOG.md) and [human guide](guide/product-development.md).
