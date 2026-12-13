# Task 16B — descriptive analytics and practical research quality

## Inspection findings

| Severity | Exact path | Evidence and resolution |
| --- | --- | --- |
| High | `engine/ingestion/local_discovery.py`, `frontend/src/app/demo/evidence-reader.tsx` | Saved report provenance does not contain rating fields; treating that as no available ratings would discard preserved metadata. The validated normalized snapshot retains rating values and scales. New aggregation joins normalized external identities to saved analyzed record IDs; every analyzed record matches. |
| Medium | `frontend/src/app/demo/executive.tsx`, `frontend/src/app/demo/customer-research.tsx`, `frontend/src/app/demo/research-panels.tsx` | Existing theme/service/journey/needs/feature components work. Monthly review/complaint/sentiment counts, rating statistics, sentiment-by-theme and source/rating-group comparisons were missing. These were added without replacing existing components. |
| High | `../UrbanCompany-Feedback-Collector/scripts/service_normalization.py:23–46`, `artifacts/research/task16a-validation/analytical_audit.json` | Eight flagged exclusions needed actual rule replay and adjudication. Original rules reproduce all eight outcomes. Seven texts describe apparent service experiences; one remains too general for a specific incident judgment. No general filter rule was changed. |
| Medium | `engine/classification/context.py`, `docs/TASK16A_VALIDATION.md` | Narrow adverse-event and clause cues miss real complaints; mixed/negation cases remain unreliable. Saved development examples were inspected; speculative generalized fixes were not promoted into production. A bounded reviewed supplement improves available research evidence without claiming better model accuracy. |

## Deterministic analytics

Input: the existing validated snapshot `6c2aa53ea9d3c79e1093b677211989890ca670a37e6592a25e50f3affd4aaac0`. No Discovery Engine rerun, numerical LLM call or model training occurred. `engine/discovery/descriptive.py` uses standard-library counters, integer arithmetic and scale validation. `scripts/build_task16b.py` builds private, snapshot-bound aggregate data from saved classifications, normalized metadata and provenance.

- Analyzed corpus: **5,757** records; **1,342** unique classified complaint records.
- Average recorded rating: **1.5434/5**, displayed **1.54/5**. Rating sum **8,052**, valid denominator **5,217**. Missing **540**, invalid **0**, incompatible scales **0**.
- Rating distribution: 1 star **4,143**; 2 stars **316**; 3 stars **173**; 4 stars **167**; 5 stars **418**. Valid recorded integer 1–5 ratings only; missing ratings never become zero. Other scales are not silently normalized.
- Rating groups: low 1–2 **4,459**; middle 3 **173**; high 4–5 **585**; missing/unusable **540**. These groups partition the analyzed corpus.
- Monthly coverage: **5,749** records across **109 observed months**, May 2012–December 2026; **8** lack a usable month. Month-level or date-only records can be used without pretending they have a known UTC instant. Year-only/missing dates are excluded. Of the classified complaints, **1,341** have a usable month and one does not.
- Source comparison: Google Play **5,072**, Kaggle **145**, Reddit **498**, YouTube **31**, Quora **11**. Only Google Play and Kaggle have valid ratings in this snapshot; other source averages are unavailable, not zero.
- Seven named complaint themes, eleven service groups including Unknown, five source groups and four rating groups include record counts, complaint counts/shares, all sentiment classes, average rating and that group's valid rating denominator.
- Themes are extracted complaint categories, not all topic mentions. Theme assignments overlap: seven themes cover **1,340** distinct complaint records; two complaints have no mapped named theme. Existing service mentions also overlap. No category sums are presented as unique customers.

The UI retains existing journey friction, expectations/unmet-need signals and reviewed feature requests. New metric disclosures explain measurement, calculation, inclusion, limitations and product-decision use. Monthly tables contain all observed months; recent-volume bars show the last twelve observed months. Missing months are not proof of zero business activity. Trends describe this feedback corpus, not actual changes in company performance.

## Eight reviewed exclusions

Private review result: `artifacts/research/task16b/reviewed_research_supplement.json`, version `task16b-human-review-v1`. It contains original reviewed evidence, exact replayed SERVICE/JOURNEY/EXPERIENCE flags, matched exclusion phrases and an explicit adjudication per record. Source identity and original snapshot are retained. This is a separate research supplement, not automatic import or a new classification snapshot.

| Saved row | Confirmed condition | Adjudication |
| --- | --- | --- |
| Google Play 157 | Incidental **salary** exclusion, no recognized service/journey phrase | Apparent customer account of professional turnover; eligible for reviewed supplement. Salary is not verified as an operational cause. |
| Kaggle 6 | Service/journey/experience match plus **DM me** causes mixed-scope status | Detailed repair/warranty revisit experience; the incidental invitation is not the subject of the complaint. Eligible for reviewed supplement. |
| Google Play 7756 | **coupon code** promotional match | Membership purchase and inaccessible support described as a customer problem; eligible for reviewed supplement. |
| Google Play 29 | Journey match but no narrow EXPERIENCE match | Reported slot-unavailability experience; eligible for reviewed supplement. |
| Kaggle 3 | Journey/experience match, but no SERVICE match or recognized platform context | Explicit repeated service experience; eligible for reviewed supplement. |
| Google Play 6 | No SERVICE/JOURNEY match despite experience cues | Service completion/contact/payment friction; eligible for reviewed supplement. |
| Kaggle 1 | No SERVICE/JOURNEY/EXPERIENCE match | General negative opinion about technicians. Remains uncertain; no supplement reinclusion. |
| Quora 3 | No SERVICE/JOURNEY match despite experience cues | First-person fridge damage and unresolved support experience; eligible for reviewed supplement. |

Differences: baseline remains **5,757** analyzed records; **7** additional reviewed service-experience texts are eligible for a qualitative supplement, and **1** remains uncertain. The supplement's record universe would be **5,764** when considered alongside the baseline, but those seven additional texts have not been assigned new sentiment/complaint labels and are **not** included in dashboard numerical metrics. This is not an estimated false-exclusion rate among all rejected records. Customer identity and factual allegations remain unverified.

## Simplest local improvement decision

The practical implemented improvement is deterministic analytics plus an explicit reviewed evidence supplement. It avoids automatically accepting all rejected feedback or broadening keywords from eight examples. The nine existing authorized development entries still show a subscription-price complaint labelled positive, a no-show account labelled mixed and clear rescheduling/support accounts without complaint aspects. These support human review and future carefully tested cue changes, not an accuracy-improvement claim.

The rating comparison also exposes **490** low-rated (1–2 star) records classified positive. This is a useful disagreement signal for review, not proof that every such prediction is wrong: ratings, mixed experiences and text sentiment measure different things. Existing source bias, unknown service categories and basic model weaknesses remain disclosed. No custom training, external LLM calls, new dependencies or advanced retrieval-metric project was introduced. Original evaluation artifacts and filtering/classification behavior remain unchanged.

## Verification

- **6 Python tests passed**: deterministic averaging, missing/null/invalid/nonfinite/out-of-range/incompatible ratings, partial/year/missing months, overlapping themes/services, source deduplication, empty data, duplicate-ID rejection and existing sentiment/complaint evidence contracts.
- **11 frontend tests passed**: snapshot-bound aggregates, stale rejection, rating/date reconciliation, aggregate privacy, existing research binding and session/security safeguards.
- **8 additional focused frontend tests passed**: existing report/KPI validation, missing/legacy handling, evidence bounds, normalized trend denominators, summary calculation, export integrity and basic search-response validation. No model training was required for these tests.
- TypeScript and lint passed. Final production build passed with the pre-existing broad filesystem-tracing warning at `frontend/src/app/api/demo/preloaded/route.ts:41`.
- Fresh production Chromium at **1440px and 390px**: ratings and denominator visible; 109-month disclosure visible; 7 theme, 11 service, 5 source and 4 rating-group rows verified; missing rating averages displayed unavailable; comparison regions keyboard-focusable; fourth complaint-share column retained on mobile; no document horizontal overflow; existing feature requests and expectations still visible; no page or console errors. Private supplement static URL returned **404**.
- Actual browser initialization: **5.58 seconds desktop**, **2.29 seconds mobile**. No reanalysis was run. Results: `artifacts/research/task16b/browser-results.json`; screenshots: `research-1440.png`, `research-390.png`.
- Final SHA-256 checks confirm the saved snapshot and original frozen evaluation are unchanged. Private supplement is covered by the existing `artifacts/` ignore rule. No holdout or custodian dataset was accessed.

## Files changed

New: `engine/discovery/descriptive.py`, `scripts/build_task16b.py`, `tests/test_descriptive_analytics.py`, `frontend/src/lib/demo/{descriptive.ts,descriptive-server.ts}`, `frontend/src/app/demo/descriptive-analytics.tsx`, `frontend/tests/task16b.test.ts`, `frontend/scripts/task16b-browser.mjs`, and this report.

Integrated into existing `frontend/src/app/demo/{page.tsx,dashboard.tsx,executive.tsx,customer-research.tsx,premium.css}`. Updated `PROJECT_STATUS.md`. Generated private artifacts are `artifacts/research/task16b/{descriptive_analytics.json,reviewed_research_supplement.json,browser-results.json,research-1440.png,research-390.png}`. No filtering, model, chatbot, database, Groq integration or evaluation-scoring file changed.

## Remaining limits

No independently verified sentiment correction or model accuracy improvement is claimed. Source mix is highly uneven, ratings are missing outside two platforms, service categories are phrase-coded, short and uncertain rejected texts remain underrepresented, and the review supplement is tiny and purposive. New snapshots require regenerating descriptive aggregates; stale data is withheld. Browser verification used Chromium only. Wide comparison tables scroll inside their own focusable regions on narrow screens. Rating and time comparisons cannot establish causation, churn, retention, business performance or expected financial impact.
