# Task 18I — hosted real-review default

## Diagnosis before changes

Fresh Chromium at `https://uc-ai-discovery-engine.onrender.com/demo`, with no cookies or local storage, returned HTTP 200 on the deployed Task 18H candidate. The selector was already `aggregate`, theme Dark, and the page displayed Real Urban Company Reviews, 218 analyzed / 220 source rows, 95 complaints (43.58%), 19 clusters and sentiment counts negative 94, mixed 62, positive 26, neutral 4, unknown 32. No browser exceptions occurred. A synthetic-default regression was **not reproduced**; no claim is made about the cause of a different browser's reported state.

Source tracing confirmed server-side hosted initialization loads only the hash-approved aggregate and never the shared saved study. Client selection initializes to `aggregate`; session restoration updates the separate live report without changing that selection. Aggregate-load exceptions propagate rather than substituting synthetic data. Synthetic evaluation is a separate benchmark, not the selected analysis dataset.

The confirmed display gap was section gating in `AggregateView`: the default `#overview` showed sentiment and complaint classification, while pain points/issue cohorts required `#discovery` or `#root-cause` and recommendation candidates required `#recommendations`. Also, selecting the aggregate retained the previous section, potentially leaving its results hidden behind a search/export view. The dataset capability label did not explicitly identify the selected live dataset.

## Scoped correction

Reuse existing panels on `#overview` to show approved sentiment, classification, issue cohorts, pain points and recommendation candidates automatically. Selecting the real aggregate reveals its overview. Explicit selected-dataset labels distinguish aggregate-only analysis from synthetic live processing and authorized CSV processing. The fresh-session default remains the existing approved aggregate. No new dataset, raw review access, engine/model changes, styling redesign, security relaxation or synthetic fallback was introduced.

## Verification

Focused loader regression validates the approved counts, clusters, pain points and recommendation availability, and verifies that missing or altered aggregate artifacts reject loading. Existing hosted boundary, cookie, rate-limit and session-isolation tests are included in the focused run. Production browser verification also checks that restoring a prior synthetic/upload session cannot override the aggregate default, that switching from Ask AI to real aggregates reveals the overview, and that the JSON export exactly matches the approved artifact.

Local results: all 4 focused tests passed; TypeScript, focused ESLint, optimized production build and Git whitespace checks passed. The production browser run passed all five overview sections, 218 reviews / 95 complaints / 19 clusters / 8 recommendation candidates, Dark default, 390px overflow, exact approved JSON export, synthetic live processing (240 records), refresh after synthetic processing, aggregate selection from Ask AI, CSV upload (250 rows / 239 accepted / 11 duplicates), semantic search (8 hits), retrieval Ask AI (`answered`) and refresh after upload. No browser exceptions occurred. The first harness attempt stopped at a URL-encoded local fixture path; correcting that harness path required no application change and the subsequent complete run passed.

Integrity recheck: all 52 protected files, 3 private studies, 4 frozen inputs per original/package/publication copy, 40 engine files and 2 approved aggregate hashes unchanged. Scoped scan of 477 files found no recognized credential patterns or forbidden runtime/private filenames.

Deployment verification follows after pushing this correction. Private before/after browser evidence is retained outside publication under workspace `.task18h-work/task18i-*` and `render-before.json`/`render-before.png`.
