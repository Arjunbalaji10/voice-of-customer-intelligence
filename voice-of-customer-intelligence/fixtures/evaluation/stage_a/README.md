# Stage A independent evaluation foundation

Codex drafted these original English synthetic examples on 9 December 2026 for this task. Both input sets share an author. The development answer key is AI-authored and has no human review. The holdout input packet awaits a separately authored answer key from a custodian who will review it without access to predictions or the development answer key. Independently authored synthetic examples do not establish real-world production accuracy, annotation agreement, or release readiness.

| Split | Records | Queries | Reference coverage |
|---|---:|---:|---|
| Development | 16 | 14, ten complaints-only and four all-feedback | 3 positive, 7 negative, 3 neutral, 3 mixed. 11 complaint assignments and 11 spans across all seven categories. One multi-category record. Ten nonempty and four expected-empty queries, with two empties per mode. |
| Holdout inputs | 16 | 14, ten complaints-only and four all-feedback | Prompts designed to exercise both modes, including expected-empty cases. Adjudicated distributions are pending. |

Development complaint counts are quality 3, pricing 2, booking 2, scheduling 1, refund 1, support 1, and conduct 1. Examples cover paraphrases, complaint-free controls, mixed feedback, multiple categories in one record and complaint spans. The [manifest](manifest.json) pins exact input bytes. Treat changes to packets or reference decisions as a new dataset version.

## Run the unchanged baseline

From the repository root, use the existing Python environment. Choose a fresh output filename for each run.

```powershell
.venv/Scripts/python.exe -B scripts/evaluate_stage_a.py screen
.venv/Scripts/python.exe -B scripts/evaluate_stage_a.py development --output artifacts/stage_a/development-reproduction.json
```

The screen compares feedback and queries within and across splits and against frozen feedback, frozen queries and the existing seed/development reference inventory. It uses NFKC, casefolding, synthetic marker and known demo suffix removal, punctuation normalization, digit-template equivalence, and character 4-gram Jaccard ≥ 0.55. Any flag blocks scoring. The initial screen found zero flags across 60 proposed entries and 510 reference entries. This lexical screen can miss semantic duplication and has limited coverage of informal development sources.

The evaluator calls the existing pipeline and snapshot search and uses the original metric primitives. It passes feedback and query text with mode to inference. Relevance IDs, labels and offsets enter validation and scoring. The run uses fixed synthetic timestamps, a split-specific source ID, as-of UTC midnight on 8 December 2026, strict k=5, the existing up-to-eight-hit MRR behavior and span IoU 0.5. It reports case metrics on development plus aggregate metrics by retrieval mode, classification, spans, errors and evidence integrity. Stage A does not score factor or discovery groups. Those measures remain in the original frozen evaluator. The new CLI always screens before evaluating and writes exclusively to new paths under the ignored Stage A artifacts directory.

Two final development runs on Python 3.14.7 produced byte-identical JSON with SHA-256 `5503ef3ad884f941ffb7dd3cfd2ae1dac2e6ad17e8e4d4e8c03a64f8cc187563`. This run scored 0/50 relevant retrieval slots, 0% macro Recall@5, MRR 0, ceiling 24% (12/50), and 4/4 expected empties with zero search or record failures. Sentiment accuracy was 1/16 and complaint macro F1 was 0%. The model emitted no evidence eligible for mechanical integrity checking. These results describe this small, deliberately paraphrase-heavy development packet.

## Holdout custody and candidate comparison

1. Assign a custodian outside model and rule development. The custodian reviews the 16 feedback texts and all 14 queries, independently assigns every sentiment, complaint category and reference span, and judges relevant IDs exhaustively. The labels must cover all four sentiment classes and all seven complaint categories, include at least one multi-category record, and include both nonempty and expected-empty queries in both modes. If this packet cannot support those criteria, version the input with the custodian before candidate scoring.
2. Save the private answer key under `artifacts/stage_a/private/` in the custodian's isolated workspace. The key is the object structure shown by [development references](development-references.json), with holdout IDs and a top-level `input_sha256` equal to the pinned holdout input SHA-256. Each pain point must have a category label, exact quote and zero-based half-open Unicode offsets into normalized, redacted text, including the synthetic prefix. The custodian records the review reference and answer-key SHA-256. Git ignore prevents routine source-control inclusion. Workspace access controls and custodian process provide blinding because a shared workspace user can read ignored files and public prompts.
3. Keep holdout feedback, query prompts, labels and results out of vocabulary expansion, training, rule development and threshold selection. Developers work with development data. Before holdout scoring, pre-register the exact candidate sources, configuration, scope and acceptance criteria. Generate a development report for the unchanged baseline and the locked candidate in their own code snapshots, and retain each reported `source_lock` and source hash inventory. The lock covers the listed sources. Separately record any additional candidate files and runtime configuration. The custodian runs the baseline and locked candidate with the same private references and environment, and releases aggregate results only after the lock. Treat subsequent changes informed by results as requiring a fresh blind acceptance set.

```powershell
# Custodian only. Substitute the independently recorded hashes and review reference.
.venv/Scripts/python.exe -B scripts/evaluate_stage_a.py holdout --references artifacts/stage_a/private/holdout-references.json --reference-hash COPY_REFERENCE_SHA256 --review-reference REVIEW_ID --candidate-lock COPY_SOURCE_LOCK --output artifacts/stage_a/private/holdout-baseline.json
.venv/Scripts/python.exe -B scripts/evaluate_stage_a.py compare artifacts/stage_a/private/holdout-baseline.json artifacts/stage_a/private/holdout-candidate.json --scope retrieval-only
```

The comparator requires the same split, input and reference hashes, scoring code, Python version, source ID, date and scoring settings. It reports paired-run aggregate deltas and gate results. Review source diffs separately to verify the declared candidate scope. Development comparisons use the same command with development reports and are diagnostic.

## Acceptance and frozen comparison

| Candidate | Independent holdout acceptance against the unchanged baseline | Frozen comparison milestones after separate approval |
|---|---|---|
| Retrieval only | Strict P@5 and macro R@5 increase, MRR is at least baseline, classification and span metrics match exactly. | ≥30/90 strict slots, ≥40% macro R@5, MRR ≥0.50. |
| Classification only | Sentiment accuracy, mixed recall, complaint macro F1 and micro recall increase. Complaint micro precision, IoU span recall, P@5, macro R@5 and MRR are at least baseline. | ≥50% sentiment accuracy, ≥2/5 mixed recall, ≥60% complaint macro F1 and micro recall. |
| Combined | Meet both improvement sets, including the complaint precision and span recall protections. | Meet both milestone sets. |

All holdout scopes require 100% correct expected empties, zero query or record execution failures, 100% integrity over emitted evidence with measurable support, and zero false-positive complaint controls. Report support and denominators, per-mode metrics, and the size of each change. Small absolute gains remain descriptive on this sample. Check the frozen protections separately, including 6/6 correct empties, zero execution failures, 100% measured mechanical evidence integrity and no unsupported hypotheses. Keep original scorer, approved targets, frozen references and baseline artifacts intact. The original P@5 target remains 80% on the dashboard alongside the frozen 66.67% attainable ceiling. Frozen deltas are comparison evidence on an already inspected corpus. The holdout is the primary acceptance set.
