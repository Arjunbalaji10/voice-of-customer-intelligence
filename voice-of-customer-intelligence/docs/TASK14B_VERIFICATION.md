# Task 14B verification — 12 December 2026

## Findings and fixes

| Severity | Evidence | Resolution |
| --- | --- | --- |
| High | `frontend/package.json` launched Next directly; `src/lib/demo/local.ts` requires a nonempty server token and matching `x-voc-loopback`. Only `scripts/guest-server.mjs` generates and injects that token. Session, questions and progress use this same gate before session lookup. | Standard dev/start now use the trusted loopback launcher. Invoking it opts into local mode unless explicitly disabled. Host/Origin/token/forwarding guards remain unchanged. Production and development browser sessions return 200 rather than 403. |
| High | The dashboard awaited session creation before loading any report. A 403 or capacity 429 therefore suppressed the precomputed dashboard. | The dynamic server page supplies the existing privately validated saved snapshot on loopback; session bootstrap independently restores its evidence. No raw CSV/archive is served publicly. |
| Medium | `sections.css` used an `:is()` selector containing IDs, giving its hide rule greater specificity than the overview show rule. | Corrected overview and recommendation visibility. Eight dashboard sections were exercised in Chromium with active states. |
| Medium | Analysis-stage `report.collection.counts` describes the already normalized input, so it cannot represent import rejections or duplicates. | Executive reconciliation uses `import.counts`, source breakdown and filter reasons from the same saved envelope. A test verifies 12,867 = 5,757 + 7,100 + 10, source totals and rejection-reason totals. |
| Medium | Sections and stray discovery content appeared together; recommendation actions repeated per cluster. | Added an executive analytical view, isolated section visibility and grouped recommendations while retaining cluster and evidence references. |

## Verification

- TypeScript passed; lint passed without warnings after the hook dependency correction.
- Full frontend suite: 105 passed, 1 opt-in capacity test skipped, 0 failed. Separate Task 14B baseline test: 1 passed.
- Targeted session/security/discovery/evaluation run: 25 passed.
- Production build passed. Existing warning: broad filesystem tracing in `src/app/api/demo/preloaded/route.ts:41`; no deployment was performed.
- Earlier concurrent dev/build attempt failed on generated `.next/dev/types` files. The controlled build with the dev server stopped passed.
- Browser harness: `frontend/scripts/task14b-browser.mjs`; private results: `artifacts/task14b/browser-results.json`.
- Final fresh Chromium context against the production server: all nine destinations opened, eight in-dashboard active states confirmed, local Ask AI returned 2,356 negative of 5,757, CSV and JSON downloaded, refresh restored the snapshot, injected 422 retained it, duplicate-run control disabled during processing, dashboard remained visible during processing, and a successful rerun replaced snapshot `94582263d80a47fb090affb849f665a749f4b27368dc9001255de7cee8a9e6cb` with `5983009ed96fab24271f844b3100e9c40a233a305cf65454276d9c1bd87cd02f`.
- Actual end-to-end browser initialization: **6.1947 seconds**. Reanalysis: **154.8766 seconds**, within the three-minute allowance. The prior Task 14A engine runtime remains approximately 54.03 seconds; it is not a promise for subsequent runs.
- Session, question and progress responses were 200 in the final run. No uncaught page errors. Injected session 403 still displayed the precomputed dashboard. Earlier test saturation returned 429 while retaining the dashboard; resource limits were not raised.
- Desktop 1440px and mobile 390px: no horizontal overflow. Separate session-failure layout screenshots are in `artifacts/task14b/layout-1440.png` and `layout-390.png`; layout harness is `frontend/scripts/task14b-layout.mjs`.
- Verification harness development initially encountered CSS specificity, a default Playwright 30-second wait, and test-created session saturation. Those failed attempts were investigated; the final production pass completed without a harness failure.
- No AI algorithms, evaluation scoring, Groq implementation, holdout data or baseline artifacts were changed.

## Modified files in this continuation

`frontend/package.json`, `frontend/scripts/guest-server.mjs`, `frontend/scripts/task14b-browser.mjs`, `frontend/src/app/demo/page.tsx`, `frontend/src/app/demo/dashboard.tsx`, `frontend/src/app/demo/executive.tsx`, `frontend/src/app/demo/recommendations.tsx`, `frontend/src/app/demo/customer-research.tsx`, `frontend/src/app/demo/sections.css`, `frontend/src/lib/demo/report.ts`, `frontend/tests/local-discovery.test.ts`, `frontend/tests/evaluation.test.ts`, `frontend/tests/task14b.test.ts`, this report and `PROJECT_STATUS.md`.

The existing private fallback in `persistent-analysis.ts` was preserved. Unrelated pre-existing worktree edits were preserved. Token usage is unavailable.

## Remaining limitations

The existing evaluation viewer remains a separate route with its own return navigation. Browser checks used Chromium only. A separate final console/layout pass captured only the expected injected 403 resource error and zero unexpected console errors; the main workflow recorded zero uncaught page errors. The opt-in large-capacity automated test was skipped. Existing filesystem-tracing warnings and unrelated worktree whitespace were not modified. No external Groq request was made by the browser checks. Local privacy and source-authorization limitations remain applicable.
