import { readFile, stat, realpath } from "node:fs/promises";
import { createHash } from "node:crypto";
import path from "node:path";
import { POST as upload } from "../upload/route.ts";
import { localDemoAllowed, localReply, boundedJSON } from "../../../../lib/demo/local.ts";

import { authorizeDatasetBytes } from "../../../../lib/demo/dataset-authorization.ts";
import { GuestError, guestSessions, sessionId } from "../../../../lib/demo/sessions.ts";
import { INPUT_BYTES } from "../../../../lib/demo/capacity.ts";

export const runtime = "nodejs";
const sources = ["google_play", "reddit", "youtube", "quora"] as const;
type Fixture = { source: string; id: string; text: string; language: string; date: string | null };
const cell = (value: string) => '"' + value.replaceAll('"', '""') + '"';

export async function POST(request: Request) {
  if (!localDemoAllowed(request)) return localReply({ error: "Local demo access only." }, 403);
  try {
    const input = await boundedJSON(request, 4096) as { selection?: string; sources?: string[]; mode?: string; refresh?: boolean };
    if (!input || !["baseline", "journey", "real"].includes(input.selection ?? "") || !["new", "combined"].includes(input.mode ?? "")) {
      return localReply({ error: "Select an available synthetic dataset and analysis mode." }, 400);
    }
    const id = sessionId(request);
    guestSessions.read(id);
    const directory = path.resolve(process.cwd(), "../fixtures/synthetic");
    const form = new FormData();
    const fingerprints: unknown[] = [];
    const options: { source: string; authorized: boolean; dataset: { type: "synthetic" | "real" }; encoding: string; mapping: Record<string, string> }[] = [];
    const add = (source: string, csv: string | Uint8Array<ArrayBuffer>, type: "synthetic" | "real" = "synthetic") => {
      const bytes = typeof csv === "string" ? new TextEncoder().encode(csv) : csv;
      fingerprints.push([source, authorizeDatasetBytes(bytes, type)]);
      form.append("files", new File([csv], source + ".csv"));
      options.push({ source, authorized: true, dataset: { type }, encoding: "utf-8-sig", mapping: {} });
    };
    if (input.selection === "baseline") {
      add("synthetic_uc_250", await readFile(path.join(directory, "synthetic_uc_250.csv"), "utf8"));
    } else if (input.selection === "real") {
      const configured = process.env.VOC_PRELOADED_REAL_CSV ?? "master.csv";
      const root = await realpath(path.resolve(process.cwd(), "../artifacts/preloaded")).catch(() => null);
      if (!root) return localReply({ error: "No permitted real feedback is available. Choose a synthetic dataset." }, 403);
      const file = await realpath(/* turbopackIgnore: true */ path.resolve(/* turbopackIgnore: true */ root, configured)).catch(() => null);
      if (!file) return localReply({ error: "No permitted real feedback is available. Choose a synthetic dataset." }, 403);
      const relative = path.relative(root, file);
      if (!relative || relative.startsWith("..") || path.isAbsolute(relative) || !file.endsWith(".csv") ||
          (await stat(file)).size > INPUT_BYTES) return localReply({ error: "Invalid preloaded dataset configuration." }, 403);
      const bytes = await readFile(file);
      const declaration = authorizeDatasetBytes(bytes, "real");
      if (declaration.authorization_status !== "independently_verified") {
        return localReply({ error: "This preloaded dataset has no verified processing approval." }, 403);
      }
      add("reviewed_real_feedback", new Uint8Array(bytes), "real");
    } else {
      const selected = input.sources;
      if (!Array.isArray(selected) || !selected.length || selected.length > sources.length ||
          selected.some(source => !sources.some(known => known === source))) {
        return localReply({ error: "Choose at least one available source." }, 400);
      }
      const records = JSON.parse(await readFile(path.join(directory, "customer_behaviour.json"), "utf8")) as Fixture[];
      for (const source of new Set(selected)) {
        const rows = records.filter(row => row.source === source);
        add(source, ["external_record_id,original_text,language_code,source_created_at",
          ...rows.map(row => [row.id, row.text, row.language, row.date ?? ""].map(cell).join(","))].join("\n"));
      }
    }
    const key = createHash("sha256").update(JSON.stringify([fingerprints, options, new Date().toISOString().slice(0, 10)])).digest("hex");
    if (input.mode === "new" && input.refresh !== true) {
      const cached = guestSessions.cachedPreload(id, key);
      if (cached) return localReply({ ...cached, reused: true });
    }
    form.append("options", JSON.stringify(options));
    const headers = new Headers(request.headers);
    headers.delete("content-type");
    headers.delete("content-length");
    headers.set("x-voc-result", "compact-v1");
    const url = new URL(request.url);
    url.searchParams.set("mode", input.mode!);
    const response = await upload(new Request(url, { method: "POST", headers, body: form, signal: request.signal }));
    if (response.ok && input.mode === "new") {
      const value = await response.clone().json();
      if (typeof value.report?.revision === "string") {
        guestSessions.rememberPreload(id, key, value.report.revision);
      }
    }
    return response;
  } catch (error) {
    if (error instanceof GuestError) return localReply({ error: error.message, code: error.code }, error.status);
    return localReply({ error: "Unable to prepare the preloaded dataset." }, 422);
  }
}
