import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { resolveDatasetAuthorization, registeredPendingHashes } from "../src/lib/demo/dataset-authorization.ts";
import { POST } from "../src/app/api/demo/upload/route.ts";
import { guestSessions } from "../src/lib/demo/sessions.ts";

test("ordinary data uses a declaration and restricted bytes require documented review", async () => {
  process.env.VOC_LOCAL_DEMO = "true"; process.env.VOC_LOOPBACK_TOKEN = "approval-test";
  const previous = process.env.VOC_APPROVED_DATASETS;
  const csv = "content\nFictional authorization regression only\n";
  const hash = createHash("sha256").update(csv).digest("hex");
  const entry = { status: "approved", provenance: "Repository-authored fictional fixture", permission_reference: "Test-only synthetic fixture rights" };
  process.env.VOC_PYTHON_PATH = fileURLToPath(new URL("../../.venv/Scripts/python.exe", import.meta.url));
  const id = guestSessions.create();
  try {
    const pending = "7edcfa7b6f1891bb44ebf44172bdaa9005a45b6be9e50cea328984bfa46b5a43";
    delete process.env.VOC_APPROVED_DATASETS;
    for (const type of ["real", "synthetic"] as const) {
      assert.throws(() => resolveDatasetAuthorization(pending, type), /restricted/);
    }
    for (const status of ["pending", "prohibited"]) {
      process.env.VOC_APPROVED_DATASETS = JSON.stringify({ [hash]: { status } });
      assert.throws(() => resolveDatasetAuthorization(hash, "real"), /restricted|prohibited/);
    }
    for (const lifecycle_status of ["development", "approved_for_experimentation", "approved_for_research"]) {
      process.env.VOC_APPROVED_DATASETS = JSON.stringify({ [pending]: { lifecycle_status } });
      assert.throws(() => resolveDatasetAuthorization(pending, "real"), /restricted/);
    }
    process.env.VOC_APPROVED_DATASETS = JSON.stringify({ [hash]: { ...entry, lifecycle_status: "approved_for_research", permitted_usage_scopes: ["research"] } });
    assert.throws(() => resolveDatasetAuthorization(hash, "real"), /requested use/);
    assert.equal(resolveDatasetAuthorization(hash, "real", "research").usage_scope, "research");
    process.env.VOC_APPROVED_DATASETS = "{";
    assert.throws(() => resolveDatasetAuthorization(hash, "real"), /configuration/);
    delete process.env.VOC_APPROVED_DATASETS;
    const form = new FormData(); form.append("files", new File([csv], "fictional.csv"));
    form.append("options", JSON.stringify([{ source: "fictional", authorized: true, encoding: "utf-8-sig", mapping: {}, dataset: { type: "real", provenance: "client claim", permission_reference: "client claim" } }]));
    const request = () => new Request("http://localhost:3000/api/demo/upload", { method: "POST", body: form, headers: { host: "localhost:3000", origin: "http://localhost:3000", "x-voc-loopback": "approval-test", cookie: `voc_guest=${id}` } });
    const response = await POST(request());
    assert.equal(response.status, 200);
    const source = (await response.json()).report.dataset.sources[0];
    assert.equal(source.authorization_status, "user_declared");
    assert.equal(source.sha256, hash);
    assert.equal(source.permission_reference, null);
    const committed = guestSessions.read(id).result;
    process.env.VOC_APPROVED_DATASETS = JSON.stringify({ [hash]: { status: "pending" } });
    const denied = await POST(request());
    assert.equal(denied.status, 403);
    assert.equal((await denied.json()).code, "DATASET_REVIEW_REQUIRED");
    assert.deepEqual(guestSessions.read(id).result, committed);
    process.env.VOC_APPROVED_DATASETS = JSON.stringify({ [hash]: entry, [pending]: entry });
    assert.equal(resolveDatasetAuthorization(hash, "real").authorization_status, "independently_verified");
    assert.equal(resolveDatasetAuthorization(pending, "real").authorization_status, "independently_verified");
    assert.throws(() => resolveDatasetAuthorization(pending, "synthetic"), /restricted/);
  } finally {
    guestSessions.reset(id);
    if (previous === undefined) delete process.env.VOC_APPROVED_DATASETS; else process.env.VOC_APPROVED_DATASETS = previous;
  }
});


test("registered pending collections and their provenance-linked derivatives stay blocked", () => {
  const parent = "a".repeat(64), companion = "b".repeat(64), child = "c".repeat(64);
  const registry = { datasets: [
    { permission: "authorized", metadata: { input_sha256: child, derived_from_sha256: [parent] } },
    { permission: "pending", metadata: { input_sha256: parent, related_artifacts: [{ sha256: companion }] } },
  ] };
  assert.deepEqual(registeredPendingHashes(registry), new Set([parent, companion, child]));
  const registered = "74b31e1926426b82a97e73e434f8038957835c4951808d7e7645d167eb94928f";
  for (const type of ["synthetic", "real"] as const) {
    assert.throws(() => resolveDatasetAuthorization(registered, type), /pending review/);
  }
});
