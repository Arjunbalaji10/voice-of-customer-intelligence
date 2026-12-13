# Task 18J — lightweight approved aggregate tools

Feasibility inspection completed within three minutes: the approved 218-review artifact already contains all requested metric families, so a deterministic client panel can reuse existing panel/card/button styles without a new API, model, service or private corpus. Implementation and verification completed within the 15-minute task limit.

## Functionality

The real-review overview links to **Aggregate Search** and **Aggregate Q&A**, also available in the aggregate Discovery view. Keyword search examines only explicitly selected published counts, sentiments, pain points, cluster summaries and recommendation templates. Six question buttons cover analyzed reviews, complaint count/share, sentiment distribution, issue clusters, pain points and recommendation candidates. Matching is deliberately bounded to the displayed questions and a small set of aliases, including individual sentiment counts. Unsupported questions explicitly report required evidence unavailable; they do not trigger review retrieval or generation.

Every result cites the dataset (`Real Urban Company Reviews`, approved `real-review-aggregate.json`) and the exact metric fields. Pain points are evidence-span counts, cluster sizes are related-record counts, and repeated recommendation templates are not presented as unique actions. Cross-tabulations, explanations, arbitrary calculations and raw-review evidence remain unavailable. No source-link, record-ID or review-text fields are read by these new tools. Queries stay in browser component state.

The existing hash-approved artifact, engine, frozen evaluation, synthetic/live endpoints, authorization, sessions and security boundary are unchanged. The private 5,757-record corpus is neither loaded nor packaged. The new code adds no dependencies, external requests or paid services. Existing hosted dark/purple/rounded styles are retained.

## Verification

- Seven focused tests passed: bounded answers and metric references, unsupported/cross-tab questions, allowlisted search/private-field exclusion, existing approved-artifact loading and hosted boundary/cookie/rate/session controls. Initial search test caught a missing "share" keyword in the complaint label; corrected and the final run passed.
- TypeScript, focused ESLint, optimized production build and Git whitespace checks passed.
- Production Chromium: all six question groups, three unsupported questions, matched/no-match searches and references passed. Dark and Light at 320/390/820/1440px: no document overflow; no browser exceptions or external requests.
- Existing workflow regression passed: approved 218-review default, exact aggregate JSON export, 240-record synthetic Discovery, CSV upload (250 rows, 239 accepted, 11 duplicates), live search (8 hits), retrieval Ask AI (`answered`), and real-review default after refreshing either live dataset.
- Integrity: 52 protected files, 3 private studies, 4 frozen inputs per original/package/publication copy, 40 engine sources and both approved artifact hashes unchanged. Scoped 480-file scan found no recognized credential patterns or forbidden runtime/private filenames.

Private evidence remains outside publication in workspace `.task18h-work`: `task18j-build.log`, `task18j-browser-results.json`, `task18j-browser.log`, `task18j-regression-local-results.json`, `task18j-regression.log` and `integrity-results.json`. No broad suite or AI reanalysis of real reviews was run.

## Deployment

Commit only to existing `hosted-app/full-discovery`, preserving `89f41dd` in history. Render auto-deploy was reported disabled during Task 18I. Manually deploy the latest verified commit on the existing Web Service, keeping its current environment, origin and health settings. No new service or deployment mutation was made here. After deployment open `/demo`, follow "Open Aggregate Search and Aggregate Q&A", try the complaint-share button, search "quality", and verify that an unsupported causal question reports unavailable. The currently deployed application is preserved until manual deployment; this report does not claim live verification of Task 18J.
