import { realOnlyMode } from "../../../../lib/demo/real-only.ts";
import path from "node:path";
import { readFile, writeFile, stat } from "node:fs/promises";
import { gunzipSync } from "node:zlib";
import { localDemoAllowed, localReply } from "../../../../lib/demo/local.ts";
import { GuestError, guestSessions, INPUT_BYTES, RESULT_BYTES, EXPANDED_BYTES, sessionId } from "../../../../lib/demo/sessions.ts";
import { boundedUpload, executeGuest, withGuestDirectory } from "../../../../lib/demo/resources.ts";
import { isReport, isDashboard } from "../../../../lib/demo/report.ts";
import { validateDataset } from "../../../../lib/demo/dataset.ts";
import { authorizeDatasetBytes, resolveDatasetAuthorization } from "../../../../lib/demo/dataset-authorization.ts";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!localDemoAllowed(request)) return localReply({ error: "Local demo access only." }, 403);
  try {
    const id = sessionId(request); guestSessions.read(id);
    const preview = new URL(request.url).searchParams.get("preview") === "true";
    const compact = !preview && request.headers.get("x-voc-result") === "compact-v1";
    const mode = new URL(request.url).searchParams.get("mode") ?? "new";
    if (mode !== "new" && mode !== "combined") throw new GuestError("Invalid analysis mode.");
    const result = await guestSessions.run(id, signal => withGuestDirectory(async directory => {
      const runId = guestSessions.progress(id)?.runId;
      const progress = (stage: string, status: string, processed: number | null = null, total: number | null = null) => { if (!preview && runId) guestSessions.event(id, runId, { stage, status, processed, total }); };
      if (mode === "combined" && !preview) {
        const previous = guestSessions.normalized(id);
        const previousArchive = guestSessions.archive(id);
        const saved = guestSessions.read(id).result;
        if (!previous?.length) throw new GuestError("This session has no normalized dataset to combine. Run New Analysis in this session first. The previous report has been preserved.", 409, "COMBINED_DATASET_MISSING");
        if (!previousArchive && !saved?.import?.deduplication_keys) throw new GuestError("This session is missing the import metadata required for safe combination. Run New Analysis to restore it. The previous report has been preserved.", 409, "COMBINED_METADATA_MISSING");
        for (const source of saved?.report?.dataset?.sources ?? []) {
          if (source.sha256) resolveDatasetAuthorization(source.sha256, saved.report.dataset!.type);
          if (source.lifecycle_status === "approved_for_research") {
            throw new GuestError("This dataset is restricted to research use.", 403, "DATASET_SCOPE_RESTRICTED");
          }
        }
        await writeFile(path.join(directory, "previous.csv"), previous);
        if (previousArchive) await writeFile(path.join(directory, "previous_details.gz"), previousArchive);
        else await writeFile(path.join(directory, "previous.json"), JSON.stringify(saved.import));
      }
      const body = await boundedUpload(request, INPUT_BYTES + 65536, signal);
      const files = body.getAll("files"); const options = body.get("options");
      if (!files.length || files.length > 10 || typeof options !== "string" || Buffer.byteLength(options) > 32768) throw new GuestError("Supply 1–10 CSV files and bounded import configuration.");
      let config: unknown;
      try { config = JSON.parse(options); } catch { throw new GuestError("Invalid import configuration."); }
      if (!Array.isArray(config) || config.length !== files.length || config.some(c => !c || c.authorized !== true)) throw new GuestError("Explicit import authorization required.", 403);
      try { config = config.map(c => ({ ...c, dataset: validateDataset(c.dataset), preserve_partial_dates: true, language_guard: true })); }
      catch (error) { throw new GuestError(error instanceof Error ? error.message : "Invalid dataset declaration.", 400, "DATASET_TYPE_REQUIRED"); }
      const configs = config as { dataset: import("../../../../lib/demo/dataset.ts").DatasetDeclaration; customer_role?: string; role_column?: string; role_evidence?: string }[];
      if (realOnlyMode() && configs.some(c => c.dataset.type !== "real")) throw new GuestError("Production accepts authorized real-review CSVs only.", 403, "REAL_DATA_REQUIRED");
      const types = new Set(configs.map(c => c.dataset.type));
      if (types.size !== 1) throw new GuestError("Real and synthetic data cannot be combined in one upload.", 409, "DATASET_TYPE_MISMATCH");
      if (mode === "combined" && !preview && guestSessions.read(id).datasetType !== configs[0].dataset.type) throw new GuestError("Combined Analysis requires the same dataset type as the current session. Use New Analysis to switch types; legacy untyped sessions also require New Analysis.", 409, "DATASET_TYPE_MISMATCH");
      if (configs.some(c => (c.customer_role !== undefined && !["customer", "service_professional", "unknown"].includes(c.customer_role)) || (c.role_column !== undefined && (typeof c.role_column !== "string" || c.role_column.length > 200)) || (c.role_evidence !== undefined && (typeof c.role_evidence !== "string" || c.role_evidence.length > 2000)))) throw new GuestError("Invalid customer-role metadata.");
      if (Buffer.byteLength(JSON.stringify(config)) > 32768) throw new GuestError("Import configuration exceeds its limit.", 413);
      let bytes = 0;
      for (const [index, file] of files.entries()) {
        if (!(file instanceof File) || !file.name.toLowerCase().endsWith(".csv") || !file.size) throw new GuestError("Choose non-empty CSV files.");
        bytes += file.size;
        if (bytes > INPUT_BYTES) throw new GuestError("Aggregate CSV content exceeds 5 MiB.", 413);
        const data = Buffer.from(await file.arrayBuffer());
        configs[index].dataset = authorizeDatasetBytes(data, configs[index].dataset.type);
        await writeFile(path.join(directory, `input-${index}.csv`), data);
      }
      await writeFile(path.join(directory, "config.json"), JSON.stringify(config));
      progress("upload", "completed");
      const output = path.join(directory, "output.json");
      await executeGuest(process.env.VOC_PYTHON_PATH || "python", ["-m", "engine.ingestion.browser", directory, "--mode", mode, ...(preview ? ["--preview"] : []), ...(compact ? ["--compact"] : [])], path.resolve(process.cwd(), ".."), output, guestSessions.limits.timeout, signal, value => { if (!preview && runId) guestSessions.event(id, runId, value); });
      progress("validation", "processing");
      if ((await stat(output)).size > INPUT_BYTES) throw new GuestError("Result exceeds 5 MiB.", 413);
      const value = JSON.parse(await readFile(output, "utf8"));
      if (value.error) throw new Response(JSON.stringify(value), { status: 422, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
      let archive: Buffer | undefined;
      if (compact) {
        const archivePath = path.join(directory, "details.gz");
        if ((await stat(archivePath)).size + Buffer.byteLength(JSON.stringify(value)) > RESULT_BYTES) throw new GuestError("Retained result exceeds 8 MiB.", 413);
        archive = await readFile(archivePath);
        const full = JSON.parse(gunzipSync(archive, { maxOutputLength: EXPANDED_BYTES }).toString("utf8"));
        if (!isReport(full.report) || !isDashboard(value.report)) throw new GuestError("Generated report failed evidence validation.", 422);
      } else if (!preview && !isReport(value.report)) throw new GuestError("Generated report failed evidence validation.", 422);
      const normalized = preview ? Buffer.alloc(0) : await readFile(path.join(directory, "normalized.csv"));
      progress("validation", "completed");
      return { normalized, result: value, archive };
    }), !preview);
    return localReply(result);
  } catch (error) {
    if (error instanceof Response) return error;
    return localReply({ error: error instanceof GuestError ? error.message : error instanceof RangeError ? "Upload exceeds request limit." : "Upload processing failed. Check CSV configuration and local Python.", ...(error instanceof GuestError && error.code ? { code: error.code } : {}) }, error instanceof GuestError ? error.status : error instanceof RangeError ? 413 : 422);
  }
}
