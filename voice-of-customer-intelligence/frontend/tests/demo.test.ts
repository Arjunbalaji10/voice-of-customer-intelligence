import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { isReport, dashboardMetrics, filterClusters } from "../src/lib/demo/report.ts";
import { uploadCSV as legacyUpload, readJSON } from "../src/lib/demo/upload.ts";
import { POST } from "../src/app/api/demo/analyze/route.ts";
import path from "node:path";
process.env.VOC_LOOPBACK_TOKEN = "test-loopback";

const reportText = await readFile(new URL("../../fixtures/reports/synthetic_dashboard.json", import.meta.url), "utf8");
const fixture = JSON.parse(reportText);
const csv = new File([await readFile(new URL("../../fixtures/synthetic/synthetic_uc_250.csv", import.meta.url))], "synthetic.csv");

test("existing JSON report validates, preserves evidence and derives actual KPIs", async () => {
  const report = await readJSON(new File([reportText], "report.json"));
  assert.deepEqual(dashboardMetrics(report), { total: 250, positive: 68, negative: 182, complaints: 182, clusters: 10 });
  assert.equal(filterClusters(report, "", "emerging", "complaints").length, 1);
  assert.ok(filterClusters(report, "", "recurring", "complaints").every(c => c.complaint_count >= 3));
  assert.equal(filterClusters(report, "no-such-issue", "all", "label").length, 0);
  const ordered = filterClusters(report, "", "all", "frequency");
  assert.ok(ordered.every((c, i) => i === 0 || ordered[i - 1].frequency >= c.frequency));
});

test("empty and legacy JSON snapshots remain usable without fabricated complaint totals", () => {
  const legacy = structuredClone(fixture);
  for (const r of legacy.analysis.records) delete r.complaints;
  assert.ok(isReport(legacy)); assert.equal(dashboardMetrics(legacy).complaints, null);
  const invalid = structuredClone(fixture); invalid.analysis.records[0].complaints = null;
  assert.equal(isReport(invalid), false);
  const empty = structuredClone(fixture);
  empty.collection.counts.inserted = 0; empty.analysis.records = []; empty.analysis.sentiment_counts = {};
  empty.discovery.clusters = []; delete empty.search;
  assert.ok(isReport(empty));
  assert.deepEqual(dashboardMetrics(empty), { total: 0, positive: 0, negative: 0, complaints: 0, clusters: 0 });
  assert.deepEqual(filterClusters(empty, "", "all", "complaints"), []);
});

test("JSON rejects broken evidence, missing recommendation citations and malformed files", async () => {
  for (const mutate of [
    (r: typeof fixture) => { r.discovery.clusters[0].representative_feedback[0].quote = "forged quote"; },
    (r: typeof fixture) => { r.discovery.clusters[0].recommendation.evidence_record_ids[0] = "missing"; },
    (r: typeof fixture) => { r.analysis.records.push(r.analysis.records[0]); },
  ]) { const r = structuredClone(fixture); mutate(r); assert.equal(isReport(r), false); }
  await assert.rejects(readJSON(new File(["{"], "bad.json")), /Unable to read/);
  await assert.rejects(readJSON(new File(["{}"], "bad.json")), /evidence-linked/);
});

test("CSV upload sends multipart input, validates output and refuses invalid files before fetch", async () => {
  let calls = 0;
  const fetcher: typeof fetch = async (url, options) => {
    calls++; assert.equal(url, "/api/demo/analyze"); assert.equal(options?.method, "POST");
    assert.ok(options?.body instanceof FormData); assert.equal((options.body.get("file") as File).name, "synthetic.csv");
    return Response.json(fixture);
  };
  assert.equal((await uploadCSV(csv, fetcher)).collection.counts.inserted, 250);
  for (const file of [new File(["data"], "wrong.json"), new File([], "empty.csv"), new File([new Uint8Array(5 * 1024 * 1024 + 1)], "large.csv")]) await assert.rejects(uploadCSV(file, fetcher));
  assert.equal(calls, 1);
  await assert.rejects(uploadCSV(csv, async () => Response.json({})), /validation/);
  await assert.rejects(uploadCSV(csv, async () => new Response("unreadable")), /unreadable/);
});

test("CSV upload handles access, size, busy, pipeline, unexpected and network errors safely", async () => {
  for (const [status, message] of [[400, /valid/], [403, /VOC_LOCAL_DEMO/], [413, /size limit/], [429, /Another analysis/], [422, /Python/], [500, /could not complete/]] as const) {
    await assert.rejects(uploadCSV(csv, async () => new Response("private internals", { status })), message);
  }
  await assert.rejects(uploadCSV(csv, async () => { throw new Error("private internals"); }), /Unable to reach/);
});

const uploadCSV = (file: File, fetcher?: typeof fetch) => legacyUpload(file, fetcher, { type: "synthetic", authorized: true });

function request(file: File | string = csv, headers: Record<string, string> = {}) {
  const body = new FormData(); body.append("file", file); body.append("dataset_type", "synthetic"); body.append("authorized", "true");
  return new Request("http://localhost:3000/api/demo/analyze", { method: "POST", body,
    headers: { "x-voc-loopback": "test-loopback", host: "localhost:3000", origin: "http://localhost:3000", "content-length": String(csv.size + 1024), ...headers } });
}

test("local API fails closed and handles bad uploads, malformed bodies and Python failures", async () => {
  const previous = process.env.VOC_LOCAL_DEMO;
  const python = process.env.VOC_PYTHON_PATH;
  try {
    process.env.VOC_LOCAL_DEMO = "false";
    assert.equal((await POST(request())).status, 403);
    process.env.VOC_LOCAL_DEMO = "true";
    for (const headers of ([{ host: "remote.test" }, { origin: "http://attacker.test" }] as Record<string, string>[])) assert.equal((await POST(request(csv, headers))).status, 403);
    for (const length of ["0", "-1", "99999999", "abc"]) assert.equal((await POST(request(csv, { "content-length": length }))).status, 413);
    for (const file of ["missing-file", new File([], "empty.csv"), new File(["test"], "wrong.txt")]) assert.equal((await POST(request(file))).status, 400);
    const malformed = new Request("http://localhost:3000/api/demo/analyze", { method: "POST", body: "malformed", headers: {
      host: "localhost:3000", origin: "http://localhost:3000", "x-voc-loopback": "test-loopback", "content-length": "9", "content-type": "multipart/form-data; boundary=missing" } });
    const failed = await POST(malformed); assert.equal(failed.status, 422); assert.ok(!(await failed.text()).includes("private detail"));
    process.env.VOC_PYTHON_PATH = path.resolve("../.venv/no-such-python");
    assert.equal((await POST(request())).status, 422);
    // The finally block must release the lock after a failure.
    assert.equal((await POST(request("missing-file"))).status, 400);
  } finally {
    if (previous === undefined) delete process.env.VOC_LOCAL_DEMO; else process.env.VOC_LOCAL_DEMO = previous;
    if (python === undefined) delete process.env.VOC_PYTHON_PATH; else process.env.VOC_PYTHON_PATH = python;
  }
});

test("local CSV API processes the 250-row synthetic fixture and rejects concurrent analysis", async () => {
  const previous = process.env.VOC_LOCAL_DEMO;
  const python = process.env.VOC_PYTHON_PATH;
  try {
    process.env.VOC_LOCAL_DEMO = "true";
    process.env.VOC_PYTHON_PATH = path.resolve("../.venv/Scripts/python.exe");
    const running = POST(request());
    assert.equal((await POST(request())).status, 429);
    const response = await running;
    assert.equal(response.status, 200); assert.equal(response.headers.get("cache-control"), "no-store");
    const report = await response.json(); assert.ok(isReport(report));
    assert.deepEqual(report.collection.counts, { inserted: 250, duplicate: 0, rejected: 0 });
    assert.equal(report.discovery.clusters.length, 10);
    assert.deepEqual(dashboardMetrics(report), dashboardMetrics(fixture));
  } finally {
    if (previous === undefined) delete process.env.VOC_LOCAL_DEMO; else process.env.VOC_LOCAL_DEMO = previous;
    if (python === undefined) delete process.env.VOC_PYTHON_PATH; else process.env.VOC_PYTHON_PATH = python;
  }
});

