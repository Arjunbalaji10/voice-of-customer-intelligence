import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { tmpdir } from "node:os";
import { loadAnalysis } from "../src/lib/demo/persistent-analysis.ts";
import { researchRequest } from "../src/lib/demo/research-client.ts";

test("absent studies are empty; corrupt and incomplete studies remain errors", async () => {
  const directory = await mkdtemp(path.join(tmpdir(), "voc-empty-study-"));
  const previous = process.cwd();
  const store = process.env.VOC_ANALYSIS_STORE_DIRECTORY;
  try {
    await mkdir(path.join(directory, "frontend"));
    process.chdir(path.join(directory, "frontend"));
    process.env.VOC_ANALYSIS_STORE_DIRECTORY = path.join(directory, "store");
    assert.equal(await loadAnalysis(), null);
    await mkdir(path.join(directory, "store"));
    await writeFile(path.join(directory, "store/analysis.bin"), "broken");
    await assert.rejects(loadAnalysis, /header invalid/);
    await rm(path.join(directory, "store/analysis.bin"));
    const baseline = path.join(directory, "artifacts/discovery/task14a-20261211-224239");
    await mkdir(baseline, { recursive: true });
    await writeFile(path.join(baseline, "normalized.csv"), "incomplete");
    await assert.rejects(loadAnalysis, /incomplete/);
  } finally {
    process.chdir(previous);
    if (store === undefined) delete process.env.VOC_ANALYSIS_STORE_DIRECTORY;
    else process.env.VOC_ANALYSIS_STORE_DIRECTORY = store;
    await rm(directory, { recursive: true, force: true });
  }
});

test("research uploads do not require a private saved study", async () => {
  const routes: string[] = [];
  const fetcher: typeof fetch = async input => {
    const route = String(input);
    routes.push(route);
    if (route === "/api/demo/session") return Response.json({ hasNormalized: false });
    assert.equal(route, "/api/demo/research");
    return Response.json({ uploaded: true, dataset_type: "synthetic" });
  };
  const result = await researchRequest(new FormData(), { fetcher }) as { uploaded: boolean };
  assert.equal(result.uploaded, true);
  assert.deepEqual(routes, ["/api/demo/session", "/api/demo/research"]);
});
