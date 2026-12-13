import { test } from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { GuestSessions, guestSessions } from "../src/lib/demo/sessions.ts";
import { POST, DELETE } from "../src/app/api/demo/progress/route.ts";
import { executeGuest, withGuestDirectory } from "../src/lib/demo/resources.ts";
import { browserUpload } from "../src/lib/demo/browser-upload.ts";
import { access, readFile } from "node:fs/promises";
import type { RunProgress } from "../src/lib/demo/progress.ts";

test("bounded safe run progress is isolated, retained for fast completion, and reset", async () => {
  const store = new GuestSessions(); const a = store.create(), b = store.create();
  await store.run(a, async () => {
    const id = store.progress(a)!.runId;
    for (let count = 0; count < 200; count++) store.event(a, id, { stage: "sentiment", status: "processing", processed: count, total: 200, review: "PRIVATE" });
    store.event(a, id, { stage: "unknown", status: "completed", processed: 1, total: 1 });
    return { normalized: Buffer.alloc(0), result: {} };
  });
  const progress = store.progress(a)!; assert.equal(progress.status, "completed"); assert.equal(progress.events.length, 64);
  assert.ok(!JSON.stringify(progress).includes("PRIVATE")); assert.equal(store.progress(b), null);
  store.reset(a); assert.throws(() => store.progress(a));
});
test("failure, cancellation and timeout preserve previous results with truthful terminal states", async () => {
  const store = new GuestSessions({ timeout: 10 }); const id = store.create();
  await store.run(id, async () => ({ normalized: Buffer.from("old"), result: { old: true } }));
  await assert.rejects(store.run(id, async () => { throw new Error("private details"); }));
  assert.equal(store.progress(id)!.status, "failed"); assert.deepEqual(store.read(id).result, { old: true });
  for (const cancel of [true, false]) {
    const running = store.run(id, async signal => {
      await new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
      return { normalized: Buffer.alloc(0), result: {} };
    });
    await assert.rejects(store.run(id, async () => ({ normalized: Buffer.alloc(0), result: {} })), /Another analysis/);
    if (cancel) store.cancel(id);
    await assert.rejects(running);
    assert.equal(store.progress(id)!.status, cancel ? "cancelled" : "failed");
    assert.equal(store.progress(id)!.code, cancel ? "CANCELLED" : "PROCESSING_TIMEOUT");
    assert.deepEqual(store.read(id).result, { old: true });
  }
});
function request(cookie: string, origin = "http://localhost:3000") { return new Request("http://localhost:3000/api/demo/progress", { method: "POST", headers: { host: "localhost:3000", origin, "x-voc-loopback": "progress-test", cookie: `voc_guest=${cookie}` } }); }
test("progress and cancellation require the owning session and unchanged local gates", async () => {
  process.env.VOC_LOCAL_DEMO = "true"; process.env.VOC_LOOPBACK_TOKEN = "progress-test";
  const a = guestSessions.create(), b = guestSessions.create();
  try {
    await guestSessions.run(a, async () => ({ normalized: Buffer.alloc(0), result: {} }));
    assert.ok((await (await POST(request(a))).json()).progress);
    assert.equal((await (await POST(request(b))).json()).progress, null);
    assert.equal((await POST(request("forged"))).status, 401); assert.equal((await DELETE(request("forged"))).status, 401);
    assert.equal((await POST(request(a, "http://evil.test"))).status, 403);
  } finally { guestSessions.reset(a); guestSessions.reset(b); }
});
test("real Python emits progress before subprocess completion without delays", async () => {
  let observed = 0;
  await withGuestDirectory(async directory => {
    await executeGuest(path.resolve("../.venv/Scripts/python.exe"), ["-c", 'import json; print(json.dumps({"stage":"sentiment","status":"completed","processed":1,"total":1}),flush=True)'], process.cwd(), path.join(directory, "unused.json"), 1000, undefined, () => { observed++; });
    assert.equal(observed, 1);
  });
});

test("fast uploads fetch final backend progress without relying on polling ticks", async () => {
  const report = JSON.parse(await readFile(new URL("../../fixtures/reports/synthetic_dashboard.json", import.meta.url), "utf8"));
  let polls = 0; const observed: RunProgress[] = [];
  const done: RunProgress = { runId: "new-run", status: "completed", elapsed: 0.001, stages: {}, events: [] };
  await browserUpload([new File(["text\nSynthetic review\n"], "a.csv")], [{ source: "synthetic", authorized: true, dataset: { type: "synthetic" as const }, encoding: "utf-8-sig", mapping: {} }], false, async url => {
    if (url === "/api/demo/session") return Response.json({});
    if (url === "/api/demo/progress") { polls++; return Response.json({ progress: polls === 1 ? { ...done, runId: "old-run" } : done }); }
    return Response.json({ report, import: {} });
  }, "new", progress => observed.push(progress));
  assert.equal(polls, 2); assert.deepEqual(observed, [done]);
});

test("development module reload preserves ownership, results and progress singleton", async () => {
  const id = guestSessions.create();
  try {
    await guestSessions.run(id, async () => ({ normalized: Buffer.from("old"), result: { retained: true } }));
    const reloaded = await import(new URL("../src/lib/demo/sessions.ts?progress-reload-test", import.meta.url).href) as { guestSessions: GuestSessions };
    assert.equal(reloaded.guestSessions, guestSessions);
    assert.deepEqual(reloaded.guestSessions.read(id).result, { retained: true });
    assert.equal(reloaded.guestSessions.progress(id)!.status, "completed");
  } finally { guestSessions.reset(id); }
});

test("real child cancellation and session timeout finish cleanup before releasing the run", async () => {
  for (const cancelled of [true, false]) {
    const store = new GuestSessions({ timeout: cancelled ? 60000 : 20 }); const id = store.create(); let temporary = "";
    await assert.rejects(store.run(id, signal => withGuestDirectory(async directory => {
      temporary = directory;
      const runId = store.progress(id)!.runId;
      await executeGuest(path.resolve("../.venv/Scripts/python.exe"), ["-c", 'import json,time; print(json.dumps({"stage":"embeddings","status":"processing","processed":0,"total":1}),flush=True); time.sleep(30)'], process.cwd(), path.join(directory, "output.json"), 60000, signal, event => {
        store.event(id, runId, event); if (cancelled) store.cancel(id);
      });
      return { normalized: Buffer.alloc(0), result: {} };
    })));
    assert.equal(store.progress(id)!.status, cancelled ? "cancelled" : "failed");
    await assert.rejects(access(temporary));
    await store.run(id, async () => ({ normalized: Buffer.alloc(0), result: {} }));
  }
});
