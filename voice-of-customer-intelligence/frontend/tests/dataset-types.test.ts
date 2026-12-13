import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { POST as upload } from "../src/app/api/demo/upload/route.ts";
import { POST as questions } from "../src/app/api/demo/questions/route.ts";
import { POST as legacy } from "../src/app/api/demo/analyze/route.ts";
import { guestSessions } from "../src/lib/demo/sessions.ts";
import { validateDataset, datasetLabel, type DatasetDeclaration } from "../src/lib/demo/dataset.ts";
import { issueSummaryCSV, reportJSON } from "../src/lib/demo/insights.ts";
import { initialOptions, browserUpload } from "../src/lib/demo/browser-upload.ts";
process.env.VOC_LOCAL_DEMO = "true"; process.env.VOC_LOOPBACK_TOKEN = "dataset-test";
process.env.VOC_PYTHON_PATH = path.resolve("../.venv/Scripts/python.exe");
const headers = (id: string) => ({ host: "localhost:3000", origin: "http://localhost:3000", "x-voc-loopback": "dataset-test", cookie: `voc_guest=${id}` });
const synthetic: DatasetDeclaration = { type: "synthetic" };
// Only fabricated, authorized test rows exercise the real declaration branch.
const declaredReal: DatasetDeclaration = { type: "real", provenance: "Synthetic test of real declaration branch; not genuine customer feedback", permission_reference: "Repository-authored synthetic fixture test authorization" };
const csv = await readFile(new URL("../../fixtures/synthetic/synthetic_uc_250.csv", import.meta.url));
async function run(id: string, dataset?: DatasetDeclaration, mode = "new", content: string | Uint8Array = csv, extra = {}) {
  const form = new FormData(); form.append("files", new File([content as BlobPart], "fixture.csv"));
  form.append("options", JSON.stringify([{ source: "authorized-synthetic-fixture", authorized: true, dataset, encoding: "utf-8-sig", mapping: {}, ...extra }]));
  // Administrative approvals are limited to repository-authored synthetic test bytes.
  if (dataset?.type !== "real") delete process.env.VOC_APPROVED_DATASETS;
  else process.env.VOC_APPROVED_DATASETS = JSON.stringify({ [createHash("sha256").update(content).digest("hex")]: { status: "approved", provenance: declaredReal.provenance, permission_reference: declaredReal.permission_reference } });
  return upload(new Request(`http://localhost:3000/api/demo/upload?mode=${mode}`, { method: "POST", body: form, headers: { ...headers(id), "x-voc-result": "compact-v1" } }));
}
test("type selection has no default; declaration and permission checks precede requests", async () => {
  const file = new File([csv], "fixture.csv"); assert.equal(initialOptions(file).dataset, undefined);
  for (const invalid of [undefined, {}, { type: ["synthetic"] }, { type: "other" }, { type: "synthetic", independently_verified: true }]) assert.throws(() => validateDataset(invalid));
  assert.equal(validateDataset(declaredReal).type, "real");
  await assert.rejects(browserUpload([file], [{ ...initialOptions(file), authorized: true }], false, async () => { throw new Error("must not fetch"); }), /Choose Real/);
  const id = guestSessions.create();
  try {
    assert.equal((await run(id)).status, 400);
    assert.equal(validateDataset({ type: "real" }).type, "real");
    assert.equal((await run(id, synthetic, "new", csv, { authorized: false })).status, 403);
    assert.equal(guestSessions.read(id).result, null);
    const form = new FormData(); form.append("file", file);
    assert.equal((await legacy(new Request("http://localhost:3000/api/demo/analyze", { method: "POST", body: form, headers: { ...headers(id), "content-length": String(csv.length + 1024) } }))).status, 400);
  } finally { guestSessions.reset(id); }
});
test("typed sessions preserve revisions, logs and results on mixed combines and failed replacements", async () => {
  const id = guestSessions.create(), other = guestSessions.create();
  try {
    const initial = await run(id, synthetic); assert.equal(initial.status, 200);
    const report = (await initial.json()).report;
    assert.equal(report.dataset.sources[0].authorization_status, "user_declared");
    assert.equal(report.analysis.record_count, 239);
    assert.equal(report.discovery.clusters.length, 10);
    assert.equal(report.discovery.clusters.filter((cluster: { recommendation: unknown }) => cluster.recommendation).length, 7);
    assert.equal(guestSessions.read(id).datasetType, "synthetic");
    assert.match(datasetLabel(report.dataset), /simulated/);
    const revision = guestSessions.questionState(id).revision;
    const answerResponse = await questions(new Request("http://localhost:3000/api/demo/questions", { method: "POST", headers: { ...headers(id), "Content-Type": "application/json" }, body: JSON.stringify({ question: "How many reviews are negative?", revision }) }));
    assert.equal(answerResponse.status, 200); assert.equal((await answerResponse.json()).dataset.type, "synthetic");
    assert.equal(guestSessions.questionState(id).dataset.type, "synthetic");
    const archived = guestSessions.archive(id), normalized = guestSessions.normalized(id);
    const mixed = await run(id, declaredReal, "combined"); assert.equal(mixed.status, 409); assert.equal((await mixed.json()).code, "DATASET_TYPE_MISMATCH");
    assert.deepEqual(guestSessions.archive(id), archived); assert.deepEqual(guestSessions.normalized(id), normalized);
    assert.equal(guestSessions.questionState(id).entries.length, 1); assert.equal(guestSessions.questionState(id).revision, revision);
    assert.equal((await run(id, declaredReal, "new", "review,date\nInvalid calendar,2022-02-30\n")).status, 422);
    assert.equal(guestSessions.read(id).datasetType, "synthetic"); assert.equal(guestSessions.questionState(id).entries.length, 1);
    const combined = await run(id, synthetic, "combined"); assert.equal(combined.status, 200);
    const merged = await combined.json(); assert.equal(merged.import.counts.accepted, 0); assert.equal(merged.import.counts.duplicate, 250); assert.equal(merged.report.analysis.record_count, 239);
    assert.equal(guestSessions.questionState(id).entries.length, 0);
    assert.equal((await run(id, declaredReal)).status, 200); assert.equal(guestSessions.read(id).datasetType, "real");
    assert.equal((await run(id, synthetic, "combined")).status, 409);
    assert.equal((await run(id, declaredReal, "combined")).status, 200);
    const full = guestSessions.full(id).report;
    assert.match(datasetLabel(full.dataset), /not independently verified/);
    assert.ok(full.dataset.sources.every((source: { authorization_status: string }) => source.authorization_status === "independently_verified"));
    assert.equal(JSON.parse(reportJSON(full)).dataset.type, "real");
    assert.match(issueSummaryCSV(full), /Dataset type/); assert.match(issueSummaryCSV(full), /user-declared/);
    const noIssues = structuredClone(full); noIssues.discovery.clusters = [];
    assert.match(issueSummaryCSV(noIssues), /No discovered issues/); assert.match(issueSummaryCSV(noIssues), /user-declared/);
    assert.equal(guestSessions.read(other).datasetType, null); assert.equal(guestSessions.read(other).result, null);
    assert.equal((await run(other, declaredReal, "combined")).status, 409);
    assert.equal((await run(id, synthetic)).status, 200); assert.equal(guestSessions.read(id).datasetType, "synthetic");
  } finally { guestSessions.reset(id); guestSessions.reset(other); }
});
test("historical adapter preserves unknown timezone, dates, missing ratings and role coverage without names", async () => {
  const id = guestSessions.create();
  try {
    const historical = "Unnamed: 0,userName,content,at,score,thumbsUpCount\n0,PRIVATE_NAME,The fictional cleaner arrived late,2/25/2022 13:28,,2\n";
    const response = await run(id, declaredReal, "new", historical, { date_format: "%m/%d/%Y %H:%M" }); assert.equal(response.status, 200);
    const full = guestSessions.full(id); const record = full.report.analysis.records[0];
    assert.equal(record.source_created_at, null); assert.equal(record.review_date.original, "2/25/2022 13:28");
    assert.equal(record.review_date.precision, "minute"); assert.equal(record.review_date.timezone, null);
    assert.equal(record.customer_role, "unknown"); assert.equal(full.report.dataset.role_coverage.unknown, 1);
    assert.equal(full.report.dataset.date_coverage.start, "2022-02-25"); assert.equal(full.report.dataset.date_coverage.exact_instants, 0);
    assert.ok(!JSON.stringify(full).includes("PRIVATE_NAME"));
    assert.equal((await run(id, synthetic, "new", "content,at\nFictional service was good,2022-02-26\n")).status, 200);
    const dated = guestSessions.full(id).report.analysis.records[0]; assert.equal(dated.review_date.precision, "day"); assert.equal(dated.review_date.local, "2022-02-26"); assert.equal(dated.source_created_at, null);
  } finally { guestSessions.reset(id); }
});
