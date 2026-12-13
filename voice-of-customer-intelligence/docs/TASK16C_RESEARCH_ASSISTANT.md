# Task 16C — retrieval-only Customer Research Assistant

## Inspection findings

| Severity | Exact path | Evidence and change |
| --- | --- | --- |
| High | `frontend/src/app/demo/questions.tsx`, `frontend/src/app/api/demo/questions/route.ts` | The previous workflow rendered generated answers and a Groq generation control. Dashboard now mounts `research-assistant.tsx` instead; no generation control or generated answer is returned. Legacy `action: generate` is rejected with HTTP 410 before any generation code runs. Existing legacy source files remain for compatibility, not as the active research UI. |
| High | `frontend/src/lib/demo/sessions.ts`, `frontend/src/app/api/demo/upload/route.ts` | Existing upload commits replace the session's primary analysis. Added one separate session-owned research upload slot. Research uploads do not call the legacy analysis commit, modify the persistent preloaded snapshot or replace dashboard state. |
| Medium | `engine/discovery/search.py`, `engine/discovery/retrieval_cache.py`, `engine/classification/local_model.py` | Existing validation constructs the supervised seed baseline. New review retrieval reuses lexical normalization, taxonomy and the existing vector layout with deterministic query/topic/hash features and stored-vector cosine ranking, without constructing/training a model or reclassifying preloaded records. It is a practical local semantic heuristic, not a transformer or calibrated relevance model. |
| Medium | `engine/ingestion/normalize.py` | Existing normalization validates and strips URLs from canonical export. Research preparation reuses normalization and retains independently sanitized content references from accepted CSV provenance, including available references on later duplicate rows. Missing/unsafe references remain absent. |

## Behavior

The existing Ask AI destination now contains the Customer Research Assistant: a question, explicit dataset scope, hybrid or keyword mode, result limit (5/10/20) and progressive metadata filters. The dashboard and optional Discovery controls retain their existing behavior. No generated summary, answer, review, URL or metadata is invented.

Scopes:

- **Urban Company preloaded knowledge base:** the validated saved analysis, read privately from the existing store.
- **Selected uploaded research dataset:** one compatible CSV stored only in the owning session's separate research slot.
- **Both sources:** the permitted record sets combined for retrieval, with per-review dataset and synthetic/real labels retained. Exact repeated text is shown once; dataset/source/reference memberships are merged. Primary-row rating/date metadata is not an independently reconciled cross-source identity claim.

Dataset scope and metadata filters are applied before candidate scoring, relevance gating, deduplication and truncation. Upload authorization is checked before preparation and rechecked before each uploaded/both search. Existing registry restrictions, declared dataset types, exact loopback transport/origin checks, session ownership, processing locks, timeouts, temporary-file cleanup and resource bounds are preserved. Uploads share the existing retained-result byte budget with the primary report; they do not introduce unbounded extra storage. Failed replacement uploads leave the previous research dataset intact. Clearing an upload preserves the preloaded analysis; session reset/expiry/server restart removes temporary uploads. Refresh and scope changes reuse the stored upload without reprocessing.

Search ranking combines literal coverage, existing lexical normalization, domain concept equivalences and cosine similarity against stored vectors. Unrelated candidates must pass a lexical/concept relevance gate; cosine alone does not admit them. No-show and delayed-refund intent receive basic passage checks. Exact keyword mode uses literal words/phrases without semantic aliases and does not match `car` inside `carpentry`. Scores are explicitly not confidence or accuracy. Result counts distinguish filtered eligible records, distinct matches, displayed results and repeated text removed.

Review cards show stored review wording, recorded rating/scale, date at its recorded precision, source platform label, service/theme/sentiment and saved clickable content references. Preloaded inference metadata is reused. Uploaded metadata uses existing deterministic context/service rules with unknown fallback, not a fitted classifier. Uploaded text is whitespace-normalized and email/phone-redacted through the existing validator; it is not rewritten into generated prose. Source labels are user declarations, not verified platform attribution. Synthetic text remains explicitly labelled, including text duplicated across synthetic and real datasets. Unknown metadata remains unknown. Partial year/month dates never gain an invented day, and date-range filters exclude dates coarser than a day.

CSV preparation supports existing compatible field aliases, normalization, language validation, automatic unambiguous mapping, rating scales, preserved dates, duplicate detection and processing-rights checks. The new UI accepts one CSV up to 5 MiB and offers optional scale/date-format controls. Existing advanced/manual upload components and the main upload API remain unchanged. Unsupported or ambiguous CSV mappings must be corrected before this simpler research upload can succeed. Existing strict URL validation applies; some query-bearing or private/profile URLs may be rejected or unavailable rather than weakened for this task. No uploaded CSV is fed to model training.

## Practical relevance validation

Private evidence/judgments: `artifacts/research/task16c/relevance-validation.json`. Reproducible script: `scripts/validate_task16c.py`.

| Development research question | Manually judged Precision@5 |
| --- | ---: |
| professional failed to turn up | 5/5 |
| reimbursement delayed | 4/5 |
| hidden extra charges | 4/5 |

Mean: **86.67% (13/15)** for these three purposively chosen development queries only. This is not an independent or representative benchmark, and must not be compared as an improvement over the frozen evaluation. The refund-policy result does not specifically establish a delayed refund; the voluntary additional-work pricing request is not a hidden-charge incident. Long comparative posts can be topically relevant without being first-person Urban Company complaints. Original reviews make those distinctions inspectable instead of hiding them behind generated answers. An unrelated intergalactic/quantum/rocket question returned no reviews.

## Verification

- **10 Python tests passed:** four retrieval/upload tests plus existing descriptive and classification-contract tests. Includes semantic rewording, literal keywords, unrelated empty results, six metadata filters, date missingness, deduplication across datasets/types, partial metadata, duplicate-row URL retention and prevention of model construction during upload preparation.
- **10 frontend/API tests passed:** research upload preparation, valid rating/date/source metadata, import duplicates, preloaded report/archive preservation, failed-upload recovery, retained storage bounds, session isolation, both-source search, unauthorized/cross-origin rejection, invalid dates, empty results, generation HTTP 410 and existing session lifecycle/security tests.
- TypeScript, ESLint and production build passed. The pre-existing filesystem-tracing warning in `frontend/src/app/api/demo/preloaded/route.ts:41` remains.
- Production Chromium verification at **1440px and 390px** exercised preloaded paraphrase search, a separate synthetic CSV (4 rows → 3 accepted and 1 duplicate), uploaded-only search, rating filtering, preloaded exclusion of upload-only markers, combined eligibility (5,757 + 3 = 5,760), unrelated empty results, exact keyword search, missing rating/date/source URL, synthetic labels, refresh restoration and dashboard snapshot preservation. No generation controls, document overflow, page errors, console errors or external browser requests. Anonymous research access returned HTTP 401. The Discovery button remained confined to its existing section.
- Browser artifacts: `artifacts/research/task16c/{browser-results.json,assistant-1440.png,assistant-390.png}`. No live reanalysis was required. SHA-256 checks confirm the preloaded snapshot and frozen evaluation remained unchanged. No holdout or private custodian data was opened.

## Modified files

New: `engine/discovery/research_assistant.py`, `frontend/src/app/api/demo/research/route.ts`, `frontend/src/app/demo/research-assistant.tsx`, `tests/test_research_assistant.py`, `frontend/tests/task16c.test.ts`, `scripts/validate_task16c.py`, `frontend/scripts/task16c-browser.mjs`, this report.

Updated: `frontend/src/lib/demo/sessions.ts` (separate bounded research slot), `frontend/src/app/demo/dashboard.tsx` (mount retrieval-only assistant), `frontend/src/app/api/demo/questions/route.ts` (disable legacy generation), and `PROJECT_STATUS.md`. Original pipeline algorithms, frozen evaluation, persistent analysis, Discovery controls, database and external integration implementation are otherwise preserved.

## Remaining limitations

English-oriented lexical/concept heuristics and stored-vector ranking are imperfect for nuanced intent, negation or broad questions. A match is research evidence to inspect, not a verified answer. Preloaded sentiment/themes and inferred service categories retain prior accuracy limitations; uploaded context-only labels may abstain more often. Exact text deduplication does not merge paraphrases or prove unique customers. One selected upload is retained per session, within existing storage/expiry limits; server restarts remove it. Query-bearing URLs follow existing strict privacy rules. Identity, processing rights and original sources remain independently unverified. Browser verification used Chromium only. No advanced retrieval metrics, model training, external LLM calls or unrelated features were added.
