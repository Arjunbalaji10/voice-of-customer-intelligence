import { CLIENT_MS } from "./capacity.ts";
import type { Report } from "./report.ts";

type Evidence = { record_id: string; quote: string };
export function painPointQuotes(record: Report["analysis"]["records"][number]): string[] {
  const points = "pain_points" in record ? record.pain_points : undefined;
  if (!Array.isArray(points)) return [];
  const characters = Array.from(record.model_input);
  const quotes = new Set<string>();
  for (const point of points) {
    if (!point || typeof point.quote !== "string" || !point.quote ||
        !Number.isInteger(point.start) || !Number.isInteger(point.end) ||
        point.start < 0 || point.end <= point.start || point.end > characters.length ||
        characters.slice(point.start, point.end).join("") !== point.quote) continue;
    if (record.complaints?.aspects.some(parent => {
      if (!parent || typeof parent !== "object") return false;
      const span = parent as Record<string, unknown>;
      return span.label === point.label && typeof span.start === "number" && typeof span.end === "number" &&
        Number.isInteger(span.start) && Number.isInteger(span.end) && span.start >= 0 &&
        span.start <= point.start && point.end <= span.end && span.end <= characters.length &&
        characters.slice(span.start, span.end).join("") === span.quote;
    })) quotes.add(point.quote);
  }
  return [...quotes];
}
export type SearchHit = Evidence & { record?: Report["analysis"]["records"][number] } & (
  | { method: "semantic"; similarity: number }
  | { method: "exact_word" | "lexical"; similarity?: never }
);
export function validHits(value: unknown, report: Report, complaintsOnly: boolean): value is SearchHit[] {
  if (!Array.isArray(value) || value.length > 8) return false;
  const seen = new Set<string>();
  return value.every(hit => {
    if (!hit || typeof hit !== "object" || typeof hit.record_id !== "string" || seen.has(hit.record_id) ||
        typeof hit.quote !== "string" || !hit.quote) return false;
    if (hit.method === "semantic") {
      if (typeof hit.similarity !== "number" || !Number.isFinite(hit.similarity) || hit.similarity < .5 || hit.similarity > 1.000001) return false;
    } else if ((hit.method !== "exact_word" && hit.method !== "lexical") || "similarity" in hit) return false;
    seen.add(hit.record_id);
    const record = report.analysis.records.find(r => r.record_id === hit.record_id);
    return !!record && record.model_input.includes(hit.quote) && (!complaintsOnly || !!record.complaints?.aspects.length);
  });
}
export async function searchFeedback(report: Report, query: string, complaintsOnly: boolean, fetcher: typeof fetch = fetch): Promise<SearchHit[]> {
  if (!query.trim() || query.length > 500) throw new Error("Enter a question between 1 and 500 characters.");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_MS);
  try {
    let response: Response;
    try { response = await fetcher(report.storage === "session-v1" ? "/api/demo/query" : "/api/demo/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(report.storage === "session-v1" ? { revision: report.revision, query: query.trim(), complaints_only: complaintsOnly } : { report, query: query.trim(), complaints_only: complaintsOnly }), signal: controller.signal }); }
    catch { throw new Error(controller.signal.aborted ? "Search timed out. Please try again." : "Unable to reach the local search server."); }
    if (!response.ok) throw new Error(response.status === 429 ? "Another search is running. Try again shortly." : response.status === 403 ? "Search is available only on the enabled localhost demo." : "Search failed. Reanalyze the synthetic CSV with the current engine and check local Python configuration.");
    let value: unknown;
    try { value = await response.json(); } catch { throw new Error("The search response could not be read."); }
    const result = value as { hits: unknown; revision?: string; records?: Report["analysis"]["records"] };
    if (report.storage === "session-v1" && (result?.revision !== report.revision || !Array.isArray(result.records) || result.records.length > 8)) throw new Error("Search revision or evidence records changed.");
    const validationReport = report.storage === "session-v1" ? { ...report, analysis: { ...report.analysis, records: result.records! } } : report;
    if (!value || typeof value !== "object" || !("hits" in value) || !validHits(value.hits, validationReport, complaintsOnly)) throw new Error("Search results failed evidence validation.");
    return value.hits.map(hit => report.storage === "session-v1" ? { ...hit, record: result.records!.find(r => r.record_id === hit.record_id) } : hit);
  } finally { clearTimeout(timer); }
}
