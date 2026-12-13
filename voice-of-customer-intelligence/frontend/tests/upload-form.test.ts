import { test } from "node:test";
import assert from "node:assert/strict";
import { browserUpload, configurationErrors, explainImportError, serializeOptions, type ImportOptions } from "../src/lib/demo/browser-upload.ts";
const valid: ImportOptions = { source: "synthetic-uc-250", encoding: "utf-8-sig", authorized: true, dataset: { type: "synthetic" as const }, mapping: {}, date_format: "%Y-%m-%dT%H:%M:%S%z" };
test("source identifier validation matches required contract without rewriting input", () => {
  for (const source of ["", " ", " synthetic-uc-250", "synthetic-uc-250 ", "x".repeat(201)]) {
    assert.ok(configurationErrors({ ...valid, source }).source);
    assert.throws(() => serializeOptions([{ ...valid, source }]), /File 1:/);
  }
  assert.deepEqual(configurationErrors(valid), {});
  assert.equal(configurationErrors({ ...valid, source: "x".repeat(200) }).source, undefined);
  assert.deepEqual(JSON.parse(serializeOptions([valid])), [valid]);
});
test("invalid source in any selected file is blocked before network requests", async () => {
  let calls = 0;
  const files = [new File(["text\nA\n"], "one.csv"), new File(["text\nB\n"], "two.csv")];
  await assert.rejects(browserUpload(files, [valid, { ...valid, source: "" }], true, async () => { calls++; return Response.json({}); }), /File 2:/);
  assert.equal(calls, 0);
});
test("optional settings validate without inventing values or authorization", () => {
  assert.ok(configurationErrors({ ...valid, authorized: false }).authorized);
  for (const rating_scale of [["", "5"], ["5", "1"], ["NaN", "5"], ["1.1234", "5"]] as [string, string][]) assert.ok(configurationErrors({ ...valid, rating_scale }).rating_scale);
  assert.equal(configurationErrors({ ...valid, rating_scale: ["1", "5"] }).rating_scale, undefined);
  assert.ok(configurationErrors({ ...valid, timezone_offset: "-00:00" }).timezone_offset);
  assert.equal(configurationErrors({ ...valid, date_format: "%Y-%m-%d" }).date_format, undefined);
  const minimal = { ...valid, date_format: undefined };
  const encoded = JSON.parse(serializeOptions([minimal]))[0];
  assert.equal(encoded.rating_scale, undefined); assert.equal(encoded.timezone_offset, undefined); assert.equal(encoded.date_format, undefined);
});
test("browser serialization sends the entered source and exact fixture configuration", async () => {
  const urls: string[] = [];
  await browserUpload([new File(["text\nSynthetic feedback\n"], "fixture.csv")], [valid], true, async (url, options) => {
    urls.push(String(url));
    if (urls.length === 1) return Response.json({ status: "idle" });
    assert.ok(options?.body instanceof FormData);
    assert.deepEqual(JSON.parse(options.body.get("options") as string), [valid]);
    return Response.json({ previews: [{ columns: ["text"], rows: [["Synthetic feedback"]] }] });
  });
  assert.equal(urls.length, 2);
  assert.match(explainImportError("SOURCE_INVALID"), /source identifier/);
  assert.match(explainImportError("MAPPING_AMBIGUOUS:original_text"), /explicitly/);
  assert.match(explainImportError("DATE_PRECISION_UNREPRESENTABLE"), /preserve partial dates/);
});
