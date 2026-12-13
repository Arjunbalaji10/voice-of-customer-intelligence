import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { POST } from "../src/app/api/demo/questions/route.ts";
import { POST as upload } from "../src/app/api/demo/upload/route.ts";
import { GuestSessions, guestSessions } from "../src/lib/demo/sessions.ts";
import { validateQuestion, type Answer } from "../src/lib/demo/questions.ts";
process.env.VOC_LOCAL_DEMO = "true"; process.env.VOC_LOOPBACK_TOKEN = "questions-test";
process.env.VOC_PYTHON_PATH = path.resolve("../.venv/Scripts/python.exe");
const headers = (id: string) => ({ host: "localhost:3000", origin: "http://localhost:3000", "x-voc-loopback": "questions-test", cookie: `voc_guest=${id}` });
function question(id: string, body: unknown) { return new Request("http://localhost:3000/api/demo/questions", { method: "POST", headers: { ...headers(id), "Content-Type": "application/json" }, body: JSON.stringify(body) }); }
async function analyze(id: string, mode = "new") {
  const body = new FormData(); body.append("files", new File([await readFile(new URL("../../fixtures/synthetic/synthetic_uc_250.csv", import.meta.url))], "synthetic.csv"));
  body.append("options", JSON.stringify([{ source: "synthetic_uc_250", authorized: true, dataset: { type: "synthetic" as const }, encoding: "utf-8-sig", mapping: {} }]));
  return upload(new Request(`http://localhost:3000/api/demo/upload?mode=${mode}`, { method: "POST", headers: headers(id), body }));
}
test("session questions use exact committed counts, log evidence, reject stale revisions and preserve results on failure", async () => {
  const id = guestSessions.create(), other = guestSessions.create(); const python = process.env.VOC_PYTHON_PATH;
  try {
    assert.equal((await POST(question(id, { question: "How many reviews are negative?", revision: "none" }))).status, 409);
    assert.equal((await analyze(id)).status, 200); const saved = guestSessions.read(id).result;
    const revision = guestSessions.questionState(id).revision!;
    const canonical = guestSessions.normalized(id);
    const committedStatus = guestSessions.read(id).status;
    const response = await POST(question(id, { question: "How many reviews are negative?", revision })); assert.equal(response.status, 200);
    const answer = await response.json(); assert.equal(answer.metrics.negative_reviews, 171); assert.equal(answer.metrics.analyzed_reviews, 239);
    assert.equal(answer.revision, revision); assert.ok(answer.question_id); assert.ok(answer.timestamp);
    for (const e of answer.evidence) assert.ok(saved.report.analysis.records.some((r: { record_id: string; model_input: string }) => r.record_id === e.record_id && r.model_input.includes(e.quote)));
    assert.equal(guestSessions.questionState(id).entries.length, 1); assert.equal(guestSessions.questionState(other).entries.length, 0);
    assert.deepEqual(guestSessions.normalized(id), canonical);
    assert.deepEqual(guestSessions.read(id).result, saved);
    assert.equal((await POST(question(other, { question: "How many reviews are negative?", revision }))).status, 409);
    process.env.VOC_PYTHON_PATH = path.resolve("../.venv/missing-python");
    assert.equal((await POST(question(id, { question: "Show evidence about appointment delays.", revision }))).status, 422);
    assert.equal(guestSessions.questionState(id).entries.length, 1); assert.deepEqual(guestSessions.read(id).result, saved);
    assert.equal(guestSessions.read(id).status, committedStatus);
    process.env.VOC_PYTHON_PATH = python;
    const unrelated = await POST(question(id, { question: "What is the capital of France?", revision })); assert.equal((await unrelated.json()).status, "insufficient_evidence");
    assert.equal((await POST(question(id, { question: "x".repeat(501), revision }))).status, 400);
    assert.equal((await POST(question(id, { question: "What should the company improve first?", revision }))).status, 400);
    const log = guestSessions.questionState(id);
    process.env.VOC_PYTHON_PATH = path.resolve("../.venv/missing-python");
    assert.equal((await analyze(id, "combined")).status, 422);
    assert.deepEqual(guestSessions.normalized(id), canonical);
    assert.deepEqual(guestSessions.read(id).result, saved);
    assert.deepEqual(guestSessions.questionState(id), log);
    process.env.VOC_PYTHON_PATH = python;
    const combined = await analyze(id, "combined"); assert.equal(combined.status, 200);
    const combinedResult = await combined.json();
    assert.equal(combinedResult.report.analysis.records.length, 239);
    assert.equal(combinedResult.report.discovery.clusters.length, 10);
    assert.equal(combinedResult.report.discovery.clusters.filter((c: { recommendation: unknown }) => c.recommendation).length, 7);
    assert.notEqual(guestSessions.questionState(id).revision, revision); assert.equal(guestSessions.questionState(id).entries.length, 0);
    assert.equal((await POST(question(id, { question: "How many reviews are negative?", revision }))).status, 409);
    assert.equal((await POST(question(id, { question: "How many reviews are negative?", revision: guestSessions.questionState(id).revision }))).status, 200);
    assert.equal((await POST(question("forged", { action: "list" }))).status, 401);
    const foreign = question(id, { action: "list" }); foreign.headers.set("origin", "http://evil.test"); assert.equal((await POST(foreign)).status, 403);
    assert.equal((await POST(question(id, { question: "Hello", revision: "forged", report: {} }))).status, 400);
  } finally { process.env.VOC_PYTHON_PATH = python; guestSessions.reset(id); guestSessions.reset(other); }
});

test("combined precondition conflicts identify missing state and preserve the saved report", async () => {
  const id = guestSessions.create();
  try {
    let response = await analyze(id, "combined");
    assert.equal(response.status, 409);
    assert.equal((await response.json()).code, "COMBINED_DATASET_MISSING");
    assert.equal(guestSessions.progress(id)?.code, "COMBINED_DATASET_MISSING");
    const saved = { report: { retained: true } };
    await guestSessions.run(id, async () => ({ normalized: Buffer.from("canonical"), result: saved }));
    response = await analyze(id, "combined");
    assert.equal(response.status, 409);
    assert.equal((await response.json()).code, "COMBINED_METADATA_MISSING");
    assert.equal(guestSessions.progress(id)?.code, "COMBINED_METADATA_MISSING");
    assert.deepEqual(guestSessions.read(id).result, saved);
    assert.deepEqual(guestSessions.normalized(id), Buffer.from("canonical"));
  } finally { guestSessions.reset(id); }
});

test("question work retains canonical state and rejects concurrent combined updates until cleanup", async () => {
  const store = new GuestSessions(); const id = store.create();
  const saved = { import: { deduplication_keys: ["key"], provenance: [] }, report: { analysis: { status: "succeeded" }, discovery: { snapshot_id: "snapshot" } } };
  await store.run(id, async () => ({ normalized: Buffer.from("canonical"), result: saved }));
  const revision = store.questionState(id).revision;
  let release!: () => void;
  const waiting = new Promise<void>(resolve => { release = resolve; });
  const questionWork = store.run(id, async () => { await waiting; return { normalized: Buffer.alloc(0), result: { answer: "safe" } }; }, false);
  try {
    await assert.rejects(store.run(id, async () => ({ normalized: Buffer.from("replacement"), result: saved })), { status: 429 });
    assert.deepEqual(store.read(id).result, saved);
  } finally { release(); await questionWork; }
  assert.deepEqual(store.normalized(id), Buffer.from("canonical"));
  assert.deepEqual(store.read(id).result, saved);
  assert.equal(store.questionState(id).revision, revision);
  await store.run(id, async () => ({ normalized: Buffer.from("combined"), result: saved }));
  assert.deepEqual(store.normalized(id), Buffer.from("combined"));
  store.reset(id);
});
test("evidence log is bounded and follows commit/reset/expiry rules", async () => {
  let now = 0; const store = new GuestSessions({ lifetime: 100 }, () => now); const id = store.create();
  const commit = () => store.run(id, async () => ({ normalized: Buffer.from("canonical"), result: { report: { analysis: { status: "succeeded" }, discovery: { snapshot_id: "snapshot" } }, import: { provenance: [] } } }));
  await commit(); const revision = store.questionState(id).revision!;
  for (let i = 0; i < 25; i++) store.logAnswer(id, revision, { revision, question_id: String(i), summary: "short" } as Answer);
  assert.equal(store.questionState(id).entries.length, 20);
  assert.throws(() => store.logAnswer(id, revision, { revision, summary: "x".repeat(33000) } as Answer), /limit/);
  for (let i = 0; i < 10; i++) store.logAnswer(id, revision, { revision, question_id: `large-${i}`, summary: "x".repeat(30000) } as Answer);
  const retained = store.questionState(id).entries;
  assert.ok(retained.length <= 8); assert.ok(Buffer.byteLength(JSON.stringify(retained)) < 256 * 1024);
  await assert.rejects(store.run(id, async () => { throw new Error("failed import"); }));
  assert.equal(store.questionState(id).revision, revision); assert.equal(store.questionState(id).entries.length, retained.length);
  await commit(); assert.equal(store.questionState(id).entries.length, 0);
  now = 101; assert.throws(() => store.questionState(id), /expired/);
  const next = store.create(); store.reset(next); assert.throws(() => store.questionState(next));
  assert.throws(() => validateQuestion(" ")); assert.throws(() => validateQuestion("x".repeat(501)));
});
