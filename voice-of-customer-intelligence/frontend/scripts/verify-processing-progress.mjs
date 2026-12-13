import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { initialOptions, browserUpload } from "../src/lib/demo/browser-upload.ts";
const base = "http://127.0.0.1:3000"; let cookie = "";
const fetcher = async (url, options = {}) => {
  const headers = new Headers(options.headers); headers.set("Origin", base); if (cookie) headers.set("Cookie", cookie);
  const response = await fetch(new URL(url, base), { ...options, headers });
  const cookies = response.headers.getSetCookie(); if (cookies.length) cookie = cookies.find(c => !c.includes("Max-Age=0"))?.split(";")[0] ?? "";
  return response;
};
const file = new File([await readFile(new URL("../../fixtures/synthetic/synthetic_uc_250.csv", import.meta.url))], "synthetic_uc_250.csv");
const options = { ...initialOptions(file), authorized: true };
try {
  const snapshots = [];
  const first = await browserUpload([file], [options], false, fetcher, "new", p => snapshots.push(p));
  assert.equal(first.report.analysis.records.length, 239); assert.equal(first.import.counts.duplicate, 11);
  assert.equal(first.import.counts.uploaded, 250); assert.equal(first.import.counts.rejected, 0);
  assert.equal(first.report.discovery.clusters.length, 10); assert.equal(first.report.discovery.clusters.filter(c => c.recommendation).length, 7);
  const final = snapshots.at(-1); assert.equal(final.status, "completed"); assert.equal(final.stages.embeddings.processed, 239);
  assert.equal(final.stages.normalization.processed, 250); assert.equal(final.stages.validation.status, "completed"); assert.ok(final.events.length <= 64);
  const combinedProgress = [];
  const combined = await browserUpload([file], [options], false, fetcher, "combined", p => combinedProgress.push(p));
  assert.equal(combined.import.counts.accepted, 0); assert.equal(combined.import.counts.duplicate, 250); assert.equal(combined.report.analysis.records.length, 239);
  assert.notEqual(combinedProgress.at(-1).runId, final.runId); assert.equal(combinedProgress.at(-1).status, "completed");
  const bad = new File(["review,comment\nA,B\n"], "bad.csv"); const failures = [];
  await assert.rejects(browserUpload([bad], [{ ...initialOptions(bad), authorized: true }], false, fetcher, "new", p => failures.push(p)));
  assert.equal(failures.at(-1).status, "failed");
  assert.deepEqual((await (await fetcher("/api/demo/session", { method: "POST" })).json()).result, combined);
  const denied = await fetch(`${base}/api/demo/progress`, { method: "POST", headers: { Origin: base } }); assert.equal(denied.status, 401);
  console.log(JSON.stringify({ newCounts: first.import.counts, analyzed: 239, clusters: 10, recommendations: 7, combinedCounts: combined.import.counts,
    snapshotsWhileProcessing: snapshots.filter(p => p.status === "processing").length, retainedStages: Object.keys(final.stages), boundedEventCount: final.events.length,
    finalStatus: final.status, combinedStatus: combinedProgress.at(-1).status, failureStatus: failures.at(-1).status, previousResultPreserved: true, missingSessionStatus: denied.status }, null, 2));
} finally { if (cookie) await fetcher("/api/demo/session", { method: "DELETE" }); }
