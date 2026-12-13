import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { browserUpload, initialOptions } from "../src/lib/demo/browser-upload.ts";
import { analyzedCount, dashboardMetrics, isReport, isDashboard } from "../src/lib/demo/report.ts";
import { questionRequest } from "../src/lib/demo/questions.ts";
import { completeReport, evidencePage, sessionData } from "../src/lib/demo/session-data.ts";
import { searchFeedback } from "../src/lib/demo/search.ts";
import { reportJSON, issueSummaryCSV } from "../src/lib/demo/insights.ts";
const base = "http://127.0.0.1:3000", runs = [];
for (const size of [250, 1000, 2500, 5000]) {
  let cookie = ""; const requests = []; const progress = []; const begin = performance.now();
  const fetcher = async (url, options = {}) => {
    const headers = new Headers(options.headers); headers.set("Origin", base); if (cookie) headers.set("Cookie", cookie);
    const start = performance.now(); const response = await fetch(new URL(url, base), { ...options, headers });
    const set = response.headers.getSetCookie(); if (set.length) cookie = set.find(c => !c.includes("Max-Age=0"))?.split(";")[0] ?? "";
    const bytes = (await response.clone().arrayBuffer()).byteLength;
    requests.push({ url, status: response.status, seconds: (performance.now() - start) / 1000, bytes }); return response;
  };
  const run = { input_records: size, requests, progress };
  try {
    const expected = size === 250 ? 239 : size * .95;
    const file = new File([await readFile(new URL(`../../fixtures/synthetic/synthetic_uc_${size}.csv`, import.meta.url))], `synthetic_uc_${size}.csv`);
    const options = { ...initialOptions(file), authorized: true, dataset: { type: "synthetic" } };
    if (size !== 250) {
      // Match Task 7A's warm, baseline-backed session before timing New.
      const baseline = new File([await readFile(new URL("../../fixtures/synthetic/synthetic_uc_250.csv", import.meta.url))], "synthetic_uc_250.csv");
      await browserUpload([baseline], [{ ...initialOptions(baseline), authorized: true, dataset: { type: "synthetic" } }], false, fetcher);
      requests.length = 0;
    }
    let start = performance.now(); const first = await browserUpload([file], [options], false, fetcher, "new", p => progress.push(p)); run.new_seconds = (performance.now() - start) / 1000;
    assert.ok(isDashboard(first.report)); assert.equal(isReport(first.report), false); assert.equal(analyzedCount(first.report), expected);
    assert.equal(first.report.dataset.type, "synthetic"); assert.equal(first.report.dataset.independently_verified, false);
    assert.equal(first.import.counts.duplicate, size - expected); assert.equal(first.import.counts.rejected, 0);
    assert.equal(dashboardMetrics(first.report).total, expected);
    if (size === 250) { assert.equal(dashboardMetrics(first.report).positive, 68); assert.equal(dashboardMetrics(first.report).negative, 171); assert.equal(first.report.discovery.clusters.length, 10); assert.equal(first.report.discovery.clusters.filter(c => c.recommendation).length, 7); }
    const state = await questionRequest({ action: "list" }, fetcher);
    start = performance.now(); const answer = await questionRequest({ question: "How many reviews are negative?", revision: state.revision }, fetcher); run.question_seconds = (performance.now() - start) / 1000;
    assert.equal(answer.metrics.analyzed_reviews, expected); assert.equal(answer.metrics.negative_reviews, first.report.analysis.sentiment_counts.negative);
    assert.equal(answer.dataset.type, "synthetic");
    const embeddedIds = new Set(first.report.analysis.records.map(r => r.record_id));
    assert.ok(answer.evidence.some(e => !embeddedIds.has(e.record_id))); run.question_evidence_outside_dashboard = true;
    start = performance.now(); const hits = await searchFeedback(first.report, "appointment delay", true, fetcher); run.search_seconds = (performance.now() - start) / 1000; assert.ok(hits.length);
    for (const hit of hits) assert.ok(hit.record.model_input.includes(hit.quote));
    assert.equal((await questionRequest({ action: "list" }, fetcher)).entries.length, 1);
    start = performance.now(); const firstPage = await evidencePage(first.report, 0, fetcher); const lastPage = await evidencePage(first.report, expected - 1, fetcher); run.evidence_seconds = (performance.now() - start) / 1000;
    assert.equal(firstPage.records.length, 10); assert.equal(lastPage.records.length, 1); assert.equal(lastPage.next, null);
    const end = await evidencePage(first.report, expected, fetcher); assert.equal(end.records.length, 0);
    await assert.rejects(evidencePage(first.report, expected + 1, fetcher), /Offset/);
    await assert.rejects(sessionData(first.report, { action: "records", limit: 26 }, fetcher), /1–25/);
    start = performance.now(); const full = await completeReport(first.report, fetcher); const json = reportJSON(full), csv = issueSummaryCSV(full); run.export_seconds = (performance.now() - start) / 1000;
    assert.equal(full.analysis.records.length, expected); assert.deepEqual(JSON.parse(json), full);
    assert.equal(JSON.parse(json).dataset.type, "synthetic"); assert.match(csv, /simulated findings/);
    for (const evidence of answer.evidence) assert.ok(full.analysis.records.some(r => r.record_id === evidence.record_id && r.model_input.includes(evidence.quote)));
    assert.deepEqual(lastPage.records[0], full.analysis.records.at(-1));
    run.export_bytes = Buffer.byteLength(json); run.issue_csv_bytes = Buffer.byteLength(csv);
    run.export_record_ids_unique = new Set(full.analysis.records.map(r => r.record_id)).size;
    const oldRevision = first.report.revision;
    start = performance.now(); const combined = await browserUpload([file], [options], false, fetcher, "combined", p => progress.push(p)); run.combined_seconds = (performance.now() - start) / 1000;
    assert.equal(analyzedCount(combined.report), expected); assert.equal(combined.import.counts.accepted, 0); assert.equal(combined.import.counts.duplicate, size);
    run.combined_counts = combined.import.counts;
    const current = await questionRequest({ action: "list" }, fetcher); assert.notEqual(current.revision, oldRevision); assert.equal(current.entries.length, 0);
    await assert.rejects(evidencePage(first.report, 0, fetcher), /changed/);
    const after = await questionRequest({ question: "Show evidence about appointment delays.", revision: current.revision }, fetcher); assert.equal(after.status, "answered");
    const combinedFull = await completeReport(combined.report, fetcher); assert.deepEqual(combinedFull.analysis.records, full.analysis.records);
    assert.equal(combinedFull.discovery.clusters.length, full.discovery.clusters.length);
    const badFile = new File(["review,date\nFictional review,2026-02-30\n"], "invalid.csv");
    await assert.rejects(browserUpload([badFile], [{ ...initialOptions(badFile), authorized: true, dataset: { type: "synthetic" } }], false, fetcher, "new"));
    assert.equal((await questionRequest({ action: "list" }, fetcher)).revision, current.revision); assert.equal((await questionRequest({ action: "list" }, fetcher)).entries.length, 1);
    const unauth = await fetch(`${base}/api/demo/data`, { method: "POST", headers: { Origin: base, "Content-Type": "application/json" }, body: JSON.stringify({ action: "records", revision: current.revision }) }); assert.equal(unauth.status, 401);
    const other = await fetch(`${base}/api/demo/session`, { method: "POST", headers: { Origin: base } });
    if (other.status === 200) {
      const otherCookie = other.headers.getSetCookie()[0].split(";")[0];
      try {
      for (const action of ["records", "export"]) {
        const isolated = await fetch(`${base}/api/demo/data`, { method: "POST", headers: { Origin: base, Cookie: otherCookie, "Content-Type": "application/json" }, body: JSON.stringify({ action, revision: current.revision }) });
        assert.equal(isolated.status, 409);
      }
      } finally { await fetch(`${base}/api/demo/session`, { method: "DELETE", headers: { Origin: base, Cookie: otherCookie } }); }
      run.cross_session_reads_rejected = true;
    } else {
      assert.equal(other.status, 429); // Keep existing user sessions and resource ceilings intact.
      run.cross_session_reads_rejected = null;
      run.isolation_check_limitation = "Additional live session unavailable at capacity; independent-session isolation is covered by frontend integration tests.";
    }
    assert.ok(progress.some(p => p.events.some(e => e.stage === "normalization" && e.status === "completed" && e.total === size)));
    run.completed_stages = [...new Set(progress.flatMap(p => p.events.filter(e => e.status === "completed").map(e => e.stage)))];
    assert.equal(run.completed_stages.length, 11);
    run.dashboard_bytes = requests.find(r => r.url === "/api/demo/upload?mode=new" && r.status === 200).bytes;
    run.archive_response_bytes = requests.filter(r => r.url === "/api/demo/data" && r.status === 200).reduce((largest, r) => Math.max(largest, r.bytes), 0);
    run.status = "passed";
  } catch (error) { run.status = "failed"; run.error = error.stack; process.exitCode = 1; }
  finally { if (cookie) await fetcher("/api/demo/session", { method: "DELETE" }); }
  run.total_http_workflow_seconds = (performance.now() - begin) / 1000; runs.push(run); console.log(JSON.stringify({ ...run, requests: undefined, progress: undefined }));
}
await mkdir(new URL("../../artifacts/benchmarks/", import.meta.url), { recursive: true });
await writeFile(new URL("../../artifacts/benchmarks/task7b3-http.json", import.meta.url), JSON.stringify({ measured_at: new Date().toISOString(), node: process.version, runs, browser_rendering: "pending" }, null, 2));
