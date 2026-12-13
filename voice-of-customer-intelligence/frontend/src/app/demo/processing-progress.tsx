"use client";
import { stageLabels, type RunProgress, type Stage } from "../../lib/demo/progress";
import { datasetLabel } from "../../lib/demo/dataset";
export default function ProcessingProgress({ progress, active, dataset }: { progress: RunProgress | null; active: boolean; dataset?: { type?: string } }) {
  return <section className="voc-processing" aria-label="AI processing progress" aria-live="polite">
    <h3>Processing progress: {progress?.status ?? "pending"}</h3>
    <p>{datasetLabel(dataset)} — applies to AI MVP and AI Discovery Engine processing.</p>
    {progress && <p>Run {progress.runId} · Backend elapsed: {progress.elapsed.toFixed(2)} seconds{progress.code ? ` · ${progress.code}` : ""}</p>}
    {active && <p><span className="voc-spinner" />Waiting for actual backend events. No estimated percentages.</p>}
    <div className="voc-processing-grid">{[["mvp", "AI MVP"], ["discovery", "AI Discovery Engine"]].map(([group, title]) => <section key={group} aria-label={`${title} progress`}><h3>{title}</h3><ul>{(Object.entries(stageLabels) as [Stage, readonly [string, string]][]).filter(([, info]) => info[0] === group).map(([stage, [, label]]) => {
      const event = progress?.stages[stage];
      return <li key={stage}><span>{label}</span><strong>{event?.status ?? "pending"}</strong>{event?.processed !== null && event?.processed !== undefined && <small>{event.processed}{event.total !== null ? ` / ${event.total}` : ""} {stage === "signals_recommendations" ? "groups" : "records"}</small>}</li>;
    })}</ul></section>)}</div>
  </section>;
}
