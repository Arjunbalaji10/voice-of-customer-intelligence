// Integration plumbing only. Never presented as real customer analysis.
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { browserUpload, initialOptions } from "../src/lib/demo/browser-upload.ts";
import { analyzedCount, dashboardMetrics, isReport } from "../src/lib/demo/report.ts";
import { completeReport, evidencePage } from "../src/lib/demo/session-data.ts";
import { questionRequest } from "../src/lib/demo/questions.ts";
import { searchFeedback } from "../src/lib/demo/search.ts";
import { issueSummaryCSV, reportJSON } from "../src/lib/demo/insights.ts";
const base = "http://127.0.0.1:3000"; let cookie = ""; const statuses = []; const progress = [];
const fetcher = async (url, options = {}) => {
  const headers = new Headers(options.headers); headers.set("Origin", base); if (cookie) headers.set("Cookie", cookie);
  const response = await fetch(new URL(url, base), { ...options, headers });
  const changed = response.headers.getSetCookie(); if (changed.length) cookie = changed.find(c => !c.includes("Max-Age=0"))?.split(";")[0] ?? "";
  statuses.push({ url, status: response.status }); return response;
};
const root = new URL("../../../UrbanCompany-Feedback-Collector/runs/task7b_platform_synthetic/", import.meta.url);
try {
  const collection = JSON.parse(await readFile(new URL("reports/data_quality.json", root), "utf8"));
  assert.equal(collection.synthetic, true); assert.equal(collection.authorized_real_unique, 0);
  assert.deepEqual(collection.counts, { accepted: 239, duplicate: 11, rejected: 0, excluded: 0 });
  const file = new File([await readFile(new URL("processed/synthetic_import.csv", root))], "SYNTHETIC-collector-integration.csv");
  const options = { ...initialOptions(file), authorized: true, dataset: { type: "synthetic" } };
  const first = await browserUpload([file], [options], false, fetcher, "new", p => progress.push(p));
  assert.equal(analyzedCount(first.report), 239); assert.equal(first.import.counts.uploaded, 239); assert.equal(first.import.counts.duplicate, 0);
  assert.equal(dashboardMetrics(first.report).positive, 68); assert.equal(dashboardMetrics(first.report).negative, 171);
  assert.equal(first.report.discovery.clusters.length, 10); assert.equal(first.report.discovery.clusters.filter(c => c.recommendation).length, 7);
  const state = await questionRequest({ action: "list" }, fetcher);
  const answer = await questionRequest({ question: "How many reviews are negative?", revision: state.revision }, fetcher); assert.equal(answer.metrics.negative_reviews, 171);
  const hits = await searchFeedback(first.report, "appointment delay", true, fetcher); assert.ok(hits.length); assert.ok(hits.every(h => h.record.model_input.includes(h.quote)));
  const page = await evidencePage(first.report, 238, fetcher); assert.equal(page.total, 239); assert.equal(page.records.length, 1);
  const full = await completeReport(first.report, fetcher); assert.ok(isReport(full)); assert.equal(full.analysis.records.length, 239);
  assert.deepEqual(JSON.parse(reportJSON(full)), full); assert.ok(issueSummaryCSV(full).includes("Evidence record IDs"));
  assert.ok(answer.evidence.every(e => full.analysis.records.some(r => r.record_id === e.record_id && r.model_input.includes(e.quote))));
  assert.equal((await questionRequest({ action: "list" }, fetcher)).entries.length, 1);
  const combined = await browserUpload([file], [options], false, fetcher, "combined", p => progress.push(p));
  assert.equal(combined.import.counts.accepted, 0); assert.equal(combined.import.counts.duplicate, 239); assert.equal(analyzedCount(combined.report), 239);
  const next = await questionRequest({ action: "list" }, fetcher); assert.notEqual(next.revision, state.revision); assert.equal(next.entries.length, 0);
  const again = await questionRequest({ question: "Show evidence about appointment delays.", revision: next.revision }, fetcher); assert.equal(again.status, "answered");
  assert.deepEqual((await completeReport(combined.report, fetcher)).analysis.records, full.analysis.records);
  const stages = [...new Set(progress.flatMap(p => p.events.filter(e => e.status === "completed").map(e => e.stage)))]; assert.equal(stages.length, 11);
  const report = { synthetic: true, real_world_analysis_verified: false, authorized_real_unique: 0, status: "synthetic_offline_to_website_passed", collector_original_rows: 250, collector_unique: 239, collector_duplicates: 11,
    website_input: 239, website_analyzed: 239, sentiment: full.analysis.sentiment_counts, clusters: full.discovery.clusters.length,
    recurring: full.discovery.clusters.filter(c => c.recurring).length, emerging: full.discovery.clusters.filter(c => c.trend.emerging_candidate).length,
    recommendations: full.discovery.clusters.filter(c => c.recommendation).length, combined_duplicates: 239,
    completed_stages: stages, question_answering: true, evidence_log: true, semantic_search: true, full_exports: true, statuses };
  await writeFile(new URL("../../artifacts/benchmarks/task7b-collector-integration.json", import.meta.url), JSON.stringify(report, null, 2)); console.log(JSON.stringify(report, null, 2));
} finally { if (cookie) await fetcher("/api/demo/session", { method: "DELETE" }); }
