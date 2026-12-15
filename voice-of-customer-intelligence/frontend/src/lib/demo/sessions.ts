import { randomBytes } from "node:crypto";
import { gunzipSync } from "node:zlib";
import { stageLabels, type Stage, type RunProgress, type ProgressEvent } from "./progress.ts";
import type { Answer } from "./questions.ts";

import { INPUT_BYTES, LOCAL_FILE_BYTES, RESULT_BYTES, MAX_ROWS, EXPANDED_BYTES, PROCESSING_MS } from "./capacity.ts";
export { INPUT_BYTES, RESULT_BYTES, MAX_ROWS, EXPANDED_BYTES } from "./capacity.ts";
export const MAX_FILES = 10;

export const COOKIE = "voc_guest";

function configured(name: string, fallback: number, ceiling: number) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isSafeInteger(value) || value < 1 || value > ceiling) throw new Error("Invalid guest resource configuration");
  return value;
}
export class GuestError extends Error {
  status: number;
  readonly code?: string;
  constructor(message: string, status = 400, code?: string) { super(message); this.status = status; this.code = code; }
}
type Session = { preloadKey?: string; expires: number; datasetType?: "real" | "synthetic"; normalized?: Buffer; archive?: Buffer; result?: string; status: string; busy: boolean; controller?: AbortController; progress?: RunProgress; revision?: string; evidenceLog?: string[] };
export class GuestSessions {
  private sessions = new Map<string, Session>();
  private running = 0;
  readonly limits;
  private now: () => number;
  constructor(options: Partial<{ sessions: number; lifetime: number; timeout: number; concurrent: number; resultBytes: number }> = {}, now = Date.now) {
    this.now = now;
    this.limits = { sessions: configured("VOC_GUEST_SESSIONS", 4, 16), lifetime: configured("VOC_GUEST_LIFETIME_MS", 1800000, 3600000),
      timeout: configured("VOC_GUEST_TIMEOUT_MS", PROCESSING_MS, PROCESSING_MS), concurrent: configured("VOC_GUEST_CONCURRENT", 1, 2), resultBytes: RESULT_BYTES, ...options };
  }
  sweep() {
    for (const [id, session] of this.sessions) if (session.expires <= this.now()) {
      session.controller?.abort(); this.sessions.delete(id);
    }
  }
  create() {
    this.sweep();
    if (this.sessions.size >= this.limits.sessions) throw new GuestError("Guest session capacity reached", 429);
    const id = randomBytes(32).toString("hex");
    this.sessions.set(id, { expires: this.now() + this.limits.lifetime, status: "idle", busy: false });
    return id;
  }
  private get(id: string) {
    this.sweep();
    const session = /^[a-f0-9]{64}$/.test(id) ? this.sessions.get(id) : undefined;
    if (!session) throw new GuestError("Guest session missing or expired", 401);
    return session;
  }
  read(id: string) {
    const s = this.get(id);
    return { expires: s.expires, status: s.status, datasetType: s.datasetType ?? null, hasNormalized: !!s.normalized?.length, result: s.result ? JSON.parse(s.result) : null };
  }
  cachedPreload(id: string, key: string) {
    const session = this.get(id);
    return !session.busy && session.preloadKey === key && session.result && session.archive
      ? JSON.parse(session.result) : null;
  }
  rememberPreload(id: string, key: string, revision: string) {
    const session = this.get(id);
    if (!session.busy && session.revision === revision) session.preloadKey = key;
  }
  normalized(id: string) { const data = this.get(id).normalized; return data ? Buffer.from(data) : undefined; }
  research(id:string): string | undefined { return (this.get(id) as Session & {research?:string}).research; }
  setResearch(id:string,value:string|undefined){
    const s=this.get(id) as Session & {research?:string};
    if(Buffer.byteLength(value??"")+Buffer.byteLength(s.result??"")+(s.archive?.length??0)>this.limits.resultBytes)throw new GuestError("Combined research storage limit reached; use a smaller CSV.",413);
    s.research=value;
  }
  archive(id: string) { const data = this.get(id).archive; return data ? Buffer.from(data) : undefined; }
  full(id: string) { const s = this.get(id); return s.archive ? JSON.parse(gunzipSync(s.archive, { maxOutputLength: EXPANDED_BYTES }).toString("utf8")) : this.read(id).result; }
  questionState(id: string) {
    const s = this.get(id); const result = s.result ? JSON.parse(s.result) : null;
    const valid = !!(result?.report?.analysis?.status === "succeeded" && Array.isArray(result?.import?.provenance));
    if (valid) s.revision ??= randomBytes(16).toString("hex");
    return { revision: valid ? s.revision! : null, dataset: valid ? result.report.dataset ?? null : null, snapshotId: valid ? result.report.discovery.snapshot_id as string : null, entries: (s.evidenceLog ?? []).map(value => JSON.parse(value) as Answer) };
  }
  logAnswer(id: string, revision: string, answer: Answer) {
    const s = this.get(id);
    if (s.revision !== revision || answer.revision !== revision) throw new GuestError("Analysis changed. Ask the question again.", 409);
    const encoded = JSON.stringify(answer);
    if (Buffer.byteLength(encoded) > 32768) throw new GuestError("Answer exceeds the response limit.", 413);
    s.evidenceLog ??= []; s.evidenceLog.push(encoded);
    while (s.evidenceLog.length > 20 || s.evidenceLog.reduce((n, v) => n + Buffer.byteLength(v), 0) > 240 * 1024) s.evidenceLog.shift();
  }
  progress(id: string) { const progress = this.get(id).progress; if (progress?.status === "processing") progress.elapsed = Math.max(0, (this.now() - Number(progress.runId.split("-")[0])) / 1000); return progress ? structuredClone(progress) : null; }
  cancel(id: string) { const s = this.get(id); if (!s.busy || !s.controller) return false; s.controller.abort("cancelled"); return true; }
  event(id: string, runId: string, value: unknown) {
    const s = this.get(id); const p = s.progress;
    if (!s.busy || !p || p.runId !== runId || p.status !== "processing" || !value || typeof value !== "object") return;
    const v = value as Record<string, unknown>;
    if (typeof v.stage !== "string" || !Object.hasOwn(stageLabels, v.stage) || !["processing", "completed", "failed", "cancelled"].includes(String(v.status))) return;
    const count = (x: unknown) => x === null || (Number.isSafeInteger(x) && Number(x) >= 0 && Number(x) <= MAX_ROWS);
    if (!count(v.processed) || !count(v.total) || (v.processed !== null && v.total !== null && Number(v.processed) > Number(v.total))) return;
    const event: ProgressEvent = { stage: v.stage as Stage, status: v.status as ProgressEvent["status"], processed: v.processed as number | null, total: v.total as number | null, elapsed: (this.now() - Number(p.runId.split("-")[0])) / 1000, runId };
    p.elapsed = Math.max(0, event.elapsed); p.stages[event.stage] = event; p.events.push(event); p.events = p.events.slice(-64);
  }
  reset(id: string) {
    const session = this.get(id);
    session.controller?.abort();
    this.sessions.delete(id);
  }
  async run<T>(id: string, work: (signal: AbortSignal) => Promise<{ normalized: Buffer; result: T; archive?: Buffer }>, commit = true, localFiles = false, immutableBaseline = false) {
    const s = this.get(id);
    if (s.busy || this.running >= this.limits.concurrent) throw new GuestError("Another analysis is running", 429);
    const previousStatus = s.status;
    s.busy = true; s.status = "processing"; this.running++;
    const controller = new AbortController(); s.controller = controller;
    if (commit) s.progress = { runId: `${this.now()}-${randomBytes(16).toString("hex")}`, status: "processing", elapsed: 0, stages: {}, events: [] };
    const timer = setTimeout(() => controller.abort("timeout"), this.limits.timeout);
    try {
      if (commit) this.event(id, s.progress!.runId, { stage: "upload", status: "processing", processed: null, total: null });
      // Work must observe the signal and finish child/file cleanup before settling.
      const value = await work(controller.signal);
      if (controller.signal.aborted || this.get(id) !== s) throw new GuestError("Analysis cancelled or timed out", 408);
      const revision = commit ? randomBytes(16).toString("hex") : s.revision;
      const envelope = value.result as { dataset?: { type?: "real" | "synthetic" }; report?: { storage?: string; revision?: string; dataset?: { type?: "real" | "synthetic" } } };
      if (commit && envelope?.report?.storage === "session-v1") envelope.report.revision = revision;
      const result = JSON.stringify(value.result);
      if (value.normalized.length > (localFiles ? LOCAL_FILE_BYTES : INPUT_BYTES) || Buffer.byteLength(result) + (value.archive?.length ?? 0) + (commit ? Buffer.byteLength(this.research(id)??"") : 0) > this.limits.resultBytes) throw new GuestError("Analysis resource limit exceeded", 413);
      if (commit) { s.preloadKey = undefined; s.normalized = immutableBaseline ? value.normalized : Buffer.from(value.normalized); s.archive = value.archive ? (immutableBaseline ? value.archive : Buffer.from(value.archive)) : undefined; s.result = result; s.datasetType = envelope?.report?.dataset?.type ?? envelope?.dataset?.type; s.revision = revision; s.evidenceLog = []; }
      s.status = "succeeded";
      if (commit && s.progress) { s.progress.status = "completed"; s.progress.elapsed = (this.now() - Number(s.progress.runId.split("-")[0])) / 1000; }
      return value.result;
    } catch (error) {
      s.status = "failed";
      if (commit && s.progress) {
        const terminal = controller.signal.aborted && controller.signal.reason !== "timeout" ? "cancelled" : "failed";
        s.progress.code = controller.signal.reason === "timeout" ? "PROCESSING_TIMEOUT" : terminal === "cancelled" ? "CANCELLED" : error instanceof GuestError && error.code ? error.code : "PROCESSING_FAILED";
        s.progress.elapsed = (this.now() - Number(s.progress.runId.split("-")[0])) / 1000;
        for (const stage of Object.values(s.progress.stages)) if (stage?.status === "processing") {
          try { this.event(id, s.progress.runId, { stage: stage.stage, status: terminal, processed: stage.processed, total: stage.total }); } catch { /* Expiry intentionally removed the session. */ }
          const latest = s.progress.stages[stage.stage]; if (latest) latest.code = s.progress.code;
        }
        s.progress.status = terminal;
      }
      if (controller.signal.aborted) throw new GuestError("Analysis cancelled or timed out", 408);
      throw error;
    } finally { clearTimeout(timer); if (!commit) s.status = previousStatus; s.busy = false; s.controller = undefined; this.running--; }
  }
}
const shared = globalThis as typeof globalThis & { vocGuestSessions?: GuestSessions; vocGuestSweep?: ReturnType<typeof setInterval> };
// Next dev preserves the singleton across hot reloads. Upgrade methods without
// discarding existing ownership maps, results, limits or running-operation locks.
if (shared.vocGuestSessions) Object.setPrototypeOf(shared.vocGuestSessions, GuestSessions.prototype);
export const guestSessions = shared.vocGuestSessions ??= new GuestSessions();
shared.vocGuestSweep ??= setInterval(() => guestSessions.sweep(), 15000).unref();
export function sessionId(request: Request) {
  const matches = (request.headers.get("cookie") ?? "").split(";").map(v => v.trim()).filter(v => v.startsWith(`${COOKIE}=`));
  if (matches.length !== 1) throw new GuestError("Guest session required", 401);
  return matches[0].slice(COOKIE.length + 1);
}
export function sessionCookie(id: string, lifetime = guestSessions.limits.lifetime) {
  // HTTP loopback is intentional: Secure would prevent portable HTTP cookie use.
  return `${COOKIE}=${id}; Path=/api/demo; HttpOnly; SameSite=Strict; ${process.env.VOC_APP_ORIGIN?.startsWith("https:")?"Secure; ":""}Max-Age=${Math.floor(lifetime / 1000)}`;
}

