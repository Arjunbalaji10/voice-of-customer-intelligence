import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { POST as upload } from "../src/app/api/demo/upload/route.ts";
import { POST as data } from "../src/app/api/demo/data/route.ts";
import { POST as questions } from "../src/app/api/demo/questions/route.ts";
import { POST as query } from "../src/app/api/demo/query/route.ts";
import { guestSessions, INPUT_BYTES, RESULT_BYTES, EXPANDED_BYTES } from "../src/lib/demo/sessions.ts";
import { isDashboard, isReport } from "../src/lib/demo/report.ts";
import { completeReport } from "../src/lib/demo/session-data.ts";
import { reportJSON, issueSummaryCSV } from "../src/lib/demo/insights.ts";
import { resolveDatasetAuthorization } from "../src/lib/demo/dataset-authorization.ts";

process.env.VOC_LOCAL_DEMO = "true";
process.env.VOC_LOOPBACK_TOKEN = "capacity-test";
process.env.VOC_PYTHON_PATH = path.resolve("../.venv/Scripts/python.exe");
const headers = (id: string) => ({ host: "localhost:3000", origin: "http://localhost:3000", "x-voc-loopback": "capacity-test", cookie: `voc_guest=${id}` });
const request = (id: string, body: unknown) => new Request("http://localhost:3000/api/demo/data", { method: "POST", headers: { ...headers(id), "Content-Type": "application/json" }, body: JSON.stringify(body) });

test("synthetic capacity routes retain bounded analysis, evidence, questions, search and exports", { timeout: 900000, skip: process.env.VOC_CAPACITY_CHECK !== "true" }, async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "voc-capacity-test-"));
  const id = guestSessions.create();
  const observations: unknown[] = [];
  async function run(size: number, mode = "new", invalid = false, oversized = false) {
    const folder = path.join(directory, String(size));
    if (mode === "new" && !invalid && !oversized) execFileSync(process.env.VOC_PYTHON_PATH!, ["-m", "scripts.benchmark_capacity", "--worker", String(size), "--unique", "--emit-fixture", folder], { cwd: path.resolve(".."), windowsHide: true, timeout: 60000 });
    const body = new FormData();
    const files = invalid || oversized ? ["bad.csv"] : (await readdir(folder)).sort();
    for (const file of files) body.append("files", new File([invalid ? "content,at\nInvalid date,2026-02-30\n" : oversized ? new Uint8Array(INPUT_BYTES + 1) : await readFile(path.join(folder, file))], file));
    body.append("options", JSON.stringify(files.map((_, index) => ({ source: ["synthetic_play", "synthetic_reddit", "synthetic_youtube", "synthetic_quora"][index], authorized: true, encoding: "utf-8-sig", mapping: {}, dataset: { type: "synthetic" } }))));
    const began = performance.now();
    const response = await upload(new Request(`http://localhost:3000/api/demo/upload?mode=${mode}`, { method: "POST", headers: { ...headers(id), "x-voc-result": "compact-v1" }, body }));
    observations.push({ size, mode, invalid, oversized, status: response.status, seconds: (performance.now() - began) / 1000 });
    return response;
  }
  try {
    let current;
    for (const size of (process.env.VOC_CAPACITY_SIZES ?? "250,5000,10000,15000").split(",").map(Number)) {
      const response = await run(size);
      const value = await response.json();
      assert.equal(response.status, 200, JSON.stringify(value));
      assert.ok(isDashboard(value.report));
      assert.equal(value.report.analysis.record_count, size === 250 ? 239 : size);
      assert.equal(value.import.counts.rejected, 0);
      current = value;
    }
    const revision = guestSessions.questionState(id).revision;
    const began = performance.now();
    const answerResponse = await questions(request(id, { question: "How many reviews are negative?", revision }));
    assert.equal(answerResponse.status, 200);
    const answer = await answerResponse.json();
    assert.equal(answer.metrics.analyzed_reviews, 15000);
    observations.push({ question_seconds: (performance.now() - began) / 1000 });
    const searchStart = performance.now();
    const searchResponse = await query(request(id, { query: "late service arrival", complaints_only: true, revision }));
    assert.equal(searchResponse.status, 200);
    assert.ok((await searchResponse.json()).hits.length);
    observations.push({ search_seconds: (performance.now() - searchStart) / 1000 });
    const fetcher: typeof fetch = async (_url, options) => data(request(id, JSON.parse(String(options?.body))));
    const full = await completeReport(current!.report, fetcher);
    assert.ok(isReport(full));
    assert.equal(full.analysis.records.length, 15000);
    assert.equal(JSON.parse(reportJSON(full)).analysis.records.length, 15000);
    const archive = guestSessions.archive(id)!;
    assert.ok(archive.length < RESULT_BYTES);
    observations.push({ export_json_bytes: Buffer.byteLength(reportJSON(full)), issue_csv_bytes: Buffer.byteLength(issueSummaryCSV(full)), archive_bytes: archive.length, expansion_guard: EXPANDED_BYTES });
    assert.equal((await data(request(id, { action: "records", offset: 14990, limit: 10, revision }))).status, 200);
    for (const bad of [await run(15000, "new", true), await run(15000, "new", false, true), await run(15001)]) assert.ok([413, 422].includes(bad.status));
    assert.equal(guestSessions.questionState(id).revision, revision);
    assert.equal(guestSessions.questionState(id).entries.length, 1);
    assert.deepEqual(guestSessions.archive(id), archive);
    for (const type of ["real", "synthetic"] as const) assert.throws(() => resolveDatasetAuthorization("74b31e1926426b82a97e73e434f8038957835c4951808d7e7645d167eb94928f", type), /pending review/);
    const combinedResponse = await run(15000, "combined");
    const combined = await combinedResponse.json();
    assert.equal(combinedResponse.status, 200, JSON.stringify(combined));
    assert.equal(combined.import.counts.accepted, 0);
    assert.equal(combined.import.counts.duplicate, 15000);
    assert.equal(combined.report.analysis.record_count, 15000);
    assert.equal(guestSessions.questionState(id).entries.length, 0);

  } finally {
    console.log(JSON.stringify({ capacity_route_measurements: observations }));
    guestSessions.reset(id);
    await rm(directory, { recursive: true, force: true });
  }
});
