// Offline unit tests: Auth provider and database gateway are mocks, never live.
import { test } from "node:test";
import assert from "node:assert/strict";
import { getAuthConfig, getPublicConfig } from "../src/lib/env.ts";
import { handleAuthMutation, handleCallback, loadOwnedWorkspace, verifyUser, type AuthGateway } from "../src/lib/auth/policy.ts";

const env = { NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_fixture", VOC_APP_ORIGIN: "http://localhost:3000" };
const config = getAuthConfig(env);
const confirmed = { id: "owner-a", email_confirmed_at: "2026-01-01T00:00:00Z" };
function gateway(overrides: Partial<AuthGateway> = {}): AuthGateway {
  return { verify: async () => ({ user: confirmed, error: null }), login: async () => ({ error: null }),
    signup: async () => ({ error: null }), logout: async () => ({ error: null }), exchange: async () => ({ error: null }), ...overrides };
}
function request(body: unknown = { email: "user@example.test", password: "correct-long-password" }, headers: Record<string, string> = {}) {
  return new Request("http://localhost:3000/api/auth/login", { method: "POST", headers: { Origin: config.appOrigin, "Content-Type": "application/json", ...headers }, body: JSON.stringify(body) });
}

test("environment rejects secret keys, malformed/insecure origins and unsafe flag values without echoing values", () => {
  for (const patch of [
    { NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_secret_fixture" },
    { NEXT_PUBLIC_SUPABASE_URL: "http://remote.example" },
    { NEXT_PUBLIC_SUPABASE_URL: "https://user:password@example.test" },
    { VOC_APP_ORIGIN: "https://example.test/?token=private" },
    { VOC_AUTH_SIGNUP_ENABLED: "yes" },
  ]) {
    assert.throws(() => getAuthConfig({ ...env, ...patch }), { message: "Required configuration is missing or invalid." });
  }
  assert.throws(() => getAuthConfig({ ...env, VOC_APP_ORIGIN: undefined, NODE_ENV: "production" }));
  assert.throws(() => getPublicConfig({}));
  assert.equal(config.signupEnabled, false);
  assert.equal(getAuthConfig({ ...env, VOC_APP_ORIGIN: "https://app.example" }).secureCookies, true);
});

test("login fails before provider invocation on missing/forged Origin and cross-site requests", async () => {
  let calls = 0;
  const auth = gateway({ login: async () => { calls++; return { error: null }; } });
  const cases: Record<string, string>[] = [{ Origin: "https://attacker.example" }, { Origin: "" }, { "sec-fetch-site": "cross-site" }];
  for (const headers of cases) {
    assert.equal((await handleAuthMutation("login", request(undefined, headers), config, auth)).status, 403);
  }
  assert.equal(calls, 0);
});

test("strict credentials reject extra identity fields, bad email, weak signup and oversized body", async () => {
  let calls = 0;
  const auth = gateway({ login: async () => { calls++; return { error: null }; } });
  for (const body of [{ email: "x", password: "p" }, { email: "a@b.test", password: "p", user_id: "other" },
    { email: "a@b.test", password: 1 }, null]) {
    assert.equal((await handleAuthMutation("login", request(body), config, auth)).status, 400);
  }
  assert.equal((await handleAuthMutation("login", request({ email: "a@b.test", password: "x".repeat(5000) }), config, auth)).status, 413);
  assert.equal((await handleAuthMutation("signup", request({ email: "a@b.test", password: "short" }), { ...config, signupEnabled: true }, auth)).status, 400);
  assert.equal(calls, 0);
});

test("signup disabled by default; enabled signup sends only fixed same-origin callback and generic result", async () => {
  let destination = "";
  const auth = gateway({ signup: async (_email, _password, target) => { destination = target; return { error: { status: 422 } }; } });
  assert.equal((await handleAuthMutation("signup", request(), config, auth)).status, 403);
  const response = await handleAuthMutation("signup", request(), { ...config, signupEnabled: true }, auth);
  assert.equal(response.status, 200);
  assert.equal(destination, "http://localhost:3000/auth/callback");
  assert.match((await response.json()).message, /If registration/);
});

test("verified login succeeds without returning user tokens or accepting email-only identity", async () => {
  const response = await handleAuthMutation("login", request(), config, gateway());
  assert.equal(response.status, 200);
  assert.deepEqual(await response.json(), { message: "Signed in." });
  assert.match(response.headers.get("cache-control")!, /private.*no-store/);
  assert.equal((await verifyUser(gateway({ verify: async () => ({ user: { id: "a" }, error: null }) }))).status, 403);
});

test("invalid credentials, expired/revoked identity, upstream failures and throttling fail closed", async () => {
  assert.equal((await handleAuthMutation("login", request(), config, gateway({ login: async () => ({ error: { status: 400 } }) }))).status, 401);
  assert.equal((await handleAuthMutation("login", request(), config, gateway({ login: async () => ({ error: { status: 429 } }) }))).status, 429);
  assert.equal((await verifyUser(gateway({ verify: async () => ({ user: confirmed, error: { status: 401 } }) }))).status, 401);
  assert.equal((await verifyUser(gateway({ verify: async () => { throw new Error("private provider details"); } }))).status, 503);
  const response = await handleAuthMutation("login", request(), config, gateway({ login: async () => { throw new Error("secret"); } }));
  assert.equal(response.status, 503);
  assert.equal((await response.text()).includes("secret"), false);
});

test("unconfirmed login clears its session and logout reports failed remote revocation", async () => {
  let logouts = 0;
  const auth = gateway({ verify: async () => ({ user: { id: "unconfirmed" }, error: null }), logout: async () => { logouts++; return { error: null }; } });
  assert.equal((await handleAuthMutation("login", request(), config, auth)).status, 403);
  assert.equal(logouts, 1);
  assert.equal((await handleAuthMutation("logout", request(), config, gateway({ logout: async () => ({ error: { status: 500 } }) }))).status, 503);
});

test("callback ignores malicious next URLs and fails safely on missing/replayed code", async () => {
  const success = await handleCallback(new Request("http://localhost:3000/auth/callback?code=valid&next=https://attacker.example"), config, gateway());
  assert.equal(success.headers.get("location"), "http://localhost:3000/account");
  for (const query of ["", "?code=a&code=b", "?error=private-details"]) {
    const response = await handleCallback(new Request(`http://localhost:3000/auth/callback${query}`), config, gateway());
    assert.equal(response.headers.get("location"), "http://localhost:3000/login?notice=confirmation-failed");
  }
  let unexpectedLogouts = 0;
  const replay = await handleCallback(new Request("http://localhost:3000/auth/callback?code=used"), config,
    gateway({ exchange: async () => ({ error: { status: 400 } }), logout: async () => { unexpectedLogouts++; return { error: null }; } }));
  assert.equal(replay.headers.get("location"), "http://localhost:3000/login?notice=confirmation-failed");
  assert.equal(unexpectedLogouts, 0, "A failed code exchange must not log out an existing session.");
});

const id = "11111111-1111-4111-8111-111111111111";
test("workspace gate never reads data for anonymous users and binds reads to verified owner", async () => {
  let reads = 0;
  const response = await loadOwnedWorkspace(gateway({ verify: async () => ({ user: null, error: null }) }), id,
    async () => { reads++; return { data: null, error: false }; });
  assert.equal(response.status, 401);
  assert.equal(reads, 0);
  const owned = await loadOwnedWorkspace(gateway(), id, async (workspaceId, ownerId) => {
    assert.equal(workspaceId, id); assert.equal(ownerId, "owner-a");
    return { data: { id, name: "Test workspace", owner_user_id: ownerId }, error: false };
  });
  assert.equal(owned.status, 200);
  assert.deepEqual(await owned.json(), { workspace: { id, name: "Test workspace" } });
});

test("missing and foreign workspaces have identical 404s; data failure is not mistaken for absence", async () => {
  const missing = await loadOwnedWorkspace(gateway(), id, async () => ({ data: null, error: false }));
  const foreign = await loadOwnedWorkspace(gateway(), id, async () => ({ data: { id, name: "private", owner_user_id: "owner-b" }, error: false }));
  assert.equal(foreign.status, 404); assert.equal(await missing.text(), await foreign.text());
  assert.equal((await loadOwnedWorkspace(gateway(), id, async () => ({ data: null, error: true }))).status, 503);
});
