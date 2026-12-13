# Task 16L — Final UX, typography and retrieval

Date: 12 December 2026, Asia/Calcutta. Resumed from Task 16K; the feature freeze was lifted only for this requested scope.

## Scoped findings and reproduction

| Severity / type | Exact path and line | Supporting evidence |
|---|---|---|
| P1 verified visibility defect | `frontend/src/app/demo/research-assistant.tsx:115` (saved library), `:121` (findings) | Before changes, each of the four specified questions returned HTTP 200 and five real stored reviews. Result headings remained 1,807–2,653px below the viewport on a 1440x1000 screen. No backend failure or permanent loading was reproduced. The long always-expanded library and absent result-reveal lifecycle explain the reproduced appearance of missing results. |
| P1 verified navigation defect | `frontend/src/app/demo/dashboard.tsx:49` (hash subscription), `:146` (workspace navigation handler) | Before changes, the Dashboard opportunity action left scrollY=808 and the workspace heading at -776px. Plain native anchors scrolled to the interior #recommendations anchor while hash-driven rendering changed destinations. The previous top-reset behavior existed on sidebar links only. |
| P2 requested interaction refinement | `frontend/src/app/demo/review-card.tsx:7`; new `review-grid.tsx:5` | Task 16K cards expanded inline. The requested responsive grid and modal reading drawer replace that presentation while preserving original stored text and disclosures. |
| P2 requested typography refinement | `frontend/src/app/layout.tsx:3`; `typography.css:1`; `interaction-refinement.css:3` | Previous shared styling used system fonts. Added two locally hosted variable font assets, retained licenses and one shared heading/body token pair. |
| P2 requested source/opportunity refinement | `frontend/src/app/demo/transparency.tsx:11`; `research-panels.tsx:18` | Existing sources already reconcile counts and provenance; opportunities already have seven evidence-bound definitions. Added typographic emphasis, source focus controls and a proportional source bar, plus compact opportunity metrics and secondary service details. No research calculations changed. |

Private before evidence: `artifacts/research/task16l/before/reproduction.json`, with actual statuses, timings and viewport coordinates; baseline screenshots in the same directory.

## Retrieval and saved questions

Custom questions continue through the unchanged local research client/API and existing retrieval algorithms. Saved questions use the same definitions, full-cohort calculations, preloaded scope, filter reset and evidence associations. No external LLM or generated answer was added.

A controlled native disclosure immediately below search contains all eight exact questions, arranged in responsive two/three-column capsules. Before the first search it is open. Only a successful response with original reviews or supported aggregate findings automatically closes it. A layout effect after the React commit focuses and reveals findings, without an arbitrary scrolling timeout. New search returns focus to the input and reopens questions. Empty/error states retain question access and useful status/retry controls. Previous successful results remain during requests.

The existing synchronous in-flight guard remains. Response commit also checks operation identity, cancellation and the current snapshot. Discovery search requests wait for an existing Assistant operation to finish rather than being marked handled before they can run. The Assistant stays mounted after its first visit so ordinary workspace navigation retains its research state; dataset/snapshot changes retain existing revision safeguards. No retrieval algorithm, scoring threshold, source processing rule or analytical formula changed.

## Review grid and reader

List, Two columns and Three columns controls adapt to available container width; the automatic layout uses three columns on wide screens, two on suitable desktop/tablet widths and one on narrow screens. Preview text is unchanged and visually limited to four lines. Medium-sized classification capsules are explicitly model-inferred. Missing ratings, dates, source references and identity qualifications remain visible.

A native modal dialog opens as a right-side desktop drawer and full-width mobile reader. Native dialog focus containment and background inertness combine with initial Close focus, Escape, close button, restored originating focus and body-scroll protection. Complete original wording, redactions, identifiers, source references and technical metadata remain available. Opening/closing a reader performs no retrieval. IBM Plex Sans review text is 16–17px at 1.7 line height on a semantic reading surface.

## Typography, sources, opportunities and navigation

Inter and IBM Plex Sans upright variable TrueType assets are locally hosted at `/fonts/`. License notices are retained as `frontend/public/fonts/INTER-OFL.txt` and `IBM-PLEX-OFL.txt`; acquisition/source details are in the adjacent README. The official distributions use SIL OFL 1.1: [Inter notice](https://raw.githubusercontent.com/google/fonts/main/ofl/inter/OFL.txt), [IBM Plex Sans notice](https://raw.githubusercontent.com/google/fonts/main/ofl/ibmplexsans/OFL.txt). No runtime/build font download or font package dependency was introduced. Preloads and font-face rules use identical local URLs with swap and system multilingual fallback stacks. Actual rendering evidence and font limitations are recorded in final verification below.

Shared typography uses Inter for headings, buttons, navigation and primary KPIs; Plex for body, original reviews and chart labels. Tabular numerals and aligned counts/percentages are retained. Source accents supplement names, counts and labels; the contribution bar is descriptive corpus coverage, never market share. Source selection affects detailed cards only, retaining aggregate denominators and collection/permission restrictions.

The opportunity workspace retains all seven saved definitions and examples, preliminary frequency ranking, overlapping topics and unvalidated inferred/proposed content. Essential opportunity/complaint/review metrics use existing report helpers. The 38:62 selector/detail layout adapts on smaller screens. Service breakdowns are independently expandable; original evidence and technical qualifications remain protected.

Known workspace hashes are handled consistently. Internal plain-anchor actions update history and destination state together; after a destination commit, layout-effect scrolling opens its beginning. Hash/popstate listeners preserve direct links, refresh, back and forward, with manual browser scroll restoration scoped to this mounted workspace. Existing opportunity components remain mounted, retaining selection during evidence/navigation. Theme updates do not invoke navigation scrolling. No timeout-based scroll correction or routing replacement was introduced.

Existing Light/Dark/System state, matte-black icon-free navigation, 210ms semantic transitions, reduced-motion behavior, portfolio wording and guarded downloads remain. The drawer, source accents, grid controls and selected capsules use shared semantic tokens.

## Modified files

- Application: `frontend/src/app/demo/{research-assistant.tsx,review-card.tsx,review-grid.tsx,dashboard.tsx,transparency.tsx,research-panels.tsx,workspace-nav.tsx,interaction-refinement.css}`, `frontend/src/app/demo/evaluation/page.tsx`, `frontend/src/app/{layout.tsx,typography.css}`.
- Local fonts/notices: `frontend/public/fonts/{inter-variable.ttf,ibm-plex-sans-variable.ttf,INTER-OFL.txt,IBM-PLEX-OFL.txt,README.md}`.
- Verification: `frontend/scripts/task16l-{before,browser,regression,contrast,state,exports,diagnose,navigation}.mjs`.
- Continuity: this report, `PROJECT_STATUS.md`, `HANDOVER.md`.

No backend/API, launcher, dependency manifest, source dataset, frozen evaluation, export content or authorization logic changed. Independent holdout/custodian datasets were not inspected.

## Verification

Final outcomes and remaining limits are appended after the actual browser runs. Focused existing retrieval/export tests passed five tests; relevant Python retrieval tests passed four. The broad frontend suite passed 124 with one existing capacity skip of 125. Final UI checks are still being recorded; no unperformed verification is claimed.


## Verification qualifications and diagnostics

Early checks distinguished product findings from harness/setup failures:

- Confirmed product issues were below-viewport result placement, the Dashboard native-anchor scroll position, and a sidebar render/hash-commit race found by immediate-refresh testing. Workspace sidebar hash/state changes are now atomic; full-route Technical Validation links continue through the existing Next.js route.
- Capsule category text initially changed the accessible name. Each button now explicitly exposes the original exact question as its accessible label.
- Font rendering inspection initially omitted Chromium's required CSS protocol enablement. Enabling the agent allowed actual rendered font-family verification; this was not a failed font download.
- A legacy scroll assertion included Playwright's own scroll to an off-screen selection button. The corrected check places the target in view before measuring selection-induced movement.
- Legacy filter assertions assumed navigation remounted the Assistant. Preserved open settings and complaint-only selection now survive navigation by design. Explicit all-feedback setup correctly tests the full combined denominator; the observed complaint-only denominator of 1,344 was consistent with 1,342 original complaints plus two uploaded synthetic examples.
- One production verification startup overlapped an unfinished build. It was stopped; final verification uses only the successfully completed production build.

The opportunity page has one focused introduction instead of the repeated legacy section heading. Proposed experience text describes a consented prototype task in the saved journey context and remains explicitly unvalidated. It does not claim observed usability success, retention change, revenue or causal impact.

Fonts are unmodified local assets totaling approximately 1.4 MB, not installed operating-system fonts. Actual Chromium glyph inspection identified custom Inter for page headings, custom IBM Plex Sans for original reviews, and Windows Nirmala UI for the representative Hindi probe. Preloading reduces fallback duration; it does not establish a universal zero-layout-shift guarantee or coverage of every writing system.


Direct-fragment verification also found that browser-native anchor scrolling can follow React's layout-phase reset. The hash/history subscription now schedules one cancellable animation-frame reset after the native fragment handling; the normal layout effect still places committed destinations at their start. This browser-lifecycle correction uses no arbitrary timeout and is not triggered by theme updates or opportunity selection. Existing callbacks/listeners and scroll-restoration mode are cleaned up on unmount.


## Final Task 16L acceptance

**Completed. Feature freeze restored after Task 16L; no subsequent phase started.**

| Verification | Actual outcome |
|---|---|
| Focused frontend retrieval/export tests | 5 passed; zero failed/skipped |
| Relevant Python retrieval tests | 4 passed; process exit 0 |
| Existing frontend suite | 124 passed, zero failed; one existing opt-in synthetic capacity test skipped / 125 |
| Final TypeScript / full ESLint / production build | Passed; existing dynamic filesystem tracing warning remains |
| Verification-script ESLint | Passed |
| Targeted Task 16L Chromium | 165/165 checks passed |
| Preserved-workflow Chromium | 179/179 checks passed; 40 query attempts, no legacy duplicate requests |
| Direct-hash navigation supplement | 13/13 checks passed: all twelve direct destination hashes at top, plus source refresh |
| Final theme/font/stale-response supplement | 14/14 checks passed |
| Guarded ZIP/individual-export checks | 42/42 checks passed; zero successful full Discovery executions |
| Text contrast | 38 scans, 5,111 visible text samples, zero failures at normal/large-text AA thresholds |
| Fresh final protected-file integrity | 52 files checked; zero changed, zero read errors |

Results combine the final targeted/navigation/state runs with unchanged-path regression evidence. The full suite, 179-check workflow, contrast and export runs preceded only the final cancellable animation-frame correction for native fragment scrolling. Their retrieval, dataset, typography/color and authorization code was unchanged. Final navigation behavior was rechecked on the final successful build with the 165-check targeted pass, 13 direct-hash checks and 14 state checks, alongside final lint/typecheck/build. No failed or unperformed checks are counted as passed.

The specified four questions now all return actual stored examples and reveal findings after successful retrieval. Each returned review was checked against the private original record wording. Saved-question counts, exact input text and evidence associations remain intact. Empty/unsupported questions abstain and keep question access. The browser regression covers cancellation, actual 30-second timeout, network failure, retry, prior-result retention, synchronous duplicate submission, expired-session recovery, separate/combined CSV scopes, filters, refresh retention, replacement/removal and original evidence. A controlled late cancelled response containing only previously retrieved stored evidence cannot overwrite newer successful results.

Final review verification covers List/Two/Three columns, actual three-column wide layout, four preview lines, complete original reader text/metadata/source references, native modal focus/background management, Escape/Close focus restoration, unchanged underlying scroll and zero retrieval on open/close. Computed families and Chromium glyph evidence confirm Inter headings and IBM Plex Sans reviews. The representative Hindi rendering probe used Nirmala UI fallback alongside Plex; this is UI rendering evidence, not multilingual ingestion or retrieval-quality validation. Both local font assets loaded successfully, with no external browser/font requests.

Final navigation checks cover Dashboard and sidebar opportunity actions, no selection-induced top jump, retained opportunity selection and Assistant findings across ordinary workspace navigation, browser back/forward, refresh, direct fragments and all twelve destinations. The corrected native-fragment case now opens at scrollY=0. Theme changes retain chart DOM/geometry, reader wording/metadata, results and scroll without extra API requests; saved initial Dark appearance, System synchronization and reduced motion passed.

Representative widths: 1800/1440/1024/390px for review layouts; 1440/1024/390px for all primary destinations in both themes; the preserved workflow also checks 1440/820/390px. Technical Validation and all six quality tabs remain accessible and were included in contrast inspection. Before/after screenshots for Assistant, success/results, review grid/reader, sources, dashboard, opportunities and light/dark appearances are private under `artifacts/research/task16l/`. Implementing-agent visual inspection included the complete reader and wide three-column grid; it does not imply user acceptance.

Original compatible snapshot: `6c2aa53ea9d3c79e1093b677211989890ca670a37e6592a25e50f3affd4aaac0`. The export mismatch test used the existing copied store, restored from the unchanged original afterward. The trusted production launcher remains running at **http://127.0.0.1:3000/demo**, using `.cache/task16j-demo`. No full-corpus Discovery rerun, original-data edits, algorithm/threshold changes, frozen-evaluation changes, independent holdout access, external AI inference, new dependencies, hosting, consumer MVP or PPT work occurred.

Evidence: `browser-results.json`, `regression-browser-results.json`, `navigation-results.json`, `state-results.json`, `contrast-results.json`, `export-results.json`, `protected-results.json`, `font-assets.json`, logs, `before/`, `after/` and private actual downloads in `artifacts/research/task16l/`. Final JSON results supersede preliminary diagnostic artifacts.

Remaining limitations: Chromium/representative keyboard and automated contrast coverage rather than a complete browser/assistive-technology certification; the existing skipped capacity test and build tracing warning; 1.4 MB of local variable font assets, with OS-dependent fallback for scripts outside their coverage and no universal zero-font-shift guarantee; temporary session uploads/UI state and full-route/reload boundaries; existing model, source-rights and identity limitations; compatible offline research packages still require matching preparation after a new analysis. No new accuracy, causality, business impact or production-readiness claim is made.

