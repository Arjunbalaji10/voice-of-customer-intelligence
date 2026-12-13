# Local dataset questions and evidence log

## Focused findings

- High integration gap: `frontend/src/app/api/demo/search/route.ts` accepts a browser-supplied report, so it cannot establish the currently committed question-answering revision. The new question API reads only the owning session's server-held report; it never accepts a report or session ID in the request body.
- Reusable: `engine/discovery/search.py` validates model outputs/embeddings and provides bounded hybrid semantic/lexical retrieval. `engine/discovery/complaint_retrieval.py` refines complaint evidence. These algorithms were reused unchanged.
- Reusable: `engine/discovery/pipeline.py` produces category assignments, sentiment labels, cluster memberships, recurring/emerging candidates and cited recommendation templates. Numerical answers count actual committed records; they do not infer ground-truth accuracy.
- Medium compatibility limit: the committed record contract does not retain rating, city or structured service-category statistics. Those filtered questions are refused instead of guessed. Existing fixed-date reports remain model outputs, not verified population trends.
- Medium revision gap: processing run status changes even after a failed import. Questions therefore use a separate committed revision that advances only on successful result replacement.

## Architecture and supported questions

`engine.discovery.questions` implements deterministic English intent handling and existing local retrieval. No external LLM, paid service, free-form generation or executable interpretation of questions/reviews is used. Supported broad forms cover complaint frequency, sentiment counts, appointment delays, quality, refund, pricing/hidden charges, professional conduct, support, booking complaints, recurring/emerging issue candidates and existing business recommendations. Arbitrary paraphrases, compound filters and general-purpose chat are not promised.

Example questions are exposed directly in Ask AI Intelligence. Exact numerical questions count distinct committed records/categories. Multi-category counts are explicitly non-additive. Broad category templates can be interpreted as curated retrieval queries (for example, the broad refunds template uses `refund pending`); qualified questions are not rewritten by dropping constraints. Retrieved examples are capped at eight and do not estimate prevalence. Unsupported date/location/rating/service-category/entity filters and unsupported compositions return insufficient evidence rather than whole-dataset statistics.

Answers distinguish calculated metrics, model-derived classifications/clusters, retrieved customer reports and human-review-required actions. The first suggested investigation comes from the existing supported recommendation with the highest cluster complaint count; this is explicitly not a new business-impact score or a proven cause. Existing recommendation/scoring formulas are untouched.

Evidence excerpts retain the exact validated retrieved passage or complaint aspect where available, bounded to 300 characters, with canonical review IDs and source identifiers from committed provenance. The API rechecks quote membership, cluster IDs/labels and recommendation action/citation integrity against the committed report. Dates describe the actual available dated-review range of the whole committed analysis, not an inferred filter window. Missing dates stay unknown. Email/phone redaction also applies to echoed questions and source labels; this does not guarantee complete anonymity.

## Revision, log and API

`POST /api/demo/questions` accepts either `{action:"list"}` or `{question,revision}`. Unknown fields, including browser-supplied reports, are rejected. Listing returns the current committed revision, snapshot ID and bounded evidence log. Questions require the matching revision and a successful server-committed upload envelope. Display-only JSON/sample dashboards do not enable questions unless their snapshot matches the committed dataset. All existing loopback/transport/Host/Origin/session gates remain required.

The session lock excludes simultaneous analysis/question work. A question runs through the existing bounded child-process executor in an isolated temporary directory; cancellation/expiry/timeouts clean up through existing mechanisms. Results and normalized dataset are not replaced by question work. A log entry is stored only after successful validation and temporary cleanup, with a final revision check. Each entry has a server-generated question ID, UTC timestamp, redacted question, status, summary, revision and supporting evidence/cluster/source details.

Successful New or Combined Analysis advances the committed revision and clears older-revision entries atomically with the dataset commit. Failed analyses/questions preserve the previous successful dataset and log. Session reset/expiry removes the log. Existing in-memory sessions can acquire a revision lazily when first queried after a dev hot reload; no old processing run is misrepresented as a successful commit.

Limits: 500 question characters (2,000 UTF-8 bytes), 4 KiB request body, eight retrieved/cited excerpts, 30,000-byte Python answer and 32 KiB stored answer, at most 20 log entries and 240 KiB aggregate serialized log per session. Oldest entries are removed when the count/byte cap is reached. The existing 60-second configured processing deadline, global child/session concurrency limits, 5 MiB input/report bounds and session lifetime remain in force. Inputs/results are temporary, never sent to Supabase, and review/question content is not logged to application logs. Logs add at most 240 KiB retained metadata per session; they are not persistent history.

## Verification and manual checks

With the normal guest launcher running, execute `node scripts/verify-questions.mjs` from `frontend`. It uses the authorized synthetic fixture, verifies the seven requested questions and all returned excerpts, checks session isolation, then combines the fixture to verify revision replacement/log cleanup. It resets only its own verification sessions.

Live fixture results stayed at 239 analyzed reviews, 68 positive, 171 negative, 10 clusters and seven recommendations. QA reported category counts of scheduling 42; conduct/quality/refund 25 each; booking/pricing/support 18 each. Negative count was exactly 171. Delay/refund answers returned eight valid excerpts each; the selected recommendation cited five reviews. The live report contained one emerging candidate. The unrelated question returned insufficient evidence. Seven answers were logged; Combined Analysis replaced the revision, cleared the log and rejected an old-revision question.

Manual browser verification (pending for Task 6):

1. Hard-refresh `/demo`; upload and authorize `fixtures/synthetic/synthetic_uc_250.csv`, then Run Analysis.
2. Confirm the existing counts/dashboard are unchanged. Ask each suggested question under Ask AI Intelligence. Inspect metrics, exact quotes, review IDs, sources, cluster links and recommendations.
3. Ask an unrelated question such as “What is the capital of France?” and confirm insufficient evidence with no fabricated citations.
4. Expand Evidence Log entries and compare their revisions/timestamps/evidence. Ask another question and confirm earlier entries remain.
5. Run Combined Analysis on the same fixture. Confirm zero new/250 duplicates/239 analyzed, and that old log entries clear only after success. Ask again under the new revision.
6. Try malformed import/failed question processing and confirm the previous dataset/log remain. Reset the session and confirm the log becomes unavailable. A separate browser session must not see these entries.

The user has confirmed Tasks 1–5, including Combined Analysis and both progress panels. Task 6 actual browser verification is not claimed; browser automation tools/installed Playwright were unavailable. Unit/API tests and live HTTP verification do not substitute for that manual check. No Task 7 work is included.

## File manifest

Created: `engine/discovery/questions.py`; `frontend/src/lib/demo/questions.ts`; `frontend/src/app/api/demo/questions/route.ts`; `frontend/src/app/demo/questions.tsx`; `frontend/src/app/demo/questions.css`; `frontend/tests/questions.test.ts`; `tests/test_questions.py`; `frontend/scripts/verify-questions.mjs`; this document.

Modified: `frontend/src/lib/demo/sessions.ts` (committed revisions and bounded log), `frontend/src/app/demo/page.tsx` (panel and conflicting-action control), `PROJECT_STATUS.md`. No classifier, embedding, retrieval, clustering, deduplication, scoring, frozen-reference or Supabase modules were modified.
