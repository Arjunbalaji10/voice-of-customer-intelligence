import { CLIENT_MS, INPUT_BYTES } from "./capacity.ts";
import { isReport, type Report } from "./report.ts";

export const MAX_FILE_BYTES = INPUT_BYTES;
export function validateFile(file: File, kind: "csv" | "json") {
  if (!file.name.toLowerCase().endsWith(`.${kind}`)) throw new Error(`Please select a ${kind.toUpperCase()} file.`);
  if (!file.size || file.size > MAX_FILE_BYTES) throw new Error("Choose a non-empty file up to 5 MiB.");
}
export async function readJSON(file: File): Promise<Report> {
  validateFile(file, "json");
  let value: unknown;
  try { value = JSON.parse(await file.text()); }
  catch { throw new Error("Unable to read this JSON report."); }
  if (!isReport(value)) throw new Error("This file is not a supported, evidence-linked pipeline report.");
  return value;
}
export async function uploadCSV(file: File, fetcher: typeof fetch = fetch, declaration?: { type: "synthetic"; authorized: boolean }): Promise<Report> {
  validateFile(file, "csv");
  if (declaration?.type !== "synthetic" || declaration.authorized !== true) throw new Error("Select synthetic test data and confirm authorization, or use CSV Upload for real reviews.");
  const body = new FormData();
  body.append("file", file);
  body.append("dataset_type", declaration.type);
  body.append("authorized", "true");
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_MS);
  try {
    let response: Response;
    try { response = await fetcher("/api/demo/analyze", { method: "POST", body, signal: controller.signal }); }
    catch { throw new Error(controller.signal.aborted ? "Analysis timed out. Try again after the current run finishes." : "Unable to reach the local analysis server. Check that it is running."); }
    if (!response.ok) {
      const errors: Record<number, string> = {
        400: "Choose a valid, non-empty CSV file.", 403: "CSV analysis requires VOC_LOCAL_DEMO=true and http://localhost:3000 or http://127.0.0.1:3000.",
        413: "The upload or generated report exceeds the local demo size limit.", 429: "Another analysis is running. Wait a moment and try again.",
        422: "Analysis failed. Check the CSV format and local Python configuration.",
      };
      throw new Error(errors[response.status] ?? "The local analysis server could not complete this request.");
    }
    let value: unknown;
    try { value = await response.json(); } catch { throw new Error("The server returned an unreadable report."); }
    if (!isReport(value)) throw new Error("The generated report failed evidence-linked validation.");
    return value;
  } finally { clearTimeout(timer); }
}

export async function loadSample(fetcher: typeof fetch = fetch): Promise<Report> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), CLIENT_MS);
  try {
    let response: Response;
    try { response = await fetcher("/api/demo/sample", { method: "POST", signal: controller.signal }); }
    catch { throw new Error(controller.signal.aborted ? "Sample analysis timed out. Try again." : "Unable to reach the local sample server."); }
    if (!response.ok) throw new Error(response.status === 429 ? "Another analysis is running. Try again shortly." : "Sample analysis failed. Enable the localhost demo and check the local Python configuration.");
    const value: unknown = await response.json();
    if (!isReport(value)) throw new Error("The sample report failed evidence-linked validation.");
    return value;
  } finally { clearTimeout(timer); }
}
