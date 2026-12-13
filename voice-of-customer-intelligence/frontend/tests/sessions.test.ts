import { test } from "node:test";
import assert from "node:assert/strict";
import { GuestSessions, guestSessions, sessionCookie, sessionId, INPUT_BYTES } from "../src/lib/demo/sessions.ts";
import { ensureGuestSession } from "../src/lib/demo/browser-upload.ts";
import { localDemoAllowed } from "../src/lib/demo/local.ts";
import { POST, GET, DELETE } from "../src/app/api/demo/session/route.ts";
import { withGuestDirectory, executeGuest, boundedUpload } from "../src/lib/demo/resources.ts";
import { access } from "node:fs/promises";
import path from "node:path";

test("unguessable sessions validate, isolate, copy data and expire", async () => {
  let now = 0;
  const store = new GuestSessions({ lifetime: 100 }, () => now);
  const a = store.create(), b = store.create(); assert.match(a, /^[a-f0-9]{64}$/); assert.notEqual(a, b);
  await store.run(a, async () => ({ normalized: Buffer.from("redacted"), result: { count: 1 } }));
  assert.equal(store.read(b).result, null);
  const data = store.normalized(a)!; data.fill(0); assert.equal(store.normalized(a)!.toString(), "redacted");
  assert.throws(() => store.read("forged"), /missing or expired/);
  now = 101; assert.throws(() => store.read(a), /expired/);
});
test("capacity, concurrency, bounds and failure preserve successful results", async () => {
  const store = new GuestSessions({ sessions: 2 }); const a = store.create(), b = store.create();
  assert.throws(() => store.create(), /capacity/);
  await store.run(a, async () => ({ normalized: Buffer.from("old"), result: { old: true } }));
  let release!: () => void;
  const running = store.run(a, async () => { await new Promise<void>(resolve => { release = resolve; }); throw new Error("failure"); });
  await assert.rejects(store.run(b, async () => ({ normalized: Buffer.alloc(0), result: {} })), /Another analysis/);
  release(); await assert.rejects(running, /failure/);
  assert.deepEqual(store.read(a).result, { old: true }); assert.equal(store.normalized(a)!.toString(), "old");
  await assert.rejects(store.run(a, async () => ({ normalized: Buffer.alloc(INPUT_BYTES + 1), result: {} })), /resource limit/);
  assert.deepEqual(store.read(a).result, { old: true });
  store.reset(a); assert.throws(() => store.read(a)); assert.ok(store.create());
});
test("timeout waits for work cleanup and releases processing slot", async () => {
  const store = new GuestSessions({ timeout: 5 }); const id = store.create(); let cleaned = false;
  await assert.rejects(store.run(id, async signal => {
    await new Promise<void>(resolve => signal.addEventListener("abort", () => { cleaned = true; resolve(); }, { once: true }));
    return { normalized: Buffer.alloc(0), result: {} };
  }), /timed out/);
  assert.ok(cleaned); assert.equal(store.read(id).result, null);
  await store.run(id, async () => ({ normalized: Buffer.alloc(0), result: {} }));
});
test("reset cancels active work and prevents late result publication", async () => {
  const store = new GuestSessions(); const id = store.create();
  const running = store.run(id, async signal => {
    await new Promise<void>(resolve => signal.addEventListener("abort", () => resolve(), { once: true }));
    return { normalized: Buffer.alloc(0), result: { private: true } };
  });
  store.reset(id); await assert.rejects(running, /cancelled/); assert.throws(() => store.read(id));
});
function request(headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/demo/session", { headers: { host: "localhost:3000", origin: "http://localhost:3000", "x-voc-loopback": "test-loopback", ...headers } });
}
test("local transport, origin, DNS rebinding and opt-in fail closed", () => {
  process.env.VOC_LOCAL_DEMO = "true"; process.env.VOC_LOOPBACK_TOKEN = "test-loopback";
  assert.ok(localDemoAllowed(request()));
  for (const headers of ([{ host: "evil.test" }, { origin: "http://evil.test" }, { "x-voc-loopback": "forged" }, { forwarded: "for=127.0.0.1" }] as Record<string, string>[])) assert.equal(localDemoAllowed(request(headers)), false);
  delete process.env.VOC_LOOPBACK_TOKEN; assert.equal(localDemoAllowed(request()), false);
  process.env.VOC_LOOPBACK_TOKEN = "test-loopback";
  process.env.VOC_LOCAL_DEMO = "false"; assert.equal(localDemoAllowed(request()), false);
});
test("session API cookie ownership, reset and invalid requests", async () => {
  process.env.VOC_LOCAL_DEMO = "true"; process.env.VOC_LOOPBACK_TOKEN = "test-loopback";
  assert.equal((await POST(request({ origin: "http://evil.test" }))).status, 403);
  const response = await POST(request()); assert.equal(response.status, 200);
  const cookie = response.headers.get("set-cookie")!; assert.match(cookie, /HttpOnly; SameSite=Strict/);
  const req = request({ cookie: cookie.split(";")[0] });
  assert.equal((await GET(req)).status, 200); assert.equal((await GET(request())).status, 401);
  assert.equal((await GET(request({ cookie: "voc_guest=bad" }))).status, 401);
  assert.equal((await DELETE(req)).status, 200); assert.equal((await GET(req)).status, 401);
  assert.match(sessionCookie("test", 0), /Max-Age=0/);
  assert.throws(() => sessionId(request({ cookie: "voc_guest=a; voc_guest=b" })));
});

test("real child timeout and failure remove temporary workspaces", async () => {
  const python = path.resolve("../.venv/Scripts/python.exe");
  for (const [script, timeout] of [["import time; time.sleep(30)", 40], ["raise SystemExit(1)", 1000]] as const) {
    let directory = "";
    await assert.rejects(withGuestDirectory(async dir => {
      directory = dir;
      await executeGuest(python, ["-c", script], process.cwd(), path.join(dir, "report.json"), timeout);
    }));
    await assert.rejects(access(directory));
  }
});
test("stream size is bounded even when claimed content length is small", async () => {
  const req = new Request("http://localhost:3000", { method: "POST", body: "x".repeat(100), headers: { "content-length": "1" } });
  await assert.rejects(boundedUpload(req, 10), /limit/);
});

test("restart-stale and duplicate-path browser cookies recover without adopting old sessions", async () => {
  process.env.VOC_LOCAL_DEMO = "true"; process.env.VOC_LOOPBACK_TOKEN = "test-loopback";
  const old = guestSessions.create(); guestSessions.reset(old);
  for (const stale of [`voc_guest=${old}`, `voc_guest=${old}; voc_guest=${old}`]) {
    let cookie = stale; const statuses: number[] = [];
    const fetcher: typeof fetch = async () => {
      const response = await POST(request(cookie ? { cookie } : {})); statuses.push(response.status);
      const changed = response.headers.getSetCookie();
      if (response.status === 401) {
        assert.ok(changed.some(c => c.includes("Path=/api/demo;") && c.includes("Max-Age=0")));
        assert.ok(changed.some(c => c.includes("Path=/;") && c.includes("Max-Age=0")));
        cookie = "";
      } else if (changed.length) cookie = changed[0].split(";")[0];
      return response;
    };
    const response = await ensureGuestSession(fetcher); assert.equal(response.status, 200);
    assert.deepEqual(statuses, [401, 200]); assert.equal((await response.json()).result, null);
    const renewed = sessionId(request({ cookie })); assert.notEqual(renewed, old); guestSessions.reset(renewed);
  }
  let calls = 0;
  assert.equal((await ensureGuestSession(async () => { calls++; return new Response("", { status: 401 }); }, undefined, false)).status, 401);
  assert.equal(calls, 1, "Combined Analysis never silently creates a replacement session");
  const denied = await POST(request({ cookie: `voc_guest=${old}`, origin: "http://evil.test" }));
  assert.equal(denied.status, 403); assert.equal(denied.headers.get("set-cookie"), null);
});
