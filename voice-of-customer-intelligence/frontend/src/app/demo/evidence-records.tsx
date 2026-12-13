"use client";
import { datasetLabel } from "../../lib/demo/dataset";
import { useState } from "react";
import type { Report } from "../../lib/demo/report";
import { evidencePage } from "../../lib/demo/session-data";
export default function EvidenceRecords({ report }: { report: Report }) {
  const [page, setPage] = useState<Awaited<ReturnType<typeof evidencePage>> | null>(null);
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function load(offset: number) {
    setBusy(true); setError("");
    try { setPage(await evidencePage(report, offset)); } catch (e) { setError(e instanceof Error ? e.message : "Unable to retrieve evidence."); } finally { setBusy(false); }
  }
  if (report.storage !== "session-v1") return null;
  return <section className="voc-panel"><p>{datasetLabel(report.dataset)}</p><h3>Detailed reviews and source provenance</h3><p>Retrieve ten complete redacted records at a time from this temporary session.</p>
    <button className="voc-button voc-secondary" disabled={busy} onClick={() => { void load(0); }}>Read review records</button>
    {page && <><p>Records {page.offset + 1}–{page.offset + page.records.length} of {page.total}</p>{page.records.map(r => <details key={r.record_id}><summary>Review {r.record_id}</summary><p>{r.model_input}</p><p>Recorded source date: {r.review_date?.original ?? "Unknown"} · precision: {r.review_date?.precision ?? "unknown"} · timezone: {r.review_date?.timezone ?? "unknown"} · declared role: {r.customer_role ?? "unknown"}</p><p>Complaints: {JSON.stringify(r.complaints)}</p>{page.provenance.filter(p => p.engine_record_id === r.record_id).map((p, i) => <p key={i}>Source {p.source} · file {p.file}, row {p.row} · SHA256 {p.sha256} · date precision {p.date_precision}</p>)}</details>)}
      <button disabled={busy || page.offset === 0} onClick={() => { void load(Math.max(0, page.offset - 10)); }}>Previous ten</button><button disabled={busy || page.next === null} onClick={() => { if (page.next !== null) void load(page.next); }}>Next ten</button></>}
    {busy && <p role="status">Retrieving evidence…</p>}{error && <p role="alert" className="voc-error">{error}</p>}
  </section>;
}
