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
2. For required mapping of eligible Figma pairs, invoke the client-managed `figma-code-connect` under the [Figma operation rules](../integrations/methods.md#figma-methods). Verify any reusable canonical mapping against the same revision and semantics. Require correct imports, meaningful variants, property correspondence and a valid usage example.
3. Check the mapping and how the integration surfaces it for the selected node. Publish when authorized. Check affected references for stale mappings.
4. Record mapped components and explicit deferrals. Route semantic differences to their design, code, or contract owners.

## Outputs

- `mapping-record` — Verified published mappings or their scoped dispositions, linked to the exact design and production component revisions.

## Acceptance and approval

The mapping owner confirms correspondence, usage and publication. The relevant humans approve changes to shared design or code semantics and any material in-scope deferral. Mappings record identity and prop correspondence. Changes to design or code still go through their respective owners.

## Stop and parallel work

Record the reason and owner for a predeclared optional deferral. Hold a required mapping for missing stability, access or capability. A release that explicitly requires one remains held at verification until resolved or the human approves a scope change. Independent verified pairs can be owned separately under [parallel work](../policies/parallel-work.md).

## Routing

| Outcome | Destination |
| --- | --- |
| Verified mapping available at the required published design and code revisions, with a release gate waiting | [Verify release](verify-release.md) |
| Verified mapping and any required publication finish the mapping-only assignment | [Complete](../README.md#complete) |
| Authoritative design or code semantics unclear | [Reconcile design and code](reconcile-design-code.md) |
| Known defect in a stable shared design asset | [Stabilize system](stabilize-system.md) |
| Known defect in the production counterpart within accepted intent | [Integrate experience](integrate-experience.md) |
| Contract defect requires a shared interface decision | [Engineering contracts](engineering-contracts.md) |
| Optional mapping deferred under its documented scope | [Complete](../README.md#complete) record the follow-up owner |
| Owner requests reconsidering a release-required mapping | [Work scope](work-scope.md) |
| Required pair unstable, unavailable, or lacking approval | [Blocked](../README.md#blocked) |
