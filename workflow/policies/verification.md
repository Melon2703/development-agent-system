# Verification and evidence

Verify incrementally as each unit becomes executable. For each acceptance criterion, record the relevant revision, environment, check, result, and reproducible evidence. Record skipped or unavailable checks, residual risk, and the owner of any exception. Repeat affected checks after a fix or input change.

Prefer existing tests, linters, type checks, build and runtime checks, structural validators, and browser automation for evidence they can reliably produce. Use judgment-based review for semantic correctness, architectural trade-offs, and UX quality. Mechanical checks complement required independent review.

For non-trivial business behavior and reproducible regressions, default to a test of the expected public behavior. Confirm the test fails for the expected reason, implement the smallest change that passes, then run affected checks. Reuse the product test framework. A simple change can use a targeted check. Exploratory prototypes can use direct observations until their behavior becomes a production commitment. If a failure cannot be captured as a reliable test, record the reproducible check and its limit.

## Product harness

During planning, choose repeatable checks based on regression impact, expected reruns, reliability, and maintenance cost. Reuse the product’s runner, CLI, or browser tooling. A routine change can use an existing targeted check. For recurring UI journeys, consider executable assertions for state transitions, persistence across reload, empty and failure states, focus, overflow at specified widths, and unexpected runtime errors. Keep exploratory, visual, and interaction review where judgment is needed. Screenshot comparisons can supplement that review.

With the first runnable increment, run the applicable checks and link their executable entrypoints in the product’s existing docs. Record startup and check commands, target environment, seeded inputs, expected assertions and failure signal, relevant logs, and reset or cleanup steps. Verify that a new run starts from known state and that a new check can detect its intended failure. Record checks that depend on later increments or real dependencies as open. Keep manual checks reproducible and identify them in the evidence. CI and native hooks enforce checks when configured.

Use isolated test data and scoped, reversible faults for approved failure behavior, with a reset or teardown check. Record the fault boundary and which real interfaces the fixture bypasses. Use the assigned owner’s authority for routine in-contract fixture choices and honor any [method-specific confirmation](../integrations/methods.md#review-and-runtime). If authority or access is missing, use an authorized equivalent that exercises the needed behavior or keep that check open. Use [browser isolation and cleanup](../setup/clients.md#browser-verification) for local browser tests.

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

Assess risk independently of scope size. Use targeted checks and self-review for low-risk work. Require a fresh perspective for consequential behavior changes, shared interface or architecture changes, material or hard-to-reverse effects, and cases where available objective checks leave meaningful uncertainty. Use an isolated native reviewer, a fresh review session, or a qualified reviewer. Give reviewers the pinned revision, originating spec, and relevant standards. Keep their assessment independent of the implementer’s conclusions. Add specialist checks and real integration evidence for critical areas such as authorization, payments, migrations and data integrity.

Record reviewer scope and checks that actually ran. If required independence or evidence cannot be obtained, hold the gate and identify the missing prerequisite. Keep existing executable quality constraints in force. Changes to their acceptance bar require the authority that owns it.
