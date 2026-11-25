# Verification and evidence

Verify incrementally as each unit becomes executable. For each acceptance criterion, record the relevant revision, environment, check, result, and reproducible evidence. Record skipped or unavailable checks, residual risk, and the owner of any exception. Repeat affected checks after a fix or input change.

For production changes, use the checks that apply:

- Run affected automated tests and exercise the actual application or entry point.
- Exercise the primary path, important branches, boundaries, loading, empty, disabled, errors, success, cancellation, and recovery where specified.
- Where relevant, check permissions, validation, data integrity, retries, migrations, and failure behavior across real interfaces.
- Check desktop, mobile, and responsive transitions, keyboard/focus behavior, and applicable accessibility criteria. Compare approved design or runtime references against the running experience.
- Inspect console, service, or runtime errors. Verify flows on real dependencies or a production-like setup. Identify any fixture-only result and keep required real-interface checks open.
- Classify failures by source so the relevant owner can address them. Local defects should be fixed and rechecked in scope. Material findings against approved decisions return through the applicable stage outcome.

Product evidence and production verification answer different questions. Label customer observation, analytics, dogfooding, and AI critique by source. Use real-user evidence for consequential assumptions where feasible and state what risk remains when it is unavailable. AI critique may identify questions to test.
