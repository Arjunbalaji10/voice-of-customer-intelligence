# Task 17 final inspection

13 December 2026. Scope is a private local portfolio demonstration. Task 16P is the latest completed checkpoint.

The project turns customer feedback into searchable review evidence, recurring issue groups and proposed product actions. The demonstration uses a reproducible synthetic pipeline run and a separate preserved private study. Hosted authentication and database isolation remain outside the verified demonstration scope.

## Design and frontend

First visits use Light appearance as of Task 17A. The server markup and the pre-render bootstrap default to Light, and saved Dark, Light and System preferences take effect before the interactive components load. The landing page follows the selected theme. Workspace, landing and account headings use the approved theme purple. The account forms reuse the 16px field and 12px button geometry. Dashboard surfaces retain Task 16P's 24px panels, 20px cards and fully rounded pills. Inter and IBM Plex Sans, semantic colours, layouts and existing navigation remain in use.

## Task 17 baseline test results

| Suite | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Python unit and integration discovery | 154 | 0 | 2 live owner-isolation checks |
| Frontend unit and integration | 124 | 0 | 1 opt-in capacity check |
| Production route and appearance smoke | 7 | 0 | 0 |
| Chromium contrast scans | 38 | 0 | 0 |
| Chromium workspace and geometry checks | 232 | 0 | 0 |
| Chromium navigation, carousels and focus | 27 | 0 | 0 |
| Final production browser workflow regression | 179 | 0 | 0 |

TypeScript and the production build passed after the heading selector correction. Full ESLint passed. The appearance smoke covered landing, signup, login, guest account redirection, workspace and evaluation with a light operating-system preference, then verified that explicit Light persists and System follows an OS change. The browser contrast sweep sampled 5,196 text elements across both themes, quality tabs, complete review drawers and detailed evaluation. Workspace checks exercised four widths from 390px to 1440px, with zero unexpected JavaScript errors or horizontal overflow.

The first production smoke exposed a dark heading specificity override. The final smoke confirms the corrected cascade. Two initial browser probes competed for the bounded processing slot and returned 429 or timed out. The final runs use the same guarded server sequentially.

The final workflow regression covered guest initialization and restoration, actual saved and custom searches, search visibility and recovery, synthetic CSV and combined scopes, dataset removal, both carousels, original-review links, table and detail interactions, and JSON/CSV download consistency. It made 40 query attempts and zero duplicate legacy search requests. Browser-injected transport faults were used for controlled cancellation, timeout and network-failure branches. The final run completed and wrote its integrity results successfully.

## Discovery and evidence

The direct CLI run ingested 250 synthetic rows with zero rejected or duplicate rows under its identity rules. It produced 10 clusters, seven recurring clusters, one emerging candidate, seven recommendations and eight retrieval hits. The input SHA-256 matched the report. All 250 output IDs and texts matched records produced by ingestion of the source fixture. All emitted representative and retrieval quotes matched their normalized records, and all recommendation evidence IDs resolved within their clusters. The direct CLI's identity-based counts are distinct from the browser adapter's historical template-deduplicated 239-record result.

Measured engine wall time was 2.227 seconds, peak traced Python allocations 1.465 MiB and Windows peak working set 27.699 MiB. This is one run of the 250-row synthetic fixture. The compatible private study is used for saved-results demonstration. Fresh raw real-review processing requires documented authorization for the exact input and purpose. The pending restricted source remains excluded.

The production browser initialized the compatible saved study in 2.12 seconds. Across 34 successful timed searches, the median was 2.36 seconds and the range was 0.27 to 4.30 seconds. These local browser measurements include request and result-render time on the validation host.

Frozen synthetic results remain historical evidence. Original sentiment accuracy 28%, complaint macro F1 50.87% and strict Precision@5 23.33% missed targets. The strict ceiling is 66.67% against the original 80% target. Stage F reached 22/90 strict Precision@5 and 29.17% macro Recall@5, below the respective 30/90 and 40% milestones. These runs do not establish real-review accuracy, causation or business outcomes. See [evaluation protocol](EVALUATION_PROTOCOL.md) and [prior acceptance evidence](FINAL_PRODUCT_ACCEPTANCE.md).

## Backend, database and security

Reviewed the trusted loopback launcher, guest request and session safeguards, authentication boundary, sanitized health route and foundation migration. Five local tables have RLS enabled and 17 owner-based policies are defined. The local environment file is outside the tracked index. The app returned a sanitized HTTP 503 from `/api/health/supabase`. The direct read-only request was blocked by sandbox networking, then reached the upstream endpoint with approval and received HTTP 526. Healthy live connectivity is unverified. Signed-in owner isolation, effective remote grants, email confirmation and Storage require an approved isolated environment. Operator-reported live metadata and historical service reachability are recorded separately in [Supabase verification](SUPABASE_VERIFICATION.md).

## Remaining issues

| Severity | Evidence and location | Submission impact |
| --- | --- | --- |
| High for hosted use | `frontend/src/app/api/health/supabase/route.ts` returned 503. The direct read-only settings check returned 526. Live owner-isolation tests skipped. | Exclude hosted Auth and database behavior from the demo claims. |
| Medium | The default newer archive lacks matching prepared opportunity evidence. See [Task 16N](TASK16N_FINAL_UI_POLISH.md). | Use the compatible private study for the saved-study walkthrough. |
| Medium | Frozen sentiment, complaint and retrieval targets remain unmet. See `docs/EVALUATION_PROTOCOL.md` and the reports surfaced by `/demo/evaluation`. | Present results as historical synthetic measures and evidence as exploratory. |
| Low | Turbopack reports broad filesystem tracing at `frontend/src/app/api/demo/preloaded/route.ts:41`. | Production build can complete. Review tracing before distribution. |

## Files

- `frontend/src/app/layout.tsx` and `frontend/src/app/demo/appearance.tsx` set the dark default and retain explicit appearance settings.
- `frontend/src/app/globals.css` and `frontend/src/app/demo/task16p.css` apply heading accents and account form geometry.
- `README.md`, `docs/ARCHITECTURE.md` and `docs/TECH_STACK.md` identify the current demo path alongside the historical plans.
- This report and `PROJECT_STATUS.md` record readiness and limitations. Local verification outputs live in `artifacts/research/task17/`.

## Demo and submission

From the repository root, use Python 3.14 and the installed frontend dependencies. For a fresh Windows setup, create the environment with `py -3.14 -m venv .venv` and run `npm ci` from `frontend/`. The local Python engine uses the standard library.

```powershell
Set-Location frontend
$env:VOC_PYTHON_PATH = (Resolve-Path '../.venv/Scripts/python.exe').Path
$env:VOC_ANALYSIS_STORE_DIRECTORY = (Resolve-Path '../.cache/task16n-validation').Path
npm run build
npm start
```

Open http://127.0.0.1:3000/demo. Show Dashboard evidence counts, Discovery supporting-review search, a saved Assistant question and its original-review drawer, then an opportunity and its supporting evidence. Open Golden Evals for benchmark context. Use the synthetic fixture for any fresh processing demonstration. The private compatible study is an existing local artifact, so the saved-study instructions require it to be present.

For a fresh synthetic CLI demo from the root:

```powershell
.\.venv\Scripts\python.exe -m engine.discovery.pipeline fixtures/synthetic/synthetic_uc_250.csv --source synthetic-uc-demo --as-of 2026-12-08T00:00:00+00:00 --output artifacts/synthetic-demo.json --query "appointment delay"
```

Before submission, confirm the reviewer can run the loopback demo, rehearse in the intended browser and viewport, and verify any slides or exports use synthetic or specifically cleared material. Keep real evidence and credentials private. The current default newer study still needs its matching prepared opportunity package. The compatible reference is the supported local walkthrough.

No PowerPoint presentation was found in the targeted repository scan. The local presentation claims reviewed were the landing page, demo copy, benchmark disclosures and documented walkthrough. Firefox, WebKit, real-device and assistive-technology review remain manual.

- Before handing off the repository, confirm that the expected local artifacts are present and that the reviewer can start the app with the documented commands.
- For a five-minute walkthrough, use the compatible study to show saved results. If demonstrating upload, choose **Your research dataset** in Research Assistant, select the synthetic CSV, declare its synthetic type and confirm processing authorization.
- Verify that any slides and exported files describe the benchmark as synthetic and the recommendations as hypotheses for validation. Selected original-review examples and exports stay in the private workspace.

Verification commands from the repository root are `.\.venv\Scripts\python.exe -m unittest discover -s tests`, then `npm test`, `npm run lint`, `npm run typecheck` and `npm run build` from `frontend/`. The frontend regression run used the compatible study via `VOC_ANALYSIS_STORE_DIRECTORY`.

## Artifact integrity

All 52 protected files and three saved studies match their Task 16P SHA-256 references. The frontend frozen scored-file integrity test passed. The benchmark files, formulas and thresholds are preserved. Test logs and browser evidence are local under `artifacts/research/task17/`. The broader Python and frontend suite logs are `artifacts/task17-python.log` and `artifacts/task17-frontend.log`.

## Task 17A final theme verification

The document defaults to Light in `frontend/src/app/layout.tsx`, and the sidebar uses the same fallback in `frontend/src/app/demo/appearance.tsx`. The landing page follows the document theme through `frontend/src/app/page.tsx` and `frontend/src/app/globals.css`.

The focused production Chromium regression passed all 23 checks. A fresh session with a dark OS preference and hydration scripts blocked rendered Light across six entry routes, including the landing surface, with no dark theme transition observed. Dark, Light and System persisted through refresh, and System responded to an OS preference change. All 12 workspace sections rendered Light with purple headings. Zero browser or hydration errors were reported. The first landing assertion compared different CSS colour serializations and passed after switching to a computed-colour comparison.

Standalone TypeScript, ESLint and the production build passed. The existing filesystem tracing warning remains. SHA-256 verification matched all 52 protected files and three saved studies. Evidence is in `artifacts/research/task17a/`. Task 17 remains the baseline for the broader workflow and evaluation checks. Feature freeze restored.

## Final verdict

**READY WITH DOCUMENTED LIMITATIONS** for the private local portfolio submission. The production workflow, evidence traceability, theme, responsiveness and safeguarded guest demo passed the final checks. Scope the presentation to the synthetic run and compatible private saved study. Hosted Supabase connectivity and tenant verification, fresh real-review processing authorization and independent model validation remain open. Feature freeze restored.
