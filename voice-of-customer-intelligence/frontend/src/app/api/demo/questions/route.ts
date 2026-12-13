import { performance } from "node:perf_hooks";
import { enhanceResearch, type Candidate } from "../../../../lib/server/research-rag.ts";
import { randomBytes } from "node:crypto";
import { createHash } from "node:crypto";
import { readFile, writeFile, stat } from "node:fs/promises";
import path from "node:path";
import { localDemoAllowed, localReply, boundedJSON } from "../../../../lib/demo/local.ts";
import { guestSessions, GuestError, sessionId } from "../../../../lib/demo/sessions.ts";
import { executeGuest, withGuestDirectory } from "../../../../lib/demo/resources.ts";
import { validateQuestion, type Answer } from "../../../../lib/demo/questions.ts";
import { isReport } from "../../../../lib/demo/report.ts";
export const runtime = "nodejs";
export async function POST(request: Request) {
  if (!localDemoAllowed(request)) return localReply({ error: "Local demo access only." }, 403);
  try {
    const id = sessionId(request); guestSessions.read(id);
    const body = await boundedJSON(request, 4096);
    if (!body || typeof body !== "object") throw new GuestError("Invalid question request.");
    const input = body as Record<string, unknown>;
    if (input.action === "list" && Object.keys(input).length === 1) return localReply(guestSessions.questionState(id));
    const generate=input.action==="generate";
    if(generate)throw new GuestError("Generation is disabled. Use the retrieval-only Customer Research Assistant.",410);
    if (Object.keys(input).sort().join(",") !== (generate ? "action,question,revision" : "question,revision") || typeof input.question !== "string" || typeof input.revision !== "string") throw new GuestError("Supply a question and current analysis revision.");
    try { validateQuestion(input.question); } catch { throw new GuestError("Enter a question between 1 and 500 characters."); }
    if(/\b(?:business recommendations|product ideas|product implications)\b|what should (?:we|the company|urban company) improve/i.test(input.question))throw new GuestError("Use Business Recommendations for product actions.",400);
    const answer = await guestSessions.run(id, signal => withGuestDirectory(async directory => {
      const state = guestSessions.questionState(id);
      if (!state.revision || state.revision !== input.revision) throw new GuestError("Analysis missing or changed. Refresh the question panel.", 409);
      const archive = guestSessions.archive(id);
      const legacy = archive ? undefined : guestSessions.full(id);
      if (legacy && !isReport(legacy.report)) throw new GuestError("Committed report is not compatible.", 409);
      const external=generate && process.env.VOC_GROQ_EXTERNAL_ENABLED==="true" && !!process.env.GROQ_API_KEY && !!archive;
      const retrievalStart=performance.now();
      const previous=state.entries.slice(-2).map(entry=>entry.question);
      const payload = JSON.stringify(archive ? { question: input.question,action:"rag",previous_question:previous.at(-1) || "" } : { envelope: { report: legacy.report, import: { provenance: legacy.import.provenance } }, question: input.question });
      if (Buffer.byteLength(payload) > 5 * 1024 * 1024) throw new GuestError("Question input exceeds the local processing limit.", 413);
      await writeFile(path.join(directory, "input.json"), payload);
      if (archive) await writeFile(path.join(directory, "details.gz"), archive);
      const output = path.join(directory, "output.json");
      await executeGuest(process.env.VOC_PYTHON_PATH || "python", ["-m", archive ? "engine.discovery.session_data" : "engine.discovery.questions", directory], path.resolve(process.cwd(), ".."), output, guestSessions.limits.timeout, signal);
      if ((await stat(output)).size > (archive ? 90000 : 30000)) throw new GuestError("Answer exceeds the response limit.", 413);
      const envelope = JSON.parse(await readFile(output, "utf8"));
      const value = (archive ? envelope.local : envelope) as Answer & {error?:string};
      if (value.error || !["answered", "insufficient_evidence"].includes(value.status) || !Array.isArray(value.evidence) || value.evidence.length > 8 || !Array.isArray(value.clusters) || !Array.isArray(value.recommendations)) throw new GuestError("Question processing failed.", 422);
      // Expand for independent evidence verification only after Python exits;
      // never serialize/copy the complete JSON snapshot into each request.
      const saved = legacy ?? guestSessions.full(id);
      for (const e of value.evidence) {
        const record = saved.report.analysis.records.find((r: { record_id: string }) => r.record_id === e.record_id);
        if (!record || typeof e.quote !== "string" || !e.quote || !record.model_input.includes(e.quote) || Array.from(e.quote).length > 300) throw new GuestError("Answer evidence failed validation.", 422);
      }
      for (const c of value.clusters) if (!saved.report.discovery.clusters.some((r: { cluster_id: string; label: string }) => r.cluster_id === c.cluster_id && r.label === c.label)) throw new GuestError("Answer cluster failed validation.", 422);
      for (const action of value.recommendations) {
        const cluster = saved.report.discovery.clusters.find((c: { cluster_id: string }) => c.cluster_id === action.cluster_id);
        if (!cluster?.recommendation || action.action !== cluster.recommendation.action || action.requires_human_review !== true || !Array.isArray(action.evidence_record_ids) || action.evidence_record_ids.length < 3 || action.evidence_record_ids.length > 8 || !action.evidence_record_ids.every(i => cluster.recommendation.evidence_record_ids.includes(i) && value.evidence.some(e => e.record_id === i))) throw new GuestError("Answer recommendation failed validation.", 422);
      }
      const enriched=external ? await enhanceResearch(value,envelope.candidates as Candidate[],previous,performance.now()-retrievalStart,signal,{cacheSalt:createHash("sha256").update(archive!).digest("hex")}) : value;
      const result: Answer = { ...enriched, recommendations:[], limitations:enriched.limitations.filter(line=>! /^(Investigate post-service|Test whether service reminders|Investigate how customers choose|Interview customers about the cited|Explore the convenience|Validate the repeatedly expressed)/.test(line)), question_id: randomBytes(16).toString("hex"), revision: state.revision, timestamp: new Date().toISOString() };
      if (signal.aborted) throw new GuestError("Question cancelled or timed out.", 408);
      return { normalized: Buffer.alloc(0), result };
    }), false);
    guestSessions.logAnswer(id, input.revision, answer);
    return localReply(answer);
  } catch (error) {
    return localReply({ error: error instanceof GuestError ? error.message : "Unable to answer this question from the committed dataset." }, error instanceof GuestError ? error.status : error instanceof RangeError ? 413 : 422);
  }
}
