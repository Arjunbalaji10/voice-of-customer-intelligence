export { MAX_ROWS } from "./capacity.ts";
import { CLIENT_MS, INPUT_BYTES } from "./capacity.ts";
import { isDashboard, type Report } from "./report.ts";
import type { RunProgress } from "./progress.ts";
import { validateDataset, type DatasetDeclaration } from "./dataset.ts";
export type ImportOptions = { dataset?: DatasetDeclaration; customer_role?: "customer" | "service_professional" | "unknown"; role_column?: string; role_evidence?: string; source: string; authorized: boolean; encoding: string; mapping: Record<string, string | null>; rating_scale?: [string, string]; date_format?: string; timezone_offset?: string };
export type UploadResult = { report: Report; import: { mode: "new" | "combined"; previous_accepted: number; source_breakdown: Record<string, number>; history: { files: number; counts: Record<string, number> }[]; files: number; counts: Record<string, number>; outcomes: { file: number; row: number; status: string; reason?: string }[]; provenance: { import_number?: number; file: number; source: string; sha256: string; row: number; engine_record_id: string; date_precision: string }[] } };
export type Preview = { columns: string[]; rows: string[][] };
export type SelectedFile = { file: File; options: ImportOptions; fingerprint: string };
export function initialOptions(file: File): ImportOptions {
  const stem = file.name.trim().replace(/\.csv$/i, "").trim();
  const source = /[\\/\x00-\x1f\x7f]/.test(stem) ? "" : Array.from(stem).slice(0, 200).join("").trim();
  return { source, authorized: false, encoding: "utf-8-sig", mapping: {} };
}
export async function appendSelectedFiles(current: SelectedFile[], files: File[]) {
  validateSelection(files);
  const items = [...current]; const warnings: string[] = [];
  for (const file of files) {
    const hash = await crypto.subtle.digest("SHA-256", await file.arrayBuffer());
    const fingerprint = Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, "0")).join("");
    if (items.some(item => item.fingerprint === fingerprint)) warnings.push(`${file.name}: identical file already selected; duplicate selection skipped.`);
    else items.push({ file, options: initialOptions(file), fingerprint });
  }
  validateSelection(items.map(item => item.file));
  return { items, warnings };
}
export function summarizeRejections(outcomes: { status?: string; reason?: string }[]) {
  const counts = new Map<string, number>();
  for (const item of outcomes) if (item.reason && (!item.status || item.status === "rejected")) counts.set(item.reason, (counts.get(item.reason) ?? 0) + 1);
  return [...counts].map(([reason, count]) => ({ reason, count, message: explainImportError(reason) }));
}
export function configurationErrors(options: ImportOptions): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!options.source) errors.source = "Enter a source identifier, for example synthetic-uc-250.";
  else if (options.source !== options.source.trim()) errors.source = "Remove spaces before and after the source identifier.";
  else if (Array.from(options.source).length > 200) errors.source = "Source identifier must be at most 200 characters.";
  if (!options.authorized) errors.authorized = "Confirm authorization to upload and analyze this dataset.";
  if (!["utf-8", "utf-8-sig", "cp1252", "windows-1252"].includes(options.encoding)) errors.encoding = "Choose a supported CSV encoding.";
  if (options.rating_scale) {
    const [low, high] = options.rating_scale;
    if (![low, high].every(v => v.length <= 32 && /^[+-]?[0-9]+(?:\.[0-9]{1,3})?$/.test(v)) || !(Number(low) > -100000 && Number(low) < Number(high) && Number(high) < 100000)) errors.rating_scale = "Enter both scale limits as numbers, with minimum below maximum (up to 3 decimal places).";
  }
  if (options.timezone_offset && (!/^[+-](?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(options.timezone_offset) || options.timezone_offset === "-00:00")) errors.timezone_offset = "Use a known offset such as +05:30 or +00:00.";
  if (options.date_format && (!["%Y", "%m", "%d"].every(t => options.date_format!.includes(t)) || options.date_format.includes("%H") !== options.date_format.includes("%M") || (options.date_format.includes("%S") && !options.date_format.includes("%H")) || (options.date_format.includes("%f") && !options.date_format.includes("%S")))) errors.date_format = "Include year, month and day; specify only the actually recorded time components.";
  if (options.customer_role && options.customer_role !== "unknown" && !options.role_evidence?.trim()) errors.role_evidence = "Provide supporting evidence before declaring a customer or service-professional role.";
  return errors;
}
export function serializeOptions(options: ImportOptions[]) {
  for (const [index, option] of options.entries()) {
    const errors = Object.values(configurationErrors(option));
    if (errors.length) throw new Error(`File ${index + 1}: ${errors.join(" ")}`);
  }
  return JSON.stringify(options);
}
export function explainImportError(code: string) {
  const explanations: Record<string, string> = {
    UNSUPPORTED_LANGUAGE_TRANSLATION_REQUIRED: "This feedback needs a supported local translation before English analysis.",
    SOURCE_INVALID: "Enter a source identifier for every file, without leading/trailing spaces (maximum 200 characters).",
    CSV_ENCODING: "This file could not be decoded. Check whether it uses UTF-8 or Windows-1252.",
    DATE_FORMAT_REQUIRED: "Set the recorded date format under Advanced Configuration, for example %m/%d/%Y %H:%M. Leave unknown timezones unset.",
    DATE_PRECISION_UNREPRESENTABLE: "The recorded date precision cannot be represented by this import path. Use CSV Upload to preserve partial dates.",
    INVALID_SOURCE_DATE: "A review date does not match the selected date format.",
    TIMEZONE_REQUIRED: "Leave unknown timezone offsets unset in CSV Upload; configure an offset only when documented.",
    RATING_SCALE_REQUIRED: "Set the known minimum and maximum rating scale under Advanced Configuration.",
    INVALID_RATING: "A rating is invalid or outside the configured scale.",
    NO_ELIGIBLE_RECORDS: "No reviews passed validation. Review the field settings and rejection reasons.",
    IMPORT_NOT_AUTHORIZED: "Confirm established import permission for every file.",
    CSV_HEADER: "The CSV column headers are missing or duplicated.",
    CSV_MALFORMED: "The CSV contains malformed quoting or row boundaries.",
  };
  if (code.startsWith("MAPPING_AMBIGUOUS")) return "Several columns match the same field. Choose a column explicitly in Column Mapping.";
  return explanations[code] ?? (/^[A-Z][A-Z_]+(?::.*)?$/.test(code) ? `The import could not be completed (${code}). Check the file format and field configuration.` : code);
}
let browserBootstrap: Promise<Response> | undefined;
export async function ensureGuestSession(fetcher: typeof fetch = fetch, signal?: AbortSignal, allowNew = true): Promise<Response> {
  if(typeof window!=="undefined" && fetcher===fetch && allowNew){
    if(!browserBootstrap)browserBootstrap=bootstrapSession(fetcher,signal,allowNew).finally(()=>{browserBootstrap=undefined;});
    return (await browserBootstrap).clone();
  }
  return bootstrapSession(fetcher,signal,allowNew);
}
async function bootstrapSession(fetcher: typeof fetch, signal?: AbortSignal, allowNew = true) {
  let response = await fetcher("/api/demo/session", { method: "POST", credentials: "same-origin", signal });
  // A 401 clears an obsolete cookie but never grants access to its old data.
  // Only New Analysis/bootstrap may then create an unrelated empty session.
  if (response.status === 401 && allowNew) response = await fetcher("/api/demo/session", { method: "POST", credentials: "same-origin", signal });
  return response;
}
export function validateSelection(files: File[]) {
  if (!files.length || files.length > 10) throw new Error("Choose 1–10 CSV files.");
  if (files.some(f => !f.name.toLowerCase().endsWith(".csv") || !f.size)) throw new Error("Choose non-empty CSV files.");
  if (files.reduce((n, f) => n + f.size, 0) > INPUT_BYTES) throw new Error("Combined CSV size must not exceed 5 MiB.");
}
export async function browserUpload(files: File[], options: ImportOptions[], preview = false, fetcher: typeof fetch = fetch, mode: "new" | "combined" = "new", onProgress?: (progress: RunProgress) => void): Promise<UploadResult | { previews: Preview[] }> {
  validateSelection(files);
  if (options.length !== files.length || options.some(o => !o.authorized)) throw new Error("Confirm authorization for every file before uploading.");
  const datasets = options.map(o => validateDataset(o.dataset));
  if (new Set(datasets.map(d => d.type)).size !== 1) throw new Error("Real and synthetic datasets cannot be mixed.");
  const serialized = serializeOptions(options);
  const controller = new AbortController(); const timer = setTimeout(() => controller.abort(), CLIENT_MS);
  let polling: ReturnType<typeof setInterval> | undefined;
  let busyPoll: Promise<void> | undefined;
  let baseline: string | undefined;
  const poll = () => {
    if (busyPoll) return busyPoll;
    busyPoll = (async () => {
      try {
        const response = await fetcher("/api/demo/progress", { method: "POST", signal: controller.signal });
        if (response.ok) { const value = await response.json(); if (value.progress && value.progress.runId !== baseline) onProgress?.(value.progress); }
      } catch { /* The upload response remains authoritative on network failure. */ }
    })().finally(() => { busyPoll = undefined; });
    return busyPoll;
  };
  try {
    const session = await ensureGuestSession(fetcher, controller.signal, mode === "new");
    if (!session.ok) throw new Error(session.status === 401 ? "Session expired. Reset the session before retrying." : "Guest session unavailable. Use the enabled localhost guest launcher.");
    if (!preview && onProgress) {
      const response = await fetcher("/api/demo/progress", { method: "POST", signal: controller.signal });
      if (response.ok) baseline = (await response.json()).progress?.runId;
      polling = setInterval(() => { void poll(); }, 250);
    }
    const body = new FormData(); files.forEach(f => body.append("files", f)); body.append("options", serialized);
    const response = await fetcher(`/api/demo/upload?mode=${mode}${preview ? "&preview=true" : ""}`, { method: "POST", headers: { "x-voc-result": "compact-v1" }, body, signal: controller.signal });
    const value = await response.json();
    if (!response.ok) {
      const reasons = summarizeRejections(value.import?.outcomes ?? []).map(group => `${group.count} rows: ${group.message}`).join(" ");
      throw new Error(`${explainImportError(value.error ?? "Upload failed")}${reasons ? ` ${reasons}` : ""}`);
    }
    if (preview ? !Array.isArray(value.previews) : !isDashboard(value.report)) throw new Error("Server result failed validation.");
    return value;
  } finally { if (polling) clearInterval(polling); if (onProgress && !preview) { await busyPoll; await poll(); } clearTimeout(timer); }
}
