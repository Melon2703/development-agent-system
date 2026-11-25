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

Add `--workflow` or `--skills` after `update` for a selective update. Skill-only updates follow the installed workflow’s reviewed profile. Use a full update when the profile changes. Add `--workflow` to `init` or `adopt` to skip managed skills, and use `update --skills` to enroll later. Commit the installed workflow, instructions, receipts, and managed skills with the product. The lock supports reproducible restoration.

## Restore on another device

Open your product checkout at its committed revision and run:

```sh
npx --yes 'git+https://github.com/Melon2703/development-agent-system.git#v2.2.0' restore
```

This recreates the skills at their recorded commits. Use a release tag, or a full Git commit hash for an immutable CLI pin, in place of `main` when you want a specific version of the CLI and its bundled snapshot. Use `validate` as a standalone check where useful. Native Figma authentication and browser tooling are configured separately. See [client setup and starter prompts](workflow/setup/clients.md).

## Maintainers

Run `npm ci --ignore-scripts`, `npm test`, and `npm pack --dry-run`. The package version is recorded in each installed workflow receipt. See the [changelog](https://github.com/Melon2703/development-agent-system/blob/main/CHANGELOG.md) and [human guide](https://github.com/Melon2703/development-agent-system/tree/main/guide) for product development, skill seed review, context, and periodic audits.
