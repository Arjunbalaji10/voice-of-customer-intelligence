import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import path from "node:path";
process.env.VOC_LOOPBACK_TOKEN = "test-loopback";
import { POST } from "../src/app/api/demo/analyze/route.ts";
import { isReport } from "../src/lib/demo/report.ts";
import { reportJSON } from "../src/lib/demo/insights.ts";

test("generated root cause report validates with exact spans, cohort references and linked actions", async () => {
  const flag = process.env.VOC_LOCAL_DEMO;
  const python = process.env.VOC_PYTHON_PATH;
  process.env.VOC_LOCAL_DEMO = "true";
  process.env.VOC_PYTHON_PATH = path.resolve("../.venv/Scripts/python.exe");
  try {
    const csv = await readFile(new URL("../../fixtures/synthetic/root_cause/development.csv", import.meta.url));
    const form = new FormData();
    form.append("dataset_type", "synthetic"); form.append("authorized", "true");
    form.append("file", new File([csv], "development.csv"));
    const response = await POST(new Request("http://localhost:3000/api/demo/analyze", { method: "POST", body: form,
      headers: { "x-voc-loopback": "test-loopback", host: "localhost:3000", origin: "http://localhost:3000", "content-length": String(csv.length + 1024) } }));
    assert.equal(response.status, 200);
    const result = await response.json();
    assert.equal(isReport(result), true);
    assert.equal(isReport(JSON.parse(reportJSON(result))), true);
    const root = result.discovery.root_cause;
    assert.deepEqual(root.issues.map((item: { status: string }) => item.status),
      ["findings_available", "contested", "insufficient_evidence"]);
    const unicode = root.issues[0].factors.flatMap((factor: { evidence: unknown[] }) => factor.evidence)
      .find((span: { record_id: string }) => result.analysis.records.some(
        (record: { record_id: string; model_input: string }) => record.record_id === span.record_id &&
          /[\u{10000}-\u{10ffff}]/u.test(record.model_input)));
    assert.ok(unicode, "fixture exercises JavaScript code-point offsets");
    const badOffset = structuredClone(result);
    const span = badOffset.discovery.root_cause.issues[0].factors.flatMap((f: { evidence: unknown[] }) => f.evidence)
      .find((e: { record_id: string }) => e.record_id === unicode.record_id);
    span.start += 1; span.end += 1;
    assert.equal(isReport(badOffset), false);

    const malformed = [
      (r: typeof result) => { r.discovery.root_cause.snapshot_id = "wrong"; },
      (r: typeof result) => { r.discovery.root_cause.issues[0].factors[0].evidence[0].record_id = "wrong"; },
      (r: typeof result) => { r.discovery.root_cause.issues[0].factors[0].supporting_record_ids[1] =
        r.discovery.root_cause.issues[0].factors[0].supporting_record_ids[0]; },
      (r: typeof result) => { r.discovery.root_cause.issues[0].verification_actions[0].hypothesis_id = "wrong"; },
      (r: typeof result) => { r.discovery.root_cause.issues[0].priority.score = 100.1; },
    ];
    for (const mutate of malformed) {
      const clone = structuredClone(result);
      mutate(clone);
      assert.equal(isReport(clone), false);
    }
  } finally {
    if (flag === undefined) delete process.env.VOC_LOCAL_DEMO; else process.env.VOC_LOCAL_DEMO = flag;
    if (python === undefined) delete process.env.VOC_PYTHON_PATH; else process.env.VOC_PYTHON_PATH = python;
  }
});

test("legacy report without root cause remains valid", async () => {
  const legacy = JSON.parse(await readFile(new URL("../../fixtures/reports/synthetic_dashboard.json", import.meta.url), "utf8"));
  assert.equal(legacy.discovery.root_cause, undefined);
  assert.ok(isReport(legacy));
});
