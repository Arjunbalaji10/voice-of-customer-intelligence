# Task 16D ? Data Sources, How It Works and product navigation

## Inspection findings

| Severity | Exact path | Supporting evidence and resolution |
| --- | --- | --- |
| High | `preloaded/source-inventory.json` | Permission basis says user-confirmed, independently unverified; Quora, Reddit and YouTube provenance entries are platform homepages. New page explicitly distinguishes these from dataset/app listings, leaves licenses and collection dates unknown, and preserves private academic restrictions. No live URL verification or collection was performed. |
| High | `frontend/src/lib/demo/research-view.ts` | Existing research requires exact snapshot/denominator agreement. New source presentation follows the same rule and withholds stale details after primary analysis changes. |
| Medium | `frontend/src/app/demo/workspace-nav.tsx` | Previously flat list omitted Customer Analytics, Data Sources and How It Works and labelled retrieval as Ask AI. Grouped navigation retains existing hash destinations and the evaluation route, adding dedicated `#analytics`, `#sources`, `#how-it-works` views without parallel implementations. |
| Medium | `docs/PROCESSING_CONTRACTS.md` | Explicitly describes proposed future endpoints/n8n/database orchestration. How It Works depicts the implemented browser, guarded local Next.js routes, private saved snapshots/session datasets and local Python workflow instead. |
| Medium | `frontend/src/app/demo/dashboard.tsx` | Shared overview heading appeared alongside other destinations. It is now shown only on Overview. Existing dashboard/assistant/upload/Discovery components remain in use. |

Inspected PROJECT_STATUS.md, docs/TASK16C_RESEARCH_ASSISTANT.md, processing and source-preparation contracts, persistent-analysis validation, full private archive aggregate structure, design CSS, existing analytics and evidence inspection. Full review text is neither added to the new page nor included in its source props.

## Implementation and count audit

The source loader reads the validated active archive; it joins inventory against accepted provenance hashes and recorded outcome/duplicate files, checks source prepared-input reconciliation and global input/duplicate totals, and returns only aggregate metadata. No counts are hardcoded in the interface. Files with zero accepted rows remain included. Dates come from accepted provenance, preserving missingness. Filename timestamps are never collection dates. Input means prepared CSV input, excluding earlier preparation rejections.

Verified snapshot: `6c2aa53ea9d3c79e1093b677211989890ca670a37e6592a25e50f3affd4aaac0`.

| Source | Prepared input | Accepted | Rejected | Duplicate |
| --- | ---: | ---: | ---: | ---: |
| Google Play | 10000 | 5072 | 4928 | 0 |
| Kaggle | 220 | 145 | 75 | 0 |
| Quora | 15 | 11 | 4 | 0 |
| Reddit | 1474 | 498 | 976 | 0 |
| YouTube | 1158 | 31 | 1117 | 10 |
| Total | 12867 | 5757 | 7100 | 10 |

Contribution bars use accepted/5757; acceptance uses accepted/source prepared input. Google Play contributes 88.1%; public self-selection, source imbalance, service/context exclusions, English-oriented filtering and unverified identity are explicit. Saved original links remain accessible through the existing session-authorized Research Assistant, without exposing archives or weakening URL validation.

How It Works includes intended audience/problem, seven-step ordered workflow, labelled accessible architecture graphic, private temporary upload behavior, retrieval-only semantics, existing report/export behavior, a clearly invented review-to-opportunity example and human-validation limits. No causal conclusion or measured product benefit is invented.

The three requested navigation groups retain all existing working destinations; evaluation remains available as a technical resource. New pages use existing cards, typography, bars, focus styles and responsive layout, with disclosure for provenance and audit details. Native links/details/ordered lists support keyboard navigation; bars have equivalent visible numeric text and the architecture has an accessible description.

## Verification

- Frontend broad suite: 109 passed, one existing opt-in capacity test skipped, zero failed (110 tests before adding Task 16D regression). Provider-related tests use mocked transport; no external LLM calls were made.
- Additional Task 16D regression verifies source/global denominators, duplicate attribution, aggregate-only output and failure on mismatched input totals.
- TypeScript, ESLint and production build passed. Existing filesystem tracing warning remains at `frontend/src/app/api/demo/preloaded/route.ts:41`.
- Production Chromium visited all 12 destinations at 1440px and 390px, verified active links and Data Sources refresh/hash restoration. No document overflow, uncaught page errors or console errors in the successful run. Screenshots and JSON results: `artifacts/research/task16d/`.
- Initial browser attempt encountered an older production process serving stale assets after build; identified and restarted that local server before the successful pass. This infrastructure failure was not treated as a successful test.
- Existing frontend regression coverage includes separate research uploads, authorization, session ownership, archive preservation, local retrieval, export behavior and Discovery lifecycle. Live Discovery was not rerun for this UI task.

## Modified files

New: `frontend/src/lib/demo/source-transparency.ts`, `frontend/src/app/demo/transparency.tsx`, `frontend/tests/task16d.test.ts`, `frontend/scripts/task16d-browser.mjs`, `docs/TASK16D_PRODUCT_UX.md`.

Updated: `frontend/src/app/demo/page.tsx`, `frontend/src/app/demo/dashboard.tsx`, `frontend/src/app/demo/workspace-nav.tsx`, `frontend/src/app/demo/sections.css`, `frontend/src/app/demo/premium.css`, `PROJECT_STATUS.md`.

## Remaining limits

Browser verification is Chromium-only and does not constitute a complete assistive-technology audit. Collection dates, independently verified permissions and licenses are unavailable in the source manifest. Several saved provenance links are homepages; review references may be listing/thread-level and were not fetched. Source details are withheld for a replacement snapshot that lacks a matching page-load aggregate; reload reads the new validated saved snapshot. Separate assistant uploads are deliberately outside primary snapshot contribution totals and retain their existing source declarations. Underlying analytical limitations are unchanged. No algorithms, models, frozen artifacts, data collection, dependencies or infrastructure were changed. Task 16D only; no MVP development or PPT preparation.
