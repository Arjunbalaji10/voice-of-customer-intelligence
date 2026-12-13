import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
process.env.VOC_LOOPBACK_TOKEN = "test-loopback";
import { csvCell, executiveSummary, issueSummaryCSV, reportJSON, trendComparison } from "../src/lib/demo/insights.ts";
import { isReport } from "../src/lib/demo/report.ts";
import { painPointQuotes, validHits, searchFeedback } from "../src/lib/demo/search.ts";
import { loadSample } from "../src/lib/demo/upload.ts";
import { POST as search } from "../src/app/api/demo/search/route.ts";
import { POST as sample } from "../src/app/api/demo/sample/route.ts";
const fixture = JSON.parse(await readFile(new URL("../../fixtures/reports/synthetic_dashboard.json", import.meta.url), "utf8"));
const payload = (query = "late arrival", complaints_only = true) => ({ report: fixture, query, complaints_only });
test("display excerpts use code-point offsets and verified parent bounds", () => {
  const point = { label: "quality", start: 2, end: 7, quote: "leaks" };
  const record = { record_id: "example", model_input: "🪣 leaks today",
    complaints: { aspects: [{ ...point, start: 0, end: 13, quote: "🪣 leaks today" }] },
    pain_points: [point, { ...point, start: 3 }, { ...point, label: "pricing" }] };
  assert.deepEqual(painPointQuotes(record), ["leaks"]);
  assert.deepEqual(painPointQuotes({ ...record, complaints: { aspects: [] } }), []);
});
function request(body: unknown, headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/demo/search", { method: "POST", body: JSON.stringify(body), headers: {
    "x-voc-loopback": "test-loopback", host: "localhost:3000", origin: "http://localhost:3000", "content-type": "application/json", ...headers,
  } });
}
async function localTest(run: () => Promise<void>) {
  const flag = process.env.VOC_LOCAL_DEMO, python = process.env.VOC_PYTHON_PATH;
  process.env.VOC_LOCAL_DEMO = "true"; process.env.VOC_PYTHON_PATH = path.resolve("../.venv/Scripts/python.exe");
  try { await run(); } finally {
    if (flag === undefined) delete process.env.VOC_LOCAL_DEMO; else process.env.VOC_LOCAL_DEMO = flag;
    if (python === undefined) delete process.env.VOC_PYTHON_PATH; else process.env.VOC_PYTHON_PATH = python;
  }
}
test("normalized trends use eligible denominators, not raw counts, with safe missing windows", () => {
  const trend = { ...fixture.discovery.clusters[0].trend, recent_count: 10, recent_denominator: 20, prior_count: 20, prior_denominator: 100 };
  assert.deepEqual(trendComparison(trend), { recent: 50, prior: 20, change: 30 });
  assert.deepEqual(trendComparison({ ...trend, prior_denominator: 0 }), { recent: 50, prior: null, change: null });
});
test("executive summary derives changed priorities and actions and handles an empty report", () => {
  const report = structuredClone(fixture);
  report.discovery.clusters[1].complaint_count = 999;
  report.discovery.clusters[1].recommendation.action = "Unique evidence-backed action";
  const summary = executiveSummary(report);
  assert.equal(summary.highest?.cluster_id, report.discovery.clusters[1].cluster_id);
  assert.equal(summary.actions[0].recommendation?.action, "Unique evidence-backed action");
  assert.equal(summary.emerging.length, report.discovery.clusters.filter((c: { trend: { emerging_candidate: boolean } }) => c.trend.emerging_candidate).length);
  report.discovery.clusters = [];
  assert.deepEqual(executiveSummary(report), { highest: null, emerging: [], actions: [] });
});
test("JSON export roundtrips all evidence; CSV neutralizes formula triggers and quotes multiline text", () => {
  const json = reportJSON(fixture); assert.deepEqual(JSON.parse(json), fixture); assert.ok(isReport(JSON.parse(json)));
  for (const value of ["=1+1", "+SUM(A1)", "-2+3", "@SUM(A1)", "  =1", "\t@SUM(A1)", "\r=1", "\n+1", "\u0000=1", "\uFEFF=1"]) assert.ok(csvCell(value).startsWith('"\''));
  assert.equal(csvCell('hello,"world"\nnext line'), '"hello,""world""\nnext line"');
  const report = structuredClone(fixture);
  report.discovery.clusters[0].label = '=HYPERLINK("http://example.test")';
  report.discovery.clusters[0].recommendation.action = '\t=1+1';
  const csv = issueSummaryCSV(report); assert.ok(csv.startsWith('\uFEFF"Issue"'));
  assert.ok(csv.includes('"\'=HYPERLINK(""http://example.test"")"'));
  assert.ok(csv.includes('"\'\t=1+1"')); assert.ok(csv.includes(report.discovery.clusters[0].recommendation.evidence_record_ids[0]));
  assert.ok(csv.includes('Recent complaint percent')); assert.ok(csv.endsWith('\r\n'));
});
test("search client sends the snapshot/filter, handles failures and rejects forged/positive evidence", async () => {
  const record = fixture.analysis.records.find((r: { complaints: { aspects: unknown[] } }) => r.complaints.aspects.length);
  const hit = { record_id: record.record_id, quote: record.model_input.slice(0, 100), method: "semantic", similarity: .8 };
  const results = await searchFeedback(fixture, "late arrival", true, async (url, options) => {
    assert.equal(url, "/api/demo/search"); assert.deepEqual(JSON.parse(options?.body as string), payload()); return Response.json({ hits: [hit] });
  });
  assert.equal(results.length, 1);
  const lexical = { record_id: record.record_id, quote: record.model_input.slice(0, 100), method: "lexical" };
  assert.deepEqual(await searchFeedback(fixture, "late arrival", true, async () =>
    Response.json({ hits: [lexical] })), [lexical]);
  assert.equal(validHits([{ ...lexical, similarity: .8 }], fixture, true), false);
  const positive = fixture.analysis.records.find((r: { complaints: { aspects: unknown[] } }) => !r.complaints.aspects.length);
  assert.equal(validHits([{ record_id: positive.record_id, quote: positive.model_input, method: "semantic", similarity: .9 }], fixture, true), false);
  for (const invalid of [{ ...hit, quote: "forged" }, { ...hit, record_id: "foreign" }, { ...hit, similarity: 2 }]) assert.equal(validHits([invalid], fixture, true), false);
  assert.equal(validHits([hit, hit], fixture, true), false);
  await assert.rejects(searchFeedback(fixture, "", true), /Enter a question/);
  await assert.rejects(searchFeedback(fixture, "late arrival", true, async () => Response.json({ hits: [{ ...hit, quote: "forged" }] })), /evidence validation/);
  for (const status of [403, 413, 422, 429, 500]) await assert.rejects(searchFeedback(fixture, "late arrival", true, async () => new Response("private detail", { status })));
  await assert.rejects(searchFeedback(fixture, "late arrival", true, async () => { throw new Error("private"); }), /Unable to reach/);
  await assert.rejects(searchFeedback(fixture, "late arrival", true, async () => new Response("bad JSON")), /could not be read/);
  assert.deepEqual(await searchFeedback(fixture, "unmatched", true, async () => Response.json({ hits: [] })), []);
});
test("sample client validates output and handles local configuration/network failures", async () => {
  assert.equal((await loadSample(async (url, options) => { assert.equal(url, "/api/demo/sample"); assert.equal(options?.method, "POST"); return Response.json(fixture); })).collection.counts.inserted, 250);
  await assert.rejects(loadSample(async () => Response.json({})), /validation/);
  await assert.rejects(loadSample(async () => new Response("private", { status: 403 })), /localhost/);
  await assert.rejects(loadSample(async () => { throw new Error("private"); }), /Unable to reach/);
});
test("search/sample gates fail closed; search rejects malformed and oversized requests", async () => {
  await localTest(async () => {
    for (const handler of [search, sample]) {
      for (const headers of [{ origin: "http://remote.test", host: "localhost:3000" }, { origin: "http://localhost:3000", host: "remote.test" }]) assert.equal((await handler(request(payload(), headers))).status, 403);
      process.env.VOC_LOCAL_DEMO = "false"; assert.equal((await handler(request(payload()))).status, 403); process.env.VOC_LOCAL_DEMO = "true";
    }
    for (const body of [{}, payload(""), payload("x".repeat(501)), { ...payload(), complaints_only: "yes" }]) assert.equal((await search(request(body))).status, 400);
    assert.equal((await search(new Request("http://localhost:3000", { method: "POST", body: "{", headers: { "x-voc-loopback": "test-loopback", host: "localhost:3000", origin: "http://localhost:3000" } }))).status, 400);
    assert.equal((await search(request({ padding: "x".repeat(5 * 1024 * 1024) }))).status, 413);
  });
});
test("real Python search API validates complaints and releases busy/failure locks", async () => {
  await localTest(async () => {
    const stale = await search(request(payload()));
    assert.equal(stale.status, 422);
    const sampleResponse = await sample(request({}));
    assert.equal(sampleResponse.status, 200);
    const report = await sampleResponse.json();
    const current = { ...payload(), report };
    const running = search(request(current)); assert.equal((await search(request(current))).status, 429);
    const response = await running; assert.equal(response.status, 200); assert.equal(response.headers.get("cache-control"), "no-store");
    const { hits } = await response.json(); assert.ok(hits.length); assert.ok(validHits(hits, report, true));
    const forged = structuredClone(report); forged.analysis.records[0].embedding = [1, ...new Array(70).fill(0)];
    const failure = await search(request({ ...current, report: forged })); assert.equal(failure.status, 422); assert.ok(!(await failure.text()).includes("Traceback"));
    process.env.VOC_PYTHON_PATH = path.resolve("../.venv/no-such-python"); assert.equal((await search(request(current))).status, 422);
    assert.equal((await search(request({}))).status, 400);
  });
});
test("one-click sample runs real CSV analysis and its report supports semantic search", async () => {
  await localTest(async () => {
    const response = await sample(request({})); assert.equal(response.status, 200);
    const report = await response.json(); assert.ok(isReport(report));
    assert.deepEqual(report.collection.counts, { inserted: 250, duplicate: 0, rejected: 0 }); assert.equal(report.discovery.clusters.length, 10);
    const lookup = await search(request({ report, query: "late arrival", complaints_only: true })); assert.equal(lookup.status, 200); assert.ok(validHits((await lookup.json()).hits, report, true));
    const paraphrase = await search(request({ report, query: "unexpected surcharge", complaints_only: true }));
    assert.equal(paraphrase.status, 200);
    const { hits } = await paraphrase.json();
    assert.ok(validHits(hits, report, true));
    assert.ok(hits.some(hit => hit.method === "lexical"));
  });
});
