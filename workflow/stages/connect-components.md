# Connect components

**ID** `connect-components` · **Owner** Component mapping with the design-library and code owners

Maintain semantic mappings between published design components and their production code counterparts.

## Inputs

- **Required** Approved `work-scope` including mapping, exact published design component revisions, real code counterparts used in production or in the release candidate, and adequately stable component contracts.
- **Required before mapping** Targeted verification of the counterpart behavior and correspondence at those revisions. Existing checks may suffice. Otherwise verify the component first.
- **Optional** Existing `mapping-record`, component checks, `system-release`, affected usage examples, and drift findings.

## Preconditions and policies

Confirm mapping ownership and access. Existing stable components can be connected before new feature work. Apply [context and task briefs](../policies/context-and-task.md), [search and reuse](../policies/search-and-reuse.md), and [verification](../policies/verification.md).

## Procedure

1. Prioritize high-value recurring components. Inspect existing mappings and confirm equivalence of purpose, relevant states, variants and property semantics at the exact revisions.
2. Use the project’s supported component mapping method or the applicable [mapping integration](../integrations/figma.md#code-connect). Require correct imports, meaningful variants, property correspondence and a valid usage example.
3. Check the mapping and how the integration surfaces it for the selected node. Publish when authorized. Check affected references for stale mappings.
4. Record mapped components and explicit deferrals. Route semantic differences to their design, code, or contract owners.

## Outputs

- `mapping-record` — Verified published mappings or their scoped dispositions, linked to the exact design and production component revisions.

## Acceptance and approval

The mapping owner confirms correspondence, usage and publication. The relevant humans approve changes to shared design or code semantics and any material in-scope deferral. Mappings record identity and prop correspondence. Changes to design or code still go through their respective owners.

## Stop and parallel work

Defer unstable or inaccessible mappings. A release that explicitly requires one remains held at verification until resolved or the human approves a scope change. Independent verified pairs can be owned separately under [parallel work](../policies/parallel-work.md).

## Routing

| Outcome | Destination |
| --- | --- |
| Mappings verified and published | [Verify release](verify-release.md) if a gate depends on them, or [Complete](../README.md#complete) for mapping-only work |
| Design and code semantics disagree and the correct model is unclear | [Reconcile design and code](reconcile-design-code.md) |
| Known shared design, code, or interface defect | [Stabilize system](stabilize-system.md), [Integrate experience](integrate-experience.md), or [Engineering contracts](engineering-contracts.md), according to ownership, then remap the checked pair |
| Pair too unstable or optional mapping deferred | [Complete](../README.md#complete) for the optional mapping with an owned follow-up, or [Work scope](work-scope.md) if the human considers a deferral of a release requirement |
| Required mapping access or approval unavailable | [Blocked](../README.md#blocked) for that mapping |
