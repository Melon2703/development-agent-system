# Portable execution evidence

Open the central Development Agent System checkout in a local session. Ask **“Export execution evidence for <product and execution> to <new local directory>”** or **“Audit evidence <extracted package directory>.”** A product-only session can give the maintainer the product path, session IDs and time window. The maintenance script lives in the central checkout.

## Capture

Use the [focused execution audit](execution-audit.md) to resolve the product, execution, native source paths and recorded workspaces. Same-device audits can use discovery directly. Export needs explicit source paths and a bounded UTC window. Include each relevant linked worktree or historical workspace using the exact spelling recorded in the log. Corroborate that identity and the session links using the product revision and work record. Use `--missing SESSION_ID` for an expected related session without an authorized original. Supply the known execution outcome with `--status completed|interrupted|unknown`. The default is `unknown`.

Run from the central checkout with read access to the named sources and write access to the destination's existing parent outside a Git worktree.

```sh
node maintenance/scripts/execution-evidence.mjs export /private/path/experiment-evidence \
  --since 2026-11-25T15:07:14.252Z --until 2026-11-25T17:03:05.338Z \
  --status completed --workspace /recorded/path/to/product \
  --log SESSION_ID=/private/path/to/rollout.jsonl \
  --attach artifacts/work-record.md=/private/path/to/work-record.md
```

Use lowercase session IDs and attachment labels. Repeat `--workspace`, `--log`, `--missing` and `--attach` as needed. Resolve different copies of one session before export. A missing named file produces a coverage gap. Non-Codex input, compressed native logs and unsupported native headers are outside version 1's replay format. Use an authorized plain JSONL snapshot for replay. A log with a supported header and malformed later rows remains a captured source. The analyzer reports its observed parsing and usage gaps.

Local export retains the entire complete-line prefix of each named source at its opening byte cutoff. The UTC window scopes replay. It leaves bytes outside the window in the package. If only a particular prefix is authorized, use that frozen prefix as input. The final incomplete line is dropped. Each capture records the observed bytes and SHA-256, the retained bytes and SHA-256, and the count of retained physical rows. Growing append-only logs are permitted. Source rewrites, truncation and concurrent edits to the package are outside the capture contract. Even a newline-aligned prefix may end during an active turn. Use the audit turn boundaries and the execution outcome to report that distinction.

Supplemental files are optional and selected explicitly. Use `--attach CLASS/LABEL=FILE` with the class that describes the file. Keep provenance alongside any selected excerpt or derived report, including its session ID, physical row mapping, producer, command and scope where available.

| Class | Typical files |
| --- | --- |
| `environment` | System and skill revisions, client/model settings, product and worktree identity |
| `execution` | Goal identifiers, lifecycle and task intervals |
| `derived` | Prior analyzer output and its provenance |
| `artifacts` | Work records, decisions, test results, release manifests and relevant images |
| `references` | Git revisions/diff or exact Figma file, node and revision locators with access status |

Use `--gap CLASS=STATE` for an absent supplemental class with known coverage. States are `missing`, `inaccessible`, `unsupported`, `redacted`, and `not-applicable`. The manifest indexes each file by relative name, size and SHA-256. Supplemental formats and external permissions are checked by the auditor against authorized sources.

## Prepare a shareable derivative

The default package is private and includes original bytes from the named log sources. Logs can contain private messages, code, credentials, signed URLs and account or path information. Keep originals local. Use a separate `--shareable` export only with explicit user authorization. Declare intentionally omitted native sources using `--redacted SESSION_ID` and any missing sources using `--missing SESSION_ID`. Shareable exports omit recorded workspace paths and accept only deliberately chosen supplemental files.

```sh
node maintenance/scripts/execution-evidence.mjs export /private/path/reviewed-preflight \
  --shareable --since 2026-11-25 --until 2026-11-26 \
  --redacted SESSION_ID \
  --attach derived/native-usage.csv=/private/path/reviewed-native-usage.csv
```

Review the entire staged folder with a human before transfer, including names, manifest metadata, attachments, nested content within file formats, and surviving identifiers. Preserve safe timestamps, event types, numeric fields and mappings to original session/row locators when authorized. Record what was removed and which hashes describe altered files. The package hashes cover the supplied derivatives. A recognizable native log is rejected as a shareable attachment. Human review covers sensitive material in every other format. Transfer through the owner's already approved channel with access limited to authorized recipients. The tool works with local files and has no automatic upload.

## Validate and audit

Transfer the indexed folder as a unit. Version 1 imports directories. If a transfer requires compression, use standard OS compression on the folder and extract using trusted tooling into a new private location. For an untrusted archive first inspect its entry types, paths and expanded sizes, rejecting traversal paths, links and excessive expansion. Pass the extracted inner folder containing `manifest.json` to the script. Keep transfer metadata outside that folder. Import rejects direct archive inputs, extra files, nested directories, symlinks, hardlinks, and missing or damaged files. Limits are 1 MiB for the manifest, 128 session and supplemental index entries combined, 64 MiB per file, 128 MiB total, 250,000 native rows and 16 MiB per native row. Export creates a new private directory and writes the manifest last. An interrupted write can leave an incomplete directory. Use a new destination for a retry.

```sh
node maintenance/scripts/execution-evidence.mjs validate /private/path/received-evidence
node maintenance/scripts/execution-evidence.mjs audit /private/path/received-evidence
node maintenance/scripts/execution-evidence.mjs audit /private/path/received-evidence --session SESSION_ID
```

Validation checks version 1, manifest fields, indexed paths, capture boundaries, duplicate sessions and file fingerprints. The content ID hashes the canonical manifest content with sorted object keys. The outer manifest records the schema version and creation time. Identical frozen inputs, declarations and scope produce identical content IDs and file hashes. The hashes detect inconsistency. Sender authenticity and full-task completeness require separate evidence. The replay flags related-session coverage as unverified and lists unavailable indexed sessions. To claim full-task usage, [reconcile related sessions](execution-audit.md#reconcile-related-sessions-before-claiming-full-task-usage), including sessions absent from the index. Capture known missing or redacted sources with the existing manifest declarations.

Imported replay uses verified bytes and the indexed UTC window. Workspace membership comes from the exact recorded strings supplied by the exporter. It works without the original checkout or source log paths. Confirm the indexed scope and membership before comparing with a local audit, which derives repository identity from local Git and historical path evidence. The report gives the analyzer source hashes and uses package-relative native locators. With no selected original native logs, `metrics` is null. Review attached derivatives according to their documented provenance and report partial coverage. Code, Figma and other external evidence still require separate permission. The importer never runs or fetches package contents.

For the final report, follow the [focused execution audit](execution-audit.md) and cite the package ID, scope, coverage gaps and exact evidence locators. A periodic audit can use an existing package or native local discovery. Export has its own entry point. Ordinary product work, focused and periodic audits, and upstream skill maintenance use their existing routes.
