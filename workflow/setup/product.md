# Product setup

Run the [toolkit Quick Start](https://github.com/Melon2703/development-agent-system#quick-start) from an independent product directory. Use `init` for a new product, `adopt` for an existing Git root, and `update` for a managed installation. The CLI installs the selected skills and validates the result. On another device, use `restore` from the product checkout to reproduce its locked skills.

Commit the workflow, receipt, routing instructions, user-created skills, and the managed lock and selected skill files when present. A project that regenerates managed files can ignore their exact directories. Keep `.workflow-transaction/` out of Git.

## Prepare the development environment

When the product owner authorizes Project Setup, use the product's approved stack and setup plan. Project Setup covers repository bootstrap and environment preparation. In Codex it can proceed in the current session without a Pilot stage. If asked to classify setup-only work, choose `none`. Start Feature Intake when there is a product change to route.

Read the repository's setup instructions, runtime declarations and lockfile. Check required tools and services once, then use the repository's locked install and documented local checks. Project-local dependency installs, scripts and loopback development servers are routine within the authorized work. Host software installation, credentials, infrastructure provisioning, publication and deployment require their applicable owner authority.

If a prerequisite is missing or outside the profile, record the failed check, affected work and the smallest owner action that can unblock it. Continue ready, authorized setup work. When the prerequisite becomes available, resume the same session with `./das-codex --resume`, rerun the affected check and continue from that result. Keep reproducible setup commands and known blockers in the product's existing setup notes.

## Start work

Open the product directory in an agent environment with the needed access. See [client setup and starter prompts](clients.md) for the currently supported tooling. Start [Product framing](../stages/product-framing.md) for greenfield work. For adoption, check the relevant repo rules, docs, tests, tracker, skills, and design references. Route the next change through [Feature intake](../stages/feature-intake.md), or use [Maintenance and evidence](../stages/maintenance.md) for an accepted finding. Reuse applicable artifacts and open only the work record needed for the next scope.

## Existing work records

Read the earlier route value `figma-first` as `design-first`. Continue using the approved design tool, artifacts, and revisions recorded for the scope. Carry forward existing approvals according to the [artifact policy](../policies/artifact-state.md).

## Resolve installation conflicts

The CLI preserves existing instructions outside its managed block, product decisions, and unrelated skills. Reconcile reported overlaps or local edits before retrying. During an update, the previous installation is retained until the candidate passes verification. An ordinary failure during replacement rolls back already applied changes.

If the CLI reports `.workflow-transaction`, keep that directory while checking whether another operation is active. After the process has ended, inspect `recovery.json` and the numbered backups in `previous/` against the last known installation. Each backup number matches a zero-based entry in the plan. Restore targets with backups from those backups. For targets that did not previously exist, remove only files confirmed to have been published by the interrupted operation. Leave untouched targets and unrelated product changes in place. If publication never began, there may be no recovery record or replaced targets. Preserve the staging directory until recovery is complete, then clear it, validate the recovered installation if present, and retry.

For an intentional rollback, start from the earlier committed workflow, routing block, and receipts. Use `restore` in a clean checkout of that revision to regenerate the matching skills from its lock.
