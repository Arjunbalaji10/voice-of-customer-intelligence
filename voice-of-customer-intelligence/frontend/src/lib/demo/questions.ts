import { CLIENT_MS } from "./capacity.ts";
import type { DatasetContext } from "./dataset.ts";
export type Answer = {
  research?: import("../server/research-rag.ts").Research;
  generation?: {provider:"local"|"groq";reason:string;model?:string;usage:{inputTokens:number;outputTokens:number;totalTokens:number}|null;retrievalMs:number;llmMs:number;totalMs:number;evidenceCount:number;citationValidation:string};
  dataset?: Omit<DatasetContext, "sources">;
  question_id: string; revision: string; timestamp: string; question: string; status: "answered" | "insufficient_evidence";
  summary: string; metrics: Record<string, number | Record<string, number>>;
  evidence: { record_id: string; quote: string; sources: string[] }[];
  clusters: { cluster_id: string; label: string }[];
  recommendations: { cluster_id: string; action: string; evidence_record_ids: string[]; requires_human_review: boolean }[];
  sources: string[]; date_range: { start: string | null; end: string | null; undated_records: number; scope: string };
  limitations: string[]; method: string;
};
export type QuestionState = { revision: string | null; snapshotId: string | null; dataset?: DatasetContext | null; entries: Answer[] };
export function validateQuestion(question: string) {
  if (!question.trim() || Array.from(question).length > 500 || BufferSafeBytes(question) > 2000) throw new Error("Enter a question between 1 and 500 characters.");
}
function BufferSafeBytes(text: string) { return new TextEncoder().encode(text).length; }
export async function questionRequest(body: unknown, fetcher: typeof fetch = fetch) {
  const response = await fetcher("/api/demo/questions", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(CLIENT_MS) });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error ?? "Question request failed.");
  return value;
}
