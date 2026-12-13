"use client";
import { useEffect, useState } from "react";
import { questionRequest, validateQuestion, type Answer, type QuestionState } from "../../lib/demo/questions";
import type { Report } from "../../lib/demo/report";
import { datasetLabel } from "../../lib/demo/dataset";
import "./questions.css";
import EvidenceReader from "./evidence-reader";
const examples = ["What do customers expect once a booking is complete?", "How do customers decide that a home service is needed, and when?", "Who or what do customers turn to when they need the same kind of service again, or a different one?", "How do customers describe why they did or did not book again, in their own words?", "What do customers do outside the app, including local providers, neighbours, family and WhatsApp groups?", "What separates customers who explicitly report returning from those who explicitly report not returning?", "How do these patterns differ by service category, city, household type and acquisition channel?", "What unmet needs emerge consistently across conversations?"];
function AnswerDetails({ answer }: { answer: Answer }) {
  return <article className="voc-answer"><h3>{answer.status === "answered" ? "Dataset answer" : "Insufficient evidence"}</h3><p>{answer.summary}</p><p>Generated using {answer.generation?.provider === "groq" ? "Groq" : "local research"}</p>
    {answer.research && <><h4>Key findings</h4>{answer.research.key_findings.map((finding,i)=><p key={i}><strong>{finding.kind.replaceAll("_"," ")}: </strong>{finding.text}<small> · Evidence {finding.evidence_ids.map(id=>answer.evidence.findIndex(e=>e.record_id===id)+1).join(", ")}</small></p>)}</>}<p>Dataset sources: {answer.sources.join(", ") || "Unknown"}</p>
    <p>{datasetLabel(answer.dataset)}</p><h4>Observed dataset calculations</h4><p className="voc-muted">Counts are calculated from model classifications and report output, not independently verified labels.</p>
    {Object.keys(answer.metrics).length ? <dl>{Object.entries(answer.metrics).map(([label, value]) => <div key={label}><dt>{label.replaceAll("_", " ")}</dt><dd>{typeof value === "number" ? value : Object.entries(value).map(([key, count]) => `${key}: ${count}`).join("; ")}</dd></div>)}</dl> : <p>No supported numerical calculation for this question.</p>}
    <details><summary>Retrieved customer evidence ({answer.evidence.length} excerpts)</summary>{answer.evidence.map(e => <figure key={e.record_id}><blockquote>{e.quote}</blockquote><figcaption>Review {e.record_id} · Sources: {e.sources.join(", ") || "Unknown"}</figcaption></figure>)}</details>
    <EvidenceReader ids={answer.evidence.map(e=>e.record_id)} revision={answer.revision}/>
    <details><summary>AI-derived issue clusters ({answer.clusters.length})</summary>{answer.clusters.map(c => <p key={c.cluster_id}><a href={`#issue-${c.cluster_id}`}>{c.label}</a> · {c.cluster_id}</p>)}</details>
    <p>Recorded date coverage: {answer.date_range.start ?? "Unknown"} to {answer.date_range.end ?? "Unknown"} · {answer.date_range.undated_records} without an exact recorded instant · {answer.date_range.scope}.</p>
    <ul>{answer.limitations.map(line => <li key={line}>{line}</li>)}</ul>
    <small>Question {answer.question_id} · Revision {answer.revision} · {answer.timestamp} · {answer.method}</small>
  </article>;
}
export default function Questions({ report, disabled, onBusyChange }: { report: Report | null; disabled: boolean; onBusyChange: (busy: boolean) => void }) {
  const [state, setState] = useState<QuestionState>({ revision: null, snapshotId: null, entries: [] });
  const [question, setQuestion] = useState(""); const [answer, setAnswer] = useState<Answer | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const snapshot = (report?.discovery as { snapshot_id?: string } | undefined)?.snapshot_id;
  const available = !!(state.revision && snapshot && snapshot === state.snapshotId && (!report?.revision || report.revision === state.revision));
  useEffect(() => { onBusyChange(busy); }, [busy, onBusyChange]);
  useEffect(() => { let active = true;
    void questionRequest({ action: "list" }).then(value => { if (active) { setState(value); setAnswer(null); } }).catch(() => { if (active && snapshot) setError("Unable to load the committed question revision. Refresh this page and try again."); });
    return () => { active = false; };
  }, [snapshot, report?.revision]);
  async function ask(generate=false) {
    if (disabled || busy || !available) return;
    try {
      validateQuestion(question); setBusy(true); setError("");
      const result = await questionRequest({ ...(generate ? {action:"generate"} : {}), question, revision: state.revision }) as Answer;
      if (result.revision !== state.revision) throw new Error("Analysis revision changed. Refresh before asking again.");
      setAnswer(result);
      const log = await questionRequest({ action: "list" }) as QuestionState; setState(log);
    } catch (e) { setError(e instanceof Error ? e.message : "Question failed. Previous answers are retained."); }
    finally { setBusy(false); }
  }
  return <>
    <section className="voc-panel voc-questions" aria-labelledby="questions-title" aria-busy={busy}>
      <p className="voc-eyebrow">LOCAL DATASET INTELLIGENCE</p><h2 id="questions-title">Ask AI Intelligence</h2><p>{datasetLabel(report?.dataset)}</p><p>Explore calculations and original evidence from the saved analysis. Generate AI Insights sends eligible, privacy-filtered excerpts to Groq only when clicked.</p>
      {!available && <p className="voc-notice">Load the saved analysis or run Discovery before asking a question.</p>}
      <form onSubmit={e => { e.preventDefault(); void ask(); }}><label htmlFor="dataset-question">Your question or follow-up</label><textarea id="dataset-question" maxLength={500} value={question} onChange={e => setQuestion(e.target.value)} disabled={!available || disabled || busy} placeholder="How many reviews are negative?" rows={3} /><button className="voc-button" disabled={!available || disabled || busy || !question.trim()}>Search local evidence</button> <button type="button" className="voc-button" disabled={!available || disabled || busy || !question.trim()} onClick={() => void ask(true)}>Generate AI Insights</button></form>
      <div className="voc-question-examples" aria-label="Suggested questions">{examples.map(example => <button type="button" key={example} disabled={!available || disabled || busy} onClick={() => setQuestion(example)}>{example}</button>)}</div>
      {busy && <p role="status" className="voc-notice"><span className="voc-spinner" />Checking the committed dataset and supporting evidence…</p>}
      {error && <p role="alert" className="voc-error">{error}</p>}
      {available && answer && answer.revision === state.revision && <AnswerDetails answer={answer} />}
    </section>
    <section className="voc-panel voc-questions" aria-labelledby="evidence-log-title"><h2 id="evidence-log-title">Evidence Log</h2><p>{datasetLabel(available ? state.dataset ?? report?.dataset : report?.dataset)}</p><p>Up to 20 questions for the current saved analysis.</p>
      {!available ? <p>Load the matching committed revision to read its Evidence Log.</p> : !state.entries.length ? <p>No questions have been answered for this revision yet.</p> : state.entries.map(entry => <details key={entry.question_id}><summary>{entry.question} · {entry.status} · {entry.evidence.length} excerpts</summary><AnswerDetails answer={entry} /></details>)}
    </section>
  </>;
}
