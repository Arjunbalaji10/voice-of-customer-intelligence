"use client";
import { useEffect, useState } from "react";
import { MAX_ROWS, appendSelectedFiles, browserUpload, configurationErrors, ensureGuestSession, summarizeRejections, type ImportOptions, type Preview, type UploadResult, type SelectedFile } from "../../lib/demo/browser-upload";
import { analyzedCount, type Report } from "../../lib/demo/report";
import "./browser-upload.css";
import ProcessingProgress from "./processing-progress";
import type { RunProgress } from "../../lib/demo/progress";
import EvidenceRecords from "./evidence-records";
import { validateDataset, type DatasetDeclaration } from "../../lib/demo/dataset";
const fields = ["original_text", "rating_value", "source_created_at", "rating_scale_min", "rating_scale_max", "language_code", "source_url", "external_record_id"];
export default function BrowserUpload({ onComplete, onReset, onBusyChange, externalBusy = false, sessionRevision }: { onComplete: (report: Report) => void; onReset: () => void; onBusyChange?: (busy: boolean) => void; externalBusy?: boolean; sessionRevision?: string }) {
  const [items, setItems] = useState<SelectedFile[]>([]);
  const [previews, setPreviews] = useState<Preview[]>([]);
  const [result, setResult] = useState<UploadResult | null>(null);
  const [busy, setBusy] = useState(false); const [error, setError] = useState("");
  const [mode, setMode] = useState<"new" | "combined">("new");
  const [hasDataset, setHasDataset] = useState(false);
  const [progress, setProgress] = useState<RunProgress | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [datasetType, setDatasetType] = useState<"" | "real" | "synthetic">("");
  const [authorized, setAuthorized] = useState(false);
  const [currentType, setCurrentType] = useState<string | null>(null);
  const dataset: DatasetDeclaration | undefined = datasetType ? { type: datasetType } : undefined;
  let datasetError = "";
  try { validateDataset(dataset); } catch (e) { datasetError = e instanceof Error ? e.message : "Choose a dataset type."; }
  const incompatible = !!datasetType && mode === "combined" && hasDataset && currentType !== datasetType;
  useEffect(() => { onBusyChange?.(busy); }, [busy, onBusyChange]);
  useEffect(() => {
    let active = true;
    void ensureGuestSession().then(r => r.ok ? r.json() : null).then(state => {
      if (active) setCurrentType(state?.datasetType ?? null);
      if (active) setHasDataset(!!(state?.hasNormalized && (state?.result?.import?.deduplication_keys || state?.result?.import?.details_available)));
    }).catch(() => {});
    return () => { active = false; };
  }, [sessionRevision]);
  async function select(files: File[]) {
    if (busy || externalBusy) return;
    setBusy(true);
    try {
      const selection = await appendSelectedFiles(items, files);
      setItems(selection.items); setPreviews([]); setError(selection.warnings.join(" "));
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to select files."); }
    finally { setBusy(false); }
  }
  function update(index: number, patch: Partial<ImportOptions>) { setItems(current => current.map((item, i) => i === index ? { ...item, options: { ...item.options, ...patch } } : item)); }
  const invalid = !authorized || !!datasetError || incompatible || items.some(item => Object.keys(configurationErrors({ ...item.options, authorized })).length > 0);
  async function run(preview: boolean) {
    if (invalid) { setError(datasetError || (incompatible ? "Combined Analysis requires matching dataset types. Use New Analysis to switch." : "Correct import configuration first.")); return; }
    setBusy(true); setError("");
    if (!preview) { setProgress(null); setAnalyzing(true); }
    try {
      const value = await browserUpload(items.map(i => i.file), items.map(i => ({ ...i.options, authorized, dataset })), preview, fetch, mode, preview ? undefined : setProgress);
      if ("previews" in value) setPreviews(value.previews);
      else { setResult(value); setHasDataset(true); setCurrentType(value.report.dataset?.type ?? datasetType); onComplete(value.report); setItems([]); setAuthorized(false); setPreviews([]); }
    } catch (e) { setError(e instanceof Error ? e.message : "Unable to process upload."); }
    finally { setBusy(false); setAnalyzing(false); }
  }
  return <section id="manual-upload" className="voc-panel voc-import" aria-busy={busy}>
    <h2>Upload customer feedback CSVs</h2><p>Choose or drop up to 10 CSVs, 5 MiB per upload batch. New Analysis replaces the current dataset; Combined Analysis adds to it. Changes commit only after success. Up to {MAX_ROWS.toLocaleString()} records per session.</p>
    <fieldset disabled={busy || externalBusy}><legend>Files and import configuration</legend>
      <label>Dataset type — required<select aria-label="Dataset type" required value={datasetType} onChange={e => { setDatasetType(e.target.value as typeof datasetType); setPreviews([]); setProgress(null); }}><option value="" disabled>Choose a dataset type</option><option value="real">User-provided customer reviews</option><option value="synthetic">Synthetic Data</option></select></label>
      <p>Confirm your processing rights before uploading. Restricted datasets remain unavailable.</p>
      {datasetError && <p className="voc-import-field-error">{datasetError}</p>}
      {incompatible && <p role="alert" className="voc-error">Real and synthetic datasets cannot be combined. Choose matching data or use New Analysis to switch type.</p>}
      <label>Analysis mode <select value={mode} onChange={e => setMode(e.target.value as "new" | "combined")}><option value="new">New Analysis</option><option value="combined" disabled={!hasDataset}>Combined Analysis</option></select></label>
      {!hasDataset && <p>Run a successful New Analysis in this session before combining datasets.</p>}
      <div className="voc-import-drop" onDragOver={e => e.preventDefault()} onDrop={async e => { e.preventDefault(); if (!busy) await select(Array.from(e.dataTransfer.files)); }}><strong>Drag and drop CSV files here</strong><p>or choose downloaded files from your device</p><input aria-label="Choose customer feedback CSV files" type="file" multiple accept=".csv,text/csv" onChange={async e => { const files = Array.from(e.target.files ?? []); e.target.value = ""; await select(files); }} /></div>
      <div className="voc-import-actions"><span>{items.length} selected file{items.length === 1 ? "" : "s"}</span><button className="voc-button voc-secondary" onClick={() => { setItems([]); setPreviews([]); setError(""); }}>Clear selected files</button></div>
      {items.map(({ file, options }, index) => <fieldset className="voc-import-card" key={index}><legend>File {index + 1}: {file.name} ({file.size.toLocaleString()} bytes)</legend>
        <button className="voc-button voc-secondary" onClick={() => { setItems(items.filter((_, i) => i !== index)); setPreviews([]); }}>Remove file</button>
        <p className="voc-import-source">Source: <strong>{options.source || "Enter a source in Advanced Configuration"}</strong><small>Filename label only; platform identity and licensing are not inferred.</small></p>
        <details className="voc-import-advanced"><summary>Advanced Configuration <span>Optional source, encoding, ratings and timestamp overrides</span></summary><p>Standard columns and complete ISO timestamps with timezone are automatic. Override only known formats.</p><div className="voc-import-grid"><label>Source identifier <span className="voc-import-required">Required</span><input required maxLength={200} placeholder="synthetic-uc-250" value={options.source} aria-invalid={!!configurationErrors(options).source} aria-describedby={`source-help-${index}`} onChange={e => update(index, { source: e.target.value })} /><small id={`source-help-${index}`}>A name you provide for this data source, without leading or trailing spaces.</small>{configurationErrors(options).source && <span className="voc-import-field-error">{configurationErrors(options).source}</span>}</label>
        <label>Encoding <select value={options.encoding} onChange={e => { update(index, { encoding: e.target.value }); setPreviews([]); }}><option value="utf-8-sig">UTF-8 / UTF-8 BOM</option><option value="windows-1252">Windows-1252</option></select></label>
        <label>Rating scale minimum <input inputMode="decimal" placeholder="Known minimum, e.g. 1" value={options.rating_scale?.[0] ?? ""} onChange={e => { const scale: [string, string] = [e.target.value, options.rating_scale?.[1] ?? ""]; update(index, { rating_scale: scale.some(Boolean) ? scale : undefined }); }} /></label>
        <label>Rating scale maximum <input inputMode="decimal" placeholder="Known maximum, e.g. 5" value={options.rating_scale?.[1] ?? ""} onChange={e => { const scale: [string, string] = [options.rating_scale?.[0] ?? "", e.target.value]; update(index, { rating_scale: scale.some(Boolean) ? scale : undefined }); }} /></label>
        <label>Date format (Python strptime) <input placeholder="%Y-%m-%dT%H:%M:%S%z" value={options.date_format ?? ""} onChange={e => update(index, { date_format: e.target.value || undefined })} /></label>
        <label>Timezone offset, only when missing in timestamp <input placeholder="+05:30" value={options.timezone_offset ?? ""} onChange={e => update(index, { timezone_offset: e.target.value || undefined })} /></label>
        <label>Optional declared role<select value={options.customer_role ?? "unknown"} onChange={e => update(index, { customer_role: e.target.value as ImportOptions["customer_role"] })}><option value="unknown">Unknown</option><option value="customer">Customer</option><option value="service_professional">Service professional</option></select></label>
        <label>Optional role column<input value={options.role_column ?? ""} onChange={e => update(index, { role_column: e.target.value || undefined })} placeholder="Automatic customer_role / reviewer_role, or explicit column" /></label>
        <label>Role evidence reference<input maxLength={2000} value={options.role_evidence ?? ""} onChange={e => update(index, { role_evidence: e.target.value || undefined })} placeholder="Required for non-unknown role declarations" /></label>
        </div></details>{Object.entries(configurationErrors(options)).filter(([field]) => !["source", "authorized"].includes(field)).map(([field, message]) => <p className="voc-import-field-error" key={field}>{message}</p>)}
        {previews[index] && <><h3>CSV preview</h3><p>First three rows, email/phone redacted. Review every mapping before analysis.</p><div className="voc-import-table" tabIndex={0} role="region" aria-label={`CSV preview for file ${index + 1}`}><table><thead><tr>{previews[index].columns.map(c => <th scope="col" key={c}>{c}</th>)}</tr></thead><tbody>{previews[index].rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{cell}</td>)}</tr>)}</tbody></table></div>
          <details className="voc-import-advanced"><summary>Advanced Configuration: manual column mapping</summary><p>Unambiguous aliases are automatic. Select a column explicitly when several could match.</p><div className="voc-import-table"><table><thead><tr><th scope="col">Feedback field</th><th scope="col">CSV column</th></tr></thead><tbody>{fields.map(field => <tr key={field}><th scope="row">{field === "original_text" ? "Review text (required)" : field.replaceAll("_", " ")}</th><td><select aria-label={`File ${index + 1} mapping for ${field}`} value={options.mapping[field] === null ? "__ignore" : options.mapping[field] ?? "__auto"} onChange={e => { const mapping = { ...options.mapping }; if (e.target.value === "__auto") delete mapping[field]; else mapping[field] = e.target.value === "__ignore" ? null : e.target.value; update(index, { mapping }); }}><option value="__auto">Automatic — unambiguous alias</option><option value="__ignore">Ignore / unknown</option>{previews[index].columns.map(c => <option key={c} value={c}>{c}</option>)}</select></td></tr>)}</tbody></table></div></details></>}
      </fieldset>)}
      <label className="voc-import-authorize"><input type="checkbox" required checked={authorized} onChange={e => setAuthorized(e.target.checked)} /><span>I confirm that I am authorized to upload and analyze this dataset.</span></label>
      <div className="voc-import-actions"><button className="voc-button voc-secondary" disabled={!items.length || invalid} onClick={() => run(true)}>Preview Columns</button><button className="voc-button" disabled={!items.length || invalid} onClick={() => run(false)}>Run Analysis</button></div>
      {invalid && <p className="voc-import-hint">Choose a dataset type, confirm authorization and resolve any file configuration errors.</p>}
    </fieldset>
    <p>Date-only and unknown-timezone records are preserved at their recorded precision and excluded from exact-instant trends. For 2/25/2022 13:28, supply format %m/%d/%Y %H:%M without inventing a timezone.</p>
    {(progress || analyzing) && <ProcessingProgress progress={progress} active={analyzing} dataset={dataset} />}
    {analyzing && progress?.status === "processing" && <button className="voc-button voc-secondary" onClick={async () => { try { const response = await fetch("/api/demo/progress", { method: "DELETE" }); if (!response.ok) setError("Unable to cancel this run."); } catch { setError("Unable to reach the cancellation endpoint."); } }}>Cancel processing</button>}
    {busy && <p className="voc-notice" role="status">Processing locally… The previous successful report remains available. </p>}
    {error && <p className="voc-error" role="alert">{error} Previous successful results are retained.</p>}
    {result && !busy && !error && <p className="voc-success" role="status">Analysis complete: {analyzedCount(result.report)} reviews analyzed.</p>}
    <button className="voc-button voc-secondary" disabled={busy || externalBusy} onClick={async () => { try { const response = await fetch("/api/demo/session", { method: "DELETE" }); if (response.ok || response.status === 401) { setError(""); setResult(null); setHasDataset(false); setCurrentType(null); setDatasetType(""); setAuthorized(false); setMode("new"); setProgress(null); setAnalyzing(false); onReset(); } else setError("Session reset failed."); } catch { setError("Unable to reach the session server."); } }}>Clear session</button>
    {result && <><h3>Current analysis: {result.import.mode === "combined" ? "Combined Analysis" : "New Analysis"}</h3><p>{result.import.previous_accepted} previous accepted records · {result.import.counts.uploaded} newly uploaded records in {result.import.files} files · {result.import.counts.accepted} newly accepted unique records · {result.import.counts.duplicate} latest-upload duplicates · {result.import.counts.rejected} latest-upload rejections · {analyzedCount(result.report)} total analyzed records.</p>
      <details><summary>Source breakdown</summary><p>Unique records linked to each source. A record reported by several sources appears under each; source counts are not additive.</p>{Object.entries(result.import.source_breakdown).map(([source, count]) => <p key={source}>{source}: {count}</p>)}</details>
      <details><summary>Historical import statistics for this dataset</summary>{result.import.history.map((entry, index) => <p key={index}>Import {index + 1}: {entry.files} files · {entry.counts.uploaded} uploaded · {entry.counts.accepted} newly accepted · {entry.counts.duplicate} duplicate · {entry.counts.rejected} rejected.</p>)}</details>
      <p>Measured Python processing: {result.report.performance.wall_seconds.toFixed(3)} seconds.</p>
      <details><summary>Import rejection reasons</summary>{summarizeRejections(result.import.outcomes).map(group => <p key={group.reason}>{group.count} rows: {group.message}</p>)}</details>
      {result.report.storage === "session-v1" ? <EvidenceRecords key={result.report.revision} report={result.report} /> : <details><summary>Source provenance and classifications</summary>{result.import.provenance.map((p, i) => <p key={i}>Source {p.source} · file {p.file}, row {p.row} · SHA256 {p.sha256} · time precision {p.date_precision} · review {p.engine_record_id} · complaints {JSON.stringify(result.report.analysis.records.find(r => r.record_id === p.engine_record_id)?.complaints ?? {})}</p>)}</details>}
    </>}
  </section>;
}


