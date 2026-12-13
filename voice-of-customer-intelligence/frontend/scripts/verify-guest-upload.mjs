// Live HTTP verification against the dedicated loopback guest launcher.
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const base = "http://127.0.0.1:3000";
const headers = { Origin: base };
// Simulate a browser retaining an in-memory session cookie after a restart.
const stale = await fetch(`${base}/api/demo/session`, { method: "POST", headers: { ...headers, Cookie: `voc_guest=${"a".repeat(64)}` } });
assert.equal(stale.status, 401);
assert.ok(stale.headers.getSetCookie().some(c => c.includes("Path=/api/demo;") && c.includes("Max-Age=0")));
assert.ok(stale.headers.getSetCookie().some(c => c.includes("Path=/;") && c.includes("Max-Age=0")));
console.log("Restart-stale cookie rejected and cleared; testing a fresh session next.");
const session = await fetch(`${base}/api/demo/session`, { method: "POST", headers });
assert.equal(session.status, 200);
const cookie = session.headers.get("set-cookie").split(";")[0];
try {
  const form = new FormData();
  form.append("files", new File([await readFile(new URL("../../fixtures/synthetic/synthetic_uc_250.csv", import.meta.url))], "synthetic_uc_250.csv"));
  form.append("options", JSON.stringify([{ source: "synthetic-uc-250", authorized: true, encoding: "utf-8-sig", mapping: {}, date_format: "%Y-%m-%dT%H:%M:%S%z" }]));
  const response = await fetch(`${base}/api/demo/upload`, { method: "POST", headers: { ...headers, Cookie: cookie }, body: form });
  const value = await response.json(); assert.equal(response.status, 200, value.error);
  assert.deepEqual(value.import.counts, { uploaded: 250, accepted: 239, duplicate: 11, rejected: 0 });
  assert.equal(value.report.analysis.status, "succeeded"); assert.equal(value.report.analysis.records.length, 239);
  const saved = await fetch(`${base}/api/demo/session`, { method: "POST", headers: { ...headers, Cookie: cookie } });
  const state = await saved.json(); assert.equal(state.hasNormalized, true); assert.deepEqual(state.result, value);
  const unauthorized = await fetch(`${base}/api/demo/upload`, { method: "POST", headers }); assert.equal(unauthorized.status, 401);
  const crossOrigin = await fetch(`${base}/api/demo/upload`, { method: "POST", headers: { Origin: "http://evil.test", Cookie: cookie } }); assert.equal(crossOrigin.status, 403);
  console.log(JSON.stringify({ counts: value.import.counts, analyzed: value.report.analysis.records.length, sentiment: value.report.analysis.sentiment_counts,
    clusters: value.report.discovery.clusters.length, recommendations: value.report.discovery.clusters.filter(c => c.recommendation).length,
    performance: value.report.performance, sessionStored: true, noSessionStatus: unauthorized.status, crossOriginStatus: crossOrigin.status }, null, 2));
} finally {
  await fetch(`${base}/api/demo/session`, { method: "DELETE", headers: { ...headers, Cookie: cookie } });
}
