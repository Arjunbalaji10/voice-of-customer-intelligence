# Task 16H — Interactive research experience

Date: 12 December 2026, Asia/Calcutta. Scope: private academic portfolio research prototype. This report distinguishes actual browser observations from controlled fault tests and code inspection. It does not establish production readiness or independently verified analytical accuracy.

## Initial functional audit

| Severity | Exact path | Evidence and actual cause | Correction |
|---|---|---|---|
| P0 | `frontend/src/app/demo/research-assistant.tsx` | Fresh production Chromium showed `disabled=true` on uploaded and combined `<option>` elements. An upload was a prerequisite, but selecting the desired scope could not reveal that prerequisite or its recovery workflow. | Three accessible pressed-state dataset cards; all respond before upload. Missing scopes reveal CSV preparation and block retrieval with an explanation. |
| P0 report; exact infinite-loop cause unconfirmed | `frontend/src/lib/demo/research-client.ts`; `frontend/src/app/demo/research-assistant.tsx` | Before changes, actual preloaded queries returned HTTP 200, five original reviews each, in 4.927 and 4.109 seconds. No permanent loop reproduced. The search shared the 190-second processing deadline, had no cancellation control, and discarded the prior result before attempting a new request. These are verified recovery/usability defects; they are not proof of the original user's exact failure mechanism. | Separate 30-second retrieval deadline, caller cancellation, abort on unmount, explicit terminal states, synchronous duplicate-submit guard and retained successful findings labeled with their original query. CSV processing retains its existing 190-second budget. |
| P1 | `frontend/src/app/demo/discovery-workspace.tsx` | Six investigation groups appeared as a long sequence. Existing distinct record unions and investigation-specific source calculations were already available. | Ranked selectable overview, one matching detail panel, evidence structure, existing source breakdown and collapsed original investigations. |
| P1 | `frontend/src/app/demo/research-panels.tsx` | Seven opportunities repeated their full detail panels. | Ranked selectable overview and one evidence-linked opportunity panel; retain existing proposals, denominators and validation qualifications. |
| P2 | `frontend/src/app/demo/premium.css`; `frontend/src/app/demo/technical-validation.tsx` | Body was 14px, section headings 21px, card headings 17px; Golden Set results existed without a dedicated named inventory/sample subsection. | Shared responsive typography overrides and Golden Datasets subsection using the preserved report and two authorized synthetic examples. |

Focused inspection covered the Task 16G report/status, Assistant and shared session/client logic, research API and local adapter, original question inventory/calculations, grouped investigation and opportunity contracts, existing upload limits, design tokens, Golden Set manifest/labels/examples and frozen report. No independent holdout or private custodian collection was accessed. Existing Next.js client-component guidance was read before implementation.

### Loading-loop diagnosis boundary

There is **no established exact root cause for the reported permanent loop** in the available reproduction. Claiming one would contradict the actual baseline. Existing bootstrap performs at most one stale-cookie recovery attempt; no automatic retrieval retry was introduced. The parent Assistant `disabled` state depends on initialization/live analysis rather than its own question-busy flag. Busy cleanup uses `finally`, and initial Discovery handoffs have an ID guard. Session authentication, Origin checks, capacity limits, snapshot matching and upload isolation remain intact.

The correction bounds waiting across session verification, saved-session restoration and retrieval, rather than just the final fetch. Cancellation and deadline failures retain the previous successful result. A timed-out client does not promise immediate termination of server processing: the existing server resource guard still owns cleanup, and a subsequent request can legitimately return 429 with recovery guidance. No hidden retry or authentication bypass is used.

## Dataset and CSV behavior

Urban Company count comes from the current validated report; uploaded count comes from the actual accepted server response or restored session slot. Combined cards show the separate available counts rather than claiming a deduplicated combined total before retrieval. Search results provide actual eligible/matching/deduplication counts.

Selecting uploaded or combined without a CSV opens preparation. Selecting preloaded immediately restores that desired scope. CSV preparation reuses the existing guarded multipart endpoint, authorization declaration, dataset type, source label, rating/date settings, validation, privacy processing and session storage. Guidance includes UTF-8 CSV, supported text columns, optional metadata, 5 MiB and 15,000-row limits. File selection and drag/drop share validation. Accepted, duplicate and rejected counts come from the server; progress is indeterminate. Reusing preparation replaces the temporary slot; removal clears only that slot. Successful preparation activates uploaded scope unless combined was explicitly selected. Refresh restoration remains session-bound; expiry requires re-upload.

## Original eight questions

Exact wording is preserved in `frontend/src/lib/demo/research-questions.ts` and cross-checked against `frontend/src/app/demo/questions.tsx` and `engine/discovery/customer_research.py`.

| Original question | Supporting records / 5,757 |
|---|---:|
| What do customers expect once a booking is complete? | 1,102 |
| How do customers decide that a home service is needed, and when? | 404 |
| Who or what do customers turn to when they need the same kind of service again, or a different one? | 240 |
| How do customers describe why they did or did not book again, in their own words? | 197 |
| What do customers do outside the app, including local providers, neighbours, family and WhatsApp groups? | 111 |
| What separates customers who explicitly report returning from those who explicitly report not returning? | 57 |
| How do these patterns differ by service category, city, household type and acquisition channel? | 0; insufficient evidence |
| What unmet needs emerge consistently across conversations? | 237 |

Each library click executes the saved deterministic recipe immediately, selects preloaded scope, clears incompatible filters and communicates that change. It never requires another Search click or invokes semantic ranking for the saved examples. Results distinguish full-cohort phrase-coded counts, denominators, overlapping service mentions, platform coverage and selected original examples. Missing segment evidence abstains. Reported returning/non-returning statements remain distinct from measured retention/churn. Custom questions and Discovery supporting-review handoffs retain local retrieval with the selected available scope and filters.

## Typography and visual decisions

`frontend/src/app/demo/experience.css` defines responsive page headings 34–42px, section headings 26px, card headings 21px, subheadings 16px, body 15px, captions/chart labels 13px and primary metrics 42–55px. It uses the existing system font stack, semibold headings, tabular metric numerals and readable paragraph widths. Evaluation loads the same overrides. Existing semantic headings, native disclosure controls, focus styling and black icon-free grouped navigation are retained.

The Assistant keeps approximately 1.618:1 primary/supporting composition. Investigation and Opportunity selection uses approximately 1:1.618 overview/detail columns. Narrow screens stack panels and selectors; nested details relax proportions for readability. Spacing tokens use 8, 13, 21, 34 and 55px. The five-step investigation structure groups observed problem, evidence, gaps, possible investigation areas and verification actions without causal arrows. Zero supported causal hypotheses remains prominent. Opportunity panels distinguish observed complaints and evidence from inferred needs, proposed experiments, unvalidated benefits and suggested metrics; frequency ordering is preliminary.

## Golden Datasets and preservation

The existing `synthetic-golden-v1` contains 50 synthetic records/labels, 24 frozen retrieval questions and five controlled groups. Annotation is one human reviewer with AI assistance, not independent double annotation. The dedicated subsection appears in Research Quality/Technical Validation and the detailed evaluation viewer. It shows actual loaded report metadata, label categories, two authorized verbatim examples (`gold-01`, `gold-16`) with their expected labels, frozen hashes and report access. Historical metrics and original targets remain unchanged and expandable. Weak sentiment/complaint/retrieval results remain visible in the primary quality summary.

Golden ratio layout, Golden Dataset evaluation and the original customer research-question library are explicitly separate. No training, threshold tuning, added evaluation datasets or Precision@10 were introduced. No analytical algorithms, filters, original customer records, model weights, Golden Set labels, scoring formulas or frozen results were edited. No backend changes or dependencies were required.

## Verification evidence

Before screenshots and actual initial requests: `artifacts/research/task16h/before/`. Browser harness: `frontend/scripts/task16h-browser.mjs`; results, timings, protected-file comparisons and after screenshots: `artifacts/research/task16h/`. These local artifacts may include private review excerpts and are not public assets.

Verification results and manual acceptance are recorded in the final addendum below. No user acceptance or development freeze is implied.

## Modified files

- `frontend/src/lib/demo/research-client.ts`
- `frontend/src/app/demo/research-assistant.tsx`
- `frontend/src/app/demo/discovery-workspace.tsx`
- `frontend/src/app/demo/research-panels.tsx`
- `frontend/src/app/demo/experience.css`
- `frontend/src/app/demo/dashboard.tsx`
- `frontend/src/app/demo/golden-datasets.tsx`
- `frontend/src/app/demo/technical-validation.tsx`
- `frontend/src/app/demo/evaluation/viewer.tsx`
- `frontend/src/app/demo/evaluation/page.tsx`
- `frontend/tests/task16h.test.ts`
- `frontend/scripts/task16h-before.mjs`
- `frontend/scripts/task16h-browser.mjs`
- `frontend/scripts/task16h-supplement.mjs`
- `frontend/scripts/task16h-review.mjs`
- This report and `PROJECT_STATUS.md`.

The repository already had substantial modified/untracked content. Unrelated existing changes, including an existing `docs/ARCHITECTURE.md` trailing-blank-line diff warning, were not rewritten.


## Final verification addendum

Production Chromium main run: **163/163 checks passed**, 39 research query requests (including controlled faults), 38 recorded search/transport outcomes, all eleven primary destinations at 1440 x 1000 and 390 x 1000, plus the preserved evaluation route. Initial saved-session bootstrap took 1.586 seconds. There were zero document-overflow findings, page errors, unexpected console errors or external browser requests. Expected HTTP console entries came from deliberate stale-session, invalid-date, missing-column and expired-upload checks (401/400/422/401/409), plus the deliberately failed network request. No legacy duplicate semantic endpoint was called by Discovery.

Supplemental production run: **11/11 checks passed**, covering keyboard dataset selection, real drag/drop CSV preparation (one accepted synthetic record), one-action keyboard execution of an original question, live execution and snapshot safeguards. Per-request HTTP status/time-to-response observations are in `supplement-results.json`; these are local QA measurements, not performance guarantees. The existing local Python adapter/model paths have no external AI integration; browser requests remained local. No Groq/external LLM calls were introduced or used.

Post-restoration review: **7/7 checks passed**. A fresh browser confirmed the original saved snapshot was restored; calendar controls changed actual inspection choices from 176 all-time months to 12; the Retry button performed real successful retrieval after a controlled network failure; source/theme/sentiment controls filtered actual records; Clear filters restored 5,757 eligible records. Computed typography was 15px body, 42px H1, 26px H2 and 21px H3 with the existing system font stack. Evidence: `review-results.json`.

Actual live Discovery returned HTTP 200 in **58.704 seconds**, accepted **5,757 records**, received actual progress responses and committed snapshot `6a6fcde0deb0e32b4c7516ea2b16d07efb65d251e50dde0164dfd7e50b776c1d`. Previous successful snapshot/report content remained available while processing and duplicate execution was disabled. Prepared analytics were correctly withheld after the new snapshot. Live processing wrote only `.cache/private-demo`; its result is retained privately as `artifacts/research/task16h/live-analysis.bin`. The trusted launcher was then stopped, the copied store restored from the unchanged original, and the launcher restarted for review at `http://127.0.0.1:3000/demo`.

### Workflow results

| Workflow | Actual observed result |
|---|---|
| A - Preloaded | Fresh-session custom questions, repeated retrieval and original stored review comparisons passed. Seven non-recipe subject searches showed five results each; unrelated question showed zero. |
| B - Uploaded | Desired scope opens preparation before upload. Actual synthetic CSV accepted two distinct rows and excluded one duplicate. Uploaded retrieval showed two originals; a rating filter reduced it to one. Refresh retained the session upload. |
| C - Combined | Missing prerequisite explained before retrieval. Combined eligibility was 5,759. A 20-result cancellation search contained both preloaded and uploaded memberships; normalized displayed text was unique. |
| D - Original questions | All eight exact questions executed on click with no second Search action. Seven displayed five selected originals each; the unsupported segment question displayed zero with insufficient evidence. Saved full-cohort counts/denominators and original text were compared with the private archive. |
| E - Sessions | Repeats, navigation away/return, refresh, scope/filter changes, same-tick duplicate submission and expired-session restoration passed. Expired upload returned 409 and required re-upload; original research remained searchable. |
| F - Investigations | All six selections updated one detail panel. Scheduling source breakdown used 319 matching affected records, including 300 Google Play memberships, not the global 5,072. Evidence opened/closed, saved URL attributes existed, and unsupported causal conclusions remained unavailable. |
| G - Opportunities | All seven selections updated the corresponding panel. Original evidence opened/closed. Counts/denominators, journey context, proposals, suggested metrics and validation qualifications remained visible. |
| H - Golden Datasets | Inventory, 50-record/24-question/five-group scope, authorized examples/expected labels, original unattainable 80% target/66.67% ceiling and preserved evaluation navigation passed. |
| I - Failures | Invalid file type and missing required column were rejected. Invalid date produced actual 400; expired upload produced 409. Controlled cancellation, stalled transport timeout and network failure ended loading, preserved prior results and allowed subsequent real retrieval. Empty input is guarded by native required/disabled submission. Missing URLs remain explicitly absent. |
| J - Design | Desktop/mobile navigation and searches, no horizontal overflow, visible keyboard focus, native keyboard dataset/question actions, readable hierarchy and implementing-agent screenshot review passed. This is representative Chromium checking, not a full assistive-technology certification. |

Dataset replacement was tested with two successive single-row synthetic CSVs. The new slot contained only the replacement row; removal restored the missing-upload prerequisite, and subsequent preloaded retrieval still had 5,757 eligible originals. Files were authorized test examples created for QA, separate from both genuine research and the Golden Set.

### Actual search outcomes and timings

Times include session verification and result rendering. Controlled faults are explicitly identified; their missing HTTP status is not a successful API response. Retrieved matching counts are not research prevalence.

| Query / interaction | HTTP | Shown | Matched / eligible | Seconds |
|---|---:|---:|---|---:|
| Appointment cancellations | 200 | 5 | 2274 / 5757 | 2.393 |
| Professionals not arriving | 200 | 5 | 743 / 5757 | 2.175 |
| Professional behaviour | 200 | 5 | 44 / 5757 | 2.228 |
| Poor service quality | 200 | 5 | 1621 / 5757 | 2.221 |
| Hidden charges | 200 | 5 | 18 / 5757 | 2.097 |
| Refund delays | 200 | 5 | 96 / 5757 | 2.183 |
| Customer expectations | 200 | 5 | 6 / 5757 | 1.026 |
| Unmet customer needs | 200 | 5 | 6 / 5757 | 1.080 |
| Positive customer experiences | 200 | 5 | 18 / 5757 | 2.072 |
| intergalactic quantum rocket launch | 200 | 0 | 0 / 5757 | 2.076 |
| What do customers expect once a booking is complete? | 200 | 5 | 6 / 5757 | 1.073 |
| How do customers decide that a home service is needed, and when? | 200 | 5 | 6 / 5757 | 1.068 |
| Who or what do customers turn to when they need the same kind of service again, or a different one? | 200 | 5 | 8 / 5757 | 1.087 |
| How do customers describe why they did or did not book again, in their own words? | 200 | 5 | 8 / 5757 | 1.266 |
| What do customers do outside the app, including local providers, neighbours, family and WhatsApp groups? | 200 | 5 | 6 / 5757 | 1.147 |
| What separates customers who explicitly report returning from those who explicitly report not returning? | 200 | 5 | 6 / 5757 | 1.053 |
| How do these patterns differ by service category, city, household type and acquisition channel? | 200 | 0 | 0 / 5757 | 1.116 |
| What unmet needs emerge consistently across conversations? | 200 | 5 | 6 / 5757 | 1.217 |
| same-tick duplicate submission | 200 | 5 | 96 / 5757 | 2.376 |
| hidden charges | 200 | 5 | 18 / 5757 | 2.353 |
| refund | 400 | - | - / - | 0.061 |
| refund delay | 200 | 5 | 96 / 5757 | 2.198 |
| controlled cancel | controlled fault | - | - / - | 0.125 |
| controlled timeout | controlled fault | - | - / - | 30.051 |
| controlled network failure | controlled fault | - | - / - | 0.075 |
| refund delay | 200 | 5 | 96 / 5757 | 2.688 |
| Discovery supporting-review search | 200 | 5 | 199 / 1342 | 1.437 |
| Task16g synthetic marker | 200 | 2 | 2 / 2 | 0.265 |
| Task16g synthetic marker | 200 | 1 | 1 / 1 | 0.270 |
| Task16g synthetic marker | 200 | 2 | 2 / 5759 | 2.251 |
| My cleaning appointment was cancelled | 200 | 20 | 2275 / 5759 | 2.401 |
| Task16g synthetic marker | 200 | 2 | 2 / 2 | 0.274 |
| Task16g synthetic marker | 409 | - | - / - | 0.128 |
| Appointment cancellations | 200 | 5 | 2274 / 5757 | 2.163 |
| Replacement isolated sample | 200 | 1 | 1 / 1 | 0.271 |
| refund delays | 200 | 5 | 96 / 5757 | 2.315 |
| professionals not arriving | 200 | 5 | 743 / 5757 | 2.593 |
| professionals not arriving | 200 | 5 | 743 / 5757 | 2.299 |

The controlled stalled-request path terminated in 30.051 seconds. Explicit cancellation terminated in 0.125 seconds; simulated network failure in 0.075 seconds. Actual post-fault retrieval returned HTTP 200 with five reviews in 2.688 seconds. The timeout response is actionable and does not automatically repeat the operation. Cancelled/stalled transports supplement, rather than replace, the actual endpoint workflows.

### Automated verification and EPERM investigation

- Broad frontend suite: **120 passed, zero failed, one existing opt-in capacity test skipped; 121 total**, 113.532 seconds. All executed tests passed; the suite is not reported as having zero skips.
- New meaningful request-lifecycle tests prove deadline termination and explicit cancellation without replay. Existing recipe tests compare all eight saved calculations and original reviews through the real guarded API/Python adapter.
- Python research regression discovery: **9/9 passed** (`.venv/Scripts/python.exe -m unittest discover -s tests -p 'test*research*.py'`).
- TypeScript and production build passed. Final full ESLint passed; build retains the existing dynamic filesystem-tracing warning at `frontend/src/app/api/demo/preloaded/route.ts:41`.
- The previous broad-suite Golden Set manifest `EPERM` did **not recur**: the same unchanged integrity test passed in this broad run, and both the final browser and independent post-live SHA-256 audit read all 52 protected files successfully. This distinguishes the historical intermittent filesystem-read failure from an artifact/hash regression. Its exact Windows handle/permission trigger remains unconfirmed. No permissions, protected artifacts or original evaluation tests were changed to force a pass.
- Final independent protection audit: **52 files, zero changed, zero read errors**, including original research, default saved analysis, Golden Set and frozen evaluation outputs. SHA-256 references remain in `protected-before.json`; final result is `final-protection.json`.
- Existing unrelated worktree changes include a `git diff --check` warning for a trailing blank line in `docs/ARCHITECTURE.md`; no claim of a repository-wide clean diff is made.

Two earlier harness attempts stopped on selector problems (Next.js's hidden route-announcer sharing the alert role, then a too-specific result-limit label). These were corrected in the harness. Neither was an application loading loop. The complete final run above passed. The partial transport/upload attempt is retained as `partial-transport-and-upload.json` rather than represented as a full acceptance run.

### Before/after screenshots and visual acceptance

Before captures are actual Task 16H baseline screenshots, not reused prior-task screenshots. After captures show the verified production build. Private local pairs:

| Surface | Before | After |
|---|---|---|
| Assistant | `before/assistant.png` | `after/research-assistant-1440.png` |
| Investigations | `before/Root-Cause-Investigation.png` | `after/root-cause-investigation-1440.png` |
| Opportunities | `before/Product-Opportunities.png` | `after/product-opportunities-1440.png` |
| Research quality | `before/Research-Quality---Limitations.png` | `after/research-quality-limitations-1440.png` |

All paths above are under `artifacts/research/task16h/`. Mobile companions use `-390.png`. Supplemental captures show `question-findings-1440.png`, `investigation-map-1440.png`, `opportunity-proposal-1440.png`, `golden-datasets-1440.png` and `live-processing-1440.png`. Implementing-agent visual inspection covered desktop Assistant, ranked investigation/opportunity selection and detail hierarchy, the five-step investigation structure, original-question statistics/service chart, Golden Dataset examples, visible reliability weaknesses and representative mobile stacking/navigation. No user acceptance is implied.

### Manual acceptance checklist

- [x] Three responsive dataset cards; missing prerequisites provide upload recovery.
- [x] Real CSV file selection, drag/drop, validation, accepted counts, replacement, removal and refresh restoration.
- [x] Actual combined retrieval with both memberships and deduplicated displayed text.
- [x] All eight original calculations execute immediately and preserve exact wording/denominators.
- [x] Repeated, fresh and expired-session searches reach valid terminal states.
- [x] Controlled timeout/cancellation/failure preserve previous successful findings.
- [x] Investigation/opportunity selections and evidence disclosures perform their advertised actions.
- [x] Source-specific investigation contributions and original source URL attributes remain traceable.
- [x] Golden Dataset inventory/examples/results and protected hashes verified.
- [x] All primary destinations checked at desktop/mobile; representative keyboard and visual inspection completed.
- [x] Guarded original-byte report downloads, current JSON and issue CSV exports verified.
- [x] Optional actual live Discovery completed against the copied store; original study restored for review.
- [ ] User-specific original permanent-loading failure reproduced and its exact cause established.
- [ ] User visual acceptance, full accessibility certification and independent source-link availability verification.

### Remaining limitations and disposition

No loading loop or unusable dataset/upload/question workflow remains reproducible in the tested environment. The original user's exact permanent-loop cause remains unconfirmed; this report does not claim it was proven or that every browser/environment is covered. Client cancellation stops waiting and publication, while existing server capacity/timeout guards own processing cleanup. Temporary uploads expire and must be re-uploaded; external source-link availability and rights/identity remain independently unverified.

Existing retrieval can return tangential evidence; no relevance algorithm, thresholds or filtering rules were tuned. Genuine research remains self-selected/source-biased, phrase coding can miss context, and the small synthetic single-reviewer benchmark has material measured weaknesses. Prepared offline research/analytics still require a matching snapshot after live execution; current report exports remain available. No fabricated causal conclusions, retention, impact, effort or priority scores were added. Detailed proposed journey sequences were not invented where the artifacts only establish a journey stage and a proposed intervention; the observed-evidence/proposed-experience panels retain that boundary.

Task 16H implementation and the recorded checks stop here. Development has **not** been frozen again, and user acceptance is not asserted. No consumer MVP or PPT work was started.
