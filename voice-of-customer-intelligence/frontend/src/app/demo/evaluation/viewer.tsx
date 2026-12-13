"use client";

import Link from "next/link";
import WorkspaceNav from "../workspace-nav";
import GoldenDatasets from "../golden-datasets";
import { useState } from "react";
import { fetchEvaluationArtifact, openEvaluation, type LoadedEvaluation } from "../../../lib/demo/evaluation.ts";
import { scorecard } from "../../../lib/demo/evaluation-display.ts";
import { Failures, Retrieval } from "./cases.tsx";
import { Discovery } from "./discovery.tsx";
import { Classification, EvidenceAndFactors, Facts, Headline, Section } from "./metrics.tsx";

function download(original: Blob, filename: string) {
  const url = URL.createObjectURL(original);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Provenance({ loaded }: { loaded: LoadedEvaluation }) {
  const { report, runId, baseline } = loaded;
  const { dataset, review, configuration, reproducibility } = report;
  return <Section id="methodology" title="Evaluation provenance and limitations"><p>Synthetic Test Data — benchmark evaluation; this does not establish accuracy on an uploaded real dataset.</p>
    <Facts items={[
      ["Dataset", dataset.dataset_version], ["Data type", dataset.dataset_type], ["Evaluated records", dataset.record_count],
      ["Run ID from report filename", runId ?? "Unavailable"], ["Review method", review.method], ["Review status", dataset.review_status],
      ["Freeze status", dataset.freeze_status], [baseline ? "Final human confirmation" : "Reported review timestamp",
        dataset.review_attestations?.reviewed_at ?? "Unavailable"], ["Actual freeze timestamp", dataset.frozen_at],
      ["Evaluation timestamp", report.evaluation_timestamp], ["Evaluation as-of", configuration.as_of],
      ["Model identifier", reproducibility.model.model_id], ["Model revision", reproducibility.model.revision],
      ["Evaluation version", report.schema_version], ["Root cause version", reproducibility.root_cause_version],
      ["Controlled methodology", report.controlled.methodology], ["Python runtime", reproducibility.python],
    ]} />
    {review.disclosure && <p className="eval-note eval-disclosure">{review.disclosure}</p>}
    <p>Provenance is reported metadata. Browser validation checks report structure and consistency. Reviewer identity and dataset origin require independent verification.</p>
    <p>The evaluator uses one-to-one span matching and a fixed retrieval cutoff. See the repository evaluation protocol for metric definitions.</p>
    <ul className="eval-limits">
      {report.limitations.filter(item => item !== review.disclosure).map((item, index) => <li key={index}>{item}</li>)}
      <li>No actual Urban Company customer feedback is evaluated in this synthetic report.</li>
      {baseline && <li>The preserved baseline companion records a small curated English set, unverified original annotation review time, known similarity flags, intentional challenge cases and broad relevance judgments for some queries.</li>}
      <li>Controlled results are conditional on supplied group membership.</li>
      <li>Multilingual performance, calibrated confidence and production readiness have not been established.</li>
    </ul>
    <details><summary>Reported frozen-input SHA-256 hashes</summary>
      <Facts items={Object.entries(dataset.hashes).map(([name, hash]) => [name, <code key={name}>{hash}</code>])} />
    </details>
  </Section>;
}

export default function EvaluationDashboard() {
  const [loaded, setLoaded] = useState<LoadedEvaluation | null>(null);
  const [busy, setBusy] = useState<"baseline" | "import" | "markdown" | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [revision, setRevision] = useState(0);
  async function load(file?: File) {
    const task = file ? "import" : "baseline";
    setBusy(task); setError(""); setNotice("");
    try {
      const source = file ? { original: file, filename: file.name } : await fetchEvaluationArtifact("json");
      const next = await openEvaluation(source.original, source.filename, !file);
      setLoaded(next);
      setRevision(value => value + 1);
      setNotice(`Loaded ${next.report.dataset.dataset_version} · ${next.report.dataset.record_count} evaluated records.`);
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to load the evaluation report."); }
    finally { setBusy(null); }
  }
  async function downloadMarkdown() {
    setBusy("markdown"); setError(""); setNotice("");
    try {
      const artifact = await fetchEvaluationArtifact("markdown");
      download(artifact.original, artifact.filename);
      setNotice("Preserved Markdown report downloaded.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to download the preserved Markdown."); }
    finally { setBusy(null); }
  }
  const report = loaded?.report;
  return <main className="voc-dashboard eval-page">
    <WorkspaceNav active="/demo/evaluation"/>
    <nav className="voc-topbar" aria-label="Evaluation navigation">
      <Link href="/demo#limitations" className="voc-link">← Back to Research Quality</Link>
      <span className="voc-local">Localhost · Synthetic research</span>
    </nav>
    <header className="voc-heading"><div>
      <p className="voc-eyebrow">VOICE OF CUSTOMER</p>
      <h1>AI Performance Evaluation</h1><aside className="benchmark-disclosure"><strong>Human-Reviewed Synthetic Benchmark</strong><p>This evaluation uses a synthetic benchmark with human-reviewed, AI-assisted annotations designed to assess AI performance. Results do not represent validated performance on real Urban Company customer reviews. One human reviewer; no independent double review.</p></aside>
      <p>Measured performance against a frozen synthetic golden set</p>
    </div></header>
    <section className="voc-panel eval-loader" aria-labelledby="eval-load-title" aria-busy={busy !== null}>
      <h2 id="eval-load-title">Open an evaluation report</h2>
      <p>Synthetic, human-reviewed evaluation reports only. JSON imports stay in this tab. Maximum 5 MiB.</p>
      <div className="eval-actions">
        <button className="voc-button" type="button" disabled={busy !== null} onClick={() => void load()}>
          {loaded?.baseline ? "Reload first evaluation baseline" : "Load first evaluation baseline"}
        </button>
        <label className="voc-button voc-secondary">Import evaluation JSON
          <input aria-label="Import evaluation JSON" type="file" accept=".json,application/json" disabled={busy !== null} onChange={event => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) void load(file);
          }} />
        </label>
        {loaded && <>
          <button className="voc-button voc-secondary" type="button" disabled={busy !== null}
            onClick={() => download(loaded.original, loaded.filename)}>Download original JSON</button>
          {loaded.baseline && <button className="voc-button voc-secondary" type="button" disabled={busy !== null}
            onClick={() => void downloadMarkdown()}>Download preserved Markdown</button>}
          <button className="voc-button voc-secondary" type="button" disabled={busy !== null} onClick={() => {
            setLoaded(null); setError(""); setNotice("Evaluation report cleared.");
          }}>Clear report</button>
        </>}
      </div>
    </section>
    <div aria-live="polite" role="status">{busy && <p className="voc-notice">{busy === "markdown" ? "Checking preserved Markdown…" : "Reading and validating report…"}</p>}
      {notice && <p className="voc-success">{notice}</p>}
    </div>
    {error && <p className="voc-error" role="alert">{error}{report && " The previous report is still displayed."}</p>}
    {!report || !loaded ? <section className="voc-empty"><h2>No evaluation report loaded</h2>
      <p>Load the preserved local baseline or select an original evaluation JSON to view its measured results.</p></section> :
      <div className="eval-report" key={revision}>
        <Section id="overview" title="Evaluation overview">
          <p className="eval-note"><strong>Synthetic benchmark.</strong> Results describe this curated dataset. {report.review.reduced_independence &&
            "One human reviewer approved AI-assisted annotations. A second independent review was not conducted."}</p>
          <Facts items={[
            ["Dataset version", report.dataset.dataset_version], ["Run ID from filename", loaded.runId ?? "Unavailable"],
            ["Evaluation timestamp", report.evaluation_timestamp], ["Evaluation as-of", report.configuration.as_of],
            ["Model", report.reproducibility.model.model_id], ["Controlled methodology", report.controlled.methodology],
            ["Review method", report.review.method], ["Evaluated records", report.dataset.record_count],
          ]} />
          <nav className="eval-jump" aria-label="Report sections">
            {[["scorecard", "Scorecard"], ["sentiment", "Classification"], ["retrieval", "Retrieval"], ["discovery", "Discovery"],
              ["failure-analysis", "Failure analysis"], ["methodology", "Methodology"]].map(([id, title]) => <a key={id} href={`#${id}`}>{title}</a>)}
          </nav>
        </Section>
        <Headline scores={scorecard(report)} />
        <GoldenDatasets report={report}/>
        <Classification report={report} />
        <Retrieval report={report} />
        <EvidenceAndFactors report={report} />
        <Discovery report={report} baseline={loaded.baseline} />
        <Failures report={report} baseline={loaded.baseline} />
        <Provenance loaded={loaded} />
      </div>}
  </main>;
}
