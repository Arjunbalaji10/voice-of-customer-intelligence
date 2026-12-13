# Task 7B.6 dataset authorization

Ordinary CSV uploads require the existing checkbox and explicit dataset type. The server records user-declared processing authorization and the SHA-256 of each file in report source metadata. An administrator can separately verify processing permission. This status covers processing rights only. Authenticity remains separately labeled. Combined Analysis retains each source's status and hash, and full JSON exports preserve those records.

The private server variable `VOC_APPROVED_DATASETS` is an optional review registry keyed by exact lowercase SHA-256. Existing approval records are supported. Use `{"status":"pending"}` or `{"status":"prohibited"}` for restrictions. For example, after reviewing documented provenance and permission covering the intended use, record `{"status":"approved","provenance":"<document reference>","permission_reference":"<approval reference>"}` for the reviewed hash. Keep references suitable for report display. The server caps the registry at 32 KiB and each reference at 2,000 characters. Restart the guest launcher with the updated configuration. Verify a legitimate approved file through Real Customer Reviews. To revoke approval, replace its entry with pending or prohibited.

The known Kaggle hash defaults to pending across both CSV upload routes, regardless of selected type. A valid documented review entry can clear the restriction only for a Real Customer Reviews upload through the main route. No Kaggle approval has been entered. Restrictions identify exact bytes. A hash cannot establish provenance or recognize modified copies. Users must respect restrictions on the underlying dataset.

Manual checks pending:

1. Open `/demo`; confirm neutral wording, empty type selection and one unchecked authorization checkbox, including with multiple files.
2. Select Synthetic Data and `fixtures/synthetic/synthetic_uc_250.csv`, confirm authorization and Run without preview. Expect 239 analyzed, 68 positive, 171 negative, 10 clusters and seven recommendations.
3. Reupload in Combined; expect zero new, 250 duplicates and 239 total. Confirm questions/log/exports still work.
4. Select Real while Combined is active; confirm the type conflict. With New, a fabricated test CSV configured as pending must return a concise approval error and preserve the previous report/log.
5. Verify genuine real-data success only after documentary approval and server configuration exist. Do not upload pending corpora. Check desktop/mobile spacing and optional historical-date controls.

# Temporary browser CSV upload

## Simplified workflow (current)

Select `fixtures/synthetic/synthetic_uc_250.csv`, confirm synthetic-data authorization, then click Run Analysis. Do not enter a source, date format or mapping; Preview Columns is optional. Source is a filename-derived label (`synthetic_uc_250`), not verified platform identity or licence evidence. Empty/unsafe stems require a manual source override; long labels are capped at 200 characters. Authorization always starts unchecked.

Standard unambiguous column aliases remain automatic. Complete `YYYY-MM-DDTHH:MM:SS` timestamps with `Z` or an explicit `±HH:MM` offset are recognized, including fractional seconds up to six digits. No missing time or timezone is supplied. Date-only, ambiguous and unsupported values are rejected with grouped row counts and actionable messages. Explicit format overrides still take precedence.

Advanced Configuration contains editable source, encoding, rating/date/timezone overrides; optional Preview Columns exposes manual mapping in its own Advanced Configuration section. Edited values survive Preview. Identical selected files are compared by SHA256 content, including renamed copies; duplicates are skipped with a warning. Successful analysis clears only the selected-file batch, so the same file can be selected and explicitly authorized again for Combined Analysis. Record-level deduplication is unchanged.

Manual verification: hard-refresh `/demo`, select the fixture, confirm authorization, run (239 analyzed/11 duplicates/zero rejected/10 clusters/seven recommendations), then select Combined Analysis, select the same fixture, authorize and run (zero new/250 incoming duplicates/239 analyzed). Test malformed input and confirm previous results remain. Browser automation is unavailable; initialization and actual component event handlers are exercised by `tests/automatic-upload.test.ts` with a hook harness, and `node scripts/verify-simple-upload.mjs` checks the real client over live HTTP. The historical Task 3 checklist below describes the older manual configuration path, which remains available only as an override.

From `frontend`:

```powershell
$env:VOC_LOCAL_DEMO='true'
$env:VOC_PYTHON_PATH=(Resolve-Path '../.venv/Scripts/python.exe').Path
npm run guest:dev
```

For production mode, run `npm run build`, then `npm run guest:start`. Open `http://127.0.0.1:3000/demo`. The dedicated guest launcher is required; do not proxy or publicly deploy it.

## Task 3 manual browser checklist

The user confirmed 10/10 Task 3 browser checks passed on 10 December 2026 using `fixtures/synthetic/synthetic_uc_250.csv` (239 analyzed, 11 duplicates, zero rejected, 10 clusters, seven recommendations). The steps below remain useful for reruns; Task 4 mode controls require separate manual verification.

1. Select or drop synthetic CSVs; check names/sizes and remove/clear controls.
2. Supply a source identifier and confirm established authorization for each file. Keep pending Kaggle data excluded.
3. Choose UTF-8/BOM or Windows-1252. Set rating scales only when known. Set a Python timestamp format and, for timezone-less recorded timestamps, an explicit known fixed offset. For `synthetic_uc_250.csv`, use `%Y-%m-%dT%H:%M:%S%z`.
4. Preview columns and redacted samples. Resolve ambiguous aliases using the mapping selects. An explicit ignored column remains unknown; the required text field cannot be ignored.
5. Run Analysis. The previous report remains visible during processing and after any failure. Check normalization counts separately from subsequent pipeline ingestion counts.
6. Inspect actual sentiment, complaints, clusters, evidence and recommendations in the existing dashboard. Open source provenance and rejection reasons. Date-only values are rejected because the engine cannot represent their precision without inventing a time.
7. Retry with invalid input; confirm previous successful results remain. Reset the temporary session and confirm the displayed report clears.

## Integration boundary

`POST /api/demo/upload` requires an existing guest cookie and all existing local access controls. Multipart fields are repeated `files` and JSON `options`, one configuration object per file. Allowed configuration fields are the existing `InputFile` options: source, authorized, encoding, mapping, rating_scale, date_format and timezone_offset. Filenames never become filesystem paths. The request-body ceiling is 5 MiB plus 64 KiB framing/configuration; CSV content itself is capped at 5 MiB. Task 1 enforces row/file and normalized-output limits.

`?preview=true` returns Python-decoded columns and three redacted sample rows per file without replacing session data. Analysis calls `normalize_files`, then the unchanged `run_pipeline`, then validates the report before committing normalized bytes and a `{report, import}` envelope together. Import contains counts, per-row outcomes and provenance, with `engine_record_id` linking each source row to the AI evidence. The entire serialized envelope, including provenance, must fit the existing 5 MiB result limit. No successful result is committed when zero records are eligible or model processing fails.

`engine.ingestion.browser.process` is the bounded Python adapter; it accepts only fixed server-created workspace filenames. `browserUpload` is the browser client, and `BrowserUpload` is the existing dashboard's upload component. The original stateless analyze endpoint remains separate. A process-wide child lock prevents legacy and new analysis subprocesses from running together.

## New and Combined Analysis

New Analysis is the default and replaces the current dataset/report/import metadata only after success. Combined Analysis is enabled after a successful current-session upload with deduplication metadata. The endpoint accepts `?mode=new` (default) or `?mode=combined`. A combine without compatible previous data returns 409. Preview never changes the saved dataset.

Combined Analysis reads `guestSessions.normalized(id)` and the previous import metadata inside the existing session lock. `engine.ingestion.combine.merge` validates canonical rows against the engine contract without treating them as raw uploads, normalizes only incoming files, merges compatible rows, preserves prior record IDs/values/provenance, and redirects new duplicate references to retained IDs. New canonical bytes and the report/import envelope commit together after successful unchanged AI processing and report validation. Any failure retains the previous successful dataset and report.

The normalizer now emits its existing pre-redaction SHA256 text keys as sidecar metadata; it does not change cleaning, validation or duplicate decisions. Using redacted text instead would incorrectly collapse distinct original texts, so sessions without those keys must run New Analysis once. No original text is retained in the key index. Normalized prior records are not re-normalized from raw input.

Latest-import counts describe only incoming rows, with accepted meaning newly unique after comparison against prior data. `previous_accepted` and the report record count describe the current analysis. `history` retains import count summaries within this temporary dataset and resets on New Analysis; it is not persistent analysis history. Provenance includes import number plus original file/source/hash/row fields. Source breakdown counts distinct retained IDs linked to each source, including duplicate evidence; the same record may appear under several sources, so source counts are not additive. Previous rejections/duplicates never contribute to the current analyzed count.

Limits apply to the whole merge: previous canonical rows plus incoming uploaded rows must not exceed 10,000 (a conservative pre-deduplication work bound), final canonical CSV must not exceed 5 MiB, and the full result/metadata envelope must not exceed 5 MiB. Per-upload file/content limits, absolute session expiry and execution timeout remain unchanged. Repeated duplicate imports grow bounded provenance/history and may eventually reach the result-size limit, at which point the previous result is retained.

Combined processing adds bounded temporary copies of prior canonical data and import metadata to the workspace. The file-content budget is at most 25 MiB plus configuration: 5 MiB each for incoming files, previous canonical data, previous metadata, new canonical data and result JSON, subject to the existing monitored-output caveat. These temporary copies are removed before the session transaction commits. No raw prior reviews are reconstructed.

Task 5 can attach actual stage events around the existing `guestSessions.run` transaction, Python normalization/merge and pipeline invocation in `engine.ingestion.browser.process`. `guestSessions.read(id)` remains the session-owned read boundary; this task does not introduce live progress.

### Task 4 manual verification

1. In a fresh session, confirm New Analysis is selected and Combined Analysis is disabled.
2. Run New Analysis on the verified synthetic fixture with its timestamp format. Confirm 250 uploaded, 239 analyzed, 11 duplicates.
3. Select Combined Analysis and reupload the same fixture. Confirm 239 previous, zero newly accepted, 250 latest-upload duplicates, 239 analyzed.
4. Combine a distinct authorized synthetic CSV; confirm only new unique reviews increase the analyzed count and original provenance is retained.
5. Submit malformed CSV in Combined Analysis; confirm previous report/data remain. Run New Analysis on a different fixture and confirm it replaces the dataset and resets import summaries.
6. Reset the temporary session; confirm Combined Analysis becomes disabled.

For repeatable HTTP checks run `node scripts/verify-combined-upload.mjs` against the guest server. It checks missing-data rejection, same-dataset deduplication, distinct synthetic additions, failed-combine recovery and New Analysis replacement, then resets its session.

## Verification and limits

Run `node scripts/verify-guest-upload.mjs` from `frontend` while the guest server is running. It uploads the existing synthetic fixture over HTTP, verifies actual report/session state and access rejection, prints aggregate measurements without review content, then resets its session.

Preview parsing does not constitute a full import validation; the complete bounded normalization runs on analysis. Preview samples are limited to three rows and 200 characters per field. Email/phone redaction does not guarantee anonymity. Authorization confirmation is required, and the known pending Kaggle file fingerprint is explicitly rejected without changing its manifest. Temporary-storage, crash-cleanup and single-process limitations from `TEMPORARY_GUEST_ANALYSIS.md` still apply. Task 3 manual verification is user-confirmed above; Task 4 manual verification and real-world accuracy are not claimed.
