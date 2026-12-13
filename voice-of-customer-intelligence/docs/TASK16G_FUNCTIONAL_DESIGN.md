# Task 16G — Functional corrections and research workspace

Acceptance date: 12 December 2026 (Asia/Calcutta). Scope: independent academic Product Management portfolio project. This report records actual local production-browser interactions, focused code inspection and manual screenshot inspection; it does not establish production readiness or independently verified research accuracy.

## Initial audit and diagnosis

Inspection covered `PROJECT_STATUS.md`, `docs/FINAL_PRODUCT_ACCEPTANCE.md`, `docs/TASK16F_PREMIUM_DESIGN.md`, the active search/session/API components, local retrieval adapter, original Ask AI inventory and calculations, Golden Set manifest/review record/protocol, frozen scorecard, navigation, grouped research contracts and existing design styles. Installed Next.js client-component guidance was read as required by `frontend/AGENTS.md`.

| Severity | Exact file path | Observed evidence and cause | Minimal correction |
|---|---|---|---|
| P0, reproduced session failure | `frontend/src/app/demo/research-assistant.tsx`; `frontend/src/app/demo/enhancements.tsx` | Deleting an owned session and retaining its stale cookie produced HTTP 401. Search clients submitted directly without verifying/restoring the research session; the semantic form suggested reanalysis of a synthetic CSV even for preloaded research. | Shared bounded session verification/restoration before research requests; actionable errors, explicit upload expiry and loading cleanup. |
| P0 report, permanent loop **not reproduced** | `frontend/src/app/demo/enhancements.tsx`; `engine/discovery/search.py` | Fresh legacy semantic search returned HTTP 200 and eight reviews in approximately 9.05 seconds. Eight subsequent one-second samples showed enabled input and `aria-busy=false`. The legacy path revalidates the snapshot using the existing local model. An initial diagnostic harness wait was itself unbounded and was replaced by a bounded diagnostic; it is not evidence of a product loop. | Supporting-review interaction now opens the verified Assistant with complaint-only scope preserved. Legacy endpoints/algorithms remain intact. No claim that the original user's exact infinite-loop cause was established. |
| P1 | `frontend/src/app/demo/questions.tsx`; `engine/discovery/customer_research.py`; `frontend/src/app/demo/research-assistant.tsx` | Original eight questions and saved deterministic cohorts existed but were not exposed by the active Assistant. The custom phrase “Unmet customer needs” returned zero before correction despite a saved 237-record cohort. | Expose the exact eight questions and their existing calculations; narrow expectation/needs aliases select those recipes. Separate aggregate counts from selected original review examples. |
| P1 | `frontend/src/app/demo/dashboard.tsx`; `frontend/src/app/demo/root-cause.tsx` | Flat technical cluster/investigation sequences obscured business problems. Summing overlapping frequencies or using global source mix would misstate scale. | Validate existing topic-to-cluster mapping, union matching IDs, group seven Discovery topics and six eligible investigation topics; retain individual details. |
| P1 | `frontend/src/app/demo/workspace-nav.tsx`; `frontend/src/app/demo/evaluation/viewer.tsx` | Standalone evaluation competed with business navigation; evaluation styles underlined sidebar links. | Eleven primary destinations; Technical Validation inside Research Quality, with existing `/demo/evaluation` preserved and sidebar style corrected. |
| P2 | `frontend/src/app/demo/premium.css` | Existing premium design had no reusable golden-ratio tokens; several dense panels lacked proportional hierarchy. | Add restrained proportional tokens and responsive overrides, retaining working charts, colors, branding and navigation. |

Before-session diagnostic: `artifacts/research/task16g/before/semantic-diagnostic.json`. Reproduction scripts: `frontend/scripts/task16g-reproduce.mjs`, `frontend/scripts/task16g-diagnose.mjs`. These and subsequent evidence stay local. No private archive was published.

## Functional corrections and boundaries

`frontend/src/lib/demo/research-client.ts` reuses the existing guest bootstrap and guarded saved-study loader. It restores preloaded access after an expired session, keeps the parent dashboard aligned, respects HTTP 403/429 restrictions, and explicitly requires re-upload when a temporary upload has expired. The operation has the existing bounded client timeout; UI `finally` cleanup releases loading and a synchronous in-flight guard prevents duplicate submissions. No authentication, Origin, capacity or privacy checks were removed.

`frontend/src/app/api/demo/research/route.ts` and `engine/discovery/research_assistant.py` add only adapters for existing question recipes, authorized selected evidence IDs and the existing complaint flag. The saved question's own evidence ordering and original text are retained. Recipe/evidence inspection rejects incompatible filters rather than attaching an unfiltered aggregate to filtered examples. Original semantic scoring, vectors, thresholds and classification are unchanged; no new model is constructed by these adapters. The legacy semantic API remains available and regression-tested.

Discovery's supporting-review action passes its actual query, complaint scope and optional theme to the Assistant. Revisiting the Assistant does not replay the previous request. Free-text searches, all three datasets, metadata filtering, upload refresh restoration and the separate CSV workflow remain available. Ratings, date precision, inferred classifications, source links and relevance scores are displayed with qualifications. Scores are ranking signals, not correctness probabilities. Saved URL labels distinguish app listings/datasets/homepages/thread or review-style URLs without claiming independently verified direct links.

## Existing Ask AI inventory and browser verification

The authoritative inventory is `engine/discovery/customer_research.py` and the original `frontend/src/app/demo/questions.tsx`. The twenty organizational examples in the task were guidance, not twenty existing implemented questions. All eight originals remain exact and clickable in `frontend/src/lib/demo/research-questions.ts`.

| Original question | Saved supporting records / 5,757 | Reviews displayed in final browser test |
|---|---:|---:|
| What do customers expect once a booking is complete? | 1,102 | 5 |
| How do customers decide that a home service is needed, and when? | 404 | 5 |
| Who or what do customers turn to when they need the same kind of service again, or a different one? | 240 | 5 |
| How do customers describe why they did or did not book again, in their own words? | 197 | 5 |
| What do customers do outside the app, including local providers, neighbours, family and WhatsApp groups? | 111 | 5 |
| What separates customers who explicitly report returning from those who explicitly report not returning? | 57 | 5 |
| How do these patterns differ by service category, city, household type and acquisition channel? | 0; insufficient evidence | 0 |
| What unmet needs emerge consistently across conversations? | 237 | 5 |

Every library click populated the real input and executed the corresponding saved recipe. Returned full text was compared with original stored feedback, with `score=null` for selected evidence. Saved selected examples may include contrasting records: their count is not the aggregate supporting-record frequency. City, household and acquisition-channel gaps remain explicit. Reported returning/not-returning language does not measure retention or churn.

## Information architecture and design

The black, icon-free sidebar retains monochrome UC branding and academic disclaimer. Overview contains Dashboard, Customer Analytics and Customer Research. Discovery & Strategy contains Discovery, Assistant, Root Cause and Opportunities. Research Resources contains Data Sources, How It Works, Research Quality and Reports. Technical evaluation remains a secondary accessible destination.

Golden-ratio guidance is implemented through approximately 1.618:1 primary/supporting columns for appropriate desktop search, charts and source composition; opportunity columns emphasize the proposed direction while preserving evidence. Spacing tokens use 8/13/21/34/55 px, with a 13/16/21/34/55 typography scale where useful. Large KPI values, explicit denominators, neutral surfaces, restrained purple, clear grouping and native disclosure controls retain the existing visual language. Mobile stacks primary panels, retains touch-sized controls and provides a direct question-library jump. Mathematical proportions are relaxed for readable statistics and narrow layouts.

Discovery displays 5,757 analyzed records, 1,342 classified complaints, 21 recurring clusters and zero emerging candidates. Thirty-eight original clusters remain within seven existing topic groups. Group figures use distinct record unions; topics overlap and must not be added as unique customers. Consolidated all-record complaint counts remain separate from cluster-covered subsets. Individual clusters retain original labels/IDs inside technical details and show recent seven-day versus prior 28-day counts, eligible denominators, percentages, percentage-point change and sample-size cautions.

Root Cause groups the 21 existing investigations into six eligible topics; no new refund investigation is invented for a topic without an eligible saved investigation. Scheduling's investigation cohort contains 319 distinct affected records: 300 Google Play, 13 Kaggle and six Reddit memberships. Professional conduct has 308 affected records: 289 Google Play, 14 Kaggle and five Reddit. These differ from the global 5,072 Google Play records. Factor evidence is reported as coverage, not causal confidence. Zero supported causal hypotheses remains prominent. Original review inspection, source breakdown and individual investigation details are progressively disclosed.

Existing seven opportunities retain problem → evidence → need → proposal → unvalidated outcome, suggested success measures and human-validation requirements. Source provenance, calendars with absent-month gaps, rating denominators and the implemented workflow/architecture diagrams are retained. Collection dates, permissions and exact review links are not invented. How It Works continues to qualify illustrative examples and model interpretations.

## Golden Set and frozen evidence

Read-only verification established **50 synthetic records**, 50 label entries, **24 frozen retrieval questions**, five controlled groups, and `freeze_status=frozen`. The methodology is **one human reviewer assisted by AI**, not independent double annotation. Its purpose is controlled technical evaluation; it is separate from real customer research and the eight question recipes. No independent holdout or private custodian dataset was accessed.

Manifest SHA-256 checks passed for all four scored files:

| File under `fixtures/evaluation/golden_set/` | SHA-256 |
|---|---|
| feedback.csv | 06a3f9aab22c37c6d08c534133ae888595c7f3fe5ba033b59bd1d2858455d397 |
| labels.json | fdc22f7e158404efa9f686f62df17075f2301179d2d837c81ec6311a85d6a3e7 |
| queries.json | 679e6df430e378bc8a72893c29254142f208fab08fb8a93318a7847f0bbf52f0 |
| groups.json | 4439c4ad3756ca2b04e4eaefb062e770d4035af1495d51fc99e49319b259c8bb |

Technical Validation loads the existing checksum-verified frozen report. It preserves sentiment accuracy 28%, complaint macro F1 50.87%, strict Precision@5 23.33%, the **original 80% target exceeding the 66.67% attainable frozen ceiling**, factor precision 100% (6/6), factor recall 35.29% (6/17), and mechanical integrity 100% (53/53). These different measures remain separate; mechanical integrity does not establish analytical accuracy. Failed targets use warning styling. The main quality view still exposes weak model results without opening the technical scorecard.

SHA-256 comparison of 52 protected original research, evaluation, fixture and default-store files found zero changes and zero read errors in the final browser verification. No training, threshold tuning, scoring changes or artifact rewriting occurred.

## Actual verification and timings

Final production Chromium run: **128/128 assertions passed**, 32 query requests, no legacy search requests from the new supporting-review UI. All eleven primary destinations passed at 1440×1000 and 390×1000, and the preserved evaluation route was tested through Research Quality. No horizontal document overflow, page errors, unexpected console errors or external browser requests occurred. Four expected HTTP console entries came from deliberate stale-session, invalid-date and expired-upload tests (401/400/401/409).

Real interactions included all ten requested search categories; eight original question recipes; same-tick duplicate submission producing one request; stale-cookie session restoration; invalid date error and recovery; empty unrelated query; complaint-only Discovery handoff (1,342 eligible); no handoff replay; separate synthetic CSV with three rows, two accepted and one duplicate; uploaded/preloaded/both scopes; rating filtering; refresh retention; expired-upload isolation; evidence expansion/collapse; investigation-specific source figures; Golden Set disclosure and evaluation navigation; eight guarded original-byte report downloads plus JSON and issue CSV exports; current snapshot association; keyboard focus and mobile search.

Final browser initialization was **2.788 seconds**. Detailed per-query timings and counts are recorded below from `artifacts/research/task16g/browser-results.json`. These are single-run observations on this machine, not performance guarantees, relevance benchmarks or optimization claims.

| Search | Displayed | Eligible | Seconds |
|---|---:|---:|---:|
| Appointment cancellations | 5 | 5757 | 2.573 |
| Professionals not arriving | 5 | 5757 | 2.211 |
| Professional behaviour | 5 | 5757 | 2.524 |
| Poor service quality | 5 | 5757 | 2.478 |
| Hidden charges | 5 | 5757 | 2.507 |
| Refund delays | 5 | 5757 | 2.646 |
| Customer expectations | 5 | 5757 | 1.471 |
| Unmet customer needs | 5 | 5757 | 1.649 |
| Positive customer experiences | 5 | 5757 | 4.202 |
| intergalactic quantum rocket launch | 0 | 5757 | 3.145 |

Original library requests: 1.195?1.765 seconds; displayed results and saved cohort counts are in the inventory table. Discovery complaint-only handoff: 1.647 s, five displayed / 1,342 eligible. Uploaded scope: 0.313 s, two displayed / two eligible; rating-filtered upload: 0.317 s, one / one; combined: 2.271 s, two / 5,759; refresh-restored upload: 0.402 s. Expired upload returned 409 in 0.194 s and subsequent preloaded retrieval completed in 2.469 s. Actual searches at desktop/mobile completed in 2.997/2.978 s.

TypeScript (`npx tsc --noEmit`), full ESLint and production build passed. Build retains the pre-existing dynamic filesystem tracing warning at `frontend/src/app/api/demo/preloaded/route.ts:41`. Focused Task 16G frontend tests: five passed, including real API recipes, union/source reconciliation, session recovery, inventory and frozen hashes. Python final research regression discovery: nine passed (`.venv/Scripts/python.exe -m unittest discover -s tests -p "test*research*.py"`), including no new model construction, original customer research and preserved existing complaint scope. Earlier focused research run: seven passed. A later invocation from the frontend directory used the wrong unittest import path, and pytest was unavailable; the corrected root-level standard-library discovery command above passed without installing dependencies.

The first broad frontend rerun reported 117 passed, one failed and one existing opt-in capacity skip (119 total): the failure was Windows EPERM reading the Golden Set manifest, not a hash mismatch. The focused five-test rerun subsequently passed including that exact read/hash check. A bounded read-only retry in the new integrity test never skips a persistent failure or modifies protected files. Final broad rerun result is recorded in the status addendum below.

Live full-corpus reanalysis was not unnecessarily repeated: Task 16E's actual 64.648-second execution, progress responses, previous-result retention, successful snapshot commit and numerical reconciliation are reused alongside unchanged processing regression coverage. Task 16G uses the trusted production launcher with a copied store. Prepared research/analytics/download packages remain tied to their original snapshot; mismatches are withheld with recovery guidance. Reload derives group summaries for the new current snapshot, but cannot regenerate offline packages. Current analysis JSON/CSV exports remain available.

## Before-and-after visual evidence and manual acceptance

Private local screenshots are under `artifacts/research/task16g/before/` and `after/`. Before images include actual search/session reproduction plus clearly reused Task 16F baseline images for unchanged page comparisons; they are not presented as new Task 16G test runs. After images were captured from the final production browser at 1440 and 390 px for Dashboard, Discovery, Assistant, Root Cause, Opportunities and Research Quality. Supplemental images show grouped Discovery, trend tables and original review cards. They may contain review excerpts and must remain private.

Representative local pairs: `before/assistant-1440.png` → `after/research-assistant-1440.png`; `before/discovery-1440.png` → `after/ai-discovery-engine-1440.png`; `before/root-cause-1440.png` → `after/root-cause-investigation-1440.png`; `before/limitations-1440.png` → `after/research-quality-limitations-1440.png`. Mobile screenshots have corresponding `390` suffixes where captured; original Task 16F root/source/report baselines are reused only as visual context.

Manual acceptance is agent inspection, not a claim of user approval or full accessibility certification:

- [x] Inspect final desktop and mobile screenshots: branding, spacing, typography, hierarchy and readable numbers.
- [x] Inspect Assistant composition and mobile search controls; original library remains available through its jump action.
- [x] Inspect grouped Root Cause layout, distinct denominator and explicit zero causal findings.
- [x] Inspect opportunity hierarchy and unvalidated-benefit labels.
- [x] Inspect visible weak-model results in both quality layouts.
- [x] Verify actual search completion, keyboard focus, empty state, recovery and evidence disclosure using browser interactions.
- [x] Verify all primary destinations, secondary evaluation and downloads; no document overflow at tested widths.
- [x] Preserve source/metadata gaps, source imbalance, human-validation requirements and private evidence restrictions.

Existing Task 16F text contrast checks (6.07:1–16.83:1) remain applicable to unchanged palette tokens. This is representative Chromium/keyboard and screenshot verification, not a comprehensive screen-reader, color-vision, cross-browser or physical-device audit. Disabled controls are visually subdued and become enabled when a valid query is entered.

## Modified files

Paths below are repository-relative. Earlier task changes and pre-existing uncommitted files were preserved.

- `frontend/src/lib/demo/research-client.ts`, `research-questions.ts`, `grouped-research.ts`, `source-reference.ts` (new shared adapters/contracts).
- `frontend/src/lib/demo/research-exports.ts` (report privacy grouping label).
- `frontend/src/app/api/demo/research/route.ts`; `engine/discovery/research_assistant.py` (bounded existing-evidence adapters).
- `frontend/src/app/demo/research-assistant.tsx`, `dashboard.tsx`, `page.tsx`, `enhancements.tsx`, `workspace-nav.tsx`, `limitations-panel.tsx`, `premium.css`, `evaluation/viewer.tsx`.
- `frontend/src/app/demo/review-card.tsx`, `cohort-evidence.tsx`, `discovery-workspace.tsx`, `technical-validation.tsx` (new presentation components reusing existing charts/research cards).
- `frontend/tests/task16g.test.ts`, `frontend/tests/evaluation.test.ts`, `tests/test_task16g_research.py`.
- `frontend/scripts/task16g-reproduce.mjs`, `task16g-diagnose.mjs`, `task16g-browser.mjs` (actual browser verification).
- `docs/TASK16G_FUNCTIONAL_DESIGN.md`; `PROJECT_STATUS.md`.

## Remaining limitations and disposition

No reproduced P0 search blocker remains in the tested trusted-launcher environment. Healthy-session infinite loading was not reproduced before changes; user-specific browser/environment causes remain unconfirmed. Retrieval remains lexical/local and imperfect; broad questions may return tangential reviews. Selected examples do not establish prevalence, causation, identity, retention or population representativeness. Unknown service/date/rating/source fields stay unknown; URL structure does not prove direct-review specificity or source permissions.

Source imbalance, imperfect English coverage, rejection/false-exclusion risk, single-reviewer synthetic evaluation and weak frozen accuracy remain visible. The Golden Set and existing research artifacts are unchanged. Reanalysis can still withhold prepared offline research views until matching extraction; demonstrate the saved study first and optional live processing last. Temporary uploads cannot be recovered after session expiry. The capacity test remains opt-in; the existing build tracing warning remains.

With the test-environment exception recorded below, the platform is ready for a **private academic portfolio demonstration** with these limits. Feature development is frozen after Task 16G functional verification and agent manual visual inspection. No consumer MVP work or PPT preparation was started.


## Final verification addendum

The final broad rerun completed in 96.291 seconds: **117 passed, one failed, one skipped / 119 total**. The persistent broad-run failure is `frontend/tests/task16g.test.ts` reading `fixtures/evaluation/golden_set/manifest.json` with Windows `EPERM`; it is not an integrity mismatch. The same test passed in the five-test standalone run, and the final browser independently read and hashed all 52 protected files with zero changes/errors. No permission changes or artifact edits were made to make the suite pass. This remains a P2 verification-environment issue; the broad suite is explicitly **not reported as fully green**.

Actual returned text was additionally inspected for appointment cancellations, non-arrivals, conduct, quality, hidden charges, refund delays and positive experiences. Original stored text and URLs were retained in ignored private `artifacts/research/task16g/content-inspection.json`. Cancellation/quality/pricing examples match their subjects. The conduct example concerns customer-support officers rather than exclusively in-home professionals, and the positive query's first result includes both praise and punctuality criticism. Refund examples can span other booking problems. These are known limitations of unchanged local retrieval, not verified thematic judgments or pure-positive cohorts. Use existing metadata filters and read original reviews; no scoring/threshold tuning was attempted.

Supplemental manual inspection covered `after/discovery-trends-1440.png` (grouped counts, recent/prior denominators and percentage-point change) and `after/review-results-1440.png` (original mixed review, metadata, score qualification and app-listing specificity). Disabled-state styling, mobile stacking and primary/supporting composition were inspected. Final visual acceptance is by the implementing agent; user acceptance has not been claimed.

Trusted startup from the repository root, preserving the original store (the copied directory already exists):

```powershell
Set-Location 'Z:\Urban Company\voice-of-customer-intelligence\frontend'
$env:VOC_LOCAL_DEMO = 'true'
$env:VOC_PYTHON_PATH = (Resolve-Path '../.venv/Scripts/python.exe').Path
$env:VOC_ANALYSIS_STORE_DIRECTORY = (Resolve-Path '../.cache/private-demo').Path
npm start
```

Open `http://127.0.0.1:3000/demo`. The final production server was left running for review. Existing build output is current; use `npm run build` before startup when source changes. The five-minute saved-study demonstration flow in `docs/FINAL_PRODUCT_ACCEPTANCE.md` still applies, with the original question library and grouped investigations now available. Stop after Task 16G.
