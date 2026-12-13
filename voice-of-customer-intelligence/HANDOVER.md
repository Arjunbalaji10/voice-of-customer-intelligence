# Latest checkpoint — Task 16L complete (12 December 2026)

Feature freeze restored; no new phase is in progress. Resume from this checkpoint, not older implementation plans. Full findings, exact modified files, verification qualifications and limitations: `docs/TASK16L_FINAL_UX_TYPOGRAPHY_AND_RETRIEVAL.md`, final `PROJECT_STATUS.md` entry and private `artifacts/research/task16l/` evidence.

Fixed reproduced result visibility (successful custom responses were below the viewport), compact auto-collapsing exact saved questions, adaptive review grid/native reading drawer, locally hosted Inter/Plex typography, source/opportunity presentation and deterministic hash/history/fragment scrolling. Original review wording, calculations, protected data, algorithms, six quality tabs and authorized exports remain intact.

Passed: targeted browser 165, workflow 179, direct hashes/refresh 13, state/font/stale response 14, exports 42; contrast 38 scans / 5,111 text samples with zero failures; focused frontend 5, Python retrieval 4; frontend suite 124 passed and one existing capacity skip; final lint/typecheck/build and QA script lint. All 52 protected files unchanged. The report identifies unchanged-path evidence preceding the last navigation-only frame correction. Existing tracing warning and broader model/source-rights/session/accessibility/font-fallback limits remain.

Trusted production launcher is running at http://127.0.0.1:3000/demo using `.cache/task16j-demo`, restored to the original compatible study. Original snapshot remains `6c2aa53ea9d3c79e1093b677211989890ca670a37e6592a25e50f3affd4aaac0`. Do not terminate temporary sessions unnecessarily. No full Discovery rerun, independent holdout access, new dependency, external AI, deployment, consumer MVP or PPT work. Stop after Task 16L.

---
# Latest checkpoint — Task 16K complete (12 December 2026)

Feature freeze restored. The requested interaction/appearance refinement is complete; do not resume earlier implementation phases. See `docs/TASK16K_INTERACTION_AND_APPEARANCE_REFINEMENT.md` and the final `PROJECT_STATUS.md` entry for exact scope, findings, modified files and verification qualifications.

Passed: workflow browser 179/179, targeted appearance/interaction 115/115, theme-state 7/7, exports 42/42; contrast 38 scans / 5,180 text samples with no failures; focused tests 4/4; frontend suite 124 passed and one existing capacity skip; final TypeScript/lint/build. All 52 protected files unchanged. Existing build tracing warning remains. No full Discovery rerun, algorithm/dataset/export authorization changes, new dependencies, deployment, consumer MVP or PPT work.

Trusted production launcher is running at http://127.0.0.1:3000/demo using `.cache/task16j-demo`, restored to the original compatible study. The pre-existing copied-store analysis is preserved in private Task 16K artifacts. Original snapshot remains `6c2aa53ea9d3c79e1093b677211989890ca670a37e6592a25e50f3affd4aaac0`. Do not terminate temporary sessions unnecessarily. Retain known research-rights/model/accessibility/capacity limits and honest unavailable research packages after snapshot changes. No subsequent phase is in progress.

---
# Latest continuation — Task 16J (12 December 2026)

Task 16J is complete. This supersedes the older stopping points below. Continued from existing results without restarting implementation: saved workflow 179/179, appearance 113/113 and export 41/41 browser checks passed; broad frontend suite 124 passed with one skipped; focused regressions 16 passed; saved TypeScript, lint and production build checks completed. Fresh SHA-256 comparison confirmed all 52 protected files unchanged.

See `docs/TASK16J_FINAL_DESIGN_AND_EXPORTS.md` and the final Task 16J entry in `PROJECT_STATUS.md`. Private evidence remains under `artifacts/research/task16j/`. No new phase is in progress. Remaining limitations include compatible offline research preparation after reanalysis, existing model/retrieval weaknesses, representative browser/accessibility coverage, skipped capacity verification and unverified external source rights. User visual acceptance is not implied. No hosting, consumer MVP or PPT work was started.

---
# Task 7B.6 — Risk-based CSV authorization

Implemented and verified. Ordinary uploads use the existing authorization checkbox and explicit dataset type. The server hashes every selected CSV and records per-source `user_declared` or `independently_verified` processing authorization in full reports and JSON exports. Combined Analysis retains each file's status. Independent verification refers to documented processing rights reviewed by an administrator. Report authenticity labels remain separate. Existing reports can omit the new fields.

**Medium — universal preapproval caused unnecessary friction.** `frontend/src/app/api/demo/upload/route.ts` previously required a registry entry for every real CSV. `frontend/src/lib/demo/dataset-authorization.ts` now treats unlisted files as ordinary, with optional hash-targeted pending, prohibited and documented approved entries. **High — inconsistent pending enforcement.** The legacy synthetic CSV route in `frontend/src/app/api/demo/analyze/route.ts` previously lacked the pending hash check. Both routes now apply the same targeted policy. The known Kaggle hash stays pending by default. Its Task 7B.5 rights findings remain open, and no approval was installed or data imported.

Changes cover both CSV routes, the authorization helper, dataset and report types, dataset notice and upload guidance, Python browser ingestion metadata and report limitations, dataset regression tests, `docs/BROWSER_UPLOAD.md` and these continuity documents. The browser upload guide documents registry setup, review, approval and revocation. Enforcement identifies exact bytes. It cannot identify transformed copies of a restricted dataset.

Verification passed for 83 frontend tests, 36 targeted Python tests, TypeScript, ESLint and the production build. Regression coverage includes ordinary real-mode upload with fictional fixture data, the known pending digest for both types, denial and previous-result recovery, and typed Combined Analysis. The synthetic baseline remains 239 unique, 68 positive, 171 negative, 10 clusters and seven recommendations. Localhost restrictions, privacy controls, questions and exports passed their regression checks.

Next continuation: no further task started. Manual browser verification remains pending. If requested, follow the browser upload guide with synthetic or appropriately authorized fixtures. Resume the known Kaggle review only when the outstanding release and upstream rights evidence in Task 7B.5 is available. This checkpoint supersedes earlier universal allowlisting instructions.


# Task 7B.5 — Kaggle screenshot reassessment

Authorization remains pending. The user-supplied Kaggle screenshot details identify Prajwal Dongre as the publisher of [Urban Company Customer Service Reviews](https://www.kaggle.com/datasets/prajwaldongre/urban-company-customer-service-reviews), name MouthShut and Amazon as original sources, and record a publisher declaration of CC0 Public Domain and a 1–5 rating scale. The collector manifest now records this evidence separately from processing permission.

**Medium — exact release linkage.** Local file metadata matches the listed filename and size (176,320 bytes, displayed as 176.32 kB). The header matches the listed columns apart from capitalization of Review_Title. The recomputed SHA-256 is 7edcfa7b6f1891bb44ebf44172bdaa9005a45b6be9e50cea328984bfa46b5a43, matching the manifest and upload route pending block. This corroborates the listing connection. Exact version and release bytes still need a versioned checksum, a byte-identical authorized release copy, or equivalent publisher documentation.

**High — upstream reuse rights.** [MouthShut terms](https://www.mouthshut.com/contact/terms-of-service) state that contributors retain ownership and license content to MouthShut. Its [copyright notice](https://www.mouthshut.com/contact/legal-overview) directs publishers to obtain permission before reproducing reviews. [Amazon customer content terms](https://digprjsurvey.amazon.co.uk/csad/help/node/Tq9tBveWUqWWNw2ZaV) grant rights to Amazon. The [UK Conditions of Use](https://digprjsurvey.amazon.co.uk/csad/help/node/GLSBYFE9MGKKQXXM) also restrict substantial extraction for reuse. The listing does not identify the Amazon marketplace or collection dates and method, so these UK terms illustrate the restriction without establishing which terms governed this collection. No applicable grant covering this corpus was evidenced. CC0 covers rights held by the publisher and does not clear underlying rights or necessary consents.

Next continuation: obtain a release identifier linked to the exact bytes and source records identifying the original pages or exports, Amazon marketplace and acquisition method. Establish documented authority for acquisition, redistribution and intended local processing for both sources, including any privacy and evidence-export conditions. If sufficient, prepare the exact server approval and pending-status transition for user confirmation, then validate CSV encoding, mapping, rating values, historical dates and privacy exclusions. Verification in this pass was documentary review, byte count, header and hash. Review rows were not inspected or imported. No approval or runtime changes were made.


# Task 7B.4 simplified CSV upload ? 11 December 2026

Completed the scoped implementation. Dataset type starts empty (Synthetic Data / Real Customer Reviews); New/Combined mode and CSV upload remain; one checkbox reads exactly ?I confirm that I am authorized to upload and analyze this dataset.? Removed both real-data reference text fields and per-file checkboxes. Preserved visual classes, optional Preview/Advanced Configuration, historical-date controls and all downstream processing. Neutralized synthetic-only header copy and replaced the ABSA-specific form warning with general approval guidance.

Inspection findings: **Medium usability** ? `frontend/src/app/demo/browser-upload.tsx` required two documentary fields in the main flow and repeated authorization per file. **High authorization trust gap** ? `frontend/src/lib/demo/dataset.ts` and `/api/demo/upload/route.ts` previously accepted browser-authored documentary references without server-owned approval. Resolved through `dataset-authorization.ts`: real files require an exact SHA-256 entry in private server environment `VOC_APPROVED_DATASETS`, with explicit approved status and bounded documentary provenance/processing-permission references. Server references replace client claims. Missing/malformed/incomplete/pending approvals fail closed with 403 `DATASET_NOT_APPROVED`. The known pending hash remains blocked before lookup. No approval records were added; checkbox/type selection grants no processing rights. Mixed-type guards remain inside the session lock; failed imports retain committed results and logs. Reports conservatively retain their existing authenticity labels.

Files created: `frontend/src/lib/demo/dataset-authorization.ts`, `frontend/tests/dataset-authorization.test.ts`.
Files modified: `frontend/src/app/demo/{browser-upload.tsx,page.tsx}`, `frontend/src/lib/demo/{dataset.ts,browser-upload.ts}`, `frontend/src/app/api/demo/upload/route.ts`, `frontend/tests/{automatic-upload.test.ts,dataset-types.test.ts}`, `docs/BROWSER_UPLOAD.md`, `PROJECT_STATUS.md`, `HANDOVER.md`. No Python/model/AI/search/clustering/evaluation/baseline/database/authentication/deduplication/date algorithm files changed. Existing unrelated working-tree changes preserved; no commit made.

Verification: 83 frontend tests passed, including actual component handlers, server rejection of client-only rights claims, exact-byte approval lookup, pending/malformed approval rejection, typed combination, prior-result preservation, questions, exports and security regressions. 36 relevant Python unittest tests passed (including 5,000-record compact storage/combination), TypeScript, ESLint and production build passed. No new live HTTP or manual browser pass is claimed.

Limitations/manual checks: no actual visual browser verification or genuine real-data ingestion claimed. No authorized real export exists; zero real approvals/imports added. Administrative configuration requires external documentary verification and exact file hashes; no automated source/license authenticity verification is claimed. Old live real-declaration simulation scripts require test-owned server approvals now; they were not rerun. Existing 5,000-input live results remain historical Task 7B.3 evidence. Existing `docs/ARCHITECTURE.md:91` whitespace issue is unrelated and unchanged.

Exact next continuation: perform the Task 7B.4 manual checklist in `docs/BROWSER_UPLOAD.md`: initial empty selection/one checkbox and desktop/mobile layout; synthetic fixture baseline (239 unique, 68 positive, 171 negative, 10 clusters, seven recommendations); same-file Combined (zero new, 250 duplicates, 239 total); mixed-type block; unapproved real New rejection preserving prior report/log; questions and export clicks. Real success requires genuine documented approval/configuration first. Latest Task 7B.3 date/export visual checks and additional live independent-session isolation remain pending.

Remaining deliverables: authorized real-source acquisition and empirical quality validation; outstanding browser/isolation verification; independent Stage G evaluation/custody and candidate-lock work; durable persistence, live Supabase tenant/privilege verification, n8n and deployment only under future explicit scope. Historical model-quality limitations and original Combined-409 diagnosis remain as documented below. Stop after Task 7B.4; no next task started.

# Codex handover

Checkpoint: **11 December 2026, Asia/Calcutta**. This document records the completed Task 7B.3 checkpoint and the subsequent documentation-only handover request. Paths below are relative to the main repository unless stated otherwise.

## 1. Exact stopping point and first action

**Task 7B.3 implementation and automated/live-HTTP validation are complete.** The last response reported the results to the user. The user then requested this handover. No further implementation task has been requested, no new phase has started, and no Task 7B.3 code is intentionally left half implemented.

The outstanding immediate work is **manual browser verification of the latest dataset-type/historical-date changes**, plus a repeat of the additional live second-session isolation check when capacity is available. Actual authorized real-data validation remains blocked on an approved dataset and documented rights. These are distinct from the synthetic automated/API checks that passed.

For a new session:

1. Read this document and the top Task 7B.3 entry in `PROJECT_STATUS.md`.
2. Check the current working tree and any newer user instructions. Preserve all existing work.
3. If asked to continue verification, follow section 10. Do not restart completed architecture discussions, full repository inspections, benchmarks or permission research without a concrete reason.
4. If no further task is given, report readiness and outstanding checks. Do not infer approval to begin n8n, scraping, model changes, persistence, deployment or UI redesign.

The guest server was already running at `http://127.0.0.1:3000` during the last live tests. Its continued availability is **not guaranteed** in the next session. Do not kill or restart it without considering the user's current temporary session. Restarting destroys server memory and results.

## 2. Project purpose, repositories and source of truth

Main repository:

```text
Z:\Urban Company\voice-of-customer-intelligence
```

Sibling acquisition/import tooling:

```text
Z:\Urban Company\UrbanCompany-Feedback-Collector
```

The project is an Urban Company Voice of Customer Intelligence MVP: upload permitted feedback, clean/redact/deduplicate it, classify sentiment and complaints, discover recurring/emerging issues, expose evidence-backed recommendations, and answer bounded questions against the committed dataset.

The current functional product is a **temporary, explicitly enabled, localhost-only guest application**, not a publicly deployed persistent analytics service. It needs no login for approved local guest analysis and sends no guest review data to Supabase.

Use current source plus the newest applicable entries in `PROJECT_STATUS.md`. That file is a historical log and is not strictly chronological throughout. Older sections and `docs/ARCHITECTURE.md`, `docs/TEMPORARY_GUEST_ANALYSIS.md`, the frontend README and the Stage F handoff contain obsolete statements such as progress being unimplemented, date-only records being universally incompatible, ordinary `npm run dev` being sufficient for guest APIs, or large uploads failing before storage optimization. Do not treat those as the current state.

Useful detailed references:

- `docs/BROWSER_UPLOAD.md`
- `docs/PROCESSING_PROGRESS.md`
- `docs/QUESTIONS_EVIDENCE_LOG.md`
- `docs/STORAGE_OPTIMIZATION.md`
- `docs/LARGE_SCALE_BENCHMARK.md`
- `docs/TEMPORARY_GUEST_ANALYSIS.md`
- `docs/STAGE_F_HANDOFF.md`, `docs/EVALUATION_PROTOCOL.md`
- Sibling collector `docs/TASK7B_COLLECTION.md`, `config/source_availability.json`

## 3. Non-negotiable constraints

- Preserve guest transport attestation, loopback binding, Host/Origin validation, session isolation, explicit authorization, concurrency controls, atomic commits, previous-result preservation and resource ceilings.
- Do not alter AI algorithms, recommendation/evaluation scoring, frozen evaluation references, Supabase schema, RLS or existing authentication safeguards as incidental work.
- No new LLM, Ollama, paid API, unnecessary dependency, persistent guest database, SQLite or new Supabase storage integration.
- No new scraping or collection without an established permitted access **and analysis** route. User approval alone does not override platform restrictions or upstream rights.
- Do not scrape the Urban Company app or logged-in pages, bypass authentication/CAPTCHA/rate limits, or retry restricted unofficial endpoints.
- **Kaggle authorization remains pending. Do not process its pending raw dataset. Do not import the ABSA/historical candidate corpus until provenance and processing rights are cleared.**
- Never fabricate feedback, customer roles, ratings, dates, times, timezone offsets, service categories or provenance. Do not mix synthetic records into a real acquired dataset.
- Use existing synthetic or explicitly authorized fixtures. Do not run a broad test/evaluation command that may read private holdout inputs or rescore frozen references without approval.
- No n8n implementation, next project phase or full UI polishing was authorized by the latest task.

## 4. Working tree and environment cautions

At handover, the working tree contains many existing modifications and untracked implementation files: most of `frontend/src`, `frontend/tests`, `engine/discovery`, ingestion adapters, fixtures, scripts and documentation are untracked. Some tracked README/architecture/planning files were already modified before Task 7B.3. **Untracked does not mean disposable.** Do not clean, reset, overwrite, stage or commit everything automatically. No commit was made for Task 7B.3 or this handover.

An existing unrelated whitespace issue was reported by `git diff --check`: `docs/ARCHITECTURE.md:91`, new blank line at EOF. It was left untouched. Some files use CRLF and Git reports line-ending warnings. Use explicit UTF-8 when editing Unicode text in Windows PowerShell.

- Windows PowerShell; main workspace root `Z:\Urban Company`.
- Existing Python environment: main repository `.venv\Scripts\python.exe`; `pyproject.toml` requires Python `>=3.14,<3.15`, with no third-party runtime dependencies for the local engine. Previous documentation records Python 3.14.7; verify runtime if reproducing locked work.
- Frontend package: Next.js `^16.5.0`, React `^19.3.1`, TypeScript `~5.9.3`, Tailwind 4; use installed lockfiles/dependencies rather than upgrading.
- Read `frontend/AGENTS.md` and applicable installed `node_modules/next/dist/docs/` guides before changing Next.js behavior. The installed version carries explicit agent instructions.
- Do not print `.env.local`, secrets, cookies, transport tokens or raw customer content into logs or documentation.
- Browser automation tools were unavailable in the completing session. Actual component handlers/rendering were exercised in a small test harness; this is not visual browser verification.

## 5. Implemented architecture

### Browser to Python

```text
/demo BrowserUpload component
  -> browser-upload.ts validates selection/options and establishes guest session
  -> POST /api/demo/upload?mode=new|combined (multipart; optional preview=true)
  -> existing guestSessions.run lock + bounded private temporary directory
  -> python -m engine.ingestion.browser <server-selected directory> [--compact]
  -> normalization + optional canonical merge
  -> unchanged local discovery pipeline
  -> sidecar dataset/date/role annotations + validated compact/full output
  -> atomic server session commit; dashboard update on success only
```

The frontend requests `compact-v1` results. Python emits real progress JSON lines while running. Node validates those events and exposes session-scoped polling. Python is a bounded child process, not a new HTTP service. No review input path is supplied by the browser.

### Core file map

| Concern | Main entry points |
| --- | --- |
| Upload form and handlers | `frontend/src/app/demo/browser-upload.tsx`, `frontend/src/lib/demo/browser-upload.ts` |
| Upload API | `frontend/src/app/api/demo/upload/route.ts` |
| Loopback trust boundary | `frontend/scripts/guest-server.mjs`, `frontend/src/lib/demo/local.ts` |
| Ownership, revisions, locking, state | `frontend/src/lib/demo/sessions.ts`, `frontend/src/app/api/demo/session/route.ts` |
| Subprocesses/private temp cleanup | `frontend/src/lib/demo/resources.ts` |
| Dataset declarations and labels | `frontend/src/lib/demo/dataset.ts`, `frontend/src/app/demo/dataset-notice.tsx` |
| Python browser adapter | `engine/ingestion/browser.py` |
| Canonical normalization and merge | `engine/ingestion/normalize.py`, `engine/ingestion/combine.py` |
| Date/role sidecars and answer context | `engine/ingestion/review_metadata.py` |
| Compact archive/summary | `engine/ingestion/storage.py`, `frontend/src/lib/demo/report.ts` |
| AI processing | `engine/discovery/pipeline.py`, existing classification/embedding/retrieval modules |
| Progress | `frontend/src/lib/demo/progress.ts`, `/api/demo/progress/route.ts`, `demo/processing-progress.tsx` |
| Questions and log | `/api/demo/questions/route.ts`, `frontend/src/lib/demo/questions.ts`, `demo/questions.tsx`, `engine/discovery/questions.py` |
| On-demand records and export | `/api/demo/data/route.ts`, `frontend/src/lib/demo/session-data.ts`, `demo/evidence-records.tsx` |
| Dashboard, export serialization | `demo/page.tsx`, `demo/enhancements.tsx`, `frontend/src/lib/demo/insights.ts` |
| Legacy/display-only flows | `/api/demo/analyze/route.ts`, `/api/demo/sample/route.ts`, `frontend/src/lib/demo/upload.ts` |

API paths in the table are under `frontend/src/app`; demo paths are under `frontend/src/app/demo`.

### AI and questions

The working local model uses the existing lightweight supervised/statistical classifier with contextual classification rules, extractive complaint/pain-point evidence, local normalized topic-posterior/lexical-hash embeddings, deterministic clustering, exact dated-window calculations and evidence-linked action templates. It is not an external general-purpose LLM. No model downloads or paid inference are needed.

Questions use the entire committed dataset, existing classifications/clusters/recommendations and local evidence retrieval. They produce deterministic supported counts, bounded excerpts, source/review/cluster references and limitations. Unsupported compositions/filters and unrelated questions abstain. Similarity is not confidence or accuracy. Real-world accuracy has not been established.

Question requests contain a server-owned committed revision, not a browser-supplied report. Successful New/Combined commits change revision and clear older Evidence Log entries. Failed analyses/questions preserve the old dataset/log. Question work uses a **noncommitting** session transaction and must not erase normalized data/archive. Display-only imported JSON and bundled sample reports do not become a new canonical guest dataset for questions/combination.

### Temporary storage

Each session retains canonical normalized CSV bytes, a compact dashboard envelope and a lossless compressed full-details archive. The archive contains complete accepted records/import provenance; summary records are only a dashboard subset. Questions/search operate against the full archive. Record/evidence pages and complete export are revision checked and session owned. Public static file paths are never used for guest results.

The dashboard is validated as a summary (`isDashboard`); a full report is validated by `isReport`. Retrieve the full report with `completeReport` before full JSON export. `reportJSON` deliberately rejects a compact summary. CSV export is an **issue summary**, not a full per-review CSV export; it contains dataset context and formula-injection protection. Full JSON preserves all accepted review evidence and metadata.

### Security and resource bounds

The dedicated guest launcher binds `127.0.0.1:3000`, checks both socket addresses, rejects forwarding/proxy headers, removes a client-supplied transport marker and injects a process-generated secret marker. The API requires explicit `VOC_LOCAL_DEMO=true`, the trusted marker, an allowed exact Host and matching HTTP Origin. Host alone is never proof of loopback transport. Do not proxy or expose this listener publicly, or manually synthesize a fixed transport secret as a launcher substitute.

Session identifiers use 32 cryptographically random bytes, live only in server-managed memory and are owned through host-only HttpOnly SameSite=Strict cookies scoped to `/api/demo`. Secure is omitted for the approved HTTP-loopback transport. Restart/expiry removes server state. The normal New/bootstrap flow can recover an obsolete cookie through one bounded retry; Combined never silently creates a replacement dataset/session.

| Limit | Current default |
| --- | --- |
| Files per upload / input batch | 10 |
| Per-file and aggregate upload bytes | 5 MiB (aggregate is also 5 MiB) |
| Per-file / aggregate canonical rows | 10,000 |
| Retained canonical normalized CSV | 5 MiB |
| Retained dashboard envelope + compressed archive together | 5 MiB |
| Full archive expansion guard | 32 MiB |
| Active guest sessions | 4 |
| Processing concurrency | 1, with session locking |
| Absolute session lifetime | 30 minutes |
| Processing/subprocess deadline | 60 seconds |
| Progress storage | Latest run, at most 64 validated events |
| Question | 500 characters / 2,000 UTF-8 bytes; 4 KiB request |
| Evidence Log | 20 entries / 240 KiB per session; bounded answer/excerpt sizes |

Existing bounded configuration: `VOC_GUEST_SESSIONS` (ceiling 16), `VOC_GUEST_LIFETIME_MS` (ceiling 3,600,000), `VOC_GUEST_CONCURRENT` (ceiling 2), `VOC_GUEST_TIMEOUT_MS` (ceiling 120,000). Do not raise these to mask failures. Upload framing/read deadlines, child output monitoring and cleanup are in `resources.ts`. Bounds are monitored application limits, not OS RAM/disk quotas. Normal failure/cancellation/timeout awaits child/temp cleanup before releasing locks. Abrupt process/OS termination may leave private OS temp files; crash-proof erasure/recovery is not implemented.

## 6. Completed work by phase

| Phase | Completed outcome / caveat |
| --- | --- |
| Foundation | Next.js/Tailwind frontend, Supabase Auth/security/read foundation and schema/RLS preparation exist. Guest analysis is independent. Do not infer verified durable ingestion or complete live Supabase tenant/security readiness from a reachability check. |
| AI Stages A–F | Local classification, extraction, complaint-aware retrieval, discovery, evaluation UI and locked synthetic benchmark work exist. Stage F stabilization/manual checks were recorded. Benchmark quality limitations remain; see section 8. |
| Task 1 | Bounded multi-file CSV normalization: UTF-8/BOM/Windows-1252, aliases/explicit mappings, explicit rating/date configuration, validation, redaction, text deduplication, provenance and accurate diagnostics/counts. |
| Tasks 2–3 | Secure temporary sessions and working browser upload/preview/advanced configuration through `/api/demo/upload`. |
| Task 4 | Default New Analysis and compatible canonical Combined Analysis; atomic replacement, cross-upload deduplication and separate current/historical import counts. Form styling/source validation and simplified upload usability fixes completed. |
| Browser 401 fix | Stale/duplicate-path cookies now fail closed and are cleared; bounded New/bootstrap recovery; duplicate legacy Analyze CSV control removed. See section 8. |
| Task 5 | Real backend progress through session polling, separate AI MVP/Discovery panels, cancellation/failure handling and fast-completion final reads. |
| Task 6 | Evidence-grounded bounded questions and session Evidence Log. Regression/diagnostics for Combined-after-questions; original affected-session cause not proven. |
| Task 7A / 7A.1 | Synthetic 1,000/2,500/5,000 fixtures and benchmarking; compact/lossless storage removed previous large-envelope and QA-snapshot blockers. Complete 5,000-input workflow verified. User later confirmed all ten Task 7A.1 manual browser checks. |
| Tasks 7B / 7B.1 | Sibling collector offline authorized-import tools, permission/source research, provenance/quality reporting and synthetic platform integration. Actual acquired real reviews: **zero**. |
| Task 7B.2 | Focused acquisition instructions existed; no new permitted collection route or successfully acquired dataset is evidenced in the current checkpoint. Do not invent a success or repeat research without new permission evidence. |
| Task 7B.3 | Explicit dataset types, same-type combination, historical-date sidecars, unrated feedback, reviewer-name exclusion, role coverage and labels across reports/questions/log/exports; automated/live synthetic verification complete. |

### Task 7B.3 rules to preserve

- Browser selector starts empty. Both real and synthetic uploads still need explicit authorization.
- Real declarations need nonempty bounded provenance and processing-permission references. Client selection does **not** establish authenticity/rights; server-owned context sets `independently_verified: false` and labels real data as user-declared/unverified.
- Same-type Combined is allowed. Both mixed-type directions return `409 DATASET_TYPE_MISMATCH`, enforced under the session lock. New can switch types only after success. Legacy untyped sessions require a successful New first.
- Metadata accompanies overview, AI MVP, Discovery, recommendations, questions, Evidence Log, evaluation context and JSON/issue CSV exports. Empty-cluster CSVs still carry dataset metadata. Synthetic findings are explicitly simulated.
- Roles are `customer`, `service_professional`, `unknown`. Unknown is the default. Non-unknown declarations/role columns require supporting evidence references. Conflicting duplicate role declarations remain unknown. **All roles are included; coverage and zero role exclusions are reported. No customer-only filter was implemented.**
- Evidence Log rendering requires a matching committed revision, preventing stale entries from appearing as the newly switched dataset's log. Failed uploads retain the previous matching revision/log.
- The compatibility `/api/demo/analyze` route now requires explicit `dataset_type=synthetic` and `authorized=true`; its legacy helper requires an explicit declaration. Real/historical canonical imports go through `/api/demo/upload`. The fixed bundled sample is explicitly labelled synthetic.

### Historical date implementation

Candidate schema: `Unnamed: 0,userName,content,at,score,thumbsUpCount`. `content`/`score` aliases were reusable; `at` is now a date alias. Index, reviewer names and unused columns are not copied into canonical review content. Known name columns are masked in previews and cannot be explicitly mapped into canonical fields.

For `2/25/2022 13:28`, configure `%m/%d/%Y %H:%M` and leave an unknown timezone blank. ISO date-only values are automatic. Empty ratings are accepted; nonempty ratings still require an explicitly known scale. Do not assume 1–5 solely from a column called `score`.

The canonical engine recorded-instant contract was **not weakened**. Browser uploads opt into `preserve_partial_dates`; incomplete/unknown-timezone values produce no canonical instant (`source_created_at` empty in CSV / null in report), while provenance and enriched review records preserve `review_date.original`, `local`, `precision`, `timezone`, `trend_eligible` and fractional precision information where available. Unknown timezone stays null, including explicit unknown zero-offset forms; no midnight or UTC offset is invented. Complete ISO aware instants retain prior behavior.

`engine/discovery/pipeline.py` still compares exact aware instants for recent/prior windows and excludes missing instants. Historical/partial records remain usable for sentiment, complaints, clustering and evidence but do not become exact-instant trend observations. Dataset context reports accepted source calendar-date bounds and excluded-instant counts. Legacy `undated_records` means no usable exact recorded instant; the question UI explains this rather than claiming no calendar date was recorded.

Legacy direct normalizer callers retain strict date behavior by default. The sibling collector was **not** migrated to the new historical sidecar in Task 7B.3; its earlier date-only/timezone staging/export constraints may still apply. Do not claim end-to-end collector compatibility for historical real data without testing an authorized path.

### Task 7B.3 file manifest

Created:

- `engine/ingestion/review_metadata.py`
- `tests/test_review_metadata.py`
- `frontend/src/lib/demo/dataset.ts`
- `frontend/src/app/demo/dataset-notice.tsx`
- `frontend/tests/dataset-types.test.ts`

Modified (brace groups enumerate individual files):

- `engine/ingestion/{normalize.py,browser.py}`; `engine/discovery/questions.py` (answer context wrapper, not classification/retrieval algorithm changes).
- `frontend/src/lib/demo/{browser-upload.ts,sessions.ts,report.ts,questions.ts,upload.ts,insights.ts}`.
- `frontend/src/app/api/demo/{upload,analyze,sample}/route.ts`.
- `frontend/src/app/demo/{browser-upload.tsx,page.tsx,processing-progress.tsx,questions.tsx,enhancements.tsx,root-cause.tsx,evidence-records.tsx,evaluation/viewer.tsx}`.
- `frontend/tests/{automatic-upload,browser-upload,compact-storage,demo,evaluation,progress,questions,root-cause,upload-form}.test.ts`.
- `frontend/scripts/{verify-compact.mjs,verify-questions.mjs,verify-collector.mjs,benchmark-large.mjs}`.
- `PROJECT_STATUS.md`.

`HANDOVER.md` was added only for the subsequent handover request. No application behavior changed while creating it.

## 7. Last validated results and reproduction commands

Latest completed application checks, before this documentation-only request:

- **82 frontend tests passed**; no failures/skips in that suite.
- **36 relevant Python unittest tests passed**; focused historical-date tests were rerun after precision/unknown-offset guards and passed.
- TypeScript, ESLint and production build passed.
- Real upload/question client functions exercised live localhost HTTP. This is stronger than isolated API calls but does not establish visual browser rendering/download behavior.
- UI hook/render harness checks mandatory selection, real-reference requirements, serialization and stale Evidence Log hiding; it is not a DOM/browser automation claim.

| Synthetic inputs | Accepted unique | Initial duplicates | Rejected | Same-file Combined incoming duplicates | New unique on reupload |
| ---: | ---: | ---: | ---: | ---: | ---: |
| 250 | 239 | 11 | 0 | 250 | 0 |
| 1,000 | 950 | 50 | 0 | 1,000 | 0 |
| 2,500 | 2,375 | 125 | 0 | 2,500 | 0 |
| 5,000 | 4,750 | 250 | 0 | 5,000 | 0 |

Original browser-upload baseline: **239 analyzed, 68 positive, 171 negative, 10 clusters, seven recommendations**. The older raw/direct pipeline fixture reports 250 records and 182 negative because that legacy path does not perform the browser adapter's text deduplication. Do not confuse those two baselines or change fixtures to force them to match.

At 5,000 inputs, final live New/Combined took **39.290 / 47.253 seconds**; question request **7.309 seconds**. Dashboard response: **67,875 bytes**. Largest retrieved compressed details archive: **2,648,770 bytes**. Full JSON: **13,842,851 bytes**, reconstructing all 4,750 distinct accepted records. These are machine/load-specific observations, not universal capacity guarantees. All 11 actual stage completions, full-dataset QA evidence outside the dashboard subset, pagination, exports, revision guards and failed-import recovery passed.

Primary latest machine report: `artifacts/benchmarks/task7b3-http.json`. Older reports: `artifacts/benchmarks/task7a1-{profile,python,http,comparison}.json`, `task7b-collector-integration.json`, and `task7a*.json`. Generated artifacts may be ignored by Git and absent from another checkout. The current `verify-compact.mjs` writes `task7b3-http.json`.

Run targeted Python checks from the repository root:

```powershell
.\.venv\Scripts\python.exe -m unittest tests.test_review_metadata tests.test_upload_normalization tests.test_browser_adapter tests.test_combined_analysis tests.test_questions tests.test_processing_progress tests.test_compact_storage tests.test_automatic_upload -v
```

Frontend checks from `frontend`:

```powershell
npm test
npm run typecheck
npm run lint
npm run build
```

Start the approved guest listener from `frontend` if an existing server is not already in use:

```powershell
$env:VOC_LOCAL_DEMO = 'true'
$env:VOC_PYTHON_PATH = (Resolve-Path '../.venv/Scripts/python.exe').Path
npm run guest:dev
```

Open `http://127.0.0.1:3000/demo`. For a built application use `npm run guest:start` with the same explicit opt-in/environment. Existing `.env.local` supplies the separate public Supabase/app configuration where required; do not copy values into this document. Ordinary `npm run dev` or `next start` alone lacks the trusted guest transport marker and is not the guest launcher.

With the guest server running, execute these **sequentially**, preferably without simultaneous builds/heavy tests:

```powershell
node --experimental-strip-types scripts/verify-compact.mjs
node --experimental-strip-types scripts/verify-questions.mjs
```

These scripts use existing synthetic fixtures. The question script also tests the real-declaration branch with clearly documented fabricated fixture references, both mixed-type blocks, same-type combination, switching and historical metadata. That is **not** acquisition/authenticity verification of real reviews. Scripts clean up their own sessions, not the user's. If an additional session cannot be created at capacity, they explicitly record the live isolation subcheck as unavailable rather than claiming a pass; independent-session integration tests remain authoritative for that tested behavior.

## 8. Known bugs, unresolved diagnoses and limitations

| Item | Status and evidence | Safe next action |
| --- | --- | --- |
| Historical Combined-after-questions 409 | User supplied `Start a New Analysis before combining datasets.` This identified missing canonical CSV **or** missing dedup metadata, not why state was lost. Root cause in the original affected session remains unconfirmed. Current regression/live workflows succeed. | Capture only the new safe error code if it recurs; inspect that owning session's state and revision/lock path. Do not bypass 409 or reconstruct missing identity keys from redacted text. |
| Specific Combined diagnostics | `COMBINED_DATASET_MISSING`, `COMBINED_METADATA_MISSING`, `DATASET_TYPE_MISMATCH` distinguish missing state/type conflicts. Stale question revisions and legitimate busy work are separate protections. | Preserve prior results/log. Expired or untyped sessions need a deliberate successful New. |
| Previous repeated browser 401 | Reproduced stale/duplicate-path cookies surviving restart/expiry; session POST did not clear them, and browser bootstrap stalled. Fixed by closed 401 plus guest-cookie deletion and one bounded New/bootstrap retry. Security-gate failures are 403, not this ownership 401. | Do not disable attestation/auth checks. An initial stale 401 followed by session 200 is valid recovery; indefinite 401 merits inspection. Combined must not silently adopt a new empty session. |
| Previous browser called `/analyze` | Duplicate legacy CSV UI was still wired to that route; removed. A stale bundle was not needed to explain it. Legacy route remains guarded compatibility code. | Current normal browser CSV path must use `/upload`. |
| Session capacity | Last live server could not create an additional independent session at the four-session default. Latest live reports record that subcheck as unavailable; integration isolation tests passed. | Reset only a session the user/test owns, or wait for expiry. Do not evict other user sessions or raise limits as a shortcut. |
| Load-sensitive 5,000-row deadline | One earlier loaded Combined verification hit the unchanged 60-second deadline. Final complete run passed within it. Existing cancellation/timeout cleanup and preservation tests passed. | Reproduce under controlled load before proposing optimization. No blind timeout/limit increase. |
| Latest visual checks | Task 7B.3 visual form/context/download clicks have not been manually confirmed. Earlier Tasks 1–6 and Task 7A.1 have user confirmations recorded in status. | Follow section 10; do not carry earlier confirmations forward to new UI changes. |
| Authorized real data | Zero acquired/authorized real reviews available at this checkpoint. Real-declaration tests used synthetic fixtures only. | Obtain documentary rights and an authorized export; then validate without treating declaration as independent verification. |
| Exact trends for partial dates | Intentionally excluded because no exact aware instant is known; calendar-date evidence remains available. | A different interval/trend policy would be new architecture/algorithm work, not a quick UTC conversion. |
| Collector historical compatibility | Collector's older strict date export/staging rules were not updated with website sidecars. | Inspect only that authorized import path if asked; do not map away known dates to force eligibility. |
| Model/evaluation quality | Curated English vocabulary, synthetic development sets, possible overfitting and a documented conduct-category evidence-span regression. Frozen Stage F metrics are below milestones; mechanical evidence integrity is not semantic correctness. | No incidental model tuning or benchmark/reference edits. Independent evaluation remains separate work. |
| Stage G | **Deferred, not passed**: incomplete independent labels, reviewer unavailable and custody/blinding limitations; no Stage G inference/scoring performed. | Preserve reviewer/holdout material and locks; do not read or score it during routine tests. |
| Candidate locks | Historical Stage F locks protect a prior exact source/artifact/runtime bundle. Subsequent product work changed some locked source paths. Current lock validity was not reverified in Task 7B.3. | Do not claim the current working tree still matches an old candidate lock, overwrite locks, or rescore/relock without separate authorization. |
| Persistence and abrupt crashes | Guest results expire/disappear on restart; normal cleanup works, abrupt termination can leave OS temp files. Same-OS-account processes are outside the isolation boundary. | Do not promise durable history, crash recovery or secure erasure. |

Historical frozen Stage F synthetic results recorded in status include strict P@5 **22/90**, macro Recall@5 **29.17%**, MRR **0.50**, reference ceiling **60/90**, sentiment **54%**, complaint macro F1 **79.38%** and pain-point recall **11/26** at IoU ≥0.5. These are historical fixed benchmark results, not the uploaded synthetic dashboard's sentiment distribution and not independently verified real-world accuracy. Do not rerun a frozen benchmark just to refresh this handover.

An older standalone local n8n assignment-demo export/runbook exists (`workflows/synthetic-demo.json`, `workflows/SYNTHETIC_DEMO_RUNBOOK.txt`). Status records its install blocked by a registry connection reset while fetching `dom-serializer@3.2.0`; n8n execution/browser verification was not completed. Its existence is **not** approval or proof of integrated current guest orchestration. Current tasks explicitly deferred n8n. Older workflow assumptions may need explicit dataset declarations if a future task authorizes revisiting them.

## 9. Data acquisition checkpoint

The user explicitly said **no authorized export is available**. User permission to investigate public/independent sources did not establish third-party processing rights. Existing findings are recorded in the sibling collector; do not repeat them without new evidence:

| Source | Recorded blocker / required new evidence |
| --- | --- |
| Google Play | Existing research identified crawler restrictions on review-fetch routes; no permitted automated acquisition/analysis basis established. Need an authorized export or express applicable permission. |
| Apple public RSS | Existing research identified generic-crawler RSS restrictions; public availability was not treated as a reuse license. Need applicable permission/authorized export. |
| Reddit / YouTube / Trustpilot | Existing access/use/processing restrictions unresolved; consult source registry for exact evidence before any new authorized action. |
| Quora / MouthShut | Terms were inaccessible; no verified permission basis. No workaround/retry loop was attempted. |
| Kaggle | Dataset-specific/upstream rights unresolved; existing manifest remains pending. Catalogue data is not customer-review data. |
| HS-ABSA / historical candidate | A paper reports 4,164 UrbanClap reviews, but no cleared downloadable corpus/reuse grant was established. Article licensing is not corpus authorization. Do not count these as acquired records. |

Verified customer application IDs: Android `com.urbanclap.urbanclap`; Apple `1032480595`. Exclude partner app `com.urbanclap.provider`. Previous intended acquisition parameters were India, English initially, newest where supported, latest 12 weeks, up to 5,000 unique, batches of 100 subject to source limits. They authorize no currently blocked route; a future collection needs its date window re-evaluated against the actual collection date.

Collector entry points: `scripts/feedback_collector.py`, `scripts/strict_import.py`, `scripts/import_support.py`, `scripts/audit_sources.py`, `scripts/verify_platform_fixture.py`. Permission/config templates and reports: `config/authorized_import.template.json`, `config/source_availability.json`, `reports/task7b_readiness/{collection_manifest,data_quality}.json`. Tests include `tests/test_offline_import.py`. Collector checks file hashes, approval/scope/identity/retention, bounded formats, duplicate provenance, privacy and atomic fresh-directory publication. Its last recorded focused test count was ten. The synthetic bridge script is main-repo `frontend/scripts/verify-collector.mjs`.

No genuine `urban_company_real_reviews.csv` was manufactured. The absence of authorized real data is a genuine external blocker, not a reason to fabricate reviews, mix fixtures into real output, create an empty success dataset or install prohibited scrapers.

## 10. Manual verification and pending work

### Immediate Task 7B.3 browser checklist

1. Use the dedicated guest launcher and open `/demo`. Confirm the dataset selector has no silent default and Run stays disabled until type and authorization are explicit. Check form labels/borders/spacing remain usable.
2. Choose **Synthetic Test Data**, select `fixtures/synthetic/synthetic_uc_250.csv`, authorize and Run. Normal defaults are UTF-8/BOM, automatic mapping and a filename-derived source label; technical overrides should not be necessary for this fixture.
3. Confirm 250 input, 239 analyzed, 11 duplicates, zero rejected, 68 positive, 171 negative, 10 clusters and seven recommendations. Check both progress sections, overview/discovery/recommendation labels and synthetic evaluation context.
4. Ask several supported questions, inspect source-bound evidence and the simulated label in answers/Evidence Log. Download JSON and issue CSV; inspect dataset type, source/date/role context and limitations. Full JSON must retain all 239 records.
5. Re-select and authorize the same file in **Combined Analysis**, keeping type Synthetic. Expect zero newly accepted, 250 incoming duplicates and 239 total. Successful commit clears outdated log entries; a new question must use the new revision. Historical duplicate totals must not be counted again.
6. Select the opposite type while Combined is selected. Check a clear incompatibility message and disabled conflicting action. Do not bypass the server guard or upload a rights-pending corpus to test it.
7. Use a tiny **fabricated synthetic** compatibility CSV, for example `userName,content,at,score` with an obviously fictional review, a name marker, `2/25/2022 13:28` and an empty rating. Select Synthetic, authorize and configure `%m/%d/%Y %H:%M`; leave unknown timezone blank. Inspect minute precision/original date, timezone unknown, null exact instant, Unknown role, calendar-date coverage and excluded exact-trend count. Verify the name marker is absent from preview values, accepted evidence and export. Repeat an ISO date-only row and check no midnight is fabricated.
8. Test an invalid calendar date such as `2026-02-30`; previous successful dataset/type/report/log must survive. **A date-only row is no longer a valid failure fixture.**
9. Only when an actual authorized real export and documentary references are available, verify a real-data New type switch and real-to-real Combined in the browser. The synthetic simulation already covers the backend branch, but does not replace real-data validation.
10. When capacity permits, use a separate browser/private session to check independent state, revision-bound detail/export access and ownership. Reset only test-owned sessions afterward. Record actual outcomes without claiming unavailable checks passed.

### Deferred work requiring a new instruction or external evidence

- Authorized real-source export/acquisition and empirical real-world ingestion/quality validation.
- Latest visual/browser checks and a repeat of the live additional-session isolation check.
- Further Combined-409 diagnosis only if it recurs with actionable safe state/error evidence.
- Any collector-to-website historical-sidecar migration, customer-only filtering, interval-based historical trends, model improvements or new performance work.
- Independent Stage G evaluation/custody, new candidate lock work, durable storage, Supabase live privilege/tenant verification, n8n automation, deployment and broad UI polish.

**Resume from this verified checkpoint, not from older plans that say the working guest pipeline or large-result storage is unimplemented.**
