# Task 16I — Premium design system and snapshot synchronization

Date: 12 December 2026, Asia/Calcutta. Scope: the existing private academic customer-intelligence prototype. No application rebuild, hosting, consumer MVP or PPT work.

## Initial inspection

Focused inspection covered the Task 16H report/status, shared layout/navigation/styles, Discovery/session lifecycle, snapshot loaders, original question inventory, review rendering, grouped investigations, opportunity artifacts, Golden Dataset/evaluation components and charts. Installed Next.js client-component guidance was read. No new user image attachment was supplied with this brief; the current application and Task 16H captures supplied visual context. Actual Task 16I before screenshots were captured from the trusted production launcher.

| Severity | Exact file path | Supporting evidence and cause | Minimal correction |
|---|---|---|---|
| P1 | `frontend/src/app/demo/dashboard.tsx`; `frontend/src/app/demo/page.tsx` | Live Discovery replaces client report state, while grouped/research/descriptive/source props still originate from the earlier server render. Existing guards correctly withhold mismatches but provide no shared synchronization action. | Guarded saved-analysis reload plus `router.refresh()`; never rerun Discovery or relabel old evidence. Distinguish newer analysis from current analysis whose offline research requires preparation. |
| P1 | `frontend/src/app/demo/discovery-workspace.tsx`; `frontend/src/app/demo/research-panels.tsx` | Evidence components cache loaded reviews and were keyed only by topic/problem. Updating a compatible snapshot under the same category could retain cached evidence. | Include snapshot/revision in evidence component keys, while preserving the valid selected category. |
| P1 | `frontend/src/app/demo/limitations-panel.tsx`; `frontend/src/lib/demo/research-view.ts` | Historical evaluation summary was nested inside snapshot-matched customer research. A new snapshot with no prepared package replaced weak numeric benchmark values with “See preserved evaluation.” | Load and schema-validate the original frozen historical summary independently from customer research. Keep measured weaknesses visible after synchronization. |
| P1 | `frontend/src/app/globals.css`; `frontend/src/app/demo/premium.css`; `frontend/src/app/demo/evaluation/evaluation.css` | Root declared light color scheme and many component/chart styles had fixed light colors. No appearance preference or prepaint theme initialization existed. | Shared semantic theme tokens and targeted dark component/chart overrides; persistent light/dark/system control, prepaint initialization and live OS preference handling. |
| P2 | `frontend/src/app/demo/workspace-nav.tsx` | Existing labels were Overview / Discovery & Strategy / Research Resources; eleven destinations and no Golden Evals entry. | Requested Workspace / Intelligence / Research Library groups, dedicated Golden Evals hash destination and preserved secondary evaluation route; appearance remains above independently scrolling navigation. |
| P2 | `frontend/src/app/demo/review-card.tsx`; `frontend/src/app/demo/research-assistant.tsx` | Review preview allowed 600 characters with ranking/inference prose always visible. Original library used large full-width separated rows. | 220-character original prefix, aligned source/rating/date, compact inferred tags, full original/technical metadata disclosure and grouped selected-state question pills. |
| P2 | `frontend/src/app/demo/research-panels.tsx` | Long inline service counts and repeated proposal/metric text obscured the selected opportunity. | Actual portfolio KPI strip, named-service chart with separate Unknown disclosure, compact proposed experience diagram and preserved evidence/validation requirements. |
| P2 | `frontend/src/app/demo/executive.tsx` | In the observed unmatched snapshot, “Unavailable” inherited the 56px numeric KPI size and split across lines. | Dedicated smaller unavailable-value treatment; missing data remains explicit. |

The pre-existing `.cache/private-demo` contained a newer analysis without matching prepared views. It was preserved. Task 16I uses its own `.cache/task16i-demo`, seeded from the unchanged default study, so testing cannot overwrite that pre-existing demonstration analysis or the original research.

## Design system

`frontend/src/app/demo/design-system.css` extends the established system rather than replacing pages. Light surfaces use a restrained neutral canvas and white panels; dark surfaces use charcoal panels and a darker canvas. Purple remains the sole primary interaction accent. Borders replace decorative shadows; the processing bar has only a subtle separation shadow. Existing chart semantics, black sidebar, monochrome identity/favicon and academic disclaimer remain.

| Token family | Specification |
|---|---|
| Page heading | 36–44px responsive, semibold, 1.12 line height |
| Section heading | 26–30px responsive, semibold |
| Card / subheading | 21px / 17px |
| Body / supporting text | 15px / 13px; bounded reading widths |
| Primary / secondary metric | 44–56px / 28–36px; tabular numerals |
| Charts | 13px labels, semantic color overrides in dark mode |
| Spacing | Existing 8 / 13 / 21 / 34 / 55px rhythm |
| Layout | Approximately 61.8:38.2 where useful; responsive single-column composition |

Legacy styles continue to supply working layout structure. The shared token layer resolves appearance and hierarchy without duplicating pages. Missing data, error states, inferred metadata and unvalidated proposals retain explicit labels.

## Sidebar and appearance

Navigation groups are **Workspace**, **Intelligence** and **Research Library**, with all twelve requested destinations. Golden Evals uses `#golden-evals`; detailed Technical Validation stays at `/demo/evaluation`. Technical-view navigation returns to the existing workspace destinations. Branding and the appearance selector remain outside the scrolling navigation region. The mobile menu retains native keyboard and expanded-state behavior; no navigation icons were added.

The appearance selector supports light, dark and system. Preference is stored in same-origin local storage. A small head script applies the effective theme before paint; the root allows the intentional theme attribute difference during hydration. `useSyncExternalStore` keeps the selector synchronized with local storage, other tabs and system color-scheme changes. The browser test checks refresh persistence and OS changes. If storage is unavailable, persistence cannot be guaranteed; no server account preference or new infrastructure is introduced.

Themes use shared `--workspace-bg`, `--surface`, `--surface-subtle`, `--ink`, `--muted`, `--line`, accent and semantic color tokens. Overrides cover forms, native dropdowns, buttons, review/evidence panels, tables, chart labels/lines/absent-month shading, scorecards, warnings/errors and Technical Validation. Native tooltips follow browser color-scheme behavior. Reduced-motion preferences disable moving indeterminate animation.

## Discovery processing and reload

The persistent processing bar is outside page-specific sections, so it remains visible while navigating relevant destinations. It displays verified backend stage labels when available, actual client elapsed time since execution, the prepared Urban Company dataset and previous-snapshot availability. Before verified stage events arrive, it says it is waiting for verified local status. Its animated track is indeterminate, with no percentage or completion estimate. Existing bounded execution, progress polling and guarded server cleanup are retained; a synchronous client guard also prevents duplicate starts. Success/failure remain explicit and prior successful results are preserved.

Root Cause Investigation, Customer Analytics, Customer Research and Product Opportunities expose **Reload Latest Analysis**. The operation verifies the owned local session, POSTs to the existing guarded saved-analysis endpoint, validates/restores the report and refreshes server props. It does not call the Discovery execution endpoint. A new report initially withholds old derived data; refreshed matching groups, sources and report metadata become available together. Evidence components reset on snapshot/revision changes, and valid investigation selection is retained.

Existing offline descriptive/consolidated research loaders only accept matching prepared artifacts. Their extraction scripts are not invoked automatically: they write the preserved research packages and are not a read-only request-time rendering path. When matching artifacts do not exist, the UI explicitly says preparation is required and does not substitute older counts/evidence. Current report calculations, grouped investigations, local retrieval and current exports remain available. This task does not claim automatic regeneration of every offline research package.

Frozen evaluation measures are intentionally independent from active customer-research snapshots. The existing frozen report is parsed and validated without modifying its records, labels, targets, formulas or historical results.

## Research interaction

All eight exact original questions and calculations remain unchanged. Compact controls are grouped under customer understanding, expectations, journey, behaviour, return behaviour and product research. The chosen question exposes `aria-pressed`; its complete original wording stays visible. One click selects the saved recipe and loads its original deterministic findings/evidence, with no second Search action. Custom retrieval, all three dataset scopes, upload/replacement/removal, filters, cancellation, deadlines and session isolation are preserved.

Review cards show source, recorded rating/date, compact inferred service/theme tags and a 220-character preview of the original text. The complete original review and secondary inference/ranking/date-precision metadata remain expandable. Ranking is not confidence. Missing URLs stay explicit; source references retain direct-review/source-page specificity qualifications and unverified availability. No original wording or source metadata was changed.

## Investigations and opportunities

Investigations retain the ranked problem overview and one selected detail panel. They now distinguish consolidated topic complaints, cluster-covered complaints and investigation-specific affected records, explain their different coverage and keep zero supported causal hypotheses visible in plain language. The five-step structure is an investigation workflow rather than an asserted causal chain. Source charts describe the actual matching investigation cohort. Expanded examples are grouped by their actual source membership with source-specific controls; selected-example contributions are explicitly separate from complete-cohort contributions. Full service aggregates were not saved for these investigation cohorts; service context remains available on individual examples rather than being fabricated.

The Opportunity Portfolio adds actual opportunity/denominator/private-evidence KPI cards and an expandable consolidated problem landscape. Selection updates one matching panel. Named service mentions use a chart; Unknown is separate and overlaps are disclosed. The proposed product-experience structure shows observed journey stage, proposed intervention and suggested verification measure. These are unvalidated proposals, not implemented experiences or measured outcomes. Customer need/benefit/team suggestions, original evidence references and validation requirements remain. No severity, financial/growth impact, effort or prioritization score is invented.

## Golden Evals

The dedicated destination reuses existing Golden Dataset and evaluation components: 50 synthetic records, 24 frozen retrieval questions and five controlled groups. Authorized examples, expected labels, single-human/AI-assisted methodology, label categories, integrity references, limitations and historical report access remain available. Measured weaknesses stay visible in Research Quality even after a live snapshot lacks prepared customer research. The original unattainable target and its frozen ceiling remain disclosed. Independent holdout/private custodian data was not accessed; no additional evaluation dataset, training or threshold tuning was introduced.

## Verification and screenshots

Actual browser results, timings, protected hashes and before/after screenshots are kept privately under `artifacts/research/task16i/`. Browser scripts and automated results are summarized in the final addendum below. Screenshots can contain original review excerpts and are not public assets. Agent visual inspection is not user approval or accessibility certification.

## Modified files

- `frontend/src/app/layout.tsx`
- `frontend/src/app/demo/appearance.tsx`
- `frontend/src/app/demo/processing-status.tsx`
- `frontend/src/app/demo/design-system.css`
- `frontend/src/app/demo/workspace-nav.tsx`
- `frontend/src/app/demo/dashboard.tsx`
- `frontend/src/app/demo/page.tsx`
- `frontend/src/app/demo/executive.tsx`
- `frontend/src/app/demo/research-assistant.tsx`
- `frontend/src/app/demo/review-card.tsx`
- `frontend/src/app/demo/cohort-evidence.tsx`
- `frontend/src/app/demo/discovery-workspace.tsx`
- `frontend/src/app/demo/research-panels.tsx`
- `frontend/src/app/demo/limitations-panel.tsx`
- `frontend/src/app/demo/evaluation/page.tsx`
- `frontend/src/lib/demo/research-questions.ts`
- `frontend/src/lib/demo/research-view.ts`
- `frontend/tests/task16i.test.ts`
- `frontend/scripts/task16i-before.mjs`
- `frontend/scripts/task16i-regression.mjs`
- `frontend/scripts/task16i-appearance.mjs`
- `frontend/scripts/task16i-synchronization.mjs`
- This report and `PROJECT_STATUS.md`.

Existing unrelated modified/untracked repository content was preserved. No analytical engine, classification threshold, filtering rule, original research, frozen artifact, dependency or infrastructure change was required.


## Final verification addendum

Final production Chromium results: **165/165 preserved-workflow checks**, **57/57 appearance/navigation checks**, and **29/29 synchronization/experience checks**. Total: **251 passing checks**. The preserved-workflow run was repeated against the final production build after the last source changes.

The final focused Node regression command covered `task16b`, `task16c`, `task16f`, `task16g`, `task16h` and `task16i`: **13 passed, zero failed, zero skipped** in 23.126 seconds. This covers snapshot binding, descriptive denominators, isolated CSV filtering, guarded downloads, original question inventory/calculations/evidence, session recovery, group/source reconciliation, Golden Set hashes, bounded/cancelled requests and independent historical evaluation visibility. The entire repository-wide stress/capacity suite was not rerun; these results are the requested focused regression scope.

Separate final TypeScript and full ESLint commands passed. The production build passed and retained the pre-existing filesystem-tracing warning at `frontend/src/app/api/demo/preloaded/route.ts:41`. No dependencies or protected artifacts were changed to suppress the warning. Logs: `regression-tests.log`, `typecheck.log`, `lint.log`, `build.log`.

### Browser behavior and actual data

| Workflow | Verified observation |
|---|---|
| Navigation | All twelve primary destinations at 1440 x 1000 and 390 x 1000 in both themes; detailed evaluation route remains accessible. No document overflow. |
| Appearance | Light/dark selection survives refresh. System appearance responds to emulated OS changes. Loaded Technical Validation retains theme. Final serial run has zero page/console errors or external requests. |
| Contrast | 248 sampled visible text/background pairs passed their applicable thresholds. Minimum sampled ratio: 5.70:1; dark-mode minimum 8.18:1. This is representative testing, not a claim of complete accessibility certification. |
| Questions | All eight exact originals execute immediately with matching saved counts and denominator 5,757. Seven display five original examples; the unsupported segmentation question displays zero and abstains. Selected-state pill was checked separately. |
| Review cards | Preview length is at most 221 characters including its ellipsis. Expanding a long result reproduces the exact original stored wording. Ranking/inference explanations remain available as secondary metadata; source-page qualifications are visible. |
| Custom retrieval | Real custom questions, repeated requests, metadata filtering, empty unrelated results, stale-session restoration, same-tick duplicate protection and controlled cancellation/timeout/network failures passed. |
| CSV and combined | Actual authorized synthetic upload accepted two distinct rows and excluded a duplicate. Uploaded-only and combined eligibility were verified; combined results included both dataset memberships and unique normalized displayed texts. Replacement, removal and refresh restoration passed. A separate dark-mode CSV accepted one row and combined scope had 5,758 eligible records. |
| Investigations | All six selections update one panel. Actual investigation-specific source contributions, source selection and hide/show evidence passed. Consolidated/cluster/investigation counts remain distinct. Selection survives same-snapshot reload and new compatible grouped-snapshot reload. |
| Opportunities | All seven selections and evidence disclosures passed. Actual portfolio coverage is 2,294 saved private evidence records. Named services have a chart with separate Unknown disclosure. Proposed journey has three explicitly unvalidated stages. |
| Golden Evals | Existing 50-record, 24-query, five-group synthetic inventory, samples/labels, weak metrics and original target/ceiling were inspected. No frozen results were rewritten. |
| Reports | All eight guarded prepared-report downloads matched their original bytes; current analysis JSON and issue CSV exports passed. In the live dark-mode run, the downloaded JSON was independently parsed and matched the new snapshot with 5,757 original analysis records. |

The preserved workflow run recorded 39 query attempts, including controlled transport faults, with no duplicate legacy semantic endpoint calls. Its initialization took 2.483 seconds. Individual actual HTTP statuses, returned counts and timings are in `browser-results.json`. Expected console failures belong only to explicit stale-session, invalid-date, invalid-CSV, expired-upload and network-fault tests. There were no unexpected errors or external browser requests in the final runs.

### Live processing and snapshot synchronization

Actual live Discovery returned **HTTP 200 in 55.487 seconds**, accepting **5,757 records**. Committed snapshot: `8457a610584cb21ab15e2e0ccf1487d7c393c9b83841f8d1d2994a5f62cf914d`. Progress events came from the existing backend; the persistent bar followed navigation, showed increasing elapsed time, used indeterminate animation, retained the previous successful snapshot and disabled synchronization during execution.

The browser counted Discovery endpoint calls. Same-snapshot reload made **zero** execution calls; after the single live run, all subsequent Reload Latest Analysis actions kept the total at **one**. Reload refreshed the current report and grouped evidence, kept Professional conduct selected and exposed the new analysis timestamp. Prepared analytics/opportunity research without a matching package remained explicitly unavailable. Current review retrieval returned the new snapshot ID, and current JSON export contained that exact snapshot. Frozen sentiment accuracy remained **28.00%** in the main quality summary despite the missing current prepared package.

The live run wrote only `.cache/task16i-demo`. Its result is preserved privately as `artifacts/research/task16i/live-analysis.bin`. After testing, the trusted launcher was stopped and this isolated store was restored from the unchanged default study for portfolio review. The pre-existing `.cache/private-demo` was not replaced. The final running launcher uses `.cache/task16i-demo` and opens the original compatible study.

### Protection and diagnosis qualifications

Both the final browser and independent post-live SHA-256 audit read all **52 protected files**, with **zero changes and zero read errors**. This includes original research/default analysis, Golden Set records/labels/hashes and frozen evaluation artifacts. No independent holdout/private custodian data was accessed. No external AI calls, new model training, analytical algorithm, classification threshold or filtering-rule changes were introduced.

An initial browser startup assertion expected the original snapshot but encountered the pre-existing newer copied-store analysis. The final harness uses the separate explicitly seeded Task 16I store rather than rewriting that pre-existing store or altering a snapshot ID. An early appearance assertion expected `28%` instead of the preserved display `28.00%`; only that harness expectation was corrected. An appearance run overlapping the retrieval harness encountered a legitimate 429 capacity rejection. Final appearance and live runs were serialized and passed without weakening any capacity/security check. These preliminary harness/environment findings are not reported as final product failures or concealed as successful runs.

### Visual evidence and acceptance

Before captures: `artifacts/research/task16i/before/`. After captures: `artifacts/research/task16i/after/`.

| Surface | Before | Representative after |
|---|---|---|
| Assistant | `before/assistant.png` | `after/research-assistant-light-1440.png`, `after/research-assistant-dark-390.png` |
| Investigations | `before/Root-Cause-Investigation.png` | `after/root-cause-investigation-dark-1440.png`, `after/synchronized-investigation-dark.png` |
| Opportunities | `before/Product-Opportunities.png` | `after/product-opportunities-light-1440.png`, `after/proposed-journey-dark.png` |
| Quality / evaluation | `before/Research-Quality---Limitations.png` | `after/golden-inventory-dark.png`, `after/technical-validation-dark.png` |

Baseline captures used the pre-existing active copied analysis; after screenshots use the controlled isolated study unless explicitly showing the live/synchronized snapshot. They are layout and interaction comparisons, not evidence that research metrics changed through redesign. Each actual view retains its snapshot safeguards.

Additional visual evidence includes dashboard light/dark desktop/mobile, compact expanded original review, Golden Evals desktop/mobile, and processing status after navigation. Implementing-agent manual inspection covered these images, proposed experience diagrams, distinct investigation denominators and post-live synchronization. User visual acceptance is not asserted.

### Remaining limitations

- Automatic regeneration of every offline research/descriptive package is not implemented. Reload loads compatible latest results and clearly withholds unavailable prepared views; it does not invent fresh aggregates or rerun Discovery. An authorized matching extraction remains necessary for those packages.
- The original Task 16H user-specific permanent loading cause remains unconfirmed. Its working 30-second retrieval deadline, cancellation, error/retry states and session safeguards are preserved and regression-tested.
- Appearance persistence requires browser storage. Testing is Chromium with representative keyboard/contrast inspection; complete assistive-technology and cross-browser certification is not claimed.
- Exact external source-link availability, source rights and customer identity remain independently unverified. Missing metadata, source bias, imperfect phrase/local retrieval and weak frozen model results remain disclosed.
- Full investigation service aggregates were not saved; example-level inferred service metadata is shown without extrapolating it to the complete cohort.
- The existing production-build tracing warning remains. No hosting or production-readiness claim is made.

Stop after Task 16I. No consumer MVP or PPT work was started.

## Trusted review launch

The final production launcher is running at `http://127.0.0.1:3000/demo`. To restart the same isolated review configuration from `frontend`:

```powershell
$env:VOC_LOCAL_DEMO = 'true'
$env:VOC_PYTHON_PATH = (Resolve-Path '../.venv/Scripts/python.exe').Path
$env:VOC_ANALYSIS_STORE_DIRECTORY = (Resolve-Path '../.cache/task16i-demo').Path
npm start
```

This uses the existing trusted launcher and preserved original-compatible study in the isolated copied store. Live Discovery intentionally creates a new snapshot there; reload then synchronizes compatible views and discloses any preparation requirement.
