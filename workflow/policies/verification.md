# Verification and evidence

Verify incrementally as each unit becomes executable. For each acceptance criterion, record the relevant revision, environment, check, result, and reproducible evidence. Record skipped or unavailable checks, residual risk, and the owner of any exception. Repeat affected checks after a fix or input change. Before accepting or reusing proof, apply [Evidence at the consuming gate](#evidence-at-the-consuming-gate).

Prefer existing tests, linters, type checks, build and runtime checks, structural validators, and browser automation for evidence they can reliably produce. Use judgment-based review for semantic correctness, architectural trade-offs, and UX quality. Mechanical checks complement required independent review.

Before implementing production behavior or a regression fix, apply the [implementation and debugging bindings](../integrations/methods.md#implementation-and-debugging). For direct observation under a permitted branch, record how to reproduce the result and its coverage limits.

## Evidence at the consuming gate

Check each required claim against the evidence, exact input and candidate revisions, scope and current conditions. Reuse evidence while those bindings hold. Hold the affected gate for missing, partial, stale or mismatched proof. Label simulated evidence and use it only for the designated experiment or fixture.

| Evidence | What to verify |
| --- | --- |
| Structure | Use the product or workflow validator for the paths, links, identifiers and other contracts it covers. Check the relevant manifest and lock when installed identity matters. |
| Evidence integrity | Resolve required references and check applicable expiry, revision and candidate fingerprints, and scope fields where structured. A matching hash binds the supplied bytes. A successful replay covers its selected sources and window. |
| Runtime and method | Check ordered events for actual selection, complete original and applicable companion loads, required native calls and method outcomes. A catalog entry shows availability only. Use the Grilling exchange and confirmation, TDD seam confirmation and intended Red then Green, exact Figma nodes and runtime comparisons, or reviewer input revision, launch and findings as applicable. Check continuation state via the available controls and record any gap. |
| Judgment and authority | Review the method fit, result quality, transition conditions and immediate destination against current inputs. Verify an actual response from the decision owner and record it before dependent work resumes. Verify exact artifact acceptance and separate task or reviewer launch authority, including that the grant preceded the launch. Apply the gate's required review depth. |

## Product harness

During planning, choose repeatable checks based on regression impact, expected reruns, reliability, and maintenance cost. Reuse the product’s runner, CLI, or browser tooling. A routine change can use an existing targeted check. For recurring UI journeys, consider executable assertions for state transitions, persistence across reload, empty and failure states, focus, overflow at specified widths, and unexpected runtime errors. Keep exploratory, visual, and interaction review where judgment is needed. Screenshot comparisons can supplement that review.

With the first runnable increment, run the applicable checks and link their executable entrypoints in the product’s existing docs. Record startup and check commands, target environment, seeded inputs, expected assertions and failure signal, relevant logs, and reset or cleanup steps. Verify that a new run starts from known state and that a new check can detect its intended failure. Record checks that depend on later increments or real dependencies as open. Keep manual checks reproducible and identify them in the evidence. CI and native hooks enforce checks when configured.

Use isolated test data and scoped, reversible faults for approved failure behavior, with a reset or teardown check. Record the fault boundary and which real interfaces the fixture bypasses. Use the assigned owner’s authority for routine in-contract fixture choices and honor [browser method confirmations](../integrations/methods.md#browser-testing). Use [browser isolation and cleanup](../setup/clients.md#browser-verification) for local browser tests.

## Production checks

For production changes, use the checks that apply:

- Run affected automated tests and exercise the actual application or entry point.
- Exercise the primary path, important branches, boundaries, loading, empty, disabled, errors, success, cancellation, and recovery where specified.
- Where relevant, check permissions, validation, data integrity, retries, migrations, and failure behavior across real interfaces.
- Check desktop, mobile, and responsive transitions, keyboard/focus behavior, and applicable accessibility criteria. Compare approved design or runtime references against the running experience.
- Inspect console, service, or runtime errors. Verify flows on real dependencies or a production-like setup. Identify any fixture-only result and keep required real-interface checks open.
- Classify failures by source so the relevant owner can address them. Local defects should be fixed and rechecked in scope. Material findings against approved decisions return through the applicable stage outcome.

Product evidence and production verification answer different questions. Apply the [decision authority](artifact-state.md#decision-authority) for evidence sufficiency and residual risk. Label customer observation, analytics, dogfooding, and AI critique by source. Use real-user evidence for consequential assumptions where feasible and state what risk remains when it is unavailable. AI critique can identify questions to test. Claims about user behavior require relevant user evidence.

## Review depth

Assess risk independently of scope size and apply the [code review predicates](../integrations/methods.md#code-review). Add specialist checks and real integration evidence for critical areas such as authorization, payments, migrations and data integrity.

Record reviewer scope and checks that actually ran. If required independence or evidence cannot be obtained, hold the gate and identify the missing prerequisite. Keep existing executable quality constraints in force. Changes to their acceptance bar require the authority that owns it.
