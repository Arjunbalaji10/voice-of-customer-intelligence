# Task 16P — Application-wide rounded corners

Date: 13 December 2026, Asia/Calcutta. Frontend geometry only; starting checkpoint Task 16O.

## Focused inspection

Read PROJECT_STATUS.md and Task 16O's final acceptance, shared style layers, reusable surface selectors and the installed Next.js CSS ordering guide. No full repository inspection or backend edits.

| Severity | Path | Evidence / response |
|---|---|---|
| P2 visual consistency | `frontend/src/app/demo/task16o.css` | Shared `--radius:10px`, fields/buttons 8px, Journey/carousel/source cards 10px and result reviews 8px. Add semantic geometry tokens in a final shared layer. |
| P2 override consistency | `frontend/src/app/demo/{task16n.css,interaction-refinement.css,final-design.css}` | Carousel buttons, saved-question important rules, full-height drawers and nested review rules need contextual selectors. Preserve existing interaction semantics and native focus outlines. |
| P3 table/group geometry | `frontend/src/app/demo/premium.css`, `evaluation/evaluation.css`, `browser-upload.css` | Grouped metrics already preserve dividers; table wrappers already scroll. Round wrappers without rounding cells or adding clipping. |

Starting SHA-256 manifests: `artifacts/research/task16p/{protected-before,studies-before}.json`. The 52 protected entries match the prior Task 16O manifest. Three saved studies were hashed independently before implementation.

## Tokens and implementation

`frontend/src/app/demo/task16p.css` is imported after Task 16O in both dashboard and evaluation entry points. No dependencies, markup redesign, colors, typography, spacing, retrieval or data changes.

| Token | Value | Use |
|---|---|---|
| `--radius-panel` | 24px | Dashboard sections, chart cards, Journey, investigation/opportunity details, table wrappers, uploads, notes/status panels, dialogs |
| `--radius-card` | 20px | Grouped metrics, metric cards, source/review/carousel cards, evaluation facts |
| `--radius-field` | 16px | Inputs, dropdowns, textareas, advanced upload controls |
| `--radius-button` | 12px | Buttons, file selector button, sidebar hover/selected links |
| `--radius-pill` | 999px | Suggested questions/topics, progress tracks/fills, theme switch |
| `--radius` | panel alias | Existing reusable panel consumers |

Standard browser border-radius supplies smooth compatible curves; no experimental corner-shape dependency. Grouped metric cells remain square internally. Borderless Journey wrapper and viewport backdrop remain square. Desktop reading drawer has 24px left corners and flush right corners; mobile full-viewport drawer stays square. Existing compact metadata badges and circular icon/status glyphs keep contextual geometry. No overflow rules were added, preserving chart labels, focus outlines, dropdowns and scrolling.

## Page coverage

| Page | Shared coverage |
|---|---|
| Dashboard | Section/chart cards, grouped KPI outer container, Journey cards, actions and progress |
| Customer Analytics | Metric groups, chart cards, table scroll wrapper, filters |
| Customer Research | Research panels, evidence/source cards, tables and actions |
| AI Discovery Engine | Summary metric cards, search field, query pills, cluster panels |
| Research Assistant | Source cards, four/eight question pills, fields, review cards/drawer, loading/error/upload surfaces |
| Root Cause Investigation | Carousel cards, navigation buttons, investigation detail panels/tables |
| Product Opportunities | Same shared carousel geometry, detail panels and metrics |
| Data Sources | Source metrics, chart cards, source table/download container |
| How It Works | Architecture cards and enclosing sections |
| Research Quality and Limitations | Enclosing panels, tabs/buttons and disclosures |
| AI Performance Evaluation | Golden Evals overview and separate detailed evaluation route, metric cards, scroll tables, filters and progress |

## Modified files

Application: `frontend/src/app/demo/{task16p.css,dashboard.tsx,evaluation/page.tsx}`.
Verification: `frontend/scripts/task16p-{browser,navigation}.mjs` (adapted existing checks, with computed radius assertions).
Documentation: this report and `PROJECT_STATUS.md`. Private generated evidence: `artifacts/research/task16p/`.

## Validation checkpoint

TypeScript and full ESLint passed. The broad frontend run completed with 123 passed, zero failed, one cancelled restored-evidence test (60-second timeout) and one existing capacity opt-in skip, out of 125. Its isolated restored-evidence recheck passed in 41.869 seconds, including original Ask AI, semantic search and all 5,757 exported records. The broad run is not represented as an uninterrupted all-pass result. Historical timeout cause remains unconfirmed.

Computed-radius browser assertions identified field selector specificity and an over-specific generic button selector. Both were corrected; preliminary failures are not acceptance results. An attempted CSS-injection probe overlapped rebuilding the old server and encountered missing stale assets; it is excluded from final acceptance. Final validation uses a restarted production server without injected CSS.

SHA-256 recheck: **52/52 protected files and 3/3 saved-study files unchanged**, zero read errors. See `integrity-results.json`. Existing filesystem tracing warning and newer-study prepared opportunity-package limitation remain outside scope. Final production browser results follow below.

Manual acceptance remains necessary for user visual preference, Firefox/WebKit, real devices and assistive technology. Chromium checks do not certify complete accessibility.

## Final acceptance

**Task 16P complete; feature freeze restored.**

| Check | Actual result |
|---|---|
| Final production browser | 232/232 passed, including 2,049 computed-radius samples across eleven workspace destinations plus detailed evaluation; light/dark at 1440/1024/820/390px; no document overflow, JavaScript errors or console errors. |
| Focused interaction regressions | Included above: original Journey counts/four-all-four, Discovery metrics/search handoff, source selection, four/eight exact questions, saved calculations, unchanged review wording/drawer, CSV restrictions, reduced motion and sampled control boundaries. |
| Navigation/carousels | 27/27 passed: previous/next, arrow-key focus, visible focus outline/offset, equal sizes, selected state, route/group retention, mobile keyboard opening and Escape/focus restoration; zero JavaScript errors. |
| Frontend suite | 123 passed, one timeout cancellation, one existing skip / 125; isolated timed-out restored-evidence check passed. No full-suite rerun. |
| Static/build | Standalone TypeScript, full ESLint, final script ESLint, script syntax and final production build passed; existing tracing warning only. |
| Integrity | 52 protected files and three saved studies unchanged. |

A generic panel assertion initially included source cards, which correctly use 20px. The assertion now checks them separately as cards. Final acceptance followed the final CSS changes, without CSS injection, using the trusted launcher and unchanged `.cache/task16n-validation` compatible study.

Evidence: `artifacts/research/task16p/{browser-results.json,navigation-results.json,frontend-tests.log,restored-evidence-recheck.log,build.log,script-lint.log,integrity-results.json}` and twenty responsive screenshots under `screenshots/`. Visual inspection covered desktop light Dashboard, desktop dark Opportunities and mobile dark Assistant. No full 179-check legacy browser workflow rerun is claimed; relevant interaction checks and the broad frontend suite were used for this geometry-only change. Loading/empty/error/upload selectors received shared styling and existing frontend coverage; not every transient state was separately photographed.

Review: `http://127.0.0.1:3000/demo`. Remaining limitations: manual visual acceptance and cross-browser/device/assistive review, existing intermittent restored-evidence timeout, capacity skip, build warning and newer-study offline-package limitation. No backend, algorithm, contract, evidence or research changes. Workload: low–medium; exact token usage unavailable. End Task 16P.
