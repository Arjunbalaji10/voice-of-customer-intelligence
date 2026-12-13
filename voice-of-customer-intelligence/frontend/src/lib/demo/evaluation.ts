import { MAX_FILE_BYTES, validateFile } from "./upload.ts";

type Check<T> = (value: unknown) => value is T;
type Checked<C> = C extends Check<infer T> ? T : never;
type Fields = Record<string, Check<unknown>>;

function object(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function shape<F extends Fields>(fields: F): Check<{ [K in keyof F]: Checked<F[K]> }> {
  return (value): value is { [K in keyof F]: Checked<F[K]> } =>
    object(value) && Object.entries(fields).every(([key, check]) => check(Object.hasOwn(value, key) ? value[key] : undefined));
}
function map<T>(check: Check<T>): Check<Record<string, T>> {
  return (value): value is Record<string, T> => object(value) && Object.values(value).every(check);
}
function list<T>(check: Check<T>): Check<T[]> {
  return (value): value is T[] => Array.isArray(value) && value.every(check);
}
function optional<T>(check: Check<T>): Check<T | undefined> {
  return (value): value is T | undefined => value === undefined || check(value);
}
function nullable<T>(check: Check<T>): Check<T | null> {
  return (value): value is T | null => value === null || check(value);
}
function oneOf<const T extends readonly string[]>(...choices: T): Check<T[number]> {
  return (value): value is T[number] => typeof value === "string" && choices.includes(value);
}
const str = (value: unknown): value is string => typeof value === "string" && value.trim().length > 0;
const bool = (value: unknown): value is boolean => typeof value === "boolean";
const number = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
const count = (value: unknown): value is number => number(value) && Number.isSafeInteger(value) && value >= 0;
const unit = (value: unknown): value is number => number(value) && value >= 0 && value <= 1;
const sha = (value: unknown): value is string => str(value) && /^[a-f0-9]{64}$/i.test(value);
const date = (value: unknown): value is string => str(value) &&
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(value) &&
  Number.isFinite(Date.parse(value));
export const sentimentClasses = ["positive", "negative", "neutral", "mixed"] as const;
export const predictions = [...sentimentClasses, "unknown", "missing"] as const;
const textList = list(str);
const reviewMethod = oneOf("single_human_ai_assisted", "independent_human_review");
const ratioShape = shape({ value: nullable(unit), numerator: number, denominator: count, support: count, reason: nullable(str) });
export type Ratio = Checked<typeof ratioShape>;
function ratio(value: unknown): value is Ratio {
  if (!ratioShape(value) || value.numerator < 0 || value.numerator > value.denominator + 1e-10) return false;
  if (value.denominator === 0) return value.value === null && value.numerator === 0 && value.reason !== null;
  return value.value !== null && value.reason === null && Math.abs(value.value - value.numerator / value.denominator) < 1e-10;
}
const prfFields = { precision: ratio, recall: ratio, f1: ratio };
const prf = shape(prfFields);
export type PRF = Checked<typeof prf>;
const attribution = oneOf("customer", "another_party");
const assertion = oneOf("affirmed", "negated", "speculative");
const spanFields = { start: count, end: count, quote: str };
const span = shape({ ...spanFields, label: str });
const factorSpan = shape({ ...spanFields, label: str, attribution, assertion, affirmative_support: bool });
const citation = shape({ ...spanFields, record_id: str, attribution, assertion });
const record = shape({
  expected: shape({ sentiment: oneOf(...sentimentClasses), complaints: textList, pain_points: list(span), factors: list(factorSpan), abstain: bool }),
  predicted: shape({ sentiment: nullable(oneOf(...sentimentClasses, "unknown")), complaints: nullable(textList), pain_points: list(span), factors: list(factorSpan) }),
});
const hitFields = { record_id: str, quote: str, external_id: nullable(str) };
const semanticHit = shape({ ...hitFields, method: oneOf("semantic"), similarity: unit });
const lexicalHit = shape({ ...hitFields, method: oneOf("exact_word") });
type Hit = Checked<typeof semanticHit> | Checked<typeof lexicalHit>;
const query = shape({
  expected: shape({ query_id: str, query: str, complaints_only: bool, relevant_ids: textList }),
  predicted: list((value): value is Hit => semanticHit(value) || (lexicalHit(value) && !Object.hasOwn(value, "similarity"))),
  error: nullable(str),
  metrics: shape({ precision: ratio, recall: ratio, reciprocal_rank: ratio, correct_empty: ratio, attainable_ceiling: ratio, methods: map(count) }),
});
const querySummary = shape({
  queries: count, method_hit_counts: map(count), method_coverage: map(ratio),
  precision: ratio, recall: ratio, reciprocal_rank: ratio, correct_empty: ratio, attainable_ceiling: ratio,
});
const priority = shape({
  score: (value): value is number => number(value) && value >= 0 && value <= 100,
  components: map(nullable(unit)), available_weights: map(count), provisional: bool, missing_signals: textList,
});
const findingFields = {
  issue_id: str, affected_feedback_count: count, status: oneOf("findings_available", "contested", "insufficient_evidence"),
  factors: list(shape({ factor_id: str, category: str, evidence: list(citation), supporting_record_ids: textList, support_count: count, cited_count: count, evidence_capped: bool, evidence_strength: str })),
  hypotheses: list(shape({ hypothesis_id: str, factor_ids: textList, supporting_record_ids: textList, explanation: optional(str) })),
  verification_actions: list(shape({
    hypothesis_id: nullable(str), business_function: str, investigation_step: str, verification_indicator: str,
    conditional_corrective_action: nullable(str), requires_human_review: bool,
  })),
};
const finding = shape(findingFields);
const groupFields = {
  expected: shape({ group_id: str, members: textList, expected_factors: textList, contested: bool, duplicate_template: bool, expect_linked_action: bool }),
  predicted_factors: textList, matched_cohort: bool, threshold_correct: bool, abstention_correct: nullable(bool),
  conflict_suppressed: nullable(bool), duplicate_safeguard: nullable(bool), linked_action_correct: bool,
};
const decisions = shape({
  threshold_correct: ratio, abstention_correct: ratio, conflict_suppressed: ratio, duplicate_safeguard: ratio, linked_action_correct: ratio,
});
const discoveryFields = {
  decisions, unsupported_hypotheses: count, supported_hypothesis_rate: ratio, recommendation_traceability: ratio,
};
const reportShape = shape({
  schema_version: oneOf("evaluation-v1"),
  dataset: shape({
    dataset_version: str, dataset_type: oneOf("synthetic"), record_count: count, review_status: oneOf("human_reviewed"),
    review_method: optional(reviewMethod), freeze_status: oneOf("frozen"), frozen_at: date,
    hashes: shape({ "feedback.csv": sha, "labels.json": sha, "queries.json": sha, "groups.json": sha }),
    review_attestations: optional(shape({ reviewed_at: date, human_reviewer_count: count, ai_assisted: bool, independent_double_review: bool })),
  }),
  review: shape({ method: reviewMethod, reduced_independence: bool, disclosure: nullable(str) }),
  configuration: shape({ source: oneOf("synthetic-golden"), as_of: date, k: count, span_iou: unit }),
  evaluation_timestamp: date,
  reproducibility: shape({ model: shape({ model_id: str, revision: sha, limitations: str }), root_cause_version: str, python: str }),
  metric_definitions: shape({ protocol: str, precision_at_k: str, exact_spans: str, overlap_spans: str, unknown_or_missing: str }),
  metrics: shape({
    sentiment: shape({
      accuracy: ratio, macro_f1: ratio, per_class: shape({ positive: prf, negative: prf, neutral: prf, mixed: prf }),
      confusion_matrix: shape({ positive: map(count), negative: map(count), neutral: map(count), mixed: map(count) }),
      unknown: count, missing: count,
    }),
    complaints: shape({ micro: prf, macro: prf, exact_set_match: ratio, per_category: map(prf), unmapped: textList }),
    pain_points: shape({ exact: prf, overlap: prf }),
    retrieval: shape({ all: querySummary, complaints_only: querySummary, all_feedback: querySummary }),
    factors: shape({
      ...prfFields, per_category: map(prf), exact_span: prf, evidence_integrity: ratio,
      attribution_correctness: ratio, assertion_correctness: ratio, affirmative_support_correctness: ratio,
    }),
    evidence_integrity: ratio,
  }),
  end_to_end: shape({
    ...discoveryFields, groups: list(shape(groupFields)), issues: list(shape({ ...findingFields, priority })),
    priority: shape({ checks: map(bool), correct: ratio }),
  }),
  controlled: shape({
    ...discoveryFields, methodology: oneOf("controlled_predicted_evidence"),
    groups: list(shape({ ...groupFields, finding: nullable(finding), prediction_failures: map(str) })),
  }),
  cases: shape({ records: map(record), queries: list(query) }),
  failed_cases: shape({
    records: list(shape({ external_id: str, reasons: textList })), queries: textList, groups: textList,
  }),
  limitations: textList,
});
export type EvaluationReport = Checked<typeof reportShape>;
export type QueryResult = Checked<typeof query>;
export type Finding = Checked<typeof finding>;
export type RecordCase = Checked<typeof record>;

function consistent(report: EvaluationReport) {
  const { configuration, dataset, review, cases, metrics, controlled } = report;
  const single = review.method === "single_human_ai_assisted";
  const attestation = dataset.review_attestations;
  if (review.reduced_independence !== single || (dataset.review_method ?? "independent_human_review") !== review.method ||
      (single && (!review.disclosure || !dataset.frozen_at || !attestation || attestation.human_reviewer_count !== 1 ||
        !attestation.ai_assisted || attestation.independent_double_review ||
        Date.parse(attestation.reviewed_at) > Date.parse(dataset.frozen_at)))) return false;
  const validSpan = (value: { start: number; end: number }) => value.end > value.start;
  const sentiment = metrics.sentiment;
  if (dataset.record_count === 0 || dataset.record_count !== Object.keys(cases.records).length ||
      configuration.k < 1 || configuration.k > 8 || configuration.span_iou !== .5 ||
      sentiment.accuracy.denominator !== dataset.record_count || metrics.complaints.exact_set_match.denominator !== dataset.record_count ||
      !sentimentClasses.every(label => {
        const row = sentiment.confusion_matrix[label];
        return Object.keys(row).every(key => predictions.some(value => value === key)) &&
          Object.values(row).reduce((total, n) => total + n, 0) === sentiment.per_class[label].recall.support;
      }) ||
      !["unknown", "missing"].every(key => sentimentClasses.reduce((total, label) =>
        total + (sentiment.confusion_matrix[label][key] ?? 0), 0) === sentiment[key as "unknown" | "missing"]) ||
      sentimentClasses.reduce((total, label) => total + (sentiment.confusion_matrix[label][label] ?? 0), 0) !== sentiment.accuracy.numerator ||
      sentimentClasses.reduce((total, label) => total + sentiment.per_class[label].recall.support, 0) !== dataset.record_count ||
      !Object.values(cases.records).every(entry =>
        [entry.expected, entry.predicted].every(side => [...side.pain_points, ...side.factors].every(validSpan)))) return false;
  const known = (key: string) => Object.hasOwn(cases.records, key);
  const nonempty = cases.queries.filter(item => item.expected.relevant_ids.length).length;
  const complaintOnly = cases.queries.filter(item => item.expected.complaints_only).length;
  const all = metrics.retrieval.all;
  return all.queries === cases.queries.length &&
    metrics.retrieval.complaints_only.queries === complaintOnly &&
    metrics.retrieval.all_feedback.queries === cases.queries.length - complaintOnly &&
    all.precision.denominator === nonempty &&
    all.attainable_ceiling.denominator === nonempty && all.correct_empty.denominator === cases.queries.length - nonempty &&
    new Set(cases.queries.map(item => item.expected.query_id)).size === cases.queries.length &&
    cases.queries.every(({ expected, predicted, metrics: scores, error }) => {
      const size = expected.relevant_ids.length;
      return new Set(expected.relevant_ids).size === size && expected.relevant_ids.every(known) &&
        predicted.length <= 8 && (!error || !predicted.length) && predicted.every(hit => hit.external_id === null || known(hit.external_id)) &&
        scores.precision.denominator === (size ? configuration.k : 0) &&
        scores.recall.denominator === size && scores.precision.numerator === scores.recall.numerator &&
        scores.attainable_ceiling.denominator === scores.precision.denominator &&
        scores.attainable_ceiling.numerator === Math.min(configuration.k, size);
    }) &&
    report.failed_cases.records.every(item => known(item.external_id)) &&
    [...report.end_to_end.issues, ...controlled.groups.flatMap(item => item.finding ? [item.finding] : [])]
      .every(issue => issue.factors.every(factor => factor.evidence.every(validSpan))) &&
    [...report.end_to_end.groups, ...controlled.groups].every(item => item.expected.members.every(known)) &&
    controlled.groups.every(item => item.matched_cohort === !!item.finding &&
      Object.keys(item.prediction_failures).every(key => item.expected.members.includes(key)) &&
      (!item.finding || Object.keys(item.prediction_failures).length === 0));
}

export function parseEvaluation(json: string): EvaluationReport {
  let value: unknown;
  try { value = JSON.parse(json); }
  catch { throw new Error("Invalid JSON. Select an original evaluation report."); }
  if (!object(value) || value.schema_version !== "evaluation-v1") throw new Error("Unsupported evaluation schema. Expected evaluation-v1.");
  if (!object(value.dataset) || value.dataset.dataset_type !== "synthetic") throw new Error("Only reports marked as synthetic are supported.");
  if (!object(value.controlled) || value.controlled.methodology !== "controlled_predicted_evidence" ||
      !object(value.review) || !reviewMethod(value.review.method)) throw new Error("Unsupported evaluation or review methodology.");
  if (!reportShape(value) || !consistent(value)) throw new Error("The report has missing, invalid or inconsistent evaluation fields.");
  return value;
}

export const runIdPattern = /^\d{8}T\d{6}Z-[a-f0-9]{12}$/;
export type LoadedEvaluation = { report: EvaluationReport; original: Blob; runId: string | null; filename: string; baseline: boolean };
export async function openEvaluation(original: Blob, filename: string, baseline = false): Promise<LoadedEvaluation> {
  validateFile(new File([original], filename), "json");
  let json: string;
  try { json = new TextDecoder("utf-8", { fatal: true }).decode(await original.arrayBuffer()); }
  catch { throw new Error("Unable to read this report as UTF-8 JSON."); }
  const report = parseEvaluation(json);
  const id = filename.slice(0, -5);
  return { report, original, filename, runId: runIdPattern.test(id) ? id : null, baseline };
}
export async function fetchEvaluationArtifact(format: "json" | "markdown", fetcher: typeof fetch = fetch) {
  const response = await fetcher(`/api/demo/evaluation?format=${format}`, {
    method: "POST", cache: "no-store", signal: AbortSignal.timeout(15000),
  });
  if (response.status === 403) throw new Error("Baseline access requires the enabled localhost demo.");
  if (response.status === 404) throw new Error("The preserved artifact is missing. You can import the original evaluation JSON manually.");
  if (!response.ok) throw new Error("Unable to read or verify the preserved artifact.");
  const original = await response.blob();
  if (!original.size || original.size > MAX_FILE_BYTES) throw new Error("The artifact exceeds the 5 MiB limit or is empty.");
  const filename = /^attachment; filename="([^"]+)"$/.exec(response.headers.get("content-disposition") ?? "")?.[1];
  if (!filename || !(format === "json" ? /\.json$/ : /\.md$/).test(filename) ||
      !runIdPattern.test(filename.replace(/\.[^.]+$/, ""))) throw new Error("The server did not identify the preserved artifact.");
  return { original, filename };
}
