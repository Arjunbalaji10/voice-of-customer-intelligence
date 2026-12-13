# Session-owned processing progress

Focused inspection found a high-priority feature gap: `frontend/src/app/api/demo/upload/route.ts` awaited the entire child process, and the guest session manager had no progress record. `frontend/src/lib/demo/resources.ts` now consumes stdout during execution rather than waiting for the output file. A medium integration constraint is the fused/interleaved work in `engine/ingestion/normalize.py`, `engine/ingestion/combine.py` and `engine/discovery/pipeline.py`; the boundaries below deliberately reflect those loops. Live testing also exposed a medium dev hot-reload compatibility issue in the retained session singleton; method upgrades now preserve its ownership maps, results and running locks rather than creating a replacement store.

The existing upload response still commits normalized data, provenance and the validated report atomically. During that request, Python emits flushed JSON lines on stdout for actual work boundaries. Node consumes those lines while the child runs, validates stage names/status/counts, adds the server-created run ID and elapsed time, and keeps progress in the owning guest session. No review text, source labels, paths or exception messages are accepted as progress fields.

`POST /api/demo/progress` returns only the owning cookie's latest run snapshot. `DELETE /api/demo/progress` requests cancellation of that session's current operation. Both require the unchanged opt-in, loopback transport attestation and Host/Origin checks. There is no run-ID lookup or public file route. Existing timeouts, concurrency, cleanup and authorization rules remain authoritative.

The browser polls every 250 ms only during an analysis. That timer fetches backend state; it never advances progress, estimates percentages or delays processing. A baseline run ID filters old snapshots. A final read runs even if processing finishes before the first polling tick. The latest stage states and up to 64 recent events remain until replaced by another analysis or removed by session reset/expiry. Preview does not replace analysis progress. Run IDs are server-created and stale child events cannot update another run.

## Actual boundaries

| Panel | Stage | Counts |
| --- | --- | --- |
| AI MVP | Upload and request validation | Indeterminate |
| AI MVP | CSV parsing, validation, normalization/cleaning and deduplication | Uploaded rows on completion |
| AI MVP | New/combined dataset preparation | Final eligible canonical records |
| AI MVP | Canonical CSV ingestion | Canonical rows |
| AI MVP | Sentiment classification | Successfully completed record operations |
| AI MVP | Complaint and pain-point extraction | Successfully completed record operations |
| Discovery | Semantic embeddings | Successfully completed record operations |
| Discovery | Automatic clustering | Input records |
| Discovery | Recurring/emerging signals and recommendations | Groups evaluated |
| Discovery | Evidence-backed investigation actions | Input records on completion |
| Discovery | Report validation and dashboard preparation | Indeterminate |

Normalization's validation/cleaning/deduplication is fused in the current implementation, so it is one stage. Sentiment, complaint extraction and embeddings are interleaved per review and may all show processing simultaneously. Their counters advance only after actual successful operations, emitted at the first record, each 100 completed embeddings and at loop completion. Recurring signals, emerging signals and recommendation templates are computed in one discovery loop, not separate sequential jobs. The UI labels reflect this instead of claiming independent stages.

Elapsed time is server-measured from the current run's start and includes request/backend preparation; individual event timestamps remain the times of actual events. Processing speed/accuracy is not inferred from progress. Model failures, cancellation and timeout expose fixed safe codes and leave the previous successful dataset/report unchanged. Pending stages remain pending if never started. Completed work stays completed when later work fails. Progress is observational; pipeline algorithms, scores and report fields are unchanged.

## Verification and manual checks

Run `node scripts/verify-processing-progress.mjs` from `frontend` with the existing guest launcher running. It exercises the real client/polling endpoints and fixture, checks New/Combined counts, final stage retention, failure recovery and missing-session rejection, then resets only its own session. Python tests compare instrumented and uninstrumented reports exactly; frontend tests cover bounded storage, isolation, terminal states, fast completion, process output and hot reload.

1. Hard-refresh `http://127.0.0.1:3000/demo` under `guest:dev`.
2. Select `fixtures/synthetic/synthetic_uc_250.csv`, confirm authorization, click Run Analysis.
3. Observe separate AI MVP and AI Discovery Engine panels, run ID, measured elapsed time and available counts. Small runs may jump quickly between states; completed stages remain visible. No percentage should appear.
4. Confirm 250 input, 239 analyzed, 11 duplicates, zero rejected, 68 positive, 171 negative, 10 clusters and seven recommendations.
5. Select Combined Analysis, select and authorize the same file, then run. Expected: zero new, 250 incoming duplicates, 239 analyzed. This Combined browser check remains pending until the user explicitly confirms it.
6. During a run, click Cancel processing when available. Fast runs can finish before a click reaches the server; no artificial delay is introduced to prevent that. Confirm a cancelled run retains the previous dashboard. Malformed input should similarly retain it and show failed progress.
7. Reset the temporary session and confirm both the report and progress panel clear. A separate browser session must not see this session's progress.

Limitations: polling can miss short intermediate transitions; final stage snapshots retain them. Only the latest run and 64 recent events are kept, not a persistent audit history. Network failure may prevent progress display; the upload response remains authoritative. Expired/reset sessions return 401 and have no recoverable server progress. Existing single-process/crash-cleanup limits still apply. No manual Task 5 browser verification is claimed. Task 6 is not implemented.

## File manifest

Created: `frontend/src/lib/demo/progress.ts`, `frontend/src/app/api/demo/progress/route.ts`, `frontend/src/app/demo/processing-progress.tsx`, `frontend/tests/progress.test.ts`, `tests/test_processing_progress.py`, `frontend/scripts/verify-processing-progress.mjs`, and this document.

Modified: `engine/discovery/pipeline.py` (optional observational callbacks only), `engine/ingestion/browser.py`, `frontend/src/lib/demo/resources.ts`, `frontend/src/lib/demo/sessions.ts`, `frontend/src/lib/demo/browser-upload.ts`, `frontend/src/app/api/demo/upload/route.ts`, `frontend/src/app/demo/browser-upload.tsx`, `frontend/src/app/demo/browser-upload.css`, `frontend/src/app/demo/page.tsx`, `frontend/tests/automatic-upload.test.ts`, and `PROJECT_STATUS.md`. Normalization/merge semantics, model modules, scoring formulas and frozen references were not modified.
