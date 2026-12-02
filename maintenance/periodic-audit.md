# Run the periodic system audit

Use this procedure in the central Development Agent System checkout when asked to run the periodic system audit. Review the current release and recent comparable work. Continue through the procedure when a source is unavailable and record what could not be checked.

## Review execution

1. Identify the release, products and date range. Use the last completed UTC week when the request gives no dates. Sample successful and unsuccessful runs of comparable risk and scope using the [focused execution audit](execution-audit.md).
2. Check recent official client, model, verification and tooling changes relevant to the sample's findings. Check whether an existing command, test, validation rule or workflow simplification can remove recurring work.

## Update upstream skills

Use this section alone when asked **“Update upstream skills.”** The periodic audit also uses this section after reviewing execution. For a skills-only request, limit work to the selected skills and their prerequisites.

1. Read the [managed manifest](../workflow/integrations/managed-skills.json), [reviewed lock](../workflow/integrations/selected-skills-lock.json), and [selection decisions](../workflow/integrations/selection.md). Resolve each managed provider's default-branch revision with `git ls-remote --symref URL HEAD` and check relevant release refs when needed. Compare the pinned commits, names, providers, and paths with the selected manifest. If the reviewed selection and upstream revisions are unchanged, report that result and stop before preparing a candidate. If a revision cannot be resolved, keep the current pin and report the blocker.
2. For changed revisions, fetch the exact old and new commits into an isolated checkout. Compare selected directories, names, files, modes, and licenses. For a relocation, verify the original identity and proposed upstream manifest path. The stage link stays `.agents/skills/<id>/SKILL.md` in products when the identity is unchanged. A rename or removal requires a coordinated manifest, lock and stage-route review before acceptance.
3. Review changes to methodology, applicability, invocation, companions, dependencies, permissions and licensing against the exact upstream diff. Update the reviewed stage binding and manifest where the change requires it. Stage with `npm run skills:seed -- prepare /path/to/empty-candidate` outside the toolkit and product trees. The proposed manifest resolves upstream and the staged lock validates stage links. The existing published seed remains the released profile. Check exact staged revisions, preserve original bytes and verify significant changes with focused checks and a representative authorized task. If a tip moved, recheck the affected files.
4. Present the selected changes, verification, remaining risks, and an accept, reject, or defer recommendation. Give the exact candidate lock SHA-256 for an acceptance decision. Preserve the released seed if review, verification or approval is incomplete.
5. After approval of that exact candidate, run `npm run skills:seed -- accept /path/to/candidate REVIEWED_SHA256`. The existing command checks the digest and restores the reviewed revisions before updating the seed. If the digest or revisions differ, prepare and review again. When the accepted change justifies a release, follow the [maintainer checks](../README.md#maintainers). Publish only with authorization. Products receive the reviewed version through their ordinary explicit update.

## Report and follow through

- Summarize coverage, representative cases and concrete outcomes. Prioritize recommendations by expected benefit, evidence, risk and effort. Include the smallest proposed change and how to verify it. Identify issues that need more evidence before drawing a conclusion. Report the skill decision and candidate hash when available.
- Obtain approval for methodology changes. Apply the skill-specific approval steps above for any accepted seed.
- After approved changes, run the maintainer checks in the [README](../README.md#maintainers). Use an isolated product to verify real installation, restoration, relevant updates and recovery with the existing private GitHub distribution. Distinguish release-candidate, packaged and private GitHub checks from fixtures. Prepare the version, changelog, and release, and publish only when authorized and the release checks pass. Each product updates independently. Record which comparable outcome to check at a subsequent audit in the existing decision or release record.
