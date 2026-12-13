import { RESULT_BYTES, EXPANDED_BYTES, CLIENT_MS } from "./capacity.ts";
import { isReport, type Report } from "./report.ts";
export async function sessionData(report: Report, body: Record<string, unknown>, fetcher: typeof fetch = fetch) {
  const response = await fetcher("/api/demo/data", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...body, revision: report.revision }), signal: AbortSignal.timeout(CLIENT_MS) });
  if (!response.ok) throw new Error((await response.json()).error ?? "Unable to retrieve session details.");
  return response;
}
export async function evidencePage(report: Report, offset = 0, fetcher: typeof fetch = fetch) {
  const value = await (await sessionData(report, { action: "records", offset, limit: 10 }, fetcher)).json();
  if (value.revision !== report.revision || !Array.isArray(value.records) || value.records.length > 10 || value.total !== report.analysis.record_count) throw new Error("Evidence page failed validation.");
  return value as { total: number; offset: number; next: number | null; records: Report["analysis"]["records"]; provenance: { source: string; engine_record_id: string; row: number; file: number; sha256: string; date_precision: string }[] };
}
export async function completeReport(report: Report, fetcher: typeof fetch = fetch): Promise<Report> {
  if (report.storage !== "session-v1") return report;
  const response = await sessionData(report, { action: "export" }, fetcher);
  // Server-owned compressed archive remains <=8 MiB. Expansion has the same
  // explicit 64 MiB guard as the server, before JSON parsing or Blob creation.
  const compressed = await response.arrayBuffer();
  if (compressed.byteLength > RESULT_BYTES) throw new Error("Archive exceeds its limit.");
  const stream = new Blob([compressed]).stream().pipeThrough(new DecompressionStream("gzip"));
  const reader = stream.getReader(); let bytes = 0; const chunks: Uint8Array[] = [];
  try {
    for (;;) { const value = await reader.read(); if (value.done) break; bytes += value.value.byteLength; if (bytes > EXPANDED_BYTES) { await reader.cancel(); throw new Error("Export expansion exceeds its limit."); } chunks.push(value.value); }
  } finally { reader.releaseLock(); }
  const full = JSON.parse(await new Blob(chunks as BlobPart[]).text());
  if (!isReport(full.report) || full.report.discovery.snapshot_id !== (report.discovery as { snapshot_id?: string }).snapshot_id) throw new Error("Export failed complete report validation.");
  return full.report;
}
