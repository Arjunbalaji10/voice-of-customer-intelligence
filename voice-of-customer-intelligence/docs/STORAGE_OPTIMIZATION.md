# Task 7A.1 storage optimization

The complete local client/API workflow passed for all four synthetic sizes, including 5,000 inputs / 4,750 accepted reviews. Browser visual verification remains pending. No AI algorithm, deduplication formula, frozen evaluation or Supabase control changed.

## Checkpoint inspection and findings

Most application files were already untracked in this shared working tree, so `git diff` alone did not describe the checkpoint. Only the relevant current contents were inspected; unrelated existing changes were preserved. `PROJECT_STATUS.md` had no Task 7A.1 completion record.

| Severity | Path | Supporting evidence and resolution |
|---|---|---|
| High | `engine/ingestion/browser.py`, `frontend/src/lib/demo/sessions.ts` | Full JSON results exceeded 5 MiB before commit. The checkpoint had a partial gzip/archive path but no complete scale validation. Completed lossless archive + compact summary under the same shared 5 MiB retained-result budget. |
| High | `frontend/src/app/api/demo/questions/route.ts` | Full report/provenance snapshot exceeded the old per-question limit. Now only a small question control document plus the committed compressed archive enters the private workspace; the unchanged Python QA considers all accepted records. Full Node evidence verification expands only after Python exits. |
| Medium | `frontend/src/lib/demo/report.ts`, `frontend/src/app/demo/page.tsx`, `frontend/src/app/demo/browser-upload.tsx` | A summary contains only supporting records, so its array length is not the corpus size. Explicit record/complaint counts drive metrics; full-report and summary validators are distinct. JSON export refuses an unreconstructed summary. |
| Medium | `frontend/src/app/api/demo/upload/route.ts`, `engine/ingestion/browser.py` | Repeated Combined imports grow provenance. The previous archive is passed directly to Python; no complete JSON metadata copy is written or canonical data re-normalized as raw upload. Original merge/aggregate rules remain unchanged. |
| Medium | `frontend/src/app/api/demo/data/route.ts`, `query/route.ts` | New detail/search paths needed ownership, revision, bounds, failure and timeout coverage. Added focused real-route tests, live cross-session denials and bounded pagination/export reconstruction. |
| Low | `frontend/scripts/verify-questions.mjs`, `benchmark-large.mjs` | Old scripts assumed the browser held every record. Questions verification now reconstructs full evidence when needed; the historical benchmark explicitly retains the full-envelope protocol. |

## Architecture

The approved smallest architecture is an in-memory, session-owned gzip archive containing the complete existing report and import envelope, alongside its separate canonical CSV. No persistent database or long-lived disk store was introduced. Lossless compression deduplicates repeated serialized text/structures without quantizing embeddings or discarding evidence. Stable record IDs bind dashboard references, detailed records, provenance and retrieval results. The detailed and retrieval sections remain logically distinct inside the full archive, preserving frozen/export contracts.

The initial response carries sentiment/complaint totals, cluster/trend/action summaries, source/history statistics, metrics and only the supporting records already needed by issue panels. It explicitly describes its record subset. Remaining records/provenance stay in the archive. The UI reads ten detailed records per page (server maximum 25); it no longer creates one provenance element for every uploaded review.

Questions and semantic search use the current server-owned revision and full committed archive through `engine.discovery.session_data`, which calls the original QA/search functions. The browser never supplies a report to these session paths. Node checks returned evidence against the archived full report after the child has exited. Existing stateless full-report search/import compatibility is retained.

A revision-checked POST export returns the bounded compressed archive; the browser reconstructs and fully validates the original report, then downloads complete JSON. Issue CSV uses the complete cluster summary and unchanged formula-injection protection. Full embeddings, pain-point spans, review text, timestamps and all import provenance remain lossless in the archive. JSON downloads retain the existing report contract; import provenance is additionally available in the archive and detailed endpoint.

## Payload profile

Measured focused 5,000-row profile: detailed records 7,085,720 bytes; embeddings 2,329,412; feedback text 836,186; complaints 776,659; pain points 502,780; import/provenance 3,445,597; discovery 340,556. Record subfields overlap their parent total and exclude property names; do not sum all columns. See `task7a1-profile.json`.

## Before/after Python measurements

Seconds use the same fresh-process worker boundaries. Result bytes are Python UTF-8 JSON representations before HTTP minification; the archive is the actual lossless stored representation. Compression adds work; no inference speedup is claimed.

| Inputs / unique | Before seconds | After seconds | Before result bytes | After summary bytes | Archive bytes | Canonical bytes |
|---|---:|---:|---:|---:|---:|---:|
| 250 / 239 | 0.733 | 1.093 | 571,132 | 58,619 | 94,170 | 50,872 |
| 1000 / 950 | 3.343 | 3.668 | 2,321,595 | 63,197 | 400,730 | 260,311 |
| 2500 / 2375 | 7.803 | 9.724 | 5,784,110 | 65,771 | 992,520 | 652,089 |
| 5000 / 4750 | 16.232 | 18.102 | 11,574,046 | 61,433 | 1,971,724 | 1,306,559 |

The old 2,500/5,000 results were rejected rather than stored or delivered as dashboards. Comparing generated old bytes with new bytes does not imply those old dashboards successfully reached the browser.

## Live HTTP workflow

The real browser upload/question/search/evidence/export client functions ran against the loopback guest launcher. Timed New requests use a warm 250-record session for the large fixtures, matching the historical baseline. Whole workflow includes that setup plus deliberate failure/security probes, log reads, two exports, Combined and another question; it is not just upload processing. Evidence time covers two page reads. Export time covers fetch, decompression, validation and JSON/CSV serialization in Node's browser-client runtime; actual download clicks remain manual.

| Input | Dashboard bytes | New seconds | Combined seconds | QA seconds | Two pages seconds | Export seconds | JSON bytes | Whole workflow seconds |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 250 | 55,860 | 6.130 | 2.472 | 0.993 | 0.159 | 0.223 | 626,584 | 15.636 |
| 1000 | 60,408 | 4.755 | 5.185 | 1.130 | 0.340 | 0.053 | 2,528,210 | 16.629 |
| 2500 | 62,859 | 11.031 | 17.935 | 2.443 | 1.937 | 0.101 | 6,293,668 | 46.791 |
| 5000 | 58,731 | 24.867 | 34.418 | 4.007 | 0.383 | 0.186 | 12,597,117 | 78.790 |

Historical total-workflow/evidence/export times were not captured and remain unavailable. Old New HTTP call durations were recorded; their new comparisons are retained in `task7a1-comparison.json`, with failures labelled as such rather than counted as successful old processing.

## Questions and memory

| Input | Old question snapshot bytes | New control bytes | New Python QA seconds | Old pipeline peak MiB | New pipeline peak MiB | New whole-worker peak MiB |
|---:|---:|---:|---:|---:|---:|---:|
| 250 | 479,433 | 46 | 0.113 | 35.68 | 35.84 | 37.45 |
| 1000 | 1,955,040 | 46 | 0.798 | 48.64 | 48.72 | 53.05 |
| 2500 | 4,866,450 | 46 | 1.567 | 78.92 | 78.84 | 88.08 |
| 5000 | 9,737,886 | 46 | 2.748 | 127.22 | 127.32 | 145.38 |

The new control-byte measurement uses Python JSON encoding; the production Node document is minified and bounded to 4 KiB. It is not the whole QA context: the full bounded archive is also copied into the private operation workspace. Every accepted review is considered. Counts match the full export, and all four live runs returned cited review IDs absent from the dashboard subset.

Pipeline memory is Windows GetProcessMemoryInfo PeakWorkingSetSize sampled before envelope serialization, matching the baseline method. New whole-worker peak is sampled after serialization and QA and includes interpreter/native allocations. Tracemalloc peaks and staged file bytes are also in the machine report. Neither measures browser/Next/machine RAM. Compression reduces retained storage, not the full transient algorithmic representation; no memory-speed or accuracy improvement is claimed.

## Resource and security bounds

Existing upload and canonical limits remain 5 MiB, ten files and 10,000 rows; the original aggregate merge rules still apply. Archive plus summary shares the existing 5 MiB session result budget, rather than granting each another allowance. Defaults remain four active sessions, one concurrent processing operation, a 30-minute lifetime and 60-second processing deadline. Evidence Log remains 20 entries/240 KiB. Existing larger configuration ceilings were not changed.

A new 32 MiB expansion guard bounds decoding of server-produced archives in Python, Node and export reconstruction. It is an additional transient representation ceiling, not a larger upload or retained-result allowance. No browser-supplied compressed archive is accepted. Before optimization the Python pipeline already constructed oversized results before rejecting them. Detailed requests are at most 4 KiB with 25 records or eight requested IDs; dynamic responses are limited by the existing 5 MiB result guard. Compact root-cause references remain bounded by the existing per-issue evidence caps. Source/import history growth can still exhaust the shared archive budget and is rejected atomically.

Session-retained canonical + results are at most 10 MiB per session plus bounded log/progress/ownership overhead (40 MiB of main payloads at the default four-session capacity). This is not an OS-enforced process RAM quota. At most one active default operation stages files. Upload staging has a conservative derived ceiling of 30 MiB plus at most 32 KiB configuration: six independently bounded files/aggregates (incoming, previous canonical, previous archive, new canonical, new archive and raw output JSON). The retained archive/summary share 5 MiB, but raw Python JSON whitespace can differ from retained Node encoding, so disk estimates do not assume identical serialization. Questions/search stage at most a 5 MiB archive plus 4 KiB control and 30,000-byte output. Fixed generated paths in private OS temporary directories never become public URLs. Failed, cancelled, timed-out, reset and expired operations retain/clear state according to the existing rules and await child/directory cleanup.

All new routes preserve explicit local opt-in, loopback transport attestation, Host/Origin validation and owning-session cookies. Revision mismatches are rejected; archive and summary commit together with canonical data. Only successful dataset changes advance revision and clear the Evidence Log. Cross-session reads/exports were denied in live requests. No unexpected Combined conflict reproduced; intentionally stale evidence requests still return 409. The historical Task 6 409 cause remains unconfirmed.

## Validation and limitations

Observed validation: 78 frontend tests and 32 relevant Python unittest tests passed, as did TypeScript, ESLint and the production build. Tests include lossless equality, complete original/5,000-record reconstruction, Combined provenance preservation, bounds, revision/page errors, cross-session denial, failure recovery, cancellation, real archived-question timeout cleanup, expiry/reset and existing security/model baselines. The original synthetic fixture remains 239 analyzed, 68 positive, 171 negative, ten clusters and seven recommendations. Legacy live questions A–G and post-Combined questioning passed too.

Initial checkpoint work already supplied the archive codec, summary transport, session archive field, partial upload/question/search integration, evidence component and export client. This resume completed compressed prior-metadata reuse, deferred full QA validation, full-vs-summary export/count safety, small-dataset search availability, benchmark compatibility, focused tests, measured workflows and documentation. No Task 7B/UI polishing or LLM/Ollama integration was started. Kaggle permission remains pending.

- One sample per size, background activity uncontrolled; timings include instrumentation and do not measure prediction accuracy.
- Python timings use the same worker/phase boundaries. Dashboard encoding sizes compare Python UTF-8 JSON before/after; HTTP minification/revision adds a separate response boundary.
- Question control bytes exclude the bounded archive copied into a fixed private workspace; all records are loaded by the unchanged algorithms.
- HTTP New uses the same browserUpload boundary and warm 250-record session as Task 7A for large sizes. Old larger imports failed, so latency does not represent a successful old workflow.
- Historical whole HTTP workflow, evidence and export durations were not measured. They are unavailable, not inferred from summed requests or claimed comparable.
- Pipeline memory is sampled at the same pre-serialization point. New whole-worker peak includes serialization/QA and is not directly comparable to that earlier sample.
- New staged file bytes cover direct Python adapter files, excluding Next's output.json; temporary API disk bounds are documented separately.
- No browser automation; visual rendering/responsiveness and actual download clicks remain manual.

## Manual browser checklist

1. Run the explicitly enabled `guest:dev` launcher and open `http://127.0.0.1:3000/demo`. Use only the synthetic fixtures and explicitly authorize each import.
2. For 250/1,000/2,500/5,000 inputs, run New Analysis, observe real MVP/Discovery stages and confirm 239/950/2,375/4,750 analyzed reviews. Check sentiment/issue/source totals and the original 250-reference metrics.
3. Ask a count question and an evidence question. Inspect redacted source citations and Evidence Log. Read first/next/previous evidence pages; verify no thousands-row provenance list is rendered.
4. Download JSON and issue CSV. Check the full accepted count and distinct review IDs in JSON (not just the embedded summary). A modern browser supporting DecompressionStream is required for archive reconstruction. Check representative excerpts and formula-safe CSV cells.
5. Reselect/authorize the same fixture and run Combined. Expect zero new unique and incoming duplicates equal to the full upload size; at 5,000 inputs the analyzed total stays 4,750. Old Evidence Log entries should clear, then a new question should work.
6. Submit an invalid import, cancel another run, and verify the prior dataset/log remain. Reset and check details/export no longer work. Confirm desktop/mobile rendering and actual download clicks; these visual/browser checks remain pending.

## Files

Storage/bridge: `engine/ingestion/storage.py`, `engine/ingestion/browser.py`, `engine/discovery/session_data.py`. Session/APIs: `frontend/src/lib/demo/sessions.ts`, `frontend/src/app/api/demo/{upload,questions,data,query}/route.ts`. Browser: `frontend/src/lib/demo/{report,browser-upload,search,session-data,insights}.ts`, `frontend/src/app/demo/{page,browser-upload,enhancements,evidence-records}.tsx`. Tests: `tests/test_compact_storage.py`, `frontend/tests/compact-storage.test.ts`, `frontend/tests/automatic-upload.test.ts`. Tools: `scripts/{profile_result_storage,benchmark_large_synthetic,benchmark_compact_storage,report_storage_optimization}.py`, `frontend/scripts/{verify-compact,verify-questions,benchmark-large}.mjs`. Documentation: this file and `PROJECT_STATUS.md`. Generated measurements: `artifacts/benchmarks/task7a1-{profile,python,http,comparison}.json` (existing ignored artifacts directory). Fixtures were reused without modification.
