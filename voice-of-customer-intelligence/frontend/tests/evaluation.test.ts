import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { registerHooks } from "node:module";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import ts from "typescript";
import { readPreservedArtifact } from "../src/lib/demo/evaluation-baseline.ts";
import { filterFailures, filterQueries, scorecard } from "../src/lib/demo/evaluation-display.ts";
import { fetchEvaluationArtifact, openEvaluation, parseEvaluation } from "../src/lib/demo/evaluation.ts";
import { evaluationFixture, ratio, untrustedQuote } from "./fixtures/evaluation.ts";

const original = () => JSON.stringify(evaluationFixture());
test("opens an independent report and retains the original bytes and filename", async () => {
  const bytes = "\uFEFF" + JSON.stringify(evaluationFixture(), null, 2) + "\r\n";
  const file = new File([bytes], "20260103T000000Z-abcdef123456.json");
  const loaded = await openEvaluation(file, file.name);
  assert.equal(loaded.report.dataset.record_count, 1);
  assert.equal(loaded.runId, "20260103T000000Z-abcdef123456");
  assert.equal((await openEvaluation(file, "renamed.json")).runId, null);
  assert.deepEqual(await loaded.original.arrayBuffer(), await file.arrayBuffer());
  await assert.rejects(openEvaluation(new Blob([""]), "test.json"), /5 MiB/);
  await assert.rejects(openEvaluation(new Blob([" ".repeat(5 * 1024 * 1024 + 1)]), "test.json"), /5 MiB/);
});

test("rejects malformed JSON, unsupported or non-synthetic reports, and missing fields", () => {
  assert.throws(() => parseEvaluation("{"), /Invalid JSON/);
  const fixture = evaluationFixture();
  assert.throws(() => parseEvaluation(JSON.stringify({ ...fixture, schema_version: "evaluation-v2" })), /Unsupported evaluation schema/);
  fixture.dataset.dataset_type = "live";
  assert.throws(() => parseEvaluation(JSON.stringify(fixture)), /marked as synthetic/);
  fixture.dataset.dataset_type = "synthetic";
  fixture.controlled.methodology = "gold_evidence";
  assert.throws(() => parseEvaluation(JSON.stringify(fixture)), /Unsupported evaluation or review methodology/);
  assert.throws(() => parseEvaluation(JSON.stringify({ ...evaluationFixture(), metrics: undefined })), /missing, invalid or inconsistent/);
});

test("rejects contradictory evidence, metric denominators, review and matrix values", () => {
  for (const change of [
    (data: ReturnType<typeof evaluationFixture>) => { data.metrics.sentiment.accuracy = ratio(5, 2); },
    (data: ReturnType<typeof evaluationFixture>) => { data.metrics.sentiment.confusion_matrix.positive.unknown = 2; },
    (data: ReturnType<typeof evaluationFixture>) => { data.review.reduced_independence = false; },
    (data: ReturnType<typeof evaluationFixture>) => { data.metrics.retrieval.all.precision = ratio(1, 0); },
    (data: ReturnType<typeof evaluationFixture>) => { data.cases.queries[0].predicted[0].external_id = "missing-record"; },
  ]) {
    const data = evaluationFixture();
    change(data);
    assert.throws(() => parseEvaluation(JSON.stringify(data)), /invalid or inconsistent/);
  }
});

test("filters query and failure outcomes", () => {
  const report = parseEvaluation(original());
  const queries = report.cases.queries;
  assert.equal(filterQueries(queries, "all", "").length, 2);
  assert.equal(filterQueries(queries, "exact_word", "TEST-Q1").length, 1);
  assert.equal(filterQueries(queries, "empty", "").length, 1);
  assert.equal(filterQueries(queries, "relevant", "sample").length, 1);
  assert.equal(filterQueries(queries, "semantic", "").length, 0);
  assert.equal(filterQueries(queries, "missed", "").length, 0);
  assert.equal(filterFailures(report, "sentiment").length, 1);
  assert.equal(filterFailures(report, "factors").length, 0);
});

test("keeps measured zero, unavailable metrics, and retrieval target distinct", () => {
  const view = scorecard(parseEvaluation(original()));
  assert.equal(view.percentage[0].actual, "0.00%");
  assert.equal(view.percentage[4].actual, "Unavailable");
  assert.equal(view.percentage[2].status, "Structurally unattainable");
  assert.equal(view.percentage[2].target, .8);
  assert.equal(view.ceiling.value, .2);
  assert.deepEqual(view.slots, { numerator: 1, denominator: 5 });
  assert.equal(view.unsupported, 0);
  assert.equal(view.hypotheses, 0);
});

test("restricts baseline access and paths and reports a missing artifact", async () => {
  const previous = process.env.VOC_LOCAL_DEMO;
  const host = "127.0.0.1:3000";
  const endpoint = (query: string, origin = `http://${host}`, requestHost = host, body?: string) =>
    new Request(`http://${host}/api/demo/evaluation?${query}`, { method: "POST", headers: { "x-voc-loopback": "test-loopback", host: requestHost, origin }, body });
  try {
    delete process.env.VOC_LOCAL_DEMO;
    assert.equal((await readPreservedArtifact(endpoint("format=json"))).status, 403);
    process.env.VOC_LOCAL_DEMO = "true";
    assert.equal((await readPreservedArtifact(endpoint("format=json", "http://other.test"))).status, 403);
    assert.equal((await readPreservedArtifact(endpoint("format=json", "http://other.test", "other.test"))).status, 403);
    for (const query of ["format=../secrets", "format=json&path=../secrets", "format=json&format=markdown", ""]) {
      assert.equal((await readPreservedArtifact(endpoint(query))).status, 400);
    }
    assert.equal((await readPreservedArtifact(endpoint("format=json", `http://${host}`, host, "path=../secrets"))).status, 400);
    assert.equal((await readPreservedArtifact(endpoint("format=json"), fileURLToPath(new URL("./fixtures/", import.meta.url)))).status, 404);
  } finally {
    if (previous === undefined) delete process.env.VOC_LOCAL_DEMO;
    else process.env.VOC_LOCAL_DEMO = previous;
  }
  await assert.rejects(fetchEvaluationArtifact("json", async () => new Response(null, { status: 404 })), /import.*manually/);
});

test("reads successful HTTP artifact bytes without reserialization", async () => {
  const bytes = original() + "\r\n";
  const artifact = await fetchEvaluationArtifact("json", async (url, init) => {
    assert.equal(url, "/api/demo/evaluation?format=json");
    assert.equal(init?.method, "POST");
    return new Response(bytes, { headers: { "content-disposition": 'attachment; filename="20260103T000000Z-abcdef123456.json"' } });
  });
  assert.equal(await artifact.original.text(), bytes);
  assert.equal((await openEvaluation(artifact.original, artifact.filename, true)).baseline, true);
});

test("renders scorecard, confusion matrix, both discovery modes and safely escapes evidence", async () => {
  // Existing Node test runner does not transform JSX. Use the installed TypeScript compiler for this subtree only.
  const hooks = registerHooks({
    load(url, context, next) {
      if (!url.includes("/demo/evaluation/") || !url.endsWith(".tsx")) return next(url, context);
      const source = readFileSync(new URL(url), "utf8");
      return { format: "module", shortCircuit: true, source: ts.transpileModule(source, {
        compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext, jsx: ts.JsxEmit.ReactJSX },
        fileName: url,
      }).outputText };
    },
  });
  try {
    const report = parseEvaluation(original());
    const { Classification, EvidenceAndFactors, Headline } = await import("../src/app/demo/evaluation/metrics.tsx");
    const { Discovery } = await import("../src/app/demo/evaluation/discovery.tsx");
    const { Retrieval } = await import("../src/app/demo/evaluation/cases.tsx");
    const views = [createElement(Classification, { report }), createElement(EvidenceAndFactors, { report }),
      createElement(Headline, { scores: scorecard(report) }), createElement(Discovery, { report, baseline: false }),
      createElement(Retrieval, { report })];
    const markup = views.map(view => renderToStaticMarkup(view)).join("");
    for (const pattern of [/Sentiment confusion matrix/, /Expected ↓ \/ Predicted →/, /unknown/, /0\.00%/, /Unavailable/, /0\/1 · support 1/,
      /Actual 20\.00%/, /Ceiling 20\.00%/, /Target 80\.00%/, /End-to-end discovery/, /Controlled predicted-evidence evaluation/,
      /Zero hypotheses were generated/, /does not define a record-level abstention decision metric/, /&lt;img src=x/]) assert.match(markup, pattern);
    assert.ok(!markup.includes(untrustedQuote));
  } finally { hooks.deregister(); }
});

test("research quality retains the evaluation route as a secondary technical resource", async () => {
  const source = await readFile(new URL("../src/app/demo/technical-validation.tsx", import.meta.url), "utf8");
  assert.ok(source.includes('href="/demo/evaluation"'));
});
process.env.VOC_LOOPBACK_TOKEN = "test-loopback";
