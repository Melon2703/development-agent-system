# Development Agent System

A portable product workflow for ChatGPT Work, Codex and Figma. Work leads conceptual decisions and specifications, Codex investigates and executes, and the human approves consequential decisions. Each product holds its own decisions, work records and optional dependency lock.

## Quick start

Use Python 3.9 or newer and Git. From this checkout, install into an independent product directory. Use `new` for a fresh product and `adopt` for an existing Git repository.

```sh
python3 workflow/tools/install.py new /path/to/new-product
python3 workflow/tools/install.py adopt /path/to/existing-product
```

See [product setup and upgrades](workflow/setup/product.md) for the workflow version receipt, recovery and optional managed profile. See [client setup and starter prompts](workflow/setup/clients.md) for Work, Codex and Figma. The [workflow router](workflow/README.md) is the entry point for agents.

## Validation and dependencies

```sh
python3 workflow/tools/validate.py
python3 -m unittest discover -s tests
```

Optional skills are installed in a product from the locked profile. The reproducible seed is part of the workflow release. Run selective update and restore from the repo whose installation you intend to change. Native tools and account authorization are device-specific.

To refresh the distributable seed, restore and update the managed profile in an isolated checkout, then review the candidate upstream instructions, companions and licenses. Use its verified product lock as the new seed under `workflow/integrations/`, bump `workflow/VERSION`, and rerun the structure and installer checks before releasing the snapshot.

## Release notes

The first distributable release uses the version in [workflow/VERSION](workflow/VERSION). It adds scoped upstream methods, agent-owned routine intake, risk-based review, and reproducible installation and upgrades. The initial workflow remains identifiable at commit `dcd9c88aa91d7f8473bed98b78a2acee28582a61`. Historical design materials live in `archive/`.
