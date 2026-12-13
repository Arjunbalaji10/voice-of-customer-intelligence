import { filterClusters, type Report } from "./report.ts";
import { datasetLabel } from "./dataset.ts";

export function trendPercent(count: number, denominator: number): number | null {
  return denominator > 0 ? count / denominator * 100 : null;
}
export function trendComparison(trend: Report["discovery"]["clusters"][number]["trend"]) {
  const recent = trendPercent(trend.recent_count, trend.recent_denominator);
  const prior = trendPercent(trend.prior_count, trend.prior_denominator);
  return { recent, prior, change: recent === null || prior === null ? null : recent - prior };
}
export function executiveSummary(report: Report) {
  const priorities = filterClusters(report, "", "complaints", "complaints");
  return {
    highest: priorities[0] ?? null,
    emerging: priorities.filter(c => c.trend.emerging_candidate),
    actions: priorities.filter(c => c.recommendation).slice(0, 3),
  };
}
// Quote every field and neutralize formula triggers, including after leading
// whitespace/control characters. Quoting alone does not prevent spreadsheet formulas.
export function csvCell(value: unknown): string {
  let text = String(value ?? "");
  if (/^[\s\u0000-\u001f\u007f-\u009f]*[=+\-@]/u.test(text) || /^[\t\r\n]/u.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
export function issueSummaryCSV(report: Report): string {
  const rows: unknown[][] = [["Issue", "Related feedback", "Complaints", "Recent complaints", "Recent eligible records", "Recent complaint percent", "Prior complaints", "Prior eligible records", "Prior complaint percent", "Change (percentage points)", "Trend status", "Emerging candidate (review required)", "Proposed action (human review required)", "Evidence record IDs", "Representative feedback", "Frequency scope"]];
  for (const c of filterClusters(report, "", "all", "complaints")) {
    const trend = trendComparison(c.trend);
    rows.push([c.label, c.frequency, c.complaint_count, c.trend.recent_count, c.trend.recent_denominator, trend.recent?.toFixed(2) ?? "Unavailable", c.trend.prior_count, c.trend.prior_denominator, trend.prior?.toFixed(2) ?? "Unavailable", trend.change?.toFixed(2) ?? "Unavailable", c.trend.status, c.trend.emerging_candidate ? "Yes" : "No", c.recommendation?.action ?? "Insufficient complaint support for a proposed action", c.recommendation?.evidence_record_ids.join("; ") ?? "", c.representative_feedback.map(e => `${e.record_id}: ${e.quote}`).join("\n"), report.discovery.frequency_scope]);
  }
  if (report.dataset) {
    if (rows.length === 1) rows.push(["No discovered issues", ...Array(rows[0].length - 1).fill("")]);
    rows[0].push("Dataset type", "Evidence status", "Source labels (up to 10; full provenance in JSON)", "Recorded source date range", "Declared role coverage", "Dataset limitations");
    const labels = [...new Set(report.dataset.sources.map(s => s.source))];
    for (const row of rows.slice(1)) row.push(report.dataset.type, datasetLabel(report.dataset), labels.slice(0, 10).join("; ") + (labels.length > 10 ? `; ${labels.length - 10} more source labels in JSON` : ""), `${report.dataset.date_coverage.start ?? "Unknown"} to ${report.dataset.date_coverage.end ?? "Unknown"}; ${report.dataset.date_coverage.scope}`, JSON.stringify(report.dataset.role_coverage), report.dataset.limitations.join(" "));
  }
  return "\uFEFF" + rows.map(row => row.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
export function reportJSON(report: Report): string { if (report.storage === "session-v1") throw new Error("Retrieve the complete session report before JSON export."); return JSON.stringify(report, null, 2); }
export function downloadReport(report: Report, kind: "json" | "csv") {
  const url = URL.createObjectURL(new Blob([kind === "json" ? reportJSON(report) : issueSummaryCSV(report)], { type: kind === "json" ? "application/json;charset=utf-8" : "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url; link.download = kind === "json" ? "voc-report.json" : "voc-issue-summary.csv";
  document.body.appendChild(link); link.click(); link.remove();
  // Allow the browser to begin consuming the Blob before revoking its URL.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
