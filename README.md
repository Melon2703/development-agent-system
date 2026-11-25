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

Add `--workflow` or `--skills` after `update` to update only that part. The CLI stages changes and checks them before replacement. Review and commit the workflow, `AGENTS.md`, `.workflow-install.json`, and `.workflow-skills-lock.json` in your product. The skill directories can be restored from the lock. Updating this central repository takes effect in a product when you run an update there.

## Restore on another device

Open your product checkout at its committed revision and run:

```sh
npx --yes 'git+https://github.com/Melon2703/development-agent-system.git#v2.0.0' restore
```

This recreates the skills at their recorded commits. Use a release tag, or a full Git commit hash for an immutable CLI pin, in place of `main` when you want a specific version of the CLI and its bundled snapshot. Use `validate` as a standalone check where useful. Native Figma authentication and browser tooling are configured separately. See [client setup and starter prompts](workflow/setup/clients.md).

## Maintainers

Run `npm ci --ignore-scripts`, `npm test`, and `npm pack --dry-run`. The package version is the version written into a product's installation receipt. For a release, bump it, review changes to the managed profile and pinned seed, and tag the verified commit. The private Git repository is the distribution source.

The 2.0 release moves installation and updates to npm, replaces the Python tooling, and can upgrade verified 1.x installations in place. The original workflow baseline is commit `dcd9c88aa91d7f8473bed98b78a2acee28582a61`. See [product setup and recovery](workflow/setup/product.md).

Version 2.1 adds capability-based stage ownership, adaptive execution, and resumption from the existing work record. See the [execution policy](workflow/policies/context-and-task.md#adaptive-execution) and [client setup](workflow/setup/clients.md).
