import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { appendSelectedFiles, browserUpload } from "../src/lib/demo/browser-upload.ts";
const base = "http://127.0.0.1:3000";
let cookie = "";
const fetcher = async (url, options = {}) => {
  const headers = new Headers(options.headers); headers.set("Origin", base);
  if (cookie) headers.set("Cookie", cookie);
  const response = await fetch(new URL(url, base), { ...options, headers });
  const cookies = response.headers.getSetCookie();
  if (cookies.length) cookie = cookies.find(c => !c.includes("Max-Age=0"))?.split(";")[0] ?? "";
  return response;
};
const file = new File([await readFile(new URL("../../fixtures/synthetic/synthetic_uc_250.csv", import.meta.url))], "synthetic_uc_250.csv");
try {
  const selection = await appendSelectedFiles([], [file]);
  const options = selection.items[0].options;
  assert.equal(options.source, "synthetic_uc_250"); assert.equal(options.date_format, undefined); assert.deepEqual(options.mapping, {}); assert.equal(options.authorized, false);
  options.authorized = true; // Explicit test equivalent of the user's checkbox.
  const first = await browserUpload([file], [options], false, fetcher);
  assert.ok("report" in first); assert.equal(first.report.analysis.records.length, 239);
  assert.deepEqual(first.import.counts, { uploaded: 250, accepted: 239, duplicate: 11, rejected: 0 });
  assert.equal(first.report.discovery.clusters.length, 10); assert.equal(first.report.discovery.clusters.filter(c => c.recommendation).length, 7);
  const combined = await browserUpload([file], [options], false, fetcher, "combined");
  assert.ok("report" in combined); assert.deepEqual(combined.import.counts, { uploaded: 250, accepted: 0, duplicate: 250, rejected: 0 });
  assert.equal(combined.report.analysis.records.length, 239);
  const bad = new File(["review,comment\nA,B\n"], "bad.csv");
  await assert.rejects(browserUpload([bad], [{ source: "bad", authorized: true, encoding: "utf-8-sig", mapping: {} }], false, fetcher), /explicitly/);
  const state = await (await fetcher("/api/demo/session", { method: "POST" })).json(); assert.deepEqual(state.result, combined);
  const other = await fetch(`${base}/api/demo/session`, { method: "POST", headers: { Origin: base } });
  assert.equal(other.status, 200); const otherState = await other.json(); assert.equal(otherState.result, null);
  await fetch(`${base}/api/demo/session`, { method: "DELETE", headers: { Origin: base, Cookie: other.headers.getSetCookie()[0].split(";")[0] } });
  console.log(JSON.stringify({ source: options.source, manualFormat: false, previewRequired: false, initial: first.import.counts, analyzed: 239, clusters: 10, recommendations: 7, combined: combined.import.counts, failureRecovery: true, sessionIsolation: true, performance: first.report.performance }, null, 2));
} finally { if (cookie) await fetcher("/api/demo/session", { method: "DELETE" }); }
