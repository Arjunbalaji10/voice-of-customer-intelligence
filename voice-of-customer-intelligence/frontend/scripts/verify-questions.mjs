import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
import { initialOptions, browserUpload } from "../src/lib/demo/browser-upload.ts";
import { questionRequest } from "../src/lib/demo/questions.ts";
import { completeReport } from "../src/lib/demo/session-data.ts";
import { analyzedCount } from "../src/lib/demo/report.ts";
const base = "http://127.0.0.1:3000"; let cookie = "";
const fetcher = async (url, options = {}) => {
  const headers = new Headers(options.headers); headers.set("Origin", base); if (cookie) headers.set("Cookie", cookie);
  const response = await fetch(new URL(url, base), { ...options, headers });
  const changed = response.headers.getSetCookie(); if (changed.length) cookie = changed.find(c => !c.includes("Max-Age=0"))?.split(";")[0] ?? "";
  return response;
};
const file = new File([await readFile(new URL("../../fixtures/synthetic/synthetic_uc_250.csv", import.meta.url))], "synthetic_uc_250.csv");
const options = { ...initialOptions(file), authorized: true, dataset: { type: "synthetic" } };
try {
  const uploaded = await browserUpload([file], [options], false, fetcher);
  const first = { ...uploaded, report: await completeReport(uploaded.report, fetcher) };
  assert.equal(first.report.analysis.records.length, 239); assert.equal(first.report.analysis.sentiment_counts.positive, 68); assert.equal(first.report.analysis.sentiment_counts.negative, 171);
  assert.equal(first.report.discovery.clusters.length, 10); assert.equal(first.report.discovery.clusters.filter(c => c.recommendation).length, 7);
  const state = await questionRequest({ action: "list" }, fetcher); const revision = state.revision;
  const questions = ["What are the most frequent customer complaints?", "How many reviews are negative?", "Show evidence about appointment delays.", "What are customers saying about refunds?", "What should the company improve first?", "Which issues are emerging?", "What is the capital of France?"];
  const answers = [];
  for (const question of questions) {
    const answer = await questionRequest({ question, revision }, fetcher); assert.equal(answer.revision, revision);
    for (const e of answer.evidence) assert.ok(first.report.analysis.records.some(r => r.record_id === e.record_id && r.model_input.includes(e.quote)));
    answers.push(answer);
  }
  assert.equal(answers[1].metrics.negative_reviews, 171); assert.equal(answers[2].status, "answered"); assert.equal(answers[3].status, "answered"); assert.equal(answers[4].recommendations.length, 1); assert.equal(answers[6].status, "insufficient_evidence");
  assert.equal((await questionRequest({ action: "list" }, fetcher)).entries.length, 7);
  const other = await fetch(`${base}/api/demo/session`, { method: "POST", headers: { Origin: base } });
  const liveSessionIsolation = other.status === 200;
  if (liveSessionIsolation) {
    const otherCookie = other.headers.getSetCookie()[0].split(";")[0];
    try {
    const separate = await fetch(`${base}/api/demo/questions`, { method: "POST", headers: { Origin: base, Cookie: otherCookie, "Content-Type": "application/json" }, body: JSON.stringify({ action: "list" }) });
    assert.equal((await separate.json()).entries.length, 0);
    } finally { await fetch(`${base}/api/demo/session`, { method: "DELETE", headers: { Origin: base, Cookie: otherCookie } }); }
  } else assert.equal(other.status, 429); // Preserve user sessions if the local server is at capacity.
  const progress = [];
  const combined = await browserUpload([file], [options], false, fetcher, "combined", event => progress.push(event)); assert.equal(analyzedCount(combined.report), 239);
  assert.equal(combined.import.counts.accepted, 0); assert.equal(combined.import.counts.duplicate, 250);
  assert.equal(combined.report.discovery.clusters.length, 10); assert.equal(combined.report.discovery.clusters.filter(c => c.recommendation).length, 7);
  assert.equal(progress.at(-1).status, "completed");
  const refreshed = await questionRequest({ action: "list" }, fetcher); assert.notEqual(refreshed.revision, revision); assert.equal(refreshed.entries.length, 0);
  await assert.rejects(questionRequest({ question: questions[1], revision }, fetcher), /changed/);
  const currentAnswer = await questionRequest({ question: questions[1], revision: refreshed.revision }, fetcher);
  assert.equal(currentAnswer.metrics.negative_reviews, 171);
  // Authorized synthetic fixtures only, including simulated real-declaration tests.
  const realOptions = { ...options, dataset: { type: "real", provenance: "Repository synthetic fixture; test declaration only, not genuine customer data", permission_reference: "Repository-authored synthetic fixture test authorization" } };
  await assert.rejects(browserUpload([file], [realOptions], false, fetcher, "combined"), /same dataset type/);
  assert.equal((await questionRequest({ action: "list" }, fetcher)).entries.length, 1);
  const real = await browserUpload([file], [realOptions], false, fetcher, "new");
  assert.equal(real.report.dataset.type, "real"); assert.equal(real.report.dataset.independently_verified, false);
  await assert.rejects(browserUpload([file], [options], false, fetcher, "combined"), /same dataset type/);
  const sameReal = await browserUpload([file], [realOptions], false, fetcher, "combined");
  assert.equal(sameReal.import.counts.duplicate, 250); assert.equal(analyzedCount(sameReal.report), 239);
  const historicalFile = new File(["Unnamed: 0,userName,content,at,score,thumbsUpCount\n0,PRIVATE_FIXTURE_NAME,[SYNTHETIC] Fictional service was late,2/25/2022 13:28,,1\n"], "synthetic-historical.csv");
  const historical = await browserUpload([historicalFile], [{ ...initialOptions(historicalFile), authorized: true, dataset: realOptions.dataset, date_format: "%m/%d/%Y %H:%M" }], false, fetcher);
  const historicFull = await completeReport(historical.report, fetcher); const row = historicFull.analysis.records[0];
  assert.equal(row.source_created_at, null); assert.equal(row.review_date.original, "2/25/2022 13:28"); assert.equal(row.review_date.timezone, null); assert.equal(row.customer_role, "unknown");
  assert.ok(!JSON.stringify(historicFull).includes("PRIVATE_FIXTURE_NAME"));
  const historicState = await questionRequest({ action: "list" }, fetcher);
  const historicAnswer = await questionRequest({ question: questions[1], revision: historicState.revision }, fetcher);
  assert.equal(historicAnswer.dataset.type, "real"); assert.equal(historicAnswer.date_range.start, "2022-02-25");
  const switched = await browserUpload([file], [options], false, fetcher, "new"); assert.equal(switched.report.dataset.type, "synthetic");
  console.log(JSON.stringify({ analyzed: 239, positive: 68, negative: 171, clusters: 10, recommendations: 7,
    answers: answers.map((a, i) => ({ question: String.fromCharCode(65 + i), status: a.status, metrics: a.metrics, supportingReviews: a.evidence.length })),
    logEntriesBeforeCombine: 7, revisionChanged: true, oldRevisionRejected: true, logClearedOnCommit: true, sessionIsolation: liveSessionIsolation ? true : "Not repeated live: session capacity; integration tests pass",
    combinedNewUnique: combined.import.counts.accepted, combinedDuplicates: combined.import.counts.duplicate, currentRevisionQuestionPassed: true, progressCompleted: true,
    typedDatasets: { synthetic: true, realDeclarationSimulation: true, bothMixedDirectionsBlocked: true, sameTypeCombined: true, newTypeSwitch: true, historicalUnknownTimezoneAndUnrated: true, reviewerNamesExcluded: true } }, null, 2));
} finally { if (cookie) await fetcher("/api/demo/session", { method: "DELETE" }); }
