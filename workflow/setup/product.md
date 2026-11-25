# Product setup

Run the [toolkit Quick Start](https://github.com/Melon2703/development-agent-system#quick-start) from an independent product directory. Use `init` for a new product, `adopt` for an existing Git root, and `update` for a managed installation. The CLI installs the selected skills and validates the result. On another device, use `restore` from the product checkout to reproduce its locked skills.

Commit the workflow, receipt, routing instructions, user-created skills, and the managed lock and selected skill files when present. A project that regenerates managed files can ignore their exact directories. Keep `.workflow-transaction/` out of Git.

## Start work

Open the product directory in an agent environment with the needed access. See [client setup and starter prompts](clients.md) for the currently supported tooling. Start [Product framing](../stages/product-framing.md) for greenfield work. For adoption, check the relevant repo rules, docs, tests, tracker, skills, and design references. Route the next change through [Feature intake](../stages/feature-intake.md), or use [Maintenance and evidence](../stages/maintenance.md) for an accepted finding. Reuse applicable artifacts and open only the work record needed for the next scope.

## Existing work records

Read the earlier route value `figma-first` as `design-first`. Continue using the approved design tool, artifacts, and revisions recorded for the scope. Carry forward existing approvals according to the [artifact policy](../policies/artifact-state.md).

## Resolve installation conflicts

The CLI preserves existing instructions outside its managed block, product decisions, and unrelated skills. Reconcile reported overlaps or local edits before retrying. During an update, the previous installation is retained until the candidate passes verification. An ordinary failure during replacement rolls back already applied changes.

If execution was interrupted and the CLI reports `.workflow-transaction`, keep that directory while checking whether another operation is active. If the process has ended, the saved paths and numbered backups in its recovery record can be inspected against the last known product commit. Preserve product changes outside the affected paths. Resume normal installation after recovering the owned paths and clearing the abandoned staging directory.

For an intentional rollback, start from the earlier committed workflow, routing block, and receipts. Use `restore` in a clean checkout of that revision to regenerate the matching skills from its lock.
