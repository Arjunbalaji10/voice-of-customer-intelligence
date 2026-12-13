import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import * as ts from "typescript";
import * as jsxRuntime from "react/jsx-runtime";
import * as client from "../src/lib/demo/browser-upload.ts";
import * as reportHelpers from "../src/lib/demo/report.ts";
import * as datasetHelpers from "../src/lib/demo/dataset.ts";

test("filename defaults are independent, bounded and never authorize data", async () => {
  for (const [name, expected] of [["synthetic_uc_250.csv", "synthetic_uc_250"], [" Urban_company_reviews.CSV ", "Urban_company_reviews"], ["google_play_reviews.csv", "google_play_reviews"], [".csv", ""], ["../bad.csv", ""]]) {
    const options = client.initialOptions(new File(["text\nA\n"], name));
    assert.equal(options.source, expected); assert.equal(options.authorized, false); assert.deepEqual(options.mapping, {}); assert.equal(options.date_format, undefined);
  }
  assert.equal(client.initialOptions(new File(["x"], "a".repeat(201) + ".csv")).source.length, 200);
  assert.equal(client.initialOptions(new File(["x"], "a".repeat(199) + " " + "b".repeat(10) + ".csv")).source, "a".repeat(199));
  const first = new File(["text\nA\n"], "first.csv"), renamed = new File(["text\nA\n"], "renamed.csv"), different = new File(["text\nB\n"], "first.csv");
  const batch = await client.appendSelectedFiles([], [first, renamed, different]);
  assert.equal(batch.items.length, 2); assert.equal(batch.warnings.length, 1);
  batch.items[0].options.source = "user-edited";
  const retained = await client.appendSelectedFiles(batch.items, [renamed]);
  assert.equal(retained.items[0].options.source, "user-edited");
  assert.equal((await client.appendSelectedFiles([], [first])).items.length, 1, "later batches permit intentional reupload");
  const large = new File([new Uint8Array(3 * 1024 * 1024)], "large.csv");
  const largeSelection = await client.appendSelectedFiles([], [large]);
  const repeatedLarge = await client.appendSelectedFiles(largeSelection.items, [large]);
  assert.equal(repeatedLarge.items.length, 1); assert.equal(repeatedLarge.warnings.length, 1, "duplicate bytes do not consume aggregate selected-file capacity");
});

test("identical rejection reasons are grouped with affected row counts", () => {
  const groups = client.summarizeRejections([{ status: "rejected", reason: "DATE_FORMAT_REQUIRED" }, { status: "rejected", reason: "DATE_FORMAT_REQUIRED" }, { status: "rejected", reason: "INVALID_RATING" }]);
  assert.equal(groups.length, 2); assert.equal(groups[0].count, 2);
});

type View = { type: unknown; props: Record<string, unknown> };
function elements(value: unknown): View[] {
  if (Array.isArray(value)) return value.flatMap(elements);
  if (!value || typeof value !== "object" || !("props" in value)) return [];
  const node = value as View; return [node, ...elements(node.props.children)];
}

test("Evidence Log renders the dataset label and hides stale entries after a revision/type switch", async () => {
  const source = await readFile(new URL("../src/app/demo/questions.tsx", import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const state = { revision: "old", snapshotId: "snapshot", dataset: { type: "synthetic" }, entries: [{ question_id: "one", question: "OLD_QUESTION", status: "answered", evidence: [] }] };
  let cursor = 0;
  const hooks = { useEffect: () => {}, useState: () => [[state, "", null, false, ""][cursor++], () => {}] };
  const compiled = { exports: {} as { default: (props: unknown) => unknown } };
  new Function("require", "exports", code)((name: string) => {
    if (name === "react") return hooks;
    if (name === "react/jsx-runtime") return jsxRuntime;
    if (name.endsWith("/dataset")) return datasetHelpers;
    if (name.endsWith("/questions")) return {};
    if (name.endsWith("/evidence-reader")) return {default:()=>null};
    if (name.endsWith(".css")) return {};
    throw new Error(`Unexpected import ${name}`);
  }, compiled.exports);
  const render = (revision: string, type: string) => { cursor = 0; return JSON.stringify(compiled.exports.default({ report: { revision, dataset: { type }, discovery: { snapshot_id: "snapshot" } }, onBusyChange: () => {}, disabled: false })); };
  assert.match(render("old", "synthetic"), /OLD_QUESTION/);
  assert.match(render("old", "synthetic"), /simulated findings/);
  const switched = render("new", "real"); assert.doesNotMatch(switched, /OLD_QUESTION/); assert.match(switched, /not independently verified/);
  assert.match(render("old", "synthetic"), /OLD_QUESTION/, "failed analysis retaining the old revision keeps its log visible");
});
test("actual component file/authorization/preview/run handlers preserve automatic configuration", async () => {
  // Run the real TSX handlers with a small hook harness; no DOM/browser claims.
  const source = await readFile(new URL("../src/app/demo/browser-upload.tsx", import.meta.url), "utf8");
  const code = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const states: unknown[] = []; let cursor = 0;
  const hooks = { useEffect: () => {}, useState: (initial: unknown) => {
    const index = cursor++; if (!(index in states)) states[index] = initial;
    return [states[index], (update: unknown) => { states[index] = typeof update === "function" ? update(states[index]) : update; }];
  } };
  const compiled = { exports: {} as { default: (props: unknown) => unknown } };
  new Function("require", "exports", code)((name: string) => {
    if (name === "react") return hooks;
    if (name === "react/jsx-runtime") return jsxRuntime;
    if (name.endsWith("/processing-progress")) return { default: () => null };
    if (name.endsWith("/evidence-records")) return { default: () => null };
    if (name.endsWith("/report")) return reportHelpers;
    if (name.endsWith("/dataset")) return datasetHelpers;
    if (name.endsWith(".css")) return {};
    if (name.endsWith("/browser-upload")) return client;
    throw new Error(`Unexpected import ${name}`);
  }, compiled.exports);
  let completed = 0;
  const render = () => { cursor = 0; return elements(compiled.exports.default({ onComplete: () => { completed++; }, onReset: () => {} })); };
  const call = async (node: View, handler: string, event?: unknown) => { await (node.props[handler] as (event?: unknown) => unknown)(event); };
  const find = (predicate: (node: View) => boolean) => { const node = render().find(predicate); assert.ok(node); return node; };
  const file = new File([await readFile(new URL("../../fixtures/synthetic/synthetic_uc_250.csv", import.meta.url))], "synthetic_uc_250.csv");
  await call(find(n => n.props.type === "file"), "onChange", { target: { files: [file], value: "" } });
  assert.equal((states[0] as client.SelectedFile[])[0].options.source, "synthetic_uc_250");
  assert.equal(find(n => n.props.children === "Run Analysis").props.disabled, true);
  await call(find(n => n.props.type === "checkbox"), "onChange", { target: { checked: true } });
  assert.equal(find(n => n.props.children === "Run Analysis").props.disabled, true, "dataset type is not preselected");
  await call(find(n => n.props["aria-label"] === "Dataset type"), "onChange", { target: { value: "real" } });
  assert.equal(find(n => n.props.children === "Run Analysis").props.disabled, false, "approval is checked by the server");
  assert.equal(render().filter(n => n.props.type === "checkbox").length, 1);
  assert.doesNotMatch(JSON.stringify(render()), /Documented source provenance|Applicable processing permission|ABSA/);
  await call(find(n => n.props["aria-label"] === "Dataset type"), "onChange", { target: { value: "synthetic" } });
  assert.equal(find(n => n.props.children === "Run Analysis").props.disabled, false, "no mandatory preview");
  const report = JSON.parse(await readFile(new URL("../../fixtures/reports/synthetic_dashboard.json", import.meta.url), "utf8"));
  const previousFetch = globalThis.fetch; const sent: client.ImportOptions[][] = [];
  globalThis.fetch = async (url, options) => {
    if (url === "/api/demo/session") return Response.json({ status: "idle" });
    if (url === "/api/demo/progress") return Response.json({ progress: null });
    assert.ok(options?.body instanceof FormData);
    sent.push(JSON.parse(options.body.get("options") as string));
    if (String(url).includes("preview=true")) return Response.json({ previews: [{ columns: ["original_text"], rows: [["Synthetic preview"]] }] });
    return Response.json({ report, import: { mode: "new", previous_accepted: 0, files: 1, counts: { uploaded: 250, accepted: 250, duplicate: 0, rejected: 0 }, source_breakdown: {}, history: [], outcomes: [], provenance: [] } });
  };
  try {
    await call(find(n => n.props.children === "Preview Columns"), "onClick");
    assert.equal(sent[0][0].date_format, undefined); assert.deepEqual(sent[0][0].mapping, {});
    assert.equal(sent[0][0].dataset?.type, "synthetic");
    await call(find(n => n.props.value === "synthetic_uc_250" && n.type === "input"), "onChange", { target: { value: "edited-source" } });
    await call(find(n => n.props.children === "Preview Columns"), "onClick");
    assert.equal(sent[1][0].source, "edited-source");
    // Subsequent Run uses the same configuration; successful selection is cleared.
    await call(find(n => n.props.children === "Run Analysis"), "onClick");
    assert.equal(sent[2][0].source, "edited-source"); assert.equal(completed, 1); assert.deepEqual(states[0], []);
    await call(find(n => n.props.type === "file"), "onChange", { target: { files: [file], value: "" } });
    await call(find(n => n.props.type === "checkbox"), "onChange", { target: { checked: true } });
    await call(find(n => n.props.children === "Run Analysis"), "onClick");
    assert.equal(sent[3][0].source, "synthetic_uc_250"); assert.equal(sent[3][0].date_format, undefined); assert.deepEqual(sent[3][0].mapping, {});
    assert.equal(completed, 2, "select, authorize and run works without preview or technical edits");
  } finally { globalThis.fetch = previousFetch; }
});
