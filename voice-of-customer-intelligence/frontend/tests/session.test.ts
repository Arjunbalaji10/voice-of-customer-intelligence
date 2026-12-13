// Real SSR SDK against an in-memory fake Auth HTTP server: no live requests.
import { test } from "node:test";
import assert from "node:assert/strict";
import { getAuthConfig } from "../src/lib/env.ts";
import { createSession, type CookieValue } from "../src/lib/supabase/session.ts";

const config = getAuthConfig({ NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture", VOC_APP_ORIGIN: "https://app.example" });
const user = { id: "11111111-1111-4111-8111-111111111111", aud: "authenticated", email: "fixture@example.test", email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {} };
function jwt(expires: number, sequence: number) {
  return `${Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url")}.${Buffer.from(JSON.stringify({ sub: user.id, exp: expires, aud: "authenticated", jti: sequence })).toString("base64url")}.fixture-signature`;
}
function harness(expiry = 3600) {
  const jar = new Map<string, string>();
  const writes: CookieValue[] = [];
  const headers: Record<string, string> = {};
  const calls: string[] = [];
  let tokenSequence = 0;
  const fetcher: typeof fetch = async (input) => {
    const url = String(input);
    calls.push(url.split("?")[0]);
    if (url.includes("/token")) {
      tokenSequence++;
      const lifetime = tokenSequence === 1 ? expiry : 3600;
      const expires = Math.floor(Date.now() / 1000) + lifetime;
      return Response.json({ access_token: jwt(expires, tokenSequence), refresh_token: `offline-fixture-refresh-${tokenSequence}`, expires_in: lifetime,
        expires_at: expires, token_type: "bearer", user });
    }
    if (url.endsWith("/user")) return Response.json(user);
    if (url.includes("/logout")) return new Response(null, { status: 204 });
    throw new Error("Unexpected fake Auth request");
  };
  function session() {
    return createSession(config, () => [...jar].map(([name, value]) => ({ name, value })), (values, cache) => {
      for (const value of values) { writes.push(value); if (value.options.maxAge === 0) jar.delete(value.name); else jar.set(value.name, value.value); }
      Object.assign(headers, cache);
    }, fetcher);
  }
  return { jar, writes, headers, calls, session };
}

test("SSR SDK stores HttpOnly host-only secure cookies and preserves anti-cache headers", async () => {
  const test = harness();
  const session = test.session();
  assert.equal((await session.auth.login("fixture@example.test", "offline-fixture-password")).error, null);
  assert.ok(test.writes.length);
  for (const { options } of test.writes) {
    assert.equal(options.httpOnly, true); assert.equal(options.secure, true);
    assert.equal(options.sameSite, "lax"); assert.equal(options.path, "/"); assert.equal(options.domain, undefined);
  }
  assert.match(test.headers["Cache-Control"], /private.*no-store/);
  const verified = await test.session().auth.verify();
  assert.equal(verified.user?.id, user.id);
  assert.ok(test.calls.some((url) => url.endsWith("/user")));
});

test("fresh request without cookies cannot inherit another user's session", async () => {
  const first = harness();
  await first.session().auth.login("fixture@example.test", "offline-fixture-password");
  const second = harness();
  assert.equal((await second.session().auth.verify()).user, null);
  assert.equal(second.calls.length, 0);
});

test("near-expired sessions refresh through the SSR adapter and persist new cookie/cache writes", async () => {
  const test = harness(1);
  await test.session().auth.login("fixture@example.test", "offline-fixture-password");
  const before = test.writes.length;
  const result = await test.session().auth.verify();
  assert.equal(result.user?.id, user.id);
  assert.ok(test.calls.filter((url) => url.endsWith("/token")).length >= 2);
  assert.ok(test.writes.length > before);
  assert.match(test.headers["Cache-Control"], /no-store/);
});

test("logout clears cookies even when remote revocation throws", async () => {
  const test = harness();
  await test.session().auth.login("fixture@example.test", "offline-fixture-password");
  assert.ok(test.jar.size);
  const failing = createSession(config, () => [...test.jar].map(([name, value]) => ({ name, value })),
    (values) => { for (const item of values) if (item.options.maxAge === 0) test.jar.delete(item.name); },
    async () => { throw new Error("offline provider"); });
  // Auth SDK may return a sanitized error instead of throwing; either path must clear.
  try { await failing.auth.logout(); } catch { /* Expected mocked transport failure. */ }
  assert.equal(test.jar.size, 0);
});
