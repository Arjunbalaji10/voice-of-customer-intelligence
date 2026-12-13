# Phase 5 evaluation protocol

Evaluate a 50-record synthetic English corpus independently of training and development. Results describe this designed sample, with small class supports and no estimate of real-customer accuracy. Provisional targets are sentiment accuracy 80%, complaint macro F1 75%, precision at five 80%, factor precision 85%, and correct abstention 90%. Evidence integrity must be 100% when references are emitted, with zero unsupported hypotheses. Always publish sample sizes and failures.

## Review and freeze

### Pathway A: Independent human review

Use `review_method: independent_human_review`. Legacy manifests with no method and no single-human attestations still select this pathway. Two independent human reviewers annotate separately using the blind packet, then reconcile disagreements and document their provenance. Validate references, adjudicate leakage flags, obtain explicit freeze approval, record the actual freeze time and verify all scored-input hashes. Existing independent-review manifest requirements are unchanged.

### Pathway B: Single-human, AI-assisted synthetic review

Use `review_method: single_human_ai_assisted` explicitly. One documented human reviewer approves the reference annotations with AI assistance. Document provenance, explicit protocol approval, completed reference validation and leakage adjudication. This pathway applies to synthetic evaluation only and requires separate explicit freeze approval. It does not establish independent double-human review.

Both pathways require a synthetic dataset, a nonblank `review_reference`, manifest and scored annotation statuses of `human_reviewed`, `freeze_status: frozen`, a UTC `frozen_at` ending in `Z`, and valid SHA-256 hashes for all four scored files. The single-human pathway also requires a dataset version, the expected 50-record count, and a `review_attestations` object with the following fields.

| Field | Required declaration |
| --- | --- |
| `human_reviewer_count` | Integer `1` |
| `ai_assisted` | Boolean `true` |
| `independent_double_review` | Boolean `false` |
| `reviewed_at` | Valid UTC reference-review timestamp ending in `Z`, at or before `frozen_at` |
| `protocol_approval_reference` | Nonblank reference to explicit protocol approval |
| `annotation_approval_reference` | Nonblank reference to human approval of the annotations |
| `reference_validation_reference` | Nonblank reference to completed validation |
| `leakage_adjudication_reference` | Nonblank reference to documented adjudication |
| `freeze_approval_reference` | Nonblank, separate approval reference distinct from the review, protocol and annotation references |

The gate checks declared metadata, provenance requirements and file integrity. It cannot independently prove human review occurred, attestations are accurate, or declared synthetic data is genuinely synthetic. Missing or unsupported methods cannot select the single-human pathway.

### Shared annotation rules

Label sentiment, all seven complaint categories (empty for no complaint), minimal evidence, and explicit contributing factors with attribution and assertion. Distinguish neutral factual statements from mixed sentiment and unknown. Use exact Unicode code-point offsets into engine-normalized and redacted text. Mark speculative, negated, attributed and unclear links separately. Only affirmative direct statements qualify for hypothesis support, subject to distinct instances. Review relevance against the entire corpus and record complaint eligibility. Check support, template repeats, conflict, abstention and permissible actions per group. Keep predictions out of annotation and adjudication. Never tune the engine or change labels to accommodate predictions. Archive a separate version for corrections and publish separate reruns.

## Scoring

Compute sentiment accuracy over all records and class precision TP/(TP+FP), recall TP/(TP+FN), F1 2TP/(2TP+FP+FN). Macro averages defined class scores. Unknown and failed predictions remain distinct confusion columns. Complaint scoring uses seven binary labels per record, with micro pooled counts, macro class means, exact per-record set matches and separate unmapped diagnostics. Missing predictions fail exact-match scoring.

Evidence matching uses maximum one-to-one matches of same-record same-label spans. Exact matches require equal offsets. Overlap uses intersection divided by union at least 0.5. Mechanical integrity verifies the exact normalized redacted substring for every emitted span. Factor metrics score matching category and overlapping evidence, with attribution/assertion correctness over matched factors and affirmative-support decisions separately. Repeated cluster citations are deduplicated for factor extraction metrics.

Retrieval uses strict P@K with missing slots counted as misses, recall divided by all relevant IDs, and reciprocal rank up to the engine result limit. Expected-empty queries are scored separately. Report the attainable ceiling min(K,relevant count)/K and method coverage for semantic and exact-word hits by complaint mode. No model confidence or cosine score is an accuracy measure.

Hypothesis scoring verifies human-annotated eligible support, distinct records and normalized templates, cohort and evidence links, conflicts and action traceability. Controlled runs now use the predicted-evidence method described below. End-to-end scoring instead compares actual discovered cohorts and reports split or unmatched cohorts; it includes upstream mistakes. Groups specify expected hypothesis categories, conflict and duplicate safeguards. Priority independently checks frequency, eligible growth, missing severity, populated weekly buckets, weighted score and ordering (score descending, count descending, ID ascending).

Each ratio includes numerator, denominator and support. A zero denominator yields null and a reason. No emitted hypotheses means a zero unsupported count and an unavailable supported-hypothesis rate. A failed search is not a correct empty response.

## Phase 5C controlled prediction amendment

The project owner approved Option A in the Phase 5C correction attachment (62deb3ec-fce9-4299-ac62-8c386c9de64c) before the first actual golden-set evaluation. The former controlled diagnostic supplied gold complaint spans. It was replaced because supplying annotated evidence during prediction bypasses the engine's evidence selection. That assisted diagnostic does not execute in the primary evaluation.

The unchanged pipeline processes the feedback CSV once and emits redacted model text and validated complaint aspects. The evaluator maps pipeline IDs to stable external record IDs. Controlled prediction receives only the predefined member IDs, an identifier for result association, and the engine predictions. The adapter revalidates the predicted spans, then maps the aspect topic selector to a fixed cohort label so the production discovery logic can examine every predicted aspect in that cohort. It preserves the source text, quote, sentiment and Unicode offsets. Gold complaint labels, spans, factors, attribution, assertion and support annotations, abstention values, and all expected group outcomes remain scoring inputs only. Controlled predictions are finalized before they are joined to those answers.

A valid prediction with no complaint aspects contributes no evidence. A missing or failed record prediction, or invalid predicted evidence, makes the controlled group unavailable. The result retains the group and lists the affected record IDs in `prediction_failures`. The existing unavailable-group scoring applies, with no credit for a successful abstention. No gold fallback or partial-cohort substitution is used.

Reports identify the controlled method with `controlled.methodology: controlled_predicted_evidence`. Its outcomes measure discovery with supplied membership. End-to-end discovery still predicts membership independently. Existing denominators, scoring formulas, thresholds, targets, retrieval ceiling and frozen references are unchanged. Regression tests mutate valid synthetic gold answers independently while preserving predictions, inspect arguments to production discovery, and test missing and invalid evidence. These checks do not establish real-world performance.

> This evaluation uses a 50-record synthetic golden set reviewed by one human reviewer with AI-assisted annotation and adjudication. A second independent human review was not conducted.
>
> The results measure performance against this curated synthetic reference dataset and do not establish real-world customer feedback accuracy, independent annotation agreement or production readiness.
>
> Known similarity flags and intentional challenge cases are documented. Dataset independence cannot be fully guaranteed.

## Reproduction and report

Run from the repository root with the existing Python environment after review and freeze. The CLI records dataset hashes, model and root cause revision, evaluation date cutoff, Python version, configuration, metrics, predicted and expected cases, failures and limitations. It writes a new JSON report under ignored artifacts/evaluation/. Reports include `review.method`, `review.reduced_independence` and the single-human disclosure in `review.disclosure` and `limitations`. Independent reports do not carry that disclosure. Carry the complete disclosure and validated record count into any future evaluation dashboard and evidence log. Unit tests use independent known-answer inputs. Keep benchmark outputs and evaluation reports outside fixtures. Phase 5A supplies no measured golden-set scores or dashboard.


## Phase 5A review packet

Use blind_review.csv first, then draft_review.csv to reconcile differences. Review queries.json and groups.json separately against the entire corpus. In each case status field, human_reviewed means adjudication is complete. Record actual review evidence outside the public fixture. The JSON manifest must include review_reference, frozen_at (UTC ending in Z), review_status human_reviewed, freeze_status frozen, and SHA-256 hashes of feedback.csv, labels.json, queries.json and groups.json. This local gate checks the attestation and file bytes. It cannot authenticate who reviewed them.

Run scripts/screen_golden_draft.py before review and after edits. It screens normalized text against CSV fixtures, source-preparation examples, model and extraction strings, generator strings and test utterances. The initial result had 435 references, zero normalized exact matches and one candidate above four-gram Jaccard 0.55 (gold-35 against root_cause/development.csv record 21, 0.6064). The Phase 5B reviewer approved retaining this record with a documented similarity limitation. The template challenge gold-19 through gold-21 deliberately differs only by the request number. Within the draft, the screen flagged all three pairs in the deliberate template challenge and gold-22/gold-23 (0.5733), the affirmative/negated conflict pair. Confirm independence of the underlying examples during review. Similarity screening cannot rule out paraphrase leakage.

Phase 5B applied human-approved, AI-assisted reference updates. The packet declares the single-human AI-assisted method, remains machine_draft for gate purposes, and is unfrozen pending documented attestations and explicit freeze approval. Independent review remains required for Pathway A. See the [local review record](../fixtures/evaluation/golden_set/REVIEW_RECORD.md). Direct invocation must reject the current packet. After a valid freeze and explicit evaluation approval, run from the repository root:

    .venv/Scripts/python.exe scripts/evaluate_golden_set.py --as-of 2026-12-08T00:00:00+00:00

Test-only simulated manifest statuses are confined to temporary known-answer datasets. They are never human approval.
