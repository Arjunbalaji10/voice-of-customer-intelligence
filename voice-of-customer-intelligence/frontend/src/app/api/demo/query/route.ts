import path from "node:path";
import { writeFile, readFile, stat } from "node:fs/promises";
import { localDemoAllowed, localReply, boundedJSON } from "../../../../lib/demo/local.ts";
import { guestSessions, GuestError, sessionId } from "../../../../lib/demo/sessions.ts";
import { executeGuest, withGuestDirectory } from "../../../../lib/demo/resources.ts";
import { validHits } from "../../../../lib/demo/search.ts";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!localDemoAllowed(request)) return localReply({ error: "Local demo access only." }, 403);
  try {
    const id = sessionId(request); const body = await boundedJSON(request, 4096) as Record<string, unknown>;
    if (!body || Object.keys(body).sort().join(",") !== "complaints_only,query,revision" || typeof body.query !== "string" || !body.query.trim() || body.query.length > 500 || typeof body.complaints_only !== "boolean") throw new GuestError("Supply a question, complaint filter and current revision.");
    const result = await guestSessions.run(id, signal => withGuestDirectory(async directory => {
      if (guestSessions.questionState(id).revision !== body.revision) throw new GuestError("Analysis changed. Refresh before searching.", 409);
      const archive = guestSessions.archive(id); if (!archive) throw new GuestError("Reanalyze this session before searching.", 409);
      await writeFile(path.join(directory, "details.gz"), archive);
      await writeFile(path.join(directory, "input.json"), JSON.stringify({ action: "search", query: body.query, complaints_only: body.complaints_only }));
      const output = path.join(directory, "output.json");
      await executeGuest(process.env.VOC_PYTHON_PATH || "python", ["-m", "engine.discovery.session_data", directory], path.resolve(process.cwd(), ".."), output, guestSessions.limits.timeout, signal);
      if ((await stat(output)).size > 30000) throw new GuestError("Search response exceeds its limit.", 413);
      const value = JSON.parse(await readFile(output, "utf8")); const full = guestSessions.full(id);
      if (!validHits(value.hits, full.report, body.complaints_only as boolean)) throw new GuestError("Search evidence failed validation.", 422);
      const ids = new Set(value.hits.map((h: { record_id: string }) => h.record_id));
      return { normalized: Buffer.alloc(0), result: { ...value, revision: body.revision, records: full.report.analysis.records.filter((r: { record_id: string }) => ids.has(r.record_id)) } };
    }), false);
    return localReply(result);
  } catch (error) { return localReply({ error: error instanceof GuestError ? error.message : "Session search failed." }, error instanceof GuestError ? error.status : error instanceof RangeError ? 413 : 422); }
}
