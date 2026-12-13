# Final product acceptance — Task 16E

Date: 12 December 2026 (Asia/Kolkata). Scope: the existing local Customer Intelligence Platform, as an independent academic and Product Management portfolio project.

## Readiness decision

**READY for a private academic portfolio demonstration using the preserved research snapshot and the five-minute flow below. Feature development is frozen after Task 16E.** No P0 demonstration blockers remain. This is not production readiness, independently verified research accuracy, or permission to publish private feedback.

One nonblocking P1 limitation remains: fresh reanalysis produces a different snapshot, so previously prepared consolidated research and descriptive analytics are correctly withheld. The live report, retrieval and exports still work; Source details return after refresh. Show the saved research first and optional live execution last, using a copy of the analysis store. Do not claim automatic regeneration of the full research package. Building that workflow would exceed acceptance testing and is not undertaken here.

## Inspection and reused evidence

Read `PROJECT_STATUS.md` and these reports:

- [Task 16A](TASK16A_VALIDATION.md): classification weaknesses, original evidence checks, source/rejection bias, recommendations and causal limits, privacy/session checks.
- [Task 16B](TASK16B_ANALYTICS.md): deterministic ratings/month/theme/service/source reconciliation, missingness and overlapping cohorts, reviewed qualitative supplement.
- [Task 16C](TASK16C_RESEARCH_ASSISTANT.md): retrieval-only behavior, all six metadata filter categories, upload isolation, permission checks, exact-text deduplication and no training during research preparation.
- [Task 16D](TASK16D_PRODUCT_UX.md): source provenance distinctions, workflow accuracy, twelve navigation destinations and responsive design.

Reused the Task 16D broad frontend result: **109 passed, one existing opt-in capacity test skipped, zero failed**, plus its separate source regression. Reused its successful TypeScript, ESLint and production build; the build retains the existing filesystem-tracing warning at `frontend/src/app/api/demo/preloaded/route.ts:41`. Application code did not change in Task 16E, so these expensive checks were not repeated.

Fresh targeted frontend regressions: **4/4 passed**, using `tests/task16a.test.ts`, `task16b.test.ts`, `task16c.test.ts`, `task16d.test.ts`. These cover research binding, analytics denominators, upload/session isolation, filtering/privacy and source reconciliation. Scoped ESLint passed for the new acceptance browser script. A separate read-only Python numerical audit passed on both original and newly generated analysis stores; it performs no inference, training or network access.

## Product acceptance checklist and journeys

Fresh production Chromium acceptance: **58 assertions passed, zero failed** in the final run.

| Journey / acceptance criterion | Result and evidence |
| --- | --- |
| Fresh trusted startup | Pass. Spawned `node scripts/guest-server.mjs --production` with loopback opt-in and the existing Python environment; isolated store seeded from the original saved study. |
| Automatic precomputed dashboard | Pass. Saved sentiment and seven consolidated customer problems appeared without running Discovery. |
| All 12 destinations | Pass at 1440×1000 and 390×1000; active navigation verified after destination readiness. Dashboard, Customer Analytics, Customer Research, AI Discovery Engine, Research Assistant, Root Cause Investigation, Product Opportunities, Data Sources, How It Works, Research Quality and Limitations, Reports and Exports, AI Performance Evaluation. |
| Analytics and numerical consistency | Pass for the preserved study. Rating denominator/average/missingness visible; independently reconciled full saved records, normalized metadata, sentiments, complaint counts, source totals and evidence references. |
| Data Sources and traceability | Pass. Active contribution denominator visible; saved Google Play app-listing reference inspected without fetching the external page. Inventory distinguishes collection/listing references from homepages. License, collection-date and permission gaps remain explicit. |
| How It Works | Pass. Seven workflow steps and an accessible local architecture description; invented example and human-validation qualification visible. Inspection confirms local routes/Python/private store rather than proposed future n8n orchestration. |
| Customer Research and opportunities | Pass. Saved research visible and seven opportunities explicitly marked experiments with proposed KPIs and human validation. Prior 16A evidence checks reused. |
| Retrieval-only assistant | Pass. Preloaded paraphrase returns stored reviews and saved source links; no generation controls. Unrelated question returns no matches. |
| Uploaded/preloaded/combined scopes | Pass. Four-row synthetic CSV becomes three accepted rows and one duplicate. Uploaded scope returns three; combined eligibility is 5,760 = 5,757 + 3; preloaded scope excludes upload markers. |
| Filters, missing metadata and links | Pass. Fresh rating and date filters return the matching synthetic record and exclude absent dates. Missing rating/date/URL remain null and explicitly unavailable. Saved original link controls present. Task 16C source/service/theme/sentiment filter and URL-sanitization coverage reused. Links were not live-verified. |
| Upload isolation and restoration | Pass. Separate CSV never changes the Urban Company snapshot; temporary upload survives browser refresh. |
| Reports and downloads | Pass. Actual JSON and issue CSV downloads saved and read. Full JSON has all 5,757 records and matching snapshot; CSV includes all 38 clusters. Reanalysis export matches the newly committed snapshot. These are existing formats; no new PDF/report generator is claimed. |
| Processing and failure | Pass. Injected HTTP 422 shows a visible failure while retaining the old snapshot. Real execution disables conflicting action and keeps the prior dashboard visible. 86 progress snapshots capture real stages. Existing real subprocess failure/timeout/cancellation regressions from previous tasks reused. |
| Successful reanalysis consistency | Pass for current report/retrieval/export and stale-data protection. New snapshot committed with matching accepted count; stale derived research/analytics withheld. Sources reload against the new snapshot after refresh. Full derived analytics regeneration is unavailable (P1 limitation below). |
| Desktop/mobile usability | Pass for all destinations at both tested sizes, with zero document horizontal overflow. Prior mobile research upload/filter/search journey from Task 16C reused. No comprehensive screen-reader, touch-device or cross-browser audit claimed. |
| Privacy | Pass. Fresh anonymous research request returns 401; private report URL returns 404. Prior forged-Origin 403 and session-owned evidence tests reused. Review archives remain outside public assets. Downloads contain private evidence and must stay private. |
| Browser reliability and external AI | Pass in tested journeys: no page errors or unexpected console errors, no external browser requests. The single console HTTP 422 corresponds to the deliberate failure injection. Active local Discovery/research route and Python call paths were inspected; provider key disabled in the acceptance launcher. No external AI call was made. This is not a server-wide packet capture. |

The first harness attempt checked navigation after a fixed 200 ms and observed the previous destination during a route transition. Replacing that delay with a wait for the actual active destination resolved the harness failure. The failed attempt is retained as `attempt1-navigation-wait.json`; it was not counted as a product pass. No application defects were patched and no components were redesigned.

## Actual performance measurements

Single successful run on the existing Windows workstation, using its installed Chrome in headless Chromium mode and the trusted production launcher. These are observed timings, not SLAs or representative performance benchmarks.

| Operation | Elapsed time |
| --- | ---: |
| Launcher spawn to first successful dashboard HTTP response | 2.738 s |
| Browser navigation to initialized saved dashboard / enabled Discovery | 1.677 s |
| Preloaded paraphrase retrieval, five shown / 5,757 eligible | 2.608 s |
| Uploaded retrieval, three shown / three eligible | 0.335 s |
| Uploaded rating filter, one eligible | 0.313 s |
| Uploaded date filter, one eligible | 0.295 s |
| Combined retrieval, three shown / 5,760 eligible | 2.342 s |
| Unrelated preloaded question, zero shown | 2.762 s |
| Uploaded retrieval after browser refresh | 0.360 s |
| Four-row separate CSV preparation | 0.440 s |
| Real Discovery reanalysis, click to successful response | **64.648 s** |

HTTP readiness warms the server before browser initialization, so these first two measurements are distinct and should not be described as an uninstrumented cold-user benchmark. Full retrieval measurements and recorded progress are in the private acceptance JSON. Earlier reports measured different runs (for example, Task 14B reanalysis 154.877 s); no speed improvement is inferred from this run.

## Numerical and research integrity

Original snapshot: `6c2aa53ea9d3c79e1093b677211989890ca670a37e6592a25e50f3affd4aaac0`.

Isolated acceptance reanalysis: `62306e9c27445b5bb63a675045cd05ac1698d68c9099c1125da27253f922cbf0`.

Both independently audited stores reconcile:

- 12,867 prepared inputs = 5,757 accepted + 7,100 rejected + 10 duplicates.
- Sentiments: 1,083 positive + 1,188 mixed + 2,356 negative + 869 unknown + 261 neutral = 5,757. These are model classifications, not verified ground truth.
- 1,342 records have classified complaint aspects. Theme/service cohorts overlap and are not unique customers.
- Ratings: 5,217 valid, sum 8,052, average 1.5434157562/5; 540 missing/unusable. Distribution from 1–5 stars: 4,143 / 316 / 173 / 167 / 418.
- Source accepted counts: Google Play 5,072; Kaggle 145; Reddit 498; YouTube 31; Quora 11.
- 38 total discovery clusters; zero supported causal hypotheses. The total is not a count of consolidated problem categories or only recurring clusters.

The audit verifies binary bundle hashes, normalized-file identity, compact/full snapshot agreement, unique record IDs, provenance references, representative quote membership and recommendation evidence IDs. Original descriptive rating/month/complaint denominators agree. This proves arithmetic and mechanical consistency within saved data, not the truth of allegations or classification accuracy.

UI and report inspection confirms: model counts are exploratory; unknown is not neutral; missing fields remain missing; opportunities are analyst proposals; causation, financial returns and churn are not established. Frozen synthetic sentiment accuracy remains 28%, complaint macro F1 50.87% and strict Precision@5 23.33%. Those historical metrics do not establish real-review accuracy or the quality of the newer retrieval-only workflow. Task 16C's three-query development check is purposive, not an independent benchmark.

SHA-256 comparison found **zero changes across 52 protected files**, including the original saved-analysis binary, original Task 14C research, Task 16A current research, Task 16B research, archived evaluation outputs and evaluation fixtures. No holdout/custodian collections were opened. Live execution wrote only the isolated acceptance store. No model/algorithm, dependency, infrastructure, original research or frozen evaluation artifact was modified; no custom training or retrieval optimization was undertaken.

## Outstanding defects and limitations

| Priority | Finding / exact location | Disposition |
| --- | --- | --- |
| P0 | None found in the accepted private demonstration scope. | No blocking fixes required. |
| P1, nonblocking with the saved-study flow | `frontend/src/lib/demo/research-view.ts`, `descriptive-server.ts`, `frontend/src/app/demo/dashboard.tsx`: offline research/descriptive packages match the original snapshot only. A live run intentionally invalidates their presentation; refresh alone does not regenerate them. Source aggregates are also withheld until refresh, then load correctly. | Confirmed, explicitly disclosed. Show research before optional live execution; use an isolated store. Automated regeneration would be additional feature work, outside this task. Never substitute old metrics for a new snapshot. |
| P2 | `frontend/src/app/demo/dashboard.tsx` contains a historical approximate 54-second execution note; latest measured run was 64.648 s and earlier runs were slower. | No timing guarantee. Operator should state actual run-dependent timing; existing three-minute allowance remains. |
| P2 | Source metadata: no recorded collection dates/licenses, user-declared permissions, several homepage/listing/thread references. | Cannot be resolved without new evidence/rights review. Explicitly unknown; do not invent or publicly redistribute. |
| P2 | Existing preloaded-route build tracing warning; Chromium-only/browser accessibility coverage; opt-in capacity test not run. | Retain prior qualifications; production deployment is outside acceptance. |

Additional research limits remain substantive: self-selection/source imbalance, English-oriented rules, missed/incorrect sentiment and complaint labels, exact-text-only deduplication, uncertain customer identity, purposive feature samples and rejected-record coverage gaps. Uploaded data is temporary, bounded and cleared on server restart/session expiry. Backend paths were inspected but no system-wide outbound network trace was collected. These limitations constrain research conclusions even though the application is demonstrable.

## Exact startup instructions

Prerequisites: this existing workspace, installed frontend dependencies, existing `.venv/Scripts/python.exe`, prepared `preloaded/` CSVs, preserved `.cache/discovery/analysis.bin`, private research/evaluation artifacts and existing local configuration. Do not print secret environment values or install new packages for the demonstration.

For a repeatable demonstration that preserves the original study, run this in PowerShell. If an earlier server occupies port 3000, stop it with Ctrl+C in its own terminal first.

```powershell
Set-Location -LiteralPath 'Z:\Urban Company\voice-of-customer-intelligence\frontend'
$env:VOC_LOCAL_DEMO = 'true'
$env:VOC_PYTHON_PATH = (Resolve-Path -LiteralPath '../.venv/Scripts/python.exe').Path
$demoStore = Join-Path (Split-Path -Parent (Get-Location).Path) '.cache/private-demo'
New-Item -ItemType Directory -Path $demoStore -Force | Out-Null
Copy-Item -LiteralPath '../.cache/discovery/analysis.bin' -Destination (Join-Path $demoStore 'analysis.bin') -Force
$env:VOC_ANALYSIS_STORE_DIRECTORY = $demoStore
npm start
```

Open **http://127.0.0.1:3000/demo**. Use the trusted `npm start` launcher, not bare `next start`. Keep port 3000 and loopback binding; do not expose with a tunnel. `npm run dev` also uses the trusted launcher, but acceptance used production mode. The latest application build already passed Task 16D; if application code has changed since that build, stop the server and run `npm run build` before `npm start`.

The copy resets only the demonstration store; it does not replace the original study. Do it before each fresh demonstration, never during a running analysis. Live Discovery persists to that copied store. Stop with Ctrl+C. A new server clears temporary research uploads. For normal default-store operation, remove the `VOC_ANALYSIS_STORE_DIRECTORY` environment variable before startup; live execution would then replace the active default saved analysis, which is why the copied store is recommended here.

## Recommended five-minute demonstration

| Time | Demonstration |
| --- | --- |
| 0:00–0:45 | Dashboard: explain independent academic scope, 5,757 analyzed reviews, seven model-coded problem groups and model-performance qualification. Distinguish a record from a customer. |
| 0:45–1:15 | Customer Analytics: show 1.54/5 from 5,217 valid ratings, 540 missing, overlapping themes and the month/source denominator disclosures. |
| 1:15–1:45 | Data Sources and How It Works: show Google Play dominance, user-declared permissions, missing collection/license metadata, local workflow and the explicitly invented example. |
| 1:45–2:25 | Research Assistant: ask “professional failed to turn up”, inspect original wording and saved references; explain relevance is imperfect and no answer is generated. Do not navigate to public review pages during the demo. |
| 2:25–2:55 | Optional tiny **synthetic** CSV: demonstrate separate uploaded scope and both-source scope without replacing Urban Company. Declare type and authorization. Show missing fields honestly. |
| 2:55–3:25 | Customer Research / Product Opportunities: open one opportunity and supporting evidence, explain proposed KPI, unknown cause and need for interviews/prototype validation. |
| 3:25–5:00 | Optional live Discovery **last**, using the copied store. While it processes, explain retained prior results and open Research Quality and Limitations. On completion show committed snapshot/report export. Explicitly explain older derived research is withheld. If execution exceeds this window, leave progress visible and avoid claiming completion; the three-minute runtime ceiling is longer than the reserved slot. |

Keep JSON/CSV exports local and private. For a strictly five-minute presentation without timing risk, omit live execution and reference this measured acceptance run; all research views remain available on the preserved snapshot.

## Deliverables and reproducibility

New files: `docs/FINAL_PRODUCT_ACCEPTANCE.md`, `frontend/scripts/task16e-acceptance.mjs`, `scripts/verify_task16e_integrity.py`. Updated: `PROJECT_STATUS.md`. No application files changed.

Private evidence: `artifacts/research/task16e/{acceptance-results.json,attempt1-navigation-wait.json,numerical-integrity.json,protected-hashes.json,final-desktop.png}`. Private downloads: `private-report.json`, `private-issues.csv`, `private-reanalyzed-report.json`; isolated analysis: `runtime/analysis.bin`. These are ignored artifacts, not public assets.

Fresh commands executed:

```powershell
# From frontend/; uses existing installed browser tooling, no new dependency.
node scripts/task16e-acceptance.mjs 'Z:/UC Gproj/Urban company/UrbanCompany/02_DISCOVERY_ENGINE/app/backend/.venv/Lib/site-packages/playwright/driver/package/index.mjs' 'C:/Program Files/Google/Chrome/Application/chrome.exe'
node --test --experimental-strip-types tests/task16a.test.ts tests/task16b.test.ts tests/task16c.test.ts tests/task16d.test.ts
.\node_modules\.bin\eslint.cmd scripts/task16e-acceptance.mjs
# From repository root:
.\.venv\Scripts\python.exe scripts/verify_task16e_integrity.py
```

The browser harness requires a free port 3000, starts/stops its own trusted launcher and writes only its copied analysis store. It reruns live Discovery and should not be repeated merely for presentation. Development stops after Task 16E: no consumer MVP or PPT preparation.
