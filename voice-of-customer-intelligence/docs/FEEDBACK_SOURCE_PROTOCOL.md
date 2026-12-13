# Local feedback preparation protocol

The Phase 3 converter reads a bounded local UTF-8 JSON file. Each batch contains feedback from one source. The converter uses synthetic fixtures and rejects batches declared real. Metadata is an operator attestation, so a synthetic label does not prove that content is synthetic. Only use fabricated records in this phase.

## Input

The top-level object has a `metadata` object and a nonempty `records` array. Use one of `google_play`, `apple_app_store`, `reddit`, `youtube`, `public_complaints`, or `first_party` as `source_id`. Metadata requires:

- `batch_id` beginning with `synthetic-`, using lowercase ASCII letters, digits, underscores and hyphens.
- `dataset_type` set to `synthetic`.
- `collection_method`, `authorization_reference`, `permitted_processing_purpose`, `retention_requirements`, and `geography_evidence`. Use safe nonpersonal reference codes to approved local records and policies. Never put account details, personal identifiers or credentials here.
- `collection_timestamp` as an RFC 3339 timestamp with explicit offset.

Each record requires its own `dataset_type` of `synthetic`, original text, a stable nonpersonal `source_record_locator`, an original `source_created_at` timestamp with offset, `geography` and a nonpersonal `geography_evidence` reference. Optional `source_url` must pass CSV v1 URL validation and must be safe to retain. Omit a URL containing a private locator, credentials or personal data. Ratings are decimal strings in all three CSV v1 rating fields, or all left blank. Extra fields are ignored for export. Avoid including names, profiles, contact metadata, device identifiers and attachments in input.

The eligibility window starts at `2025-12-08T00:00:00+05:30` inclusive and ends at `2026-12-09T00:00:00+05:30` exclusive. Only `verified_indian_customer_location` qualifies. `indian_service_context` and `unknown` are excluded. The converter trusts the supplied evidence reference and does not infer customer location from an app storefront, community or video.

An operator must explicitly set `language_screening` to `original_english` and `relevance_screening` to `firsthand_relevant`. Mixed or unscreened language goes to review. Translated-only, non-English, irrelevant and non-firsthand rows are excluded. Set `privacy_review` to `passed` only after checking the free text for names, addresses, booking IDs and other identifying details. Prepare approved manual redactions before marking the row passed. The converter applies the existing email and phone redactor to text. Regex redaction does not guarantee anonymization.

## Output and provenance

Keep authorized local inputs in ignored `data/raw/`, supporting restricted operator references in `data/metadata/`, and manual screening work in `data/validation/`. The converter publishes one bundle under ignored `data/processed/<batch_id>/` so that its files become visible together:

- `engine.csv` uses exactly the existing CSV v1 columns and preserves evidence wording after redaction. Pass the same source ID to the engine.
- `spreadsheet.csv` neutralizes formula-leading cells with a leading apostrophe. Use this copy for spreadsheets and the canonical CSV for analysis.
- `summary.json` counts accepted, rejected, duplicate and review-required outcomes exactly once per input row. Source and geography distributions describe all rows. Ratings describe accepted rows only.
- `manifest.json` captures the declared authorization, purpose, retention, collection timestamp, input file SHA-256, redaction version, record ordinal, digest of the source locator, valid publication timestamp, geography, outcome, and accepted opaque ID. It contains no feedback text. Trace back to the approved input using the file hash and one-based record ordinal.

An exclusive local reservation prevents concurrent converter runs from overwriting a batch. Files are staged in the same output directory and the bundle is renamed into place only after all writes succeed. A batch with no eligible records produces summary and manifest only. A hard process interruption can leave a hidden staging folder or lock. Inspect local state before clearing a stale reservation. Use a new batch ID for a revised input.

Exact repeated records with the same source locator count as duplicates. Conflicting rows with the same locator are held out of the CSV, and missing stable locators require review. Identical text with distinct stable locators remains distinct. This is batch-local deduplication, with deterministic source-scoped IDs for subsequent imports. The converter does not merge cross-platform incidents, verify reference authority, enforce automated retention, or maintain a persistent duplicate ledger.

## Synthetic run

From the repository root in PowerShell:

```powershell
.venv/Scripts/python.exe scripts/prepare_feedback_batch.py fixtures/synthetic/source_feasibility/apple_app_store.json
.venv/Scripts/python.exe -m engine.discovery.pipeline data/processed/synthetic-phase3-apple_app_store/engine.csv --source apple_app_store --as-of 2026-12-09T00:00:00+05:30 --output data/processed/synthetic-phase3-apple_app_store/analysis.json --query "late arrival"
```

Repeat with a different fixture for each source. Output bundle names are reserved once. Record real-source authorization, verified customer location, permitted analysis and quote use, privacy screening, retention and deletion controls, and separate approval for real processing before authorizing any real batch.
