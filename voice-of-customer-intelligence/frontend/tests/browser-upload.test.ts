import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { POST } from "../src/app/api/demo/upload/route.ts";
import { guestSessions } from "../src/lib/demo/sessions.ts";
import { validateSelection, browserUpload } from "../src/lib/demo/browser-upload.ts";
process.env.VOC_LOCAL_DEMO = "true"; process.env.VOC_LOOPBACK_TOKEN = "upload-test";
process.env.VOC_PYTHON_PATH = path.resolve("../.venv/Scripts/python.exe");
const defaults = { source: "synthetic", authorized: true, dataset: { type: "synthetic" as const }, encoding: "utf-8-sig", mapping: {} };
function request(id: string, files: File[], options: unknown[] = files.map(() => defaults), preview = false, mode = "new") {
  const body = new FormData(); files.forEach(f => body.append("files", f)); body.append("options", JSON.stringify(options));
  return new Request(`http://localhost:3000/api/demo/upload?mode=${mode}${preview ? "&preview=true" : ""}`, { method: "POST", body, headers: { host: "localhost:3000", origin: "http://localhost:3000", "x-voc-loopback": "upload-test", cookie: `voc_guest=${id}` } });
}
test("single synthetic upload runs actual pipeline and atomically stores normalized data and provenance", async () => {
  const id = guestSessions.create(), other = guestSessions.create();
  try {
    const csv = new File([await readFile(new URL("../../fixtures/synthetic/synthetic_uc_250.csv", import.meta.url))], "synthetic.csv");
    const response = await POST(request(id, [csv], [{ ...defaults, date_format: "%Y-%m-%dT%H:%M:%S%z" }]));
    assert.equal(response.status, 200); const value = await response.json();
    assert.deepEqual(value.import.counts, { uploaded: 250, accepted: 239, duplicate: 11, rejected: 0 });
    assert.equal(value.report.analysis.records.length, 239); assert.equal(value.report.discovery.clusters.length, 10);
    assert.ok(guestSessions.normalized(id)!.length); assert.deepEqual(guestSessions.read(id).result, value);
    assert.equal(guestSessions.read(other).result, null);
    const bad = await POST(request(id, [new File(["text\nA\n"], "bad.txt")])); assert.equal(bad.status, 400);
    assert.deepEqual(guestSessions.read(id).result, value);
  } finally { guestSessions.reset(id); guestSessions.reset(other); }
});
test("multiple files, CP1252, mapping, rating scales, dates and accurate rejection counts", async () => {
  const id = guestSessions.create();
  try {
    const a = new File([Buffer.from("review,comment,score,date\nWrong,Caf\xe9 was poor,1,2026-12-10 10:00:00\nWrong,Repeated late service,1,2026-12-10 10:00:00\nWrong,Bad date,1,2026-12-10\n", "latin1")], "a.csv");
    const b = new File(["text\nRepeated late service\nExcellent cleaning\n"], "b.csv");
    const options = [{ ...defaults, encoding: "cp1252", mapping: { original_text: "comment" }, rating_scale: ["1", "5"], date_format: "%Y-%m-%d %H:%M:%S", timezone_offset: "+05:30" }, defaults];
    const preview = await POST(request(id, [a, b], options, true)); assert.equal(preview.status, 200);
    assert.equal((await preview.json()).previews.length, 2); assert.equal(guestSessions.read(id).result, null);
    const response = await POST(request(id, [a, b], options)); assert.equal(response.status, 200);
    const value = await response.json(); assert.deepEqual(value.import.counts, { uploaded: 5, accepted: 3, duplicate: 1, rejected: 1 });
    assert.equal(value.report.collection.counts.inserted, 3); assert.equal(value.report.analysis.records.length, 3);
    assert.equal(value.import.outcomes.find((o: { status: string }) => o.status === "rejected").reason, "INVALID_SOURCE_DATE");
    const dateOnly = await POST(request(id, [new File(["text,date\nA,2026-12-10\n"], "date.csv")], [{ ...defaults, date_format: "%Y-%m-%d" }]));
    assert.equal(dateOnly.status, 200); const dated = await dateOnly.json();
    assert.equal(dated.report.analysis.records[0].source_created_at, null); assert.equal(dated.report.analysis.records[0].review_date.precision, "day");
    const badDate = await POST(request(id, [new File(["text,date\nA,2026-02-30\n"], "date.csv")], [{ ...defaults, date_format: "%Y-%m-%d" }]));
    assert.equal(badDate.status, 422); assert.match(JSON.stringify(await badDate.json()), /INVALID_SOURCE_DATE/);
    assert.deepEqual(guestSessions.read(id).result, dated);
  } finally { guestSessions.reset(id); }
});
test("guest upload rejects invalid sessions, cross-origin requests, unauthorized and oversized files", async () => {
  const file = new File(["text\nA\n"], "a.csv"), id = guestSessions.create();
  try {
    assert.equal((await POST(request("invalid", [file]))).status, 401);
    const forged = request(id, [file]); forged.headers.set("origin", "http://evil.test"); assert.equal((await POST(forged)).status, 403);
    assert.equal((await POST(request(id, [file], [{ ...defaults, authorized: false }]))).status, 403);
    assert.equal((await POST(request(id, [new File([new Uint8Array(5 * 1024 * 1024 + 1)], "big.csv")]))).status, 413);
    assert.equal((await POST(request(id, [new File(["review,comment\nA,B\n"], "ambiguous.csv")]))).status, 422);
  } finally { guestSessions.reset(id); }
});
test("browser client validates before sending and requires successful session creation", async () => {
  assert.throws(() => validateSelection([new File(["x"], "wrong.json")]));
  assert.throws(() => validateSelection(Array.from({ length: 11 }, () => new File(["x"], "a.csv"))));
  let calls = 0;
  await assert.rejects(browserUpload([new File(["text\na\n"], "a.csv")], [defaults], false, async () => { calls++; return new Response("", { status: 403 }); }), /Guest session/);
  assert.equal(calls, 1);
});

test("browser CSV preview uses session and upload routes rather than legacy analyze", async () => {
  const urls: string[] = [];
  await browserUpload([new File(["text\nSynthetic feedback\n"], "test.csv")], [defaults], true, async (url, options) => {
    urls.push(String(url));
    if (urls.length === 1) return Response.json({ status: "idle" });
    assert.ok(options?.body instanceof FormData);
    return Response.json({ previews: [{ columns: ["text"], rows: [["Synthetic feedback"]] }] });
  });
  assert.deepEqual(urls, ["/api/demo/session", "/api/demo/upload?mode=new&preview=true"]);
  const page = await readFile(new URL("../src/app/demo/page.tsx", import.meta.url), "utf8");
  assert.ok(!page.includes("uploadCSV") && !page.includes('aria-label="Analyze synthetic CSV"'), "old competing upload control must not return");
});

test("combined analysis locks updates, preserves provenance, deduplicates and isolates sessions", async () => {
  const id = guestSessions.create(), other = guestSessions.create();
  const first = new File(["text\nLate cleaner\nExcellent service\n"], "first.csv");
  const next = new File(["text\nLate cleaner\nPoor cleaning\nPoor cleaning\n"], "next.csv");
  try {
    assert.equal((await POST(request(id, [next], undefined, false, "combined"))).status, 409);
    assert.equal((await POST(request(id, [first]))).status, 200);
    const before = guestSessions.read(id).result;
    const running = POST(request(id, [next], [{ ...defaults, source: "second" }], false, "combined"));
    assert.equal((await POST(request(id, [first]))).status, 429);
    const response = await running; assert.equal(response.status, 200); const value = await response.json();
    assert.equal(value.import.previous_accepted, 2);
    assert.deepEqual(value.import.counts, { uploaded: 3, accepted: 1, duplicate: 2, rejected: 0 });
    assert.equal(value.report.analysis.records.length, 3);
    assert.deepEqual(value.import.provenance.slice(0, 2), before.import.provenance);
    assert.deepEqual(value.import.source_breakdown, { synthetic: 2, second: 2 });
    assert.equal(guestSessions.read(other).result, null);
    assert.equal((await POST(request(other, [next], undefined, false, "combined"))).status, 409);
    const canonical = guestSessions.normalized(id);
    const duplicate = await POST(request(id, [next], undefined, false, "combined")); assert.equal(duplicate.status, 200);
    const repeated = await duplicate.json(); assert.equal(repeated.import.counts.accepted, 0); assert.equal(repeated.import.counts.duplicate, 3);
    assert.deepEqual(guestSessions.normalized(id), canonical);
    const bad = await POST(request(id, [new File(["review,comment\nA,B\n"], "bad.csv")], undefined, false, "combined")); assert.equal(bad.status, 422);
    assert.deepEqual(guestSessions.read(id).result, repeated); assert.deepEqual(guestSessions.normalized(id), canonical);
    assert.equal((await POST(request(id, [first], undefined, false, "invalid"))).status, 400);
    const replacement = await POST(request(id, [first])); const replaced = await replacement.json();
    assert.equal(replaced.import.previous_accepted, 0); assert.equal(replaced.report.analysis.records.length, 2); assert.equal(replaced.import.history.length, 1);
  } finally { guestSessions.reset(id); guestSessions.reset(other); }
});

test("combined result size failure preserves successful session data", async () => {
  const id = guestSessions.create(); const file = new File(["text\nGood service\n"], "a.csv");
  const limit = guestSessions.limits.resultBytes;
  try {
    assert.equal((await POST(request(id, [file]))).status, 200);
    const before = guestSessions.read(id).result, canonical = guestSessions.normalized(id);
    guestSessions.limits.resultBytes = 1;
    assert.equal((await POST(request(id, [file], undefined, false, "combined"))).status, 413);
    assert.deepEqual(guestSessions.read(id).result, before); assert.deepEqual(guestSessions.normalized(id), canonical);
  } finally { guestSessions.limits.resultBytes = limit; guestSessions.reset(id); }
});
