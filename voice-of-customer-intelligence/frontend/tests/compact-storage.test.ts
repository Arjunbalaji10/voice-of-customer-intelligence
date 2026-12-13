import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { readFile, access } from "node:fs/promises";
import { gzipSync } from "node:zlib";
import { POST as upload } from "../src/app/api/demo/upload/route.ts";
import { POST as data } from "../src/app/api/demo/data/route.ts";
import { POST as query } from "../src/app/api/demo/query/route.ts";
import { POST as questions } from "../src/app/api/demo/questions/route.ts";
import { GuestSessions, guestSessions, INPUT_BYTES, EXPANDED_BYTES } from "../src/lib/demo/sessions.ts";
import { isDashboard, isReport, analyzedCount, dashboardMetrics } from "../src/lib/demo/report.ts";
import { completeReport, evidencePage } from "../src/lib/demo/session-data.ts";
import { reportJSON, issueSummaryCSV } from "../src/lib/demo/insights.ts";
import { searchFeedback } from "../src/lib/demo/search.ts";
import { executeGuest, withGuestDirectory } from "../src/lib/demo/resources.ts";
process.env.VOC_LOCAL_DEMO = "true"; process.env.VOC_LOOPBACK_TOKEN = "compact-test";
process.env.VOC_PYTHON_PATH = path.resolve("../.venv/Scripts/python.exe");
const headers = (id: string) => ({ host: "localhost:3000", origin: "http://localhost:3000", "x-voc-loopback": "compact-test", cookie: `voc_guest=${id}` });
function request(id: string, body: unknown) { return new Request("http://localhost:3000/api/demo/data", { method: "POST", headers: { ...headers(id), "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
async function analyze(id: string, mode = "new") {
  const body = new FormData(); body.append("files", new File([await readFile(new URL("../../fixtures/synthetic/synthetic_uc_250.csv", import.meta.url))], "synthetic_uc_250.csv"));
  body.append("options", JSON.stringify([{ source: "synthetic_uc_250", authorized: true, dataset: { type: "synthetic" as const }, encoding: "utf-8-sig", mapping: {} }]));
  return upload(new Request(`http://localhost:3000/api/demo/upload?mode=${mode}`, { method: "POST", headers: { ...headers(id), "x-voc-result": "compact-v1" }, body }));
}

test("compact upload, entire-dataset questions/search, revision pages and complete exports preserve the full contract", async () => {
  const id = guestSessions.create(), other = guestSessions.create(); const python = process.env.VOC_PYTHON_PATH;
  const fetcher: typeof fetch = async (url, options) => {
    const req = new Request(`http://localhost:3000${String(url)}`, { ...options, headers: { ...headers(id), ...Object.fromEntries(new Headers(options?.headers)) } });
    return String(url).includes("/data") ? data(req) : String(url).includes("/query") ? query(req) : questions(req);
  };
  try {
    const response = await analyze(id); assert.equal(response.status, 200);
    const saved = await response.json(); const report = saved.report; assert.ok(isDashboard(report)); assert.equal(isReport(report), false);
    assert.equal(analyzedCount(report), 239); assert.equal(dashboardMetrics(report).positive, 68); assert.equal(dashboardMetrics(report).negative, 171);
    const archive = guestSessions.archive(id)!;
    assert.ok(archive.length + Buffer.byteLength(JSON.stringify(saved)) <= INPUT_BYTES);
    const full = await completeReport(report, fetcher); assert.equal(full.analysis.records.length, 239); assert.deepEqual(full, guestSessions.full(id).report);
    assert.deepEqual(JSON.parse(reportJSON(full)), full); assert.throws(() => reportJSON(report), /complete/);
    assert.equal(issueSummaryCSV(report), issueSummaryCSV(full));
    const revision = guestSessions.questionState(id).revision;
    const answerResponse = await questions(request(id, { question: "How many reviews are negative?", revision })); assert.equal(answerResponse.status, 200);
    const answer = await answerResponse.json(); assert.equal(answer.metrics.negative_reviews, 171); assert.equal(answer.metrics.analyzed_reviews, 239);
    const displayed = new Set(report.analysis.records.map((r: { record_id: string }) => r.record_id));
    assert.ok(answer.evidence.some((e: { record_id: string }) => !displayed.has(e.record_id)), "questions retrieve evidence absent from the dashboard summary");
    assert.equal(guestSessions.questionState(id).entries.length, 1);
    const hits = await searchFeedback(report, "appointment delay", true, fetcher); assert.ok(hits.length); assert.ok(hits.every(h => h.record?.model_input.includes(h.quote)));
    const page = await evidencePage(report, 238, fetcher); assert.equal(page.records.length, 1); assert.equal(page.next, null); assert.deepEqual(page.records[0], full.analysis.records[238]);
    assert.ok(page.provenance.some(p => p.engine_record_id === page.records[0].record_id));
    assert.equal((await evidencePage(report, 239, fetcher)).records.length, 0);
    await assert.rejects(evidencePage(report, 240, fetcher), /Offset/);
    for (const body of [{ action: "records", limit: 26 }, { action: "records", offset: -1 }, { action: "records", offset: 1.5 }, { action: "records", ids: Array(9).fill("x") }, { action: "records", path: "../private" }]) assert.equal((await data(request(id, { revision, ...body }))).status, 400);
    assert.equal((await data(request(other, { action: "records", revision }))).status, 409);
    assert.equal((await data(request("forged", { action: "export", revision }))).status, 401);
    const foreign = request(id, { action: "export", revision }); foreign.headers.set("origin", "http://evil.test"); assert.equal((await data(foreign)).status, 403);
    const log = guestSessions.questionState(id);
    process.env.VOC_PYTHON_PATH = path.resolve("../.venv/missing-python"); assert.equal((await analyze(id, "combined")).status, 422);
    assert.deepEqual(guestSessions.archive(id), archive); assert.deepEqual(guestSessions.read(id).result, saved); assert.deepEqual(guestSessions.questionState(id), log);
    process.env.VOC_PYTHON_PATH = python;
    const combined = await analyze(id, "combined"); assert.equal(combined.status, 200); const next = await combined.json();
    assert.equal(next.import.counts.accepted, 0); assert.equal(next.import.counts.duplicate, 250); assert.equal(analyzedCount(next.report), 239);
    assert.deepEqual((await completeReport(next.report, fetcher)).analysis.records, full.analysis.records);
    assert.equal(guestSessions.questionState(id).entries.length, 0); assert.notEqual(next.report.revision, revision);
    await assert.rejects(completeReport(report, fetcher), /changed/);
    const invalid = structuredClone(next.report); invalid.analysis.record_count = 238; assert.equal(isDashboard(invalid), false);
    let release!: () => void; const waiting = new Promise<void>(resolve => { release = resolve; });
    const work = guestSessions.run(id, async () => { await waiting; return { normalized: Buffer.alloc(0), result: {} }; }, false);
    try { assert.equal((await data(request(id, { action: "records", revision: next.report.revision }))).status, 429); }
    finally { release(); await work; }
  } finally { process.env.VOC_PYTHON_PATH = python; guestSessions.reset(id); guestSessions.reset(other); }
});

test("compressed storage capacity, expansion bounds, cancellation and timeout preserve the committed archive", async () => {
  const store = new GuestSessions({ resultBytes: 200, timeout: 5 }); const id = store.create();
  const archive = gzipSync("{}"); await store.run(id, async () => ({ normalized: Buffer.from("canonical"), archive, result: { old: true } }));
  await assert.rejects(store.run(id, async () => ({ normalized: Buffer.from("new"), archive: Buffer.alloc(201), result: {} })), { status: 413 });
  let cleaned = false;
  await assert.rejects(store.run(id, signal => new Promise<{ normalized: Buffer; result: Record<string, unknown> }>(resolve => signal.addEventListener("abort", () => { cleaned = true; resolve({ normalized: Buffer.alloc(0), result: {} }); }, { once: true }))), { status: 408 });
  assert.ok(cleaned); assert.deepEqual(store.archive(id), archive); assert.deepEqual(store.read(id).result, { old: true });
  const cancelled = store.run(id, signal => new Promise<{ normalized: Buffer; result: Record<string, unknown> }>(resolve => signal.addEventListener("abort", () => resolve({ normalized: Buffer.alloc(0), result: {} }), { once: true })));
  store.cancel(id); await assert.rejects(cancelled, { status: 408 }); assert.deepEqual(store.archive(id), archive);
  // Only server-produced archives enter production; expansion is nevertheless bounded.
  const bomb = gzipSync(Buffer.alloc(EXPANDED_BYTES + 1, 32));
  const bounded = new GuestSessions(); const a = bounded.create(); await bounded.run(a, async () => ({ normalized: Buffer.alloc(0), archive: bomb, result: {} }));
  assert.throws(() => bounded.full(a)); bounded.reset(a); store.reset(id); assert.throws(() => store.archive(id));
  let now = 0; const expiring = new GuestSessions({ lifetime: 10 }, () => now); const expiringId = expiring.create();
  await expiring.run(expiringId, async () => ({ normalized: Buffer.alloc(0), archive, result: {} }));
  now = 11; assert.throws(() => expiring.archive(expiringId), /expired/);
});

test("real archived question timeout kills the subprocess and removes its temporary directory", async () => {
  const { writeFile } = await import("node:fs/promises"); let directory = "";
  const store = new GuestSessions({ timeout: 30 }); const id = store.create();
  const archive = gzipSync(JSON.stringify({ report: {}, import: {} }));
  await store.run(id, async () => ({ normalized: Buffer.from("old"), archive, result: { old: true } }));
  await assert.rejects(store.run(id, signal => withGuestDirectory(async folder => {
    directory = folder; await writeFile(path.join(folder, "details.gz"), archive); await writeFile(path.join(folder, "input.json"), JSON.stringify({ question: "How many reviews are negative?" }));
    await executeGuest(process.env.VOC_PYTHON_PATH!, ["-m", "engine.discovery.session_data", folder], path.resolve(".."), path.join(folder, "output.json"), 60000, signal);
    return { normalized: Buffer.alloc(0), result: {} };
  })), { status: 408 });
  await assert.rejects(access(directory)); assert.deepEqual(store.archive(id), archive); store.reset(id);
});
import { POST as preloaded } from "../src/app/api/demo/preloaded/route.ts";

test("preloaded fixtures create a research session and preserve baseline metrics", async () => {
  const id = guestSessions.create();
  const run = (selection: string, mode = "new", refresh = false) => preloaded(new Request("http://localhost:3000/api/demo/preloaded", {
    method: "POST", headers: { ...headers(id), "Content-Type": "application/json" },
    body: JSON.stringify({ selection, mode, refresh, sources: ["google_play", "reddit", "youtube", "quora"] }),
  }));
  try {
    const baseline = await run("baseline");
    assert.equal(baseline.status, 200);
    const report = (await baseline.json()).report;
    assert.equal(analyzedCount(report), 239);
    assert.equal(dashboardMetrics(report).positive, 68);
    assert.equal(dashboardMetrics(report).negative, 171);
    assert.equal(report.discovery.clusters.length, 10);
    assert.equal(report.discovery.clusters.filter((c: { recommendation: unknown }) => c.recommendation).length, 7);
    const cached = await (await run("baseline")).json();
    assert.equal(cached.reused, true);
    assert.equal(cached.report.revision, report.revision);
    const refreshed = await (await run("baseline", "new", true)).json();
    assert.equal(refreshed.reused, undefined);
    assert.notEqual(refreshed.report.revision, report.revision);
    const journey = await run("journey");
    assert.equal(journey.status, 200);
    const research = (await journey.json()).report.customer_research;
    assert.equal(research.questions.length, 8);
    assert.equal(research.unsupported_language_records, 2);
    const combined = await run("journey", "combined");
    assert.equal(combined.status, 200);
    assert.equal((await combined.json()).import.counts.duplicate, 12);
    const revision = guestSessions.questionState(id).revision;
    assert.equal((await run("pending")).status, 400);
    assert.equal(guestSessions.questionState(id).revision, revision);
  } finally {
    guestSessions.reset(id);
  }
});
