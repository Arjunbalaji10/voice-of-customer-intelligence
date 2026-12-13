import { localDemoAllowed, localReply, boundedJSON } from "../../../../lib/demo/local.ts";
import { GuestError, guestSessions, sessionId, RESULT_BYTES } from "../../../../lib/demo/sessions.ts";
import {researchExportCatalog,readResearchExport} from "../../../../lib/demo/research-exports.ts";
import {createResearchPackage} from "../../../../lib/demo/research-package.ts";
export const runtime = "nodejs";

export async function POST(request: Request) {
  if (!localDemoAllowed(request)) return localReply({ error: "Local demo access only." }, 403);
  try {
    const id = sessionId(request); const body = await boundedJSON(request, 4096) as Record<string, unknown>;
    if (!body || typeof body !== "object" || Object.keys(body).some(k => !["revision", "action", "offset", "limit", "ids", "artifact"].includes(k))) throw new GuestError("Invalid evidence request.");
    if (typeof body.revision !== "string" || guestSessions.questionState(id).revision !== body.revision) throw new GuestError("Analysis changed. Refresh before retrieving evidence.", 409);
    if(body.action==="research-catalog"||body.action==="research-export"||body.action==="research-package"){
      const report=guestSessions.read(id).result?.report;
      if(!report)throw new GuestError("Restore the research session before downloading.",409);
      if(body.action==="research-package"){
        if(guestSessions.read(id).status==="processing")throw new GuestError("Wait for the active operation before exporting.",429);
        const owned=guestSessions.read(id).result as {local_measurements?:{completed_at?:string}};
        const archive=await guestSessions.run(id,async signal=>{const value=await createResearchPackage(report,owned.local_measurements?.completed_at);signal.throwIfAborted();return {normalized:Buffer.alloc(0),result:value};},false);
        if(guestSessions.questionState(id).revision!==body.revision)throw new GuestError("Analysis changed. Refresh before downloading.",409);
        return new Response(new Uint8Array(archive.bytes),{headers:{"Content-Type":"application/zip","Cache-Control":"no-store","Content-Disposition":`attachment; filename="${archive.filename}"`,"X-Content-Type-Options":"nosniff"}});
      }
      if(body.action==="research-catalog"){
        const catalog=await researchExportCatalog(report);
        if(guestSessions.questionState(id).revision!==body.revision)throw new GuestError("Analysis changed. Refresh before downloading.",409);
        return localReply({catalog,snapshot:report.discovery.snapshot_id});
      }
      if(typeof body.artifact!=="string")throw new GuestError("Choose a listed report.");
      const artifact=await readResearchExport(report,body.artifact);
      if(!artifact)throw new GuestError("This prepared report is unavailable for the active snapshot.",409);
      if(guestSessions.questionState(id).revision!==body.revision)throw new GuestError("Analysis changed. Refresh before downloading.",409);
      return new Response(new Uint8Array(artifact.bytes),{headers:{"Content-Type":artifact.contentType,"Cache-Control":"no-store","Content-Disposition":`attachment; filename="${artifact.filename}"`,"X-Content-Type-Options":"nosniff"}});
    }
    if (body.action === "export") {
      const archive = guestSessions.archive(id);
      if (!archive || archive.length > RESULT_BYTES) throw new GuestError("A compact session export is unavailable.", 409);
      return new Response(new Uint8Array(archive), { headers: { "Content-Type": "application/gzip", "Cache-Control": "no-store", "Content-Disposition": "attachment; filename=analysis.json.gz" } });
    }
    if (body.action !== "records") throw new GuestError("Choose records or export.");
    const offset = body.offset ?? 0, limit = body.limit ?? 10;
    if (!Number.isSafeInteger(offset) || Number(offset) < 0 || !Number.isSafeInteger(limit) || Number(limit) < 1 || Number(limit) > 25 || (body.ids !== undefined && (!Array.isArray(body.ids) || body.ids.length > 8 || !body.ids.every(i => typeof i === "string" && i.length <= 128)))) throw new GuestError("Use a nonnegative offset, 1–25 records, or at most eight review IDs.");
    const value = await guestSessions.run(id, async () => {
      const full = guestSessions.full(id); const records = full?.report?.analysis?.records;
      if (!Array.isArray(records)) throw new GuestError("No detailed dataset exists.", 409);
      if (Number(offset) > records.length) throw new GuestError("Offset exceeds the dataset.");
      const selected = Array.isArray(body.ids) ? records.filter(r => (body.ids as string[]).includes(r.record_id)) : records.slice(Number(offset), Number(offset) + Number(limit));
      const ids = new Set(selected.map(r => r.record_id));
      return { normalized: Buffer.alloc(0), result: { revision: body.revision, total: records.length, offset, next: body.ids ? null : Number(offset) + selected.length < records.length ? Number(offset) + selected.length : null, records: selected, provenance: full.import.provenance.filter((p: { engine_record_id: string }) => ids.has(p.engine_record_id)) } };
    }, false);
    return localReply(value);
  } catch (error) { return localReply({ error: error instanceof GuestError ? error.message : "Evidence retrieval failed." }, error instanceof GuestError ? error.status : error instanceof RangeError ? 413 : 422); }
}
