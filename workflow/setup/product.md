# Product installation and upgrade

Use Python 3.9 or newer and Git 2.28 or newer. The optional managed profile also uses Node.js 22.20 or newer, npm and curl with network access to GitHub and npm. Run the installer from an independent toolkit checkout. Use an independent product root outside the toolkit and other repositories.

## New product

From the toolkit checkout, run the installer with the new product path. It initializes a Git repository if necessary and installs the workflow, a scoped `AGENTS.md` block, and an installation receipt.

```sh
python3 workflow/tools/install.py new /path/to/new-product
```

Open the product folder as a local ChatGPT Work project and use the [Work prompt](clients.md#work). Start [Product framing](../stages/product-framing.md). The agent opens the first work record when work begins. Open Codex in the same product root once an engineering or design lane is ready.

## Existing product

```sh
python3 workflow/tools/install.py adopt /path/to/existing-product
```

The installer checks Git root and instruction conflicts and scopes the change to the managed workflow. When it reports a conflict, have the adoption agent inspect the existing instructions and workflow and reconcile them explicitly. After installation, the agent inspects relevant repo rules, checks, docs, tracker, skills and Figma references. Route the next change through [Feature intake](../stages/feature-intake.md), or use [Maintenance and evidence](../stages/maintenance.md) for an accepted finding. Reuse applicable artifacts and initialize the smallest necessary work record.

## Managed capabilities

From the product root, explicitly opt in to the selected profile if useful. The workflow also has native fallback procedures.

```sh
python3 workflow/tools/skills.py restore --profile selected
python3 workflow/tools/skills.py validate
```

To intentionally obtain newer revisions, run `python3 workflow/tools/skills.py update` from the same root. Review the updated method instructions before using them and commit the resulting `.workflow-skills-lock.json`. The updater checks known compatibility boundaries and installed integrity. Review new procedural requirements in the instructions themselves. On another device, run `python3 workflow/tools/skills.py restore` from that locked checkout. Restore uses the saved revisions. The skill files can be regenerated from the lock. Leave unrelated skills in place. See [client setup](clients.md) for native authentication and discovery. Central updates affect a product only when its owner runs an update there or adopts a newer snapshot.

## Upgrade the workflow snapshot

From the desired toolkit checkout, run the upgrade command. It checks the installed snapshot and managed instructions for local changes, verifies version and schema compatibility, and validates the replacement. Resolve reported differences with the product owner and record any product rules in the product's own instructions.

```sh
python3 workflow/tools/install.py upgrade /path/to/existing-product
```

From the product root, run `python3 workflow/tools/validate.py --installed`. Review the diff before committing. Work records and product decisions stay in their existing homes. For workflow rollback, use the preceding product revision to restore the installed workflow, receipt and managed instruction block, preserving later edits outside the block. Validate the result.

To roll back a managed update, keep the current lock in place and export the prior committed lock to a temporary file. Then run `python3 workflow/tools/skills.py rollback --lock-file /path/to/prior-lock.json` from the product root.
