# Phase 4A implementation and validation

Started 7 December and completed locally 8 December 2026. **Local secure foundation implemented; full Phase 4A release gate remains blocked by live catalog/role/Storage and isolated permission verification.** No live user, row, bucket, configuration or schema was created/modified. No migration was applied and no commit/push was made.

## Implemented behavior

- `/login`, `/signup`, `/account`, POST `/api/auth/login|signup|logout`, GET `/api/auth/me`, and `/auth/callback` PKCE exchange. The UI sends credentials to same-origin server handlers; it never calls a browser Auth SDK or receives session tokens in JSON.
- Supabase SSR 0.12.7 pinned in the existing frontend lockfile, compatible with installed Supabase JS 2.120.0. No other direct JS runtime/test dependency was added. Node's built-in TypeScript stripping/test runner provides offline tests.
- Request-specific Auth clients use `getUser`, not locally decoded user/cookie metadata. Verified email is required. Proxy refreshes/guards `/account`; the page and APIs independently verify user identity. Expired/unverified/unavailable identities fail closed.
- Host-only HttpOnly, SameSite=Lax, path `/` cookies, Secure for HTTPS; seven-day cookie bound, provider token expiry and server verification still apply. The cookie name is `voc-auth` (SDK chunk suffixes/PKCE verifier supported). No browser client reads the cookies. Cookie/cache writes are preserved on final responses and redirects. Full navigation after login/logout discards prior user route caches.
- Logout attempts revocation of the current provider session, clears local cookies even on provider failure, and reports unconfirmed remote revocation separately. It does not promise immediate revocation of every issued access token or every device session. GET cannot sign out. Callback error handling does not clear an unrelated existing session when code exchange fails.
- Exact configured Origin checks and cross-site rejection for mutations; JSON-only bounded 4 KiB credentials; strict fields, email/password limits; signup uses a fixed callback URL, login/callback destination is fixed. No client-controlled owner, role or redirect target is accepted. Responses hide provider exception/credential details and use private/no-store headers.
- Authenticated GET `/api/workspaces/{uuid}` uses a user-JWT Supabase query plus explicit owner predicate and result ownership check; missing/foreign responses match. This read endpoint is implemented but has not been tested against live rows/RLS.
- Configuration validation rejects secret/service-role keys in public fields, unsafe origins and malformed flags. Missing production app origin fails closed without breaking the static landing page. Signup defaults disabled locally even though the remote project allows it; the handler and UI exist and are offline-tested.
- Baseline anti-framing, no-referrer, MIME and CSP framing/base/form/object headers. Strict nonce-based script CSP and deployment-wide abuse controls remain a public-release task. Next build page workers capped at two for available RAM; no AI runtime is loaded.
- Isolated `.venv` verified under Python 3.14.7, with pip 26.2.1 only; standard library CSV/hash/JSON/TLS/unittest imports passed. `pyproject.toml` has zero runtime dependencies and records the tested Python minor version. No global model packages leak into this venv. No DB driver was installed because no authorized worker connection/procedures exist yet.
- `engine/security.py` validates a future restricted worker URL, explicit `sslmode=verify-full`, bounded connection timeout and safe log level. It never connects, logs the URL, or falls back to an admin role. Effective worker privileges remain unverified.
- Read-only catalog SQL and two review-only worker/owner-hardening SQL drafts prepared. The worker draft leaves roles NOLOGIN and grants no RPC/DML; worker runtime/scopes/leases are not implemented.

## Validation results

| Check | Final result | Scope |
| --- | --- | --- |
| `npm test` | 14 passed, 0 failed | Offline policy tests plus real SSR SDK with fake HTTP/cookie storage; no live Auth |
| `npm run lint` | Passed without warnings | Frontend and tests; two documented navigation-rule exceptions intentionally force cache-discarding full navigation |
| `npm run typecheck` | Passed | Application and test TypeScript |
| `npm run build` | Passed | Production compilation/types/prerender; two page workers |
| `npm audit --json --cache .cache/npm` | 0 advisories reported | Registry snapshot, not a security guarantee; network escalation required |
| `.venv/Scripts/python.exe -m unittest discover -s tests -v` | 4 passed, 2 skipped | Four offline configuration tests; two isolated live read-only tests deliberately skipped |
| `.venv/Scripts/python.exe scripts/smoke_auth_local.py` | 11 passed | Real built Next server on loopback, no session or valid credentials, no live Auth writes; temporary server stopped automatically |
| Live metadata GETs | Auth settings 200, Data API metadata 401, bucket visibility 200/empty | Details/limits in [verification report](SUPABASE_VERIFICATION.md) |
| Documentation/integrity | 18 Markdown documents, 71 local links and whitespace checks passed; initial migration SHA-256 unchanged | Ignored `.venv`, environment and npm-cache paths confirmed; scoped secret-pattern scan found no credential-shaped privileged keys |

Initial validation caught two TypeScript narrowing/fixture typing errors and a mocked-refresh fixture that returned an unchanged token. These were corrected, and the affected checks passed on rerun. The initial HTTP smoke assertion expected an absolute Location header; it now correctly accepts Next.js's same-origin relative redirect while rejecting an external destination. There are no unresolved local test failures.

Neither SQL draft nor inspector has been executed against PostgreSQL. No live login, signup, email delivery, token refresh/revocation, owner isolation, worker scope, Storage permission or destructive behavior was tested. Mocked tests must not be presented as deployed security verification. Browser interaction/accessibility testing has not been performed.

## Files created

| Location | Files |
| --- | --- |
| Frontend security | `src/lib/env.ts`, `src/lib/auth/policy.ts`, `src/lib/supabase/session.ts`, `src/lib/supabase/server.ts`, `src/proxy.ts` |
| Frontend routes/UI | `src/app/login/page.tsx`, `src/app/signup/page.tsx`, `src/app/account/page.tsx`, `src/app/auth/callback/route.ts`, `src/app/api/auth/[action]/route.ts`, `src/app/api/auth/me/route.ts`, `src/app/api/workspaces/[id]/route.ts`, `src/components/auth-form.tsx`, `src/components/logout-button.tsx` |
| Frontend tests | `tests/auth.test.ts`, `tests/session.test.ts` |
| Python foundation | Root `pyproject.toml`, `engine/__init__.py`, `engine/security.py`, ignored `.venv/` |
| Python tests/scripts | `tests/test_worker_config.py`, `tests/test_live_owner_isolation.py`, `scripts/verify_supabase_readonly.py`, `scripts/smoke_auth_local.py` |
| Database review | `database/verification/inspect_live_foundation.sql`, `database/proposals/README.md`, `database/proposals/phase4a_worker_permissions.sql`, `database/proposals/phase4a_owner_write_hardening.sql` |
| Evidence | `docs/SUPABASE_VERIFICATION.md`, this file |

Modified frontend files: `package.json`, `package-lock.json`, `tsconfig.json`, `next.config.ts`, `README.md`, `src/lib/supabase/client.ts`, `src/app/page.tsx`. Updated root `README.md`, `PROJECT_STATUS.md`, database `README.md`/`schemas/DATA_MODEL.md`, and phase/status sections of architecture, plan, guidelines, overview, stack, runtime, security, environment and acceptance documents. Existing unrelated working-tree changes were preserved. Initial migration checksum remains unchanged.

## Operator setup and remaining gates

1. Start locally with `npm run dev` in `frontend/`. Development defaults to `http://localhost:3000`; for another origin set `VOC_APP_ORIGIN` privately in ignored `frontend/.env.local`. Production requires that variable explicitly and HTTPS except loopback. Do not modify the existing public Supabase credentials or add a privileged key.
2. Keep `VOC_AUTH_SIGNUP_ENABLED=false` or unset. After approval for controlled isolated Auth tests and confirmation of email/redirect settings, set it to `true` **locally** and restart. The allowlisted callback must be exactly `<VOC_APP_ORIGIN>/auth/callback`. No remote setting was changed; changing its allowlist is a separate remote-write approval. Use the same browser for signup and PKCE confirmation. Account creation/deletion and email operations are remote writes and were not run by this agent.
3. Supply sanitized read-only catalog results as described in [Supabase verification](SUPABASE_VERIFICATION.md). Resolve schema/history drift before reviewing SQL application; do not run the write-capable drafts as an inspection step.
4. Explicitly approve an isolated project and pre-existing synthetic fixtures before live permission tests. Set only that isolated test environment's `VOC_TEST_*` variables privately; never put user tokens in chat, shell arguments, repository files or test output. Both `VOC_LIVE_TEST_APPROVED=READ_ONLY_APPROVED` and `VOC_TEST_ENVIRONMENT=isolated` must be supplied. Tests use separate URL/key, owner-A/owner-B tokens and workspace IDs, never `.env.local`. They only test SELECT/anonymous denial; unauthorized mutation and worker/Storage tests require later reviewed infrastructure.
5. Reconcile managed role/pooler session identity and minimal Storage credentials. Scoped worker RPCs, private queue tables, leases/fencing and transactional acceptance are future schema/code, not completed functionality. Credential provisioning and SQL/Storage application remain separately approved privileged/remote changes.

Recommended next action is to close these **Phase 4A verification gates**. Phase 4B should begin only after explicit approval and the required isolation/Storage/security checks; it will implement the CSV collection slice, not AI inference. No n8n installation, FastAPI, Docker, model download or customer upload was performed.

Implementation references: [Supabase SSR setup](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs), [SSR advanced behavior](https://supabase.com/docs/guides/auth/server-side/advanced-guide). Installed Next.js documentation in `node_modules/next/dist/docs/` was reviewed for Proxy, cookies, authentication and route handlers. Server-only cookies are a deliberate choice here because no browser Auth client needs token access.
