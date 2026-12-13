# Security, privacy and access contracts

Phase 3 design, 7 December 2026. These requirements are not deployed controls. Live Supabase state is unverified; the initial SQL is unchanged. Preserve single-owner tenancy until membership is explicitly designed.

Phase 4A delta: server-side Auth UI/routes, HttpOnly SSR cookie handling, protected account/API checks and an owner-filtered workspace read are implemented and offline/local-HTTP-tested. No browser Auth SDK is used, so JS-readable session cookies are unnecessary here. Public signup remains disabled locally by default. No live login, RLS/worker/Storage permission verification or SQL application occurred. [Implementation evidence](PHASE4A_IMPLEMENTATION.md) and [live verification limits](SUPABASE_VERIFICATION.md) distinguish implemented controls from the remaining requirements below.

## Trust boundaries and user authentication

The browser, file contents, IDs, filenames, source URLs, model output and webhook bodies are untrusted. Next.js is the web trust boundary; n8n is a private orchestrator; Python is an authorized stage executor. Neither worker identity nor n8n authentication grants permission to choose arbitrary tenants or write arbitrary rows.

Supabase Auth email/password sign-in and PKCE email confirmation are implemented for controlled testing; no public self-signup until email delivery, rate limits and account deletion are verified. Signup/verification/reset redirect targets must match an exact configured allowlist, with no request-supplied arbitrary redirects. Supabase manages passwords; application code never stores/logs them. Phase 4A adds the minimal SSR helper and separate request-specific Auth clients. The lazy public helper remains stateless. Password reset and account deletion flows are not implemented yet.

Each protected server request validates a session with Supabase's supported server verification API; verify signature/issuer/audience/expiry as applicable and fail closed on unverifiable tokens. For acceptance, reauthentication-sensitive deletion and ownership checks, verify current user with the Auth service (`getUser`) rather than trusting locally decoded claims or cookie presence. Never authorize from `getSession` data alone, browser state, email or user-editable metadata. Expired credentials produce 401; unavailable verification produces sanitized 503 and no writes. Use per-request user-scoped clients so sessions cannot leak through a singleton.

Use the chosen supported Supabase SSR cookie/PKCE flow; secure/SameSite cookies, TLS outside loopback, exact Origin checks and CSRF protection on cookie-authenticated mutations. Do not place tokens in URLs, application localStorage manually, logs or n8n. Some supported browser Auth flows require JS-readable session cookies; do not claim HttpOnly isolation unless the selected server-only session implementation actually provides it. Document that tradeoff during Auth implementation, apply CSP and avoid unsafe HTML rendering. Rotate/clear sessions on logout and clear tenant caches; background jobs use worker authority, never a retained user refresh token.

## Authorization and database design delta

Resolve ownership using workspace -> project -> source relationships on every read/write. Known UUIDs are not capabilities. Unowned/missing resource responses are indistinguishable 404s. Archived/disabled/deletion-pending resources reject new processing. Owner controls metadata; worker controls ingestion evidence and stage results. Owner may request/cancel/retry via reviewed operations, but may not assert completion or supply counters/results.

| Actor | Required access |
| --- | --- |
| `anon` | Auth entry points and sanitized health only; no tenant data, object listing, job/RPC access |
| Authenticated owner | Own workspace/project/source metadata, own evidence/status reads; request upload/cancel/retry through narrow ownership-checked procedures |
| Other authenticated user | No visibility or writes into another owner's hierarchy, including Storage, analysis, vectors, RPCs and caches |
| n8n | Control envelopes and sanitized run status through authenticated private Next endpoints; no DB credentials, raw data or user tokens |
| Python worker | Claim/heartbeat/read-input/commit only assigned stages in configured workspace scopes; no arbitrary table DML or Auth administration |
| Migration/deletion operator | Separately controlled administrative capability, not used by the routine web app or worker |

**Required future SQL changes:** the prepared migration currently allows authenticated INSERT on imports/raw records and UPDATE of import outcomes. Preserve that file while remote application status is unknown; reconcile live state first. Draft a new reviewed hardening migration that revokes those direct write grants and replaces them with narrowly scoped enqueue/cancel/retry operations. Do not rely on hiding UI buttons. The initial migration alone is insufficient for trusted-worker provenance.

Retain owner RLS and narrow column grants on metadata and SELECT policies on tenant records. Extend RLS/grants to every future exposed table and private Storage object. Queue/leases/scopes/control events belong in a private schema with no Data API exposure. Authenticated enqueue procedures derive `auth.uid()` and tenant lineage internally; input cannot override owner, hashes verified by the server, counters or status. Non-exposed procedures still enforce caller identity. Never add a generic SQL, table-name or arbitrary JSON write RPC.

## Restricted workers rather than a service-role default

Recommended worker transport: one dedicated PostgreSQL login through a verified Supabase TLS/pooler endpoint. Its role is NOINHERIT/NOBYPASSRLS, owns no tables, has no schema CREATE or general table privileges, and receives only CONNECT/required schema USAGE and EXECUTE on specific procedures. Do not grant it `authenticated`, `service_role`, `postgres`, broad reader/writer memberships or user Auth tokens. One minimal driver is justified; its packaging is deferred.

Private worker-scope rows map the actual database login (`session_user`, not a caller-supplied worker_id) to allowed workspace/stage scopes and active state. Claim resolves scope inside SQL and returns only authorized jobs. Completion validates stored run/source/project lineage, deletion/cancellation flags, scope, expected output version, lease token and generation. Even an authenticated worker cannot submit a different tenant_id and gain access. Scope provisioning/revocation is an operator task; no owner-editable scope table. Stop new claims immediately on scope revocation and reject outstanding commits.

Necessary write procedures may use SECURITY DEFINER under a dedicated non-login function owner with only required table privileges and, where needed, explicit worker policies. Do not use a blanket BYPASSRLS function owner. Fix empty search_path, fully qualify relations/functions, forbid dynamic SQL, revoke EXECUTE from PUBLIC/anon/authenticated unless explicitly intended, restrict default privileges, and check both caller identity and database-derived tenant lineage. Future schema must prove these procedures work under their real roles; SECURITY DEFINER is a deliberate privilege boundary requiring negative tests. Do not reuse one function owner for every administrative operation.

Input-download access goes through a private Next endpoint that accepts a short-lived capability issued only by the restricted claim procedure. Keep token hashes only; bind token to job/lease/object and reject expired/revoked/replayed capabilities as appropriate. The web server validates capabilities via a separate execute-only DB login; it has only restricted Storage credential access to create a short-lived signed download for the exact validated object, with no endpoint to sign arbitrary keys. Prefer stream-through on a small file; any signing credential is server-only and its actual Storage privilege scope must be verified. If restricted Storage signing cannot be provisioned safely, this remains a blocker: do not substitute a broadly privileged key unnoticed.

The web control DB role can schedule/query stages but cannot commit worker outputs or administer users. User enqueue/cancel operations instead run under the verified user JWT and explicit authenticated procedures. No routine worker or n8n component gets a Supabase service-role/secret key. If managed-role/pooler constraints prevent this design, document the failed test and seek review of a narrowly scoped alternative before implementation; never fall back silently to service role. Administrative keys bypass RLS and must not be taken as proof of isolation.

## n8n and internal endpoint authentication

Keep editor access restricted to the operator and its own credentials; application users cannot edit workflows. Next -> n8n wake webhook uses a distinct random Header Auth secret. n8n -> Next control calls use a different bearer credential, timing-safe comparison, private networking/loopback and TLS if crossing hosts. Return 401 without executing anything when missing/invalid. These secrets are never accepted as user sessions. Rate-limit control routes independently.

Control requests require server-validated timestamp within 5 minutes, event_id deduplication, bounded body (16 KiB), fixed endpoint/stage enum and run-state checks. Durable state makes duplicated or forged-but-authenticated stale envelopes incapable of creating a second stage. Lost responses are retried with the same event_id. Never authenticate solely through a secret webhook path. Do not accept a user-supplied callback URL or shell command. Scheduled recovery uses the same authenticated control contract; there is no unauthenticated admin cron URL.

Keep n8n metadata encrypted with a stable injected key, disable/minimize execution payload retention and telemetry containing customer information, and retain sanitized workflow exports only. Configure bounded execution concurrency and deadlines; never pass raw data into workflow node state. Rotate control credentials with explicit revocation, and reject old credentials after a short documented overlap.

## Privacy, retention and deletion

This is a proposed operational policy, not a legal compliance determination. Before real data, the project owner must confirm permitted collection/use, deployment region, applicable obligations and retention suitability. No customer data processing is authorized merely because these documents exist. Use only licensed/official API access; record source and permission basis. Collect feedback/text/provenance only; avoid names, handles, emails, phone numbers and platform profile enrichment unless essential and separately approved. Social connectors remain disabled pending permission/cost review.

Proposed maximum defaults from collection/creation (policy-versioned, configurable downward):

| Data | Retention requirement |
| --- | --- |
| Staging/orphan uploads | Purge unreferenced objects after 1 hour |
| Accepted original CSV | Delete within 24 hours of terminal collection, hard maximum 7 days from acceptance even if jobs fail; fail pending ingestion as INPUT_EXPIRED rather than extend silently |
| Raw feedback and all derivatives, embeddings/caches | 30 days from collection; derivatives never extend source lifetime |
| Rejected-row diagnostics | Ordinal/error code only, 7 days; never rejected text |
| Application/control logs | 7 days, sanitized |
| Security/deletion audit metadata | 30 days, minimal pseudonymous identifiers, no feedback content |
| Backups | Target maximum 30-day aging; actual Supabase/local backup behavior must be verified before real data |

Deletion flow: verify current owner and recent reauthentication (<=10 minutes), mark workspace/project/records deletion-pending, deny new reads/claims, revoke leases/capabilities, cancel outstanding work, then privileged deletion job removes objects, caches, cluster snapshots/memberships, embeddings, analysis, normalized rows, row outcomes and source_records before imports/sources/projects/workspaces. Delete Auth identity last where requested. Composite/FK restrictions require an explicit reviewed dependency plan; the routine worker cannot delete evidence. Preserve a minimal deletion receipt and restore-suppression tombstone without customer text. Target active-store deletion within 24 hours, retries/alerts on failure; UI must not claim complete before confirmed. Retention sweeps run daily, and overdue items become inaccessible immediately even if physical purge is delayed.

Backups are not assumed to support selective immediate deletion. Record the actual retention/restore procedure, restrict access, let backups age out within the approved bound, and apply deletion tombstones before a restored system serves traffic. Account deletion cannot be promised until FK cleanup, objects, derivatives and backup handling pass tests. No such deletion process exists yet.

Encrypt in transit and use provider-managed encryption at rest; verify host disk encryption/access permissions for n8n state, model caches and diagnostics. Do not keep customer CSVs in the repository, n8n execution data or portable demo packages. Model downloads and embeddings are not anonymous by default. Local inference is preferred; external model transfer requires explicit data/cost approval. No model training on customer feedback.

## RLS/security acceptance gate

Use real owner A, owner B and anonymous clients plus real restricted worker/control roles. Privileged SQL Editor results cannot substitute. Test direct table operations, enqueue/lease/commit RPCs, Storage objects, guessed identifiers, worker scope tampering, stale leases, expired tokens, vector queries and deletion. Every new exposed table requires explicit grants/RLS and equivalent negative tests; views/RPCs must not accidentally bypass tenant boundaries. See [behavioral acceptance](ACCEPTANCE_CRITERIA.md).

References checked on 7 December 2026: [Supabase RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [Supabase server-side authentication](https://supabase.com/docs/guides/auth/server-side), [service-role bypass behavior](https://supabase.com/kb/troubleshooting/why-is-my-service-role-key-client-getting-rls-errors-or-not-returning-data-7_1K9z). Live project configuration remains unverified.
