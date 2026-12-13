// Independent, known-answer fixture. No data copied from the frozen baseline.
const hash = "a".repeat(64);
const zero = ratio(0, 1);
const none = ratio(0, 0);
const one = ratio(1, 1);
const prf = { precision: none, recall: zero, f1: zero };
const emptyPrf = { precision: none, recall: none, f1: none };
export const untrustedQuote = '<img src=x onerror="alert(1)"> – synthetic text';
export function ratio(numerator: number, denominator: number, support = denominator) {
  return { value: denominator ? numerator / denominator : null, numerator, denominator, support,
    reason: denominator ? null : "no_applicable_observations" };
}

export function evaluationFixture() {
  return structuredClone({
    schema_version: "evaluation-v1",
    dataset: {
      dataset_version: "independent-test", dataset_type: "synthetic", review_status: "human_reviewed",
      review_method: "single_human_ai_assisted", freeze_status: "frozen", record_count: 1,
      hashes: { "feedback.csv": hash, "labels.json": hash, "queries.json": hash, "groups.json": hash },
      frozen_at: "2026-01-02T00:00:00Z",
      review_attestations: { human_reviewer_count: 1, ai_assisted: true, independent_double_review: false, reviewed_at: "2026-01-01T00:00:00Z" },
    },
    review: { method: "single_human_ai_assisted", reduced_independence: true,
      disclosure: "This evaluation uses a 1-record synthetic golden set reviewed by one human reviewer. A second independent human review was not conducted." },
    configuration: { source: "synthetic-golden", as_of: "2026-01-02T00:00:00Z", k: 5, span_iou: .5 },
    evaluation_timestamp: "2026-01-03T00:00:00Z",
    reproducibility: { model: { model_id: "test-model", revision: hash, limitations: "Synthetic only" }, root_cause_version: "root-cause-v1", python: "3.14" },
    metric_definitions: { protocol: "evaluation protocol", precision_at_k: "relevant unique hits / k", exact_spans: "IoU 1", overlap_spans: "IoU .5", unknown_or_missing: "misses" },
    metrics: {
      sentiment: { accuracy: zero, macro_f1: zero, per_class: { positive: prf, negative: emptyPrf, neutral: emptyPrf, mixed: emptyPrf },
        confusion_matrix: { positive: { unknown: 1 }, negative: {}, neutral: {}, mixed: {} }, unknown: 1, missing: 0 },
      complaints: { micro: emptyPrf, macro: emptyPrf, exact_set_match: one, per_category: { scheduling: emptyPrf }, unmapped: [] },
      pain_points: { exact: emptyPrf, overlap: emptyPrf },
      retrieval: {
        all: { queries: 2, method_hit_counts: { exact_word: 1 }, method_coverage: { semantic: ratio(0, 2), exact_word: ratio(1, 2) },
          precision: ratio(.2, 1), recall: one, reciprocal_rank: one, correct_empty: one, attainable_ceiling: ratio(.2, 1) },
        complaints_only: { queries: 0, method_hit_counts: {}, method_coverage: { semantic: none, exact_word: none },
          precision: none, recall: none, reciprocal_rank: none, correct_empty: none, attainable_ceiling: none },
        all_feedback: { queries: 2, method_hit_counts: { exact_word: 1 }, method_coverage: { semantic: ratio(0, 2), exact_word: ratio(1, 2) },
          precision: ratio(.2, 1), recall: one, reciprocal_rank: one, correct_empty: one, attainable_ceiling: ratio(.2, 1) },
      },
      factors: { ...emptyPrf, per_category: {}, exact_span: emptyPrf, evidence_integrity: none, attribution_correctness: none,
        assertion_correctness: none, affirmative_support_correctness: none },
      evidence_integrity: one,
    },
    end_to_end: {
      groups: [], issues: [], decisions: { threshold_correct: none, abstention_correct: none, conflict_suppressed: none, duplicate_safeguard: none, linked_action_correct: none },
      unsupported_hypotheses: 0, supported_hypothesis_rate: none, recommendation_traceability: none, priority: { checks: {}, correct: none },
    },
    controlled: {
      methodology: "controlled_predicted_evidence", groups: [],
      decisions: { threshold_correct: none, abstention_correct: none, conflict_suppressed: none, duplicate_safeguard: none, linked_action_correct: none },
      unsupported_hypotheses: 0, supported_hypothesis_rate: none, recommendation_traceability: none,
    },
    cases: {
      records: { "test-01": { expected: { sentiment: "positive", complaints: [], pain_points: [], factors: [], abstain: true },
        predicted: { sentiment: "unknown", complaints: [], pain_points: [], factors: [] } } },
      queries: [
        { expected: { query_id: "test-q1", query: "sample", complaints_only: false, relevant_ids: ["test-01"] },
          predicted: [{ record_id: hash, external_id: "test-01", quote: untrustedQuote, method: "exact_word" }], error: null,
          metrics: { precision: ratio(1, 5), recall: one, reciprocal_rank: one, correct_empty: none, attainable_ceiling: ratio(1, 5), methods: { exact_word: 1 } } },
        { expected: { query_id: "test-q2", query: "something else", complaints_only: false, relevant_ids: [] },
          predicted: [], error: null, metrics: { precision: none, recall: none, reciprocal_rank: none, correct_empty: one, attainable_ceiling: none, methods: {} } },
      ],
    },
    failed_cases: { records: [{ external_id: "test-01", reasons: ["sentiment"] }], queries: [], groups: [] },
    limitations: ["Synthetic test fixture."],
  });
}
