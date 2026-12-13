# Standalone synthetic release review

Branch: `release/standalone-synthetic`, based on remote `main` at `ebea185e7e53363b35956e316e5e7d4280d39f40`.

This checkout prepares the verified local synthetic demonstration for GitHub review. It does not implement public hosting, change runtime behavior, or authorize Render deployment. The application still requires its trusted loopback launcher.

## Source and intentional differences

The source baseline is Task 17F: 445 files, 7,678,787 bytes. Its original `PACKAGE_MANIFEST.txt` is retained unchanged, with SHA-256 `6eccfc756dfa6f3cd4fb11e45692059baa29de7c149b38054e0a62de5feb0abd`.

Only two baseline files differ:

- `README.md`: installation instructions now refer to the repository root, distinguish local demonstration readiness from public hosting, and explain the separate publication inventory.
- `voice-of-customer-intelligence/.gitignore`: exact exceptions include the five approved fictional Discovery CSVs and two preserved synthetic evaluation reports. Runtime artifact exclusions remain in place.

`PUBLICATION_CHANGES.json` records both baseline and publication hashes for those files. All other 443 baseline files, including the baseline manifest itself, remain byte-identical. Application code, tests, models, formulas, fonts, styles, navigation, themes, authentication, session safeguards and evaluation data/results were not changed.

Publication-only additions:

- `.gitignore`: repository-wide exclusions, including the collector sibling; exact exceptions for all 12 baseline synthetic CSVs and the two approved reports.
- `.dockerignore`: equivalent context exclusions, additionally excluding Git metadata. No Dockerfile or hosted runtime is provided.
- `.gitattributes`: disable automatic text conversion to preserve approved bytes across checkouts. Existing scoped evaluation attributes remain unchanged.
- `PUBLICATION_CHANGES.json`: explicit baseline difference receipt.
- `PUBLICATION_MANIFEST.txt`: SHA-256 inventory of the publication files, excluding itself and Git metadata.
- This review note.

The original foundation scaffold files at repository root were removed from this isolated working tree where replaced by the package's sibling layout. Their copies under the application directory are retained where present in Task 17F. Git history remains intact; these deletions and additions are unstaged for review.

## Inclusion and exclusion policy

Keep `voice-of-customer-intelligence` and `UrbanCompany-Feedback-Collector` as siblings. Do not publish only the frontend directory.

The only published collector contents are the three approved reusable helpers and the metadata-minimized quarantine registry. Its blocking decisions, hashes, lineage and authorization behavior are unchanged.

The approved fixed Discovery CSV names are `google_play.csv`, `reddit.csv`, `youtube.csv`, `quora.csv` and `kaggle.csv`, under `voice-of-customer-intelligence/fixtures/synthetic/discovery`. Those names identify fictional source shapes, not collected customer data. Their manifest binds the exact bytes used for synthetic labeling.

The only allowed files under runtime `artifacts` are:

- `voice-of-customer-intelligence/artifacts/evaluation/20261208T185836Z-bd0438959835.json`
- `voice-of-customer-intelligence/artifacts/evaluation/20261208T185836Z-bd0438959835.md`

Environment files, credentials, private or restricted datasets, saved studies, interviews, raw collections, generated artifacts, logs, caches, installed dependencies and virtual environments are excluded. Do not force-add ignored files or broaden the safe exceptions. Private study files were not copied.

## Documentation and security review

The baseline source was screened for credential/token patterns and personal interview material. Credential-shaped strings identified in tests are deliberate fixtures; example contact addresses in feasibility fixtures use reserved domains. No confirmed real secret or customer/private interview dataset was found.

Historical documentation contains machine-specific example paths and references to excluded private artifacts. These documents were reviewed and retained unchanged for baseline traceability; they are not setup instructions or permission to provision private data. Use the root README for this release. Frozen evaluation attestations and references were preserved without redaction or rewriting.

Source and history screening is scoped evidence, not a guarantee against every possible secret format. The original remote foundation history was inspected in Task 18A and the release remains based on that same commit.

## Verification and approval status

The baseline and publication manifests, Git inclusion decisions, sensitive-path exclusions and original integrity references are checked during this preparation. The 52 protected files, three saved private studies and four frozen evaluation inputs remain in their original locations and unchanged. The four frozen inputs are also unchanged in this checkout.

No runtime code changed, so the recorded Task 17F standalone verification remains the behavioral baseline: Python 152 passed / 3 private-study errors / 2 skips; frontend 109 passed / 17 private-study failures / 1 skip; TypeScript, ESLint, build and required synthetic browser checks passed. These suites were not changed, disabled or rerun as part of publication preparation. Installed dependencies and runtime caches were not copied into this checkout.

No files have been staged, committed or pushed, and no deployment was performed. Review the unstaged working tree and manifest evidence before authorizing the next publication step. Feature freeze remains in place.
