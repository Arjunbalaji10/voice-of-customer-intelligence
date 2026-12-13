import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:3000";
const session = await fetch(`${base}/api/demo/session`, { method: "POST", headers: { Origin: base } });
assert.equal(session.status, 200);
const headers = { Origin: base, Cookie: session.headers.get("set-cookie").split(";")[0] };
const config = { source: "synthetic-uc-250", authorized: true, encoding: "utf-8-sig", mapping: {}, date_format: "%Y-%m-%dT%H:%M:%S%z" };
const fixture = new File([await readFile(new URL("../../fixtures/synthetic/synthetic_uc_250.csv", import.meta.url))], "synthetic.csv");
async function upload(mode, file, options = config) {
  const body = new FormData(); body.append("files", file); body.append("options", JSON.stringify([options]));
  const response = await fetch(`${base}/api/demo/upload?mode=${mode}`, { method: "POST", headers, body });
  return { status: response.status, value: await response.json() };
}
try {
  assert.equal((await upload("combined", fixture)).status, 409);
  const first = await upload("new", fixture); assert.equal(first.status, 200, first.value.error);
  const repeated = await upload("combined", fixture); assert.equal(repeated.status, 200, repeated.value.error);
  assert.equal(repeated.value.import.previous_accepted, 239);
  assert.deepEqual(repeated.value.import.counts, { uploaded: 250, accepted: 0, duplicate: 250, rejected: 0 });
  assert.equal(repeated.value.report.analysis.records.length, 239);
  const extra = new File(["text\n[SYNTHETIC] The cleaner left paint on my curtains and refused to clean it.\n[SYNTHETIC] The booking app repeatedly deleted my confirmed appointment.\n[SYNTHETIC] Excellent professional cleaning of the balcony railings today.\n"], "extra.csv");
  const combined = await upload("combined", extra, { source: "synthetic-extra", authorized: true });
  assert.equal(combined.status, 200, combined.value.error);
  assert.deepEqual(combined.value.import.counts, { uploaded: 3, accepted: 3, duplicate: 0, rejected: 0 });
  assert.equal(combined.value.report.analysis.records.length, 242);
  const failed = await upload("combined", new File(["review,comment\nA,B\n"], "bad.csv"), { source: "synthetic-bad", authorized: true });
  assert.equal(failed.status, 422);
  const state = await (await fetch(`${base}/api/demo/session`, { method: "POST", headers })).json();
  assert.deepEqual(state.result, combined.value);
  const replaced = await upload("new", extra, { source: "synthetic-new", authorized: true });
  assert.equal(replaced.status, 200); assert.equal(replaced.value.report.analysis.records.length, 3);
  assert.equal(replaced.value.import.history.length, 1);
  console.log(JSON.stringify({ initial: first.value.import.counts, reupload: repeated.value.import.counts,
    combined: { previousAccepted: combined.value.import.previous_accepted, counts: combined.value.import.counts, analyzed: combined.value.report.analysis.records.length,
      sources: combined.value.import.source_breakdown, sentiment: combined.value.report.analysis.sentiment_counts, clusters: combined.value.report.discovery.clusters.length,
      recommendations: combined.value.report.discovery.clusters.filter(c => c.recommendation).length, performance: combined.value.report.performance },
    missingPreviousStatus: 409, failedCombineStatus: failed.status, previousResultRetained: true, newReplacementAnalyzed: replaced.value.report.analysis.records.length }, null, 2));
} finally { await fetch(`${base}/api/demo/session`, { method: "DELETE", headers }); }
