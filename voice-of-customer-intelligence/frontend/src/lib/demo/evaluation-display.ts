import type { EvaluationReport, QueryResult, Ratio } from "./evaluation.ts";

export const unavailable = "Unavailable";
export const percent = (value: number | null) => value === null ? unavailable : `${(value * 100).toFixed(2)}%`;
const quantity = (value: number) => Number.isInteger(value) ? String(value) : value.toFixed(4);
export const fraction = (metric: Ratio) => `${quantity(metric.numerator)}/${metric.denominator}`;
export const metricText = (metric: Ratio) => `${percent(metric.value)} · ${fraction(metric)} · support ${metric.support}`;

export function sumCounts(metrics: Ratio[]) {
  return metrics.reduce((sum, metric) => ({ numerator: sum.numerator + metric.numerator, denominator: sum.denominator + metric.denominator }),
    { numerator: 0, denominator: 0 });
}

export const queryFilters = {
  all: "All queries", relevant: "Nonempty relevance", empty: "Empty relevance", missed: "No relevant hits",
  semantic: "Semantic matches", exact_word: "Exact-word fallback",
} as const;
export type QueryFilter = keyof typeof queryFilters;
export function filterQueries(queries: QueryResult[], filter: QueryFilter, search: string) {
  const needle = search.trim().toLowerCase();
  return queries.filter(({ expected, metrics, predicted }) => {
    const hasRelevant = expected.relevant_ids.length > 0;
    const found = metrics.recall.numerator > 0;
    const matches = filter === "all" || (filter === "relevant" && hasRelevant) || (filter === "empty" && !hasRelevant) ||
      (filter === "missed" && hasRelevant && !found) || predicted.some(hit => hit.method === filter);
    return matches && `${expected.query_id} ${expected.query}`.toLowerCase().includes(needle);
  });
}
export function filterFailures(report: EvaluationReport, category: string) {
  return report.failed_cases.records.filter(item => category === "all" || item.reasons.includes(category));
}

export function scorecard(report: EvaluationReport) {
  const { metrics, controlled, end_to_end, configuration } = report;
  const ceiling = metrics.retrieval.all.attainable_ceiling;
  const precisionAtFive = configuration.k === 5;
  const unsupported = end_to_end.unsupported_hypotheses + controlled.unsupported_hypotheses;
  const hypotheses = end_to_end.supported_hypothesis_rate.denominator + controlled.supported_hypothesis_rate.denominator;
  const retrieval = metrics.retrieval.all.precision;
  const slots = sumCounts(report.cases.queries.map(item => item.metrics.precision));
  function card(label: string, metric: Ratio | null, target: number, note: string, structurallyBlocked = false) {
    return {
      label, target, note, metric, value: metric?.value ?? null, actual: percent(metric?.value ?? null),
      status: metric?.value == null ? "Unavailable" : structurallyBlocked ? "Structurally unattainable" :
        metric.value >= target ? "Target met" : "Target not met",
    };
  }
  return {
    ceiling, hypotheses, unsupported, slots, percentage: [
      card("Sentiment accuracy", metrics.sentiment.accuracy, .8, "Unknown and missing predictions count as misses."),
      card("Complaint macro F1", metrics.complaints.macro.f1, .75, "Mean F1 across defined complaint categories."),
      card("Strict Precision@5", precisionAtFive ? retrieval : null, .8, precisionAtFive
        ? `${slots.numerator}/${slots.denominator} relevant slots. Attainable ceiling ${percent(ceiling.value)}.`
        : `This report was evaluated at k = ${configuration.k}. The approved target applies at k = 5.`,
        ceiling.value !== null && ceiling.value < .8),
      card("Contributing factor precision", metrics.factors.precision, .85, `Recall ${metricText(metrics.factors.recall)}.`),
      card("Record-level abstention accuracy", null, .9, "The evaluator defines group abstention only."),
      card("Mechanical evidence integrity", metrics.evidence_integrity, 1, "Checks quote and offset consistency, or snippet presence for retrieval."),
    ],
  };
}
export type Scorecard = ReturnType<typeof scorecard>;
