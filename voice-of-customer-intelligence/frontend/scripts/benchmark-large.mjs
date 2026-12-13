// Live loopback requests using the same client, validators and exporters as /demo.
import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { initialOptions, browserUpload } from "../src/lib/demo/browser-upload.ts";
import { questionRequest } from "../src/lib/demo/questions.ts";
import { isReport, dashboardMetrics } from "../src/lib/demo/report.ts";
import { issueSummaryCSV, reportJSON } from "../src/lib/demo/insights.ts";

const base = "http://127.0.0.1:3000";
const runs = [];
const fixture = async size => new File([await readFile(new URL(`../../fixtures/synthetic/synthetic_uc_${size}.csv`, import.meta.url))], `synthetic_uc_${size}.csv`);
for (const size of [1000, 2500, 5000]) {
  let cookie = "";
  const requests = [];
  const fetcher = async (url, options = {}) => {
    const headers = new Headers(options.headers); headers.set("Origin", base); if (cookie) headers.set("Cookie", cookie);
    // Preserve Task 7A's historical full-envelope baseline intentionally.
    headers.delete("x-voc-result");
    const start = performance.now();
    const response = await fetch(new URL(url, base), { ...options, headers });
    const changed = response.headers.getSetCookie(); if (changed.length) cookie = changed.find(c => !c.includes("Max-Age=0"))?.split(";")[0] ?? "";
    const entry = { url, status: response.status, seconds: (performance.now() - start) / 1000 };
    if (!response.ok) entry.error = await response.clone().json();
    requests.push(entry); return response;
  };
  const run = { input_records: size, requests, progress: [], question_seconds: [] };
  const upload = async (file, mode) => {
    const start = performance.now();
    try { return { value: await browserUpload([file], [{ ...initialOptions(file), authorized: true, dataset: { type: "synthetic" } }], false, fetcher, mode, p => run.progress.push(p)), seconds: (performance.now() - start) / 1000 }; }
    catch (error) { return { error: error.message, seconds: (performance.now() - start) / 1000 }; }
  };
  const ask = async (state, report) => {
    const start = performance.now(); const answer = await questionRequest({ question: "How many reviews are negative?", revision: state.revision }, fetcher);
    run.question_seconds.push((performance.now() - start) / 1000);
    assert.equal(answer.metrics.negative_reviews, report.analysis.sentiment_counts.negative ?? 0);
    for (const evidence of answer.evidence) assert.ok(report.analysis.records.some(r => r.record_id === evidence.record_id && r.model_input.includes(evidence.quote)));
    return answer;
  };
  try {
    // Baseline permits checking preservation when a larger dataset cannot commit.
    const baseline = await upload(await fixture(250), "new"); assert.ok(baseline.value);
    const file = await fixture(size); const fresh = await upload(file, "new");
    run.new_analysis = { seconds: fresh.seconds, error: fresh.error ?? null, committed: !!fresh.value };
    let current = fresh.value ?? baseline.value;
    assert.ok(isReport(current.report)); assert.ok(dashboardMetrics(current.report));
    const state = await questionRequest({ action: "list" }, fetcher);
    await ask(state, current.report); await ask(state, current.report);
    assert.equal((await questionRequest({ action: "list" }, fetcher)).entries.length, 2);
    const combined = await upload(file, "combined");
    run.combined_analysis = { seconds: combined.seconds, error: combined.error ?? null, committed: !!combined.value, counts: combined.value?.import.counts ?? null };
    const refreshed = await questionRequest({ action: "list" }, fetcher);
    if (combined.value) {
      assert.equal(combined.value.import.counts.accepted, 0); assert.equal(combined.value.import.counts.duplicate, size);
      assert.equal(combined.value.report.analysis.records.length, size - size / 20);
      assert.notEqual(refreshed.revision, state.revision); assert.equal(refreshed.entries.length, 0);
      current = combined.value;
    } else {
      assert.equal(refreshed.revision, state.revision); assert.equal(refreshed.entries.length, 2);
      const saved = await (await fetcher("/api/demo/session", { method: "POST" })).json();
      assert.deepEqual(saved.result, current); run.failed_analysis_preserved_dataset_and_log = true;
    }
    await ask(refreshed, current.report);
    const exported = reportJSON(current.report); const csv = issueSummaryCSV(current.report);
    assert.ok(isReport(JSON.parse(exported))); assert.ok(csv.split("\n").length >= current.report.discovery.clusters.length + 1);
    run.exports = { records: current.report.analysis.records.length, json_bytes: Buffer.byteLength(exported), issue_csv_bytes: Buffer.byteLength(csv), scope: fresh.value ? "large committed report" : "preserved 250-record baseline; large export blocked" };
    const anonymous = await fetch(`${base}/api/demo/progress`, { method: "POST", headers: { Origin: base } }); assert.equal(anonymous.status, 401);
    const other = await fetch(`${base}/api/demo/session`, { method: "POST", headers: { Origin: base } }); assert.equal(other.status, 200);
    const otherCookie = other.headers.getSetCookie()[0].split(";")[0];
    try {
      const isolated = await fetch(`${base}/api/demo/questions`, { method: "POST", headers: { Origin: base, Cookie: otherCookie, "Content-Type": "application/json" }, body: JSON.stringify({ action: "list" }) });
      const otherState = await isolated.json(); assert.equal(otherState.revision, null); assert.equal(otherState.entries.length, 0);
    } finally { await fetch(`${base}/api/demo/session`, { method: "DELETE", headers: { Origin: base, Cookie: otherCookie } }); }
    assert.ok(run.progress.some(p => p.events.some(e => e.stage === "sentiment")));
    assert.ok(!requests.some(r => r.status === 409)); run.no_409 = true; run.session_isolation = true;
    run.status = fresh.value && combined.value ? "succeeded" : "blocked_by_existing_limits";
  } catch (error) { run.status = "verification_failed"; run.error = error.message; process.exitCode = 1; }
  finally { if (cookie) await fetcher("/api/demo/session", { method: "DELETE" }); }
  runs.push(run); console.log(JSON.stringify({ ...run, requests: undefined, progress: undefined }));
}
await mkdir(new URL("../../artifacts/benchmarks/", import.meta.url), { recursive: true });
await writeFile(new URL("../../artifacts/benchmarks/task7a-http.json", import.meta.url), JSON.stringify({ measured_at: new Date().toISOString(), node: process.version, base, browser_rendering: "pending; no browser automation available", runs }, null, 2));
