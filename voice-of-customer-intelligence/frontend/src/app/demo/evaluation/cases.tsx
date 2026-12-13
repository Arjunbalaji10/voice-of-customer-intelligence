"use client";

import { useState } from "react";
import type { EvaluationReport, RecordCase } from "../../../lib/demo/evaluation.ts";
import {
  filterFailures, filterQueries, fraction, metricText, percent, queryFilters, sumCounts, type QueryFilter,
} from "../../../lib/demo/evaluation-display.ts";
import { Facts, Section, Table, label, yesNo } from "./metrics.tsx";

export function Retrieval({ report }: { report: EvaluationReport }) {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<QueryFilter>("all");
  const { queries } = report.cases;
  const all = report.metrics.retrieval.all;
  const { k } = report.configuration;
  const slots = sumCounts(queries.map(item => item.metrics.precision));
  const ceiling = sumCounts(queries.map(item => item.metrics.attainable_ceiling));
  const shown = filterQueries(queries, filter, search);
  return <Section id="retrieval" title="Semantic and hybrid retrieval">
    <Facts items={[
      ["Total queries", all.queries], ["Nonempty relevance", all.precision.denominator], ["Empty relevance", all.correct_empty.denominator],
      [`Strict Precision@${k}`, metricText(all.precision)], ["Relevant retrieved slots", `${slots.numerator}/${slots.denominator}`],
      ["Attainable ceiling", `${percent(all.attainable_ceiling.value)} · ${ceiling.numerator}/${ceiling.denominator} slots`],
      [`Macro Recall@${k}`, metricText(all.recall)],
      ["Mean reciprocal rank", `${all.reciprocal_rank.value?.toFixed(2) ?? "Unavailable"} · ${fraction(all.reciprocal_rank)}`],
      ["Correct expected-empty queries", metricText(all.correct_empty)], ["Retrieval execution failures", queries.filter(item => item.error !== null).length],
      ["Semantic hits", all.method_hit_counts.semantic ?? 0], ["Exact-word hits", all.method_hit_counts.exact_word ?? 0],
    ]} />
    <p>Strict precision counts relevant unique hits across the first {k} slots. The frozen relevance judgments limit how many slots can be relevant. Cosine scores describe similarity.</p>
    {["q-01", "q-16"].map(id => {
      const item = queries.find(query => query.expected.query_id === id);
      return item && <p className="eval-note" key={id}><strong>{id} · {item.expected.query}</strong> · {item.metrics.recall.numerator}/{item.expected.relevant_ids.length} relevant hits in the first {k} slots
        {item.predicted.some(hit => hit.method === "exact_word") && " · Exact-word fallback used"}.</p>;
    })}
    <details open>
      <summary>Query-level results</summary>
      <div className="eval-filters">
        <label>Search evaluation queries<input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Query text or ID" /></label>
        <label>Query filter<select value={filter} onChange={event => setFilter(event.target.value as QueryFilter)}>
          {Object.entries(queryFilters).map(([key, name]) => <option value={key} key={key}>{name}</option>)}
        </select></label>
      </div>
      <p role="status">{shown.length} of {queries.length} queries shown.</p>
      {shown.length === 0 ? <p>No queries match the current search and filter.</p> :
        <Table caption="Query outcomes and evidence" headings={["Query", "Mode", "Relevant / retrieved / relevant at k", `P@${k}`, `R@${k}`, "Reciprocal rank", "Ceiling", "Methods", "Execution"]}>
          {shown.map(({ expected, predicted, metrics, error }) => <tr key={expected.query_id}>
            <th scope="row"><details className="eval-query"><summary>{expected.query_id} · {expected.query}</summary>
              <p>Expected relevant IDs: {expected.relevant_ids.join(", ") || "None"}.</p>
              <p>Returned record IDs: {predicted.map(hit => hit.external_id ?? hit.record_id).join(", ") || "None"}.</p>
              {predicted.map((hit, index) => <blockquote key={`${hit.record_id}-${index}`}>
                <cite>{index + 1}. {hit.external_id ?? hit.record_id} · {hit.method === "semantic" ? `Semantic · cosine ${hit.similarity.toFixed(4)}` : "Exact-word match"}</cite>
                <p>{hit.quote}</p>
              </blockquote>)}
            </details></th>
            <td>{expected.complaints_only ? "Complaints only" : "All feedback"}</td>
            <td>{expected.relevant_ids.length} / {predicted.length} / {metrics.recall.numerator}</td>
            <td>{percent(metrics.precision.value)}</td><td>{percent(metrics.recall.value)}</td>
            <td>{metrics.reciprocal_rank.value?.toFixed(2) ?? "Unavailable"}</td><td>{percent(metrics.attainable_ceiling.value)}</td>
            <td>{[...new Set(predicted.map(hit => hit.method === "semantic" ? "Semantic" : "Exact word"))].join(", ") || "None"}</td>
            <td className={error ? "missed" : ""}>{error ? label(error) : "Completed"}</td>
          </tr>)}
        </Table>}
    </details>
  </Section>;
}

function RecordSide({ title, side }: { title: string; side: RecordCase["expected"] | RecordCase["predicted"] }) {
  return <div className="eval-side"><h4>{title}</h4>
    <p>Sentiment: {side.sentiment ?? "Unavailable"}. Complaints: {side.complaints === null ? "Unavailable" : side.complaints.join(", ") || "None"}.</p>
    {"abstain" in side && <p>Reference abstention: {yesNo(side.abstain)}.</p>}
    <p><strong>Pain-point spans</strong></p>
    {side.pain_points.length === 0 && <p>None reported.</p>}
    {side.pain_points.map((span, index) => <blockquote key={index}><cite>{label(span.label)} · [{span.start}, {span.end})</cite><p>{span.quote}</p></blockquote>)}
    <p><strong>Contributing factor spans</strong></p>
    {side.factors.length === 0 && <p>None reported.</p>}
    {side.factors.map((span, index) => <blockquote key={index}><cite>{label(span.label)} · {label(span.attribution)} · {span.assertion} · affirmative support: {yesNo(span.affirmative_support)} · [{span.start}, {span.end})</cite><p>{span.quote}</p></blockquote>)}
  </div>;
}

export function Failures({ report, baseline }: { report: EvaluationReport; baseline: boolean }) {
  const [category, setCategory] = useState("all");
  const cases = report.cases.records;
  const categories = [...new Set(report.failed_cases.records.flatMap(item => item.reasons))].sort();
  const exampleIds = ["gold-18", "gold-25", "gold-23", "gold-35", "gold-48", "gold-46"];
  const ordered = filterFailures(report, category).sort((a, b) => {
    if (!baseline) return a.external_id.localeCompare(b.external_id);
    const position = (id: string) => exampleIds.includes(id) ? exampleIds.indexOf(id) : exampleIds.length;
    return position(a.external_id) - position(b.external_id) || a.external_id.localeCompare(b.external_id);
  });
  const matches = (expected: RecordCase["expected"]["factors"][number], actual: RecordCase["predicted"]["factors"][number]) =>
    expected.label === actual.label && expected.assertion === actual.assertion && expected.attribution === actual.attribution &&
    expected.affirmative_support === actual.affirmative_support;
  const contextualExamples = Object.entries(cases).filter(([, entry]) =>
    entry.predicted.factors.some(actual => actual.assertion === "speculative" && !actual.affirmative_support &&
      entry.expected.factors.some(expected => matches(expected, actual))));
  return <Section id="failure-analysis" title="Representative failure analysis">
    <p>Each case shows the reference and prediction recorded in the JSON. The report carries exact evidence spans rather than a full feedback field. Evidence quotes are shown as supplied.</p>
    <details>
      <summary>Inspect record-level errors and evidence</summary>
      <div className="eval-filters"><label>Error category<select value={category} onChange={event => setCategory(event.target.value)}>
        <option value="all">All reported categories</option>
        {categories.map(value => <option key={value} value={value}>{label(value)}</option>)}
      </select></label></div>
      <p role="status">{ordered.length} records match the error filter.</p>
      {ordered.map(({ external_id, reasons }) => <details className="eval-case" key={external_id}>
        <summary>{external_id} · {reasons.map(label).join(", ")}</summary>
        <div className="eval-sides"><RecordSide title="Expected reference" side={cases[external_id].expected} />
          <RecordSide title="Actual prediction" side={cases[external_id].predicted} /></div>
      </details>)}
    </details>
    {contextualExamples.length > 0 && <details><summary>Speculation retained without affirmative support</summary>
      <p>These predictions preserve the speculative assertion and exclude it from affirmative support. A record may also have a separate extraction error.</p>
      {contextualExamples.map(([id, entry]) => <details key={id}><summary>{id}</summary>
        <div className="eval-sides"><RecordSide title="Expected reference" side={entry.expected} /><RecordSide title="Actual prediction" side={entry.predicted} /></div>
      </details>)}
    </details>}
    {baseline && <p className="eval-note">The preserved Markdown companion describes vocabulary coverage, span granularity and missed upstream complaint evidence as possible contributors. These explanations are hypotheses.</p>}
  </Section>;
}
