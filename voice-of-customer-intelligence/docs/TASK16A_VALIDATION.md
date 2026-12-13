# Task 16A — analytical validation and UI refinement

## Inspection findings

| Severity | Exact path and evidence | Resolution |
| --- | --- | --- |
| High | `frontend/src/app/demo/executive.tsx` showed sentiment without a measured-performance qualification and ranked individual cluster counts. | Added frozen-report qualification and seven consolidated topic counts; cluster counts remain explicitly separate. |
| High | `frontend/src/app/demo/page.tsx` did not load Task 14C research. The current saved snapshot is `6c2aa53ea9d3c79e1093b677211989890ca670a37e6592a25e50f3affd4aaac0`, whereas original Task 14C belongs to `5983009ed96fab24271f844b3100e9c40a233a305cf65454276d9c1bd87cd02f`. | Reused the unchanged extraction method on saved results into `artifacts/research/task16a-current/`. Original Task 14C files are preserved. `frontend/src/lib/demo/research-view.ts` requires matching snapshot, denominator and successful validation; mismatches abstain rather than show stale recommendations. |
| High | `engine/ingestion/local_discovery.py:164–180` excludes creator responses, unsupported languages, and all service-filter outcomes other than included. `../UrbanCompany-Feedback-Collector/scripts/service_normalization.py:23–46` uses narrow service/journey/experience vocabulary and exclusion keywords. | Filtering unchanged. Added transparent reason/percentage/condition/risk/mitigation panels and a private 27-row audit. |
| Medium | `frontend/src/app/demo/root-cause.tsx` used full keyword-derived labels and did not clearly explain unknown mechanisms. | Readable headings, original labels/IDs in disclosure, known/unknown context, missing-factor explanation, suggested teams and additional evidence requirements. |
| Medium | `frontend/src/app/demo/questions.tsx` exposed excerpt references but lacked original-review inspection. | Added session-owned, revision-bound evidence inspection using the existing guarded `/api/demo/data` endpoint. Platform, date, available URL and missing-rating status are shown without inventing metadata. |
| Medium | `frontend/src/app/demo/evaluation/viewer.tsx` had separate navigation and inconsistent styling. | Shared nine-destination sidebar, active states and design styling. |

## Analytical findings

The original frozen synthetic report `artifacts/evaluation/20261208T185836Z-bd0438959835.json` was read without rerunning or modifying evaluation. No independent holdout or custodian source was opened.

| Measure | Preserved result | Interpretation |
| --- | ---: | --- |
| Sentiment accuracy | 14/50 = 28% | Not reliable enough for unqualified decision-making; not measured real-corpus accuracy. |
| Complaint macro F1 | 50.8658% | Uneven category recall; pricing and conduct recall are zero on the benchmark. |
| Strict Precision@5 | 23.3333% | Many returned results miss frozen relevance judgments; empty slots are penalized. |
| Frozen retrieval ceiling | 66.6667% | A target-definition/relevant-set constraint, not achieved precision or a tuning target. |
| Factor precision / recall | 6/6 = 100%; 6/17 = 35.2941% | Small emitted set is precise under these labels, but 11 labelled factors were missed. |
| Mechanical integrity | 53/53 = 100% | Evidence-reference mechanics only; does not establish semantic validity, identity or causality. |
| Supported causal hypotheses | 0 in current snapshot | Investigation required; no causes manufactured. |

Observed benchmark patterns: 27/50 sentiment predictions are unknown. Five mixed examples become three positive, one neutral and one negative. Zero-recall factor categories are scheduling conflict, pricing discrepancy, service quality problem, booking app failure and support escalation failure. Frozen query `q-02` returns `gold-35` and `gold-25` outside its frozen relevant IDs; the report supplies these diagnostics, without opening or tuning on holdout labels.

Authorized current-corpus diagnosis uses nine saved development examples (some records appear in more than one stratum). One subscription-price-increase complaint is classified positive; a repeated no-show account is classified mixed; clear rescheduling/support complaints have no extracted complaint aspects. Negation and contrast are plausible failure mechanisms, not proven causal explanations of the model. Keyword presence alone is not a human sentiment label.

## Rejection audit

Private audit: `artifacts/research/task16a-validation/analytical_audit.json`. Read-only script: `scripts/audit_task16a.py`. Sampling: up to three records per reason, round-robin across source files, first available rows. Source file SHA-256 values were checked against validated snapshot provenance before inspection. This is a manageable purposive audit, not a random sample or a false-exclusion-rate estimate.

Twenty-seven rows across nine reasons were inspected. Eight are flagged as potential false exclusions, not adjudicated ground truth: salary mentioned incidentally in a customer-turnover complaint; a repair/warranty revisit under mixed scope; a coupon-related support failure marked promotional; two unclear-context service complaints; and three apparently relevant records marked unrelated. InstaHelp, product and creator-response exclusions also remove real adjacent discussions by design; those are scope restrictions rather than automatically incorrect exclusions. Unsupported-language rows require translation and cannot be treated as English ground truth. No eligibility or classification rule changed.

## Representative evidence and decision confidence

All stored representative original feedback references for the seven problem categories were checked against the saved full records. The first representative per category was read for semantic fit. Scheduling, damage/rework, pricing, missing booking, support and refund examples support investigation of their named problems. The conduct representative also describes scheduling failure and ends with an unprofessional judgment; it does not isolate a distinct misconduct mechanism. Product opportunities remain plausible analyst hypotheses, not proven solutions or expected financial returns.

- Reliable within scope: reconciled import totals, record references, exact saved originals and reported benchmark arithmetic.
- Exploratory: model-coded sentiment/problem counts, service mentions, journey-stage mappings and trend signals.
- Direct but limited: explicitly requested features in a non-exhaustive manually reviewed sample.
- Insufficient: causal mechanisms, actual churn/retention, customer identity, independent source authorization and financial impact.

## UI changes

Added 8-point spacing, restrained purple accents, consistent typography, readable data tables, responsive cards, explicit focus states and progressive disclosure. Seven problem rows, service cross-tabs and journey mappings use matching saved research. Recommendations show seven inferred opportunities, denominator, rationale, unvalidated benefit, suggested team, proposed KPI and expandable originals. Technical references remain available for audit. Research separates phrase-coded signals from reviewed feature requests and explicitly disclaims retention/churn measurement. Limitations now explain evidence, module, business risk, mitigation and status. Rejection percentages use rejected records as denominator. Unknown metadata remains unknown. No automatic external AI call was added.

## Verification

TypeScript, ESLint and production build passed. The pre-existing broad filesystem-tracing warning in `frontend/src/app/api/demo/preloaded/route.ts:41` remains. An initial broad test run had 106 passes, one skipped opt-in capacity test and one TSX test-harness import failure; the harness was updated for the new evidence-reader child. Corrected targeted tests passed 23/23, covering the harness, snapshot isolation, evaluation and session/privacy guards. Original evaluation results and scoring were not changed.

Corrected expanded regression run: 26/26 passed, including local Discovery lifecycle, synthetic failure recovery, research snapshot guards, evaluation, Evidence Log and session isolation. TypeScript and lint passed; the final mobile-layout production build passed. The initial broad failure was the now-corrected harness import, not an application regression; the entire broad suite was not rerun after that correction.

Browser harness: `frontend/scripts/task16a-browser.mjs`. Full workflow results: `artifacts/research/task16a-validation/browser-results.json`; final CSS/navigation/privacy pass: `layout-results.json`, alongside desktop/mobile screenshots. Both fresh contexts (1440px and 390px) passed all nine destinations, active navigation, seven topic rows, seven consolidated recommendation cards, original evidence metadata/source expansion, root-cause explanations and limitation/rejection disclosures. No page or console errors, and no document horizontal overflow in any tested destination. The full pass also verified local Ask AI's exact negative count and its original-review expansion. The later mobile-only refinement keeps numeric table columns readable and moves the fourth journey column out of the narrow table; the same stages remain in the dedicated journey panel.

Privacy probes in each context: anonymous evidence request 401, cross-origin evidence request 403, private research static URL 404. Session-bound evidence showed saved platform/date/reference metadata; rating was explicitly not recorded. Browser checks sent no Groq request and did not run live reanalysis. Final SHA-256 checks confirm the saved analysis and frozen baseline were unchanged. Development of the browser harness encountered an old-server build-chunk mismatch and a null-element wait; these were corrected, and both final result files contain no failure.

## Modified files

Frontend components: `frontend/src/app/demo/{page.tsx,dashboard.tsx,executive.tsx,root-cause.tsx,customer-research.tsx,questions.tsx,evidence-reader.tsx,rejection-panel.tsx,research-panels.tsx,workspace-nav.tsx,limitations-panel.tsx,premium.css,evaluation/page.tsx,evaluation/viewer.tsx}`.

Contracts/helpers: `frontend/src/lib/demo/{research-view.ts,research-display.ts}`. Verification: `frontend/tests/{task16a.test.ts,automatic-upload.test.ts,evaluation.test.ts}` and `frontend/scripts/task16a-browser.mjs`. Research tooling: `scripts/{audit_task16a.py,extract_customer_intelligence.py}` (the latter adds an explicit private output-directory option; extraction logic is preserved). Documentation: this file and `PROJECT_STATUS.md`. Generated private research/audit/browser artifacts remain under ignored `artifacts/research/`.

## Recommended next steps, not implemented

Independently annotate authorized development examples for negation, mixed sentiment and missed complaint/factor categories; investigate retrieval relevance and abstention on development queries; adjudicate uncertain exclusions before changing scope rules; interview customers and test proposed workflows. Preserve frozen and holdout evaluations for their intended independent use. Do not infer improved metrics from this presentation work.
