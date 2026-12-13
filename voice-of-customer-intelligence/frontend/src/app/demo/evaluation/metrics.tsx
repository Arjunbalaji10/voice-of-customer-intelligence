import type { ReactNode } from "react";
import { predictions, sentimentClasses, type EvaluationReport, type PRF, type Ratio } from "../../../lib/demo/evaluation.ts";
import { fraction, metricText, percent, type Scorecard } from "../../../lib/demo/evaluation-display.ts";

export const label = (value: string) => value.replaceAll("_", " ");
export const yesNo = (value: boolean | null) => value === null ? "Unavailable" : value ? "Yes" : "No";

export function Table({ caption, headings, children }: { caption: string; headings: string[]; children: ReactNode }) {
  return <div className="eval-scroll" role="region" aria-label={caption} tabIndex={0}>
    <table className="eval-table">
      <caption>{caption}</caption>
      <thead><tr>{headings.map(heading => <th scope="col" key={heading}>{heading}</th>)}</tr></thead>
      <tbody>{children}</tbody>
    </table>
  </div>;
}

export function Facts({ items }: { items: [string, ReactNode][] }) {
  return <dl className="eval-facts">{items.map(([term, value]) => <div key={term}><dt>{term}</dt><dd>{value}</dd></div>)}</dl>;
}
export function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return <section id={id} className="voc-panel eval-section" aria-labelledby={`${id}-title`}>
    <h2 id={`${id}-title`}>{title}</h2>{children}
  </section>;
}

function statusTone(status: string) {
  if (status === "Target met") return "met";
  if (status === "Target not met") return "missed";
  if (status === "Unavailable") return "unavailable";
  return "limited";
}

export function Headline({ scores }: { scores: Scorecard }) {
  const { percentage, ceiling, hypotheses, unsupported } = scores;
  return <>
    <Section id="scorecard" title="Performance scorecard">
      <div className="eval-score-grid">
        {percentage.map(card => <article className="eval-card" key={card.label}>
          <h3>{card.label}</h3>
          <strong className="eval-score">{card.actual}</strong>
          <p className="eval-dimension">Target {percent(card.target)}{card.metric && <> · {fraction(card.metric)} · support {card.metric.support}</>}</p>
          <span className={`eval-tag ${statusTone(card.status)}`}>{card.status}</span>
          <p>{card.note}</p>
        </article>)}
        <article className="eval-card">
          <h3>Unsupported hypotheses</h3><strong className="eval-score">{unsupported}</strong>
          <p className="eval-dimension">Target 0 · {hypotheses} emitted across both evaluation paths</p>
          <span className={`eval-tag ${unsupported ? "missed" : "limited"}`}>{unsupported ? "Target not met" : "Target met as a count only"}</span>
          <p>{hypotheses === 0 ? "Zero hypotheses were generated. Discovery success cannot be established from this count." :
            "Includes findings scored in both the end-to-end and controlled paths."}</p>
        </article>
      </div>
    </Section>
    <Section id="targets" title="Performance versus targets">
      <p>Bars use a 0–100% scale. The table gives exact display values, including unavailable metrics.</p>
      <ul className="eval-chart" aria-hidden="true">{percentage.filter(card => card.value !== null).map(card => {
        const hasCeiling = card.label === "Strict Precision@5" && ceiling.value !== null;
        return <li key={card.label}>
          <strong>{card.label}</strong>
          <div className="eval-track">
            <div className="eval-actual" style={{ width: percent(card.value) }} />
            {hasCeiling && <span className="eval-ceiling" style={{ left: percent(ceiling.value) }} />}
            <span className="eval-target" style={{ left: percent(card.target) }} />
          </div>
          <div className="eval-chart-values"><span>Actual {card.actual}</span>{hasCeiling && <span>Ceiling {percent(ceiling.value)}</span>}<span>Target {percent(card.target)}</span></div>
        </li>;
      })}</ul>
      {percentage[2].value !== null && ceiling.value !== null && ceiling.value < percentage[2].target &&
        <p className="eval-note">The original Precision@5 target exceeds the attainable ceiling of the frozen relevance sets.
          {percentage[2].value < ceiling.value && " The measured result also falls below that ceiling."}</p>}
      <Table caption="Percentage comparison" headings={["Metric", "Actual", "Ceiling", "Approved target", "Status"]}>
        {percentage.map(card => <tr key={card.label}><th scope="row">{card.label}</th><td>{card.actual}</td>
          <td>{card.label === "Strict Precision@5" && card.value !== null ? percent(ceiling.value) : "—"}</td>
          <td>{percent(card.target)}</td><td>{card.status}</td></tr>)}
      </Table>
    </Section>
  </>;
}

export function PerformanceTable({ caption, scores }: { caption: string; scores: Record<string, PRF> }) {
  return <Table caption={caption} headings={["Category", "Expected", "Correct", "Precision", "Recall", "F1"]}>
    {Object.entries(scores).map(([name, row]) => <tr key={name}><th scope="row">{label(name)}</th>
      <td>{row.recall.support}</td><td>{row.recall.numerator}</td>
      <td>{metricText(row.precision)}</td><td>{metricText(row.recall)}</td><td>{metricText(row.f1)}</td></tr>)}
  </Table>;
}

function meanDefined(values: Ratio[]) {
  const defined = values.flatMap(metric => metric.value === null ? [] : [metric.value]);
  if (!defined.length) return "Unavailable · 0 defined classes";
  const sum = defined.reduce((total, value) => total + value, 0);
  return `${percent(sum / defined.length)} · ${defined.length} defined classes`;
}

export function Classification({ report }: { report: EvaluationReport }) {
  const { sentiment, complaints } = report.metrics;
  const records = Object.values(report.cases.records);
  const complaintRecords = records.filter(item => item.expected.complaints.length);
  const missed = complaints.micro.recall.denominator - complaints.micro.recall.numerator;
  const falsePositives = complaints.micro.precision.denominator - complaints.micro.precision.numerator;
  return <>
    <Section id="sentiment" title="Sentiment analysis">
      <Facts items={[
        ["Accuracy", metricText(sentiment.accuracy)], ["Macro precision", meanDefined(Object.values(sentiment.per_class).map(item => item.precision))],
        ["Macro recall", meanDefined(Object.values(sentiment.per_class).map(item => item.recall))], ["Macro F1", metricText(sentiment.macro_f1)],
        ["Unknown predictions", `${sentiment.unknown}/${report.dataset.record_count}`], ["Missing predictions", sentiment.missing],
      ]} />
      <p>Macro precision and recall average defined class scores. Unknown and missing predictions have separate columns.</p>
      <Table caption="Sentiment confusion matrix" headings={["Expected ↓ / Predicted →", ...predictions]}>
        {sentimentClasses.map(expected => <tr key={expected}><th scope="row">{expected}</th>{predictions.map(predicted => {
          const count = sentiment.confusion_matrix[expected][predicted] ?? 0;
          const tone = count ? expected === predicted ? "met" : predicted === "unknown" ? "limited" : "missed" : "";
          return <td key={predicted} className={tone}>{count}</td>;
        })}</tr>)}
      </Table>
      <PerformanceTable caption="Sentiment by class" scores={sentiment.per_class} />
      <p>Mixed sentiment: {metricText(sentiment.per_class.mixed.recall)} recall. See <a href="#failure-analysis">record-level error analysis</a>.</p>
    </Section>
    <Section id="complaints" title="Complaint classification">
      <Facts items={[
        ["Micro precision", metricText(complaints.micro.precision)], ["Micro recall", metricText(complaints.micro.recall)],
        ["Micro F1", metricText(complaints.micro.f1)], ["Macro F1", metricText(complaints.macro.f1)],
        ["Exact complaint-set accuracy", metricText(complaints.exact_set_match)],
        ["Correct assignments", complaints.micro.recall.numerator], ["Expected assignments", complaints.micro.recall.denominator],
        ["Missed assignments", missed], ["False-positive assignments", falsePositives],
        ["Complaint-bearing records detected", `${complaintRecords.filter(item => item.predicted.complaints?.length).length}/${complaintRecords.length}`],
        ["Non-complaint controls", records.length - complaintRecords.length], ["Unmapped records", complaints.unmapped.length],
      ]} />
      <p>Assignment precision describes the complaints the model emitted. Recall measures coverage of the expected assignments.</p>
      <PerformanceTable caption="Complaint performance by category" scores={complaints.per_category} />
    </Section>
  </>;
}

export function EvidenceAndFactors({ report }: { report: EvaluationReport }) {
  const { pain_points: pain, factors, evidence_integrity: integrity } = report.metrics;
  const records = Object.values(report.cases.records);
  const expectedAbstentions = records.filter(item => item.expected.abstain).length;
  const affirmative = records.filter(item => item.predicted.factors.some(factor => factor.affirmative_support)).length;
  return <>
    <Section id="spans" title="Pain-point extraction">
      <Facts items={[
        ["Expected complaint spans", pain.exact.recall.denominator], ["Emitted complaint spans", pain.exact.precision.denominator],
        ["Exact matches", pain.exact.recall.numerator], [`IoU matches at ${report.configuration.span_iou}`, pain.overlap.recall.numerator],
        ["Exact span F1", metricText(pain.exact.f1)], ["IoU span F1", metricText(pain.overlap.f1)],
      ]} />
      <p>Span-level evidence comparisons are available in <a href="#failure-analysis">record-level error analysis</a>.</p>
    </Section>
    <Section id="integrity" title="Mechanical evidence integrity">
      <Facts items={[["Valid evidence checks", metricText(integrity)]]} />
      <p>Mechanical evidence integrity verifies that evidence quotes and offsets match their source text. It does not establish semantic correctness or complete complaint coverage. Retrieval snippets are checked for presence in the source.</p>
    </Section>
    <Section id="factors" title="Contributing factor extraction">
      <Facts items={[
        ["Factor precision", metricText(factors.precision)], ["Factor recall", metricText(factors.recall)], ["Factor F1", metricText(factors.f1)],
        ["Expected factors", factors.recall.denominator], ["Correct emitted factors", factors.recall.numerator],
        ["Missed factors", factors.recall.denominator - factors.recall.numerator],
        ["False-positive factors", factors.precision.denominator - factors.precision.numerator],
        ["Attribution correctness", metricText(factors.attribution_correctness)], ["Assertion correctness", metricText(factors.assertion_correctness)],
        ["Affirmative-support correctness", metricText(factors.affirmative_support_correctness)],
        ["Exact factor spans / emitted", fraction(factors.exact_span.precision)], ["Factor evidence integrity", metricText(factors.evidence_integrity)],
      ]} />
      <p>Attribution, assertion and affirmative-support correctness apply only to matched factors. Customer assertions require independent verification. See <a href="#failure-analysis">factor examples</a>.</p>
      <PerformanceTable caption="Factor performance by category" scores={factors.per_category} />
    </Section>
    <Section id="abstention" title="Record-level abstention">
      <Facts items={[
        ["Accuracy", "Unavailable · target 90%"], ["Expected abstentions", expectedAbstentions],
        ["Expected direct-support records", records.length - expectedAbstentions],
        ["Records emitting affirmative factor citations", affirmative], ["Records emitting no affirmative factor citations", records.length - affirmative],
      ]} />
      <p>The current evaluator does not define a record-level abstention decision metric. Absence of an affirmative citation is not automatically a correct abstention.</p>
      <p>Group-level abstention is reported separately in <a href="#discovery">discovery evaluation</a>.</p>
    </Section>
  </>;
}
