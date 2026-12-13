# Current Supabase evidence ? 8 December 2026

The operator reports connectivity verified, pgcrypto 1.3 installed, all five foundation tables present with RLS enabled, and all 17 owner-based policies present. These supplied findings supersede the historical unknowns below for those facts only. No initial migration should be reapplied. This implementation performed no remote operations.

Remaining metadata and effective-permission review is consolidated in [verify_remaining_consolidated.sql](../database/verification/verify_remaining_consolidated.sql), one explicitly read-only transaction. It includes constraints/indexes/defaults, policies, column/table/schema grants, role attributes/membership, function privileges, Storage configuration and extension versions. Missing worker roles/private schema are legitimate pending results. Admin catalog inspection does not prove tenant isolation.

Live Auth flows, owner-A/owner-B/anonymous isolation, restricted worker execution and Storage behavior remain pending. Share sanitized catalog results only. No credentials are required in project documentation.

---

# Live Supabase verification — Phase 4A

Checked 7 December 2026. Only three metadata GET requests were made with the existing publishable key. No user sessions, tenant-table queries, signups, logins, bucket changes, SQL statements or writes were executed remotely. No connected Supabase administration/SQL tool is available in this session.

The first sandboxed requests failed with PermissionError, errno 13 / Windows socket error 10013. The same GET-only script succeeded in reaching the service after network escalation. This was a local network permission boundary, not evidence of a Supabase outage.

| Check | Verified response | Meaning / limit |
| --- | --- | --- |
| `/auth/v1/settings` | HTTP 200; email enabled; signup not disabled; email autoconfirm false | Auth settings are reachable; email delivery and actual sign-in/confirmation are not tested |
| `/rest/v1/` metadata | HTTP 401 | No schema metadata returned with this request; do not infer missing tables or unapplied migrations |
| `/storage/v1/bucket` | HTTP 200; zero visible buckets | Publishable-key visibility only; does not establish bucket absence, privacy, policies or effective authenticated access |

## Schema comparison

| Item | Local expected baseline | Live finding |
| --- | --- | --- |
| Tables/columns | Five tables as defined in the foundation migration | Unknown |
| Constraints | PKs, six FKs, two UNIQUE constraints and SQL CHECK constraints | Unknown |
| Indexes | 15 including constraints/PKs | Unknown |
| RLS/grants | 17 policies; owner lineage; no anon table access; restricted UPDATE columns | Unknown |
| Functions/triggers | One invoker timestamp function, four triggers | Unknown |
| Storage | No Storage objects/configuration created by the local migration | Bucket configuration/policies unknown |
| Migration application/history | Prepared local file only | Unknown |

Exact catalog blocker: no authorized read-only PostgreSQL connection or SQL session, no DB connection variable in the project's existing local environment, and no connected Supabase SQL tool. A publishable key plus the available metadata endpoints cannot enumerate PostgreSQL constraints, grants, indexes or policies. No privileged key was requested or used. Installing a driver alone would not resolve the missing authorized connection.

Foundation migration SHA-256 observed at start of Phase 4A: `329A97F32FC6234B14F6F3BC63001D181400CA193ED4E1BA3D22A3D7511FFFE7`. It was preserved unchanged. This hash identifies local SQL; it does not prove remote application.

## Operator action — read-only, no migrations

Confirm the intended project privately, run [inspect_live_foundation.sql](../database/verification/inspect_live_foundation.sql) and the existing [verify_foundation.sql](../database/verification/verify_foundation.sql) in the SQL Editor, and share sanitized catalog results. The new inspector covers columns/defaults, constraints, indexes, table/column grants, RLS, triggers/function permissions, extensions and bucket configuration. It explicitly starts a read-only transaction. Remove private bucket names/project identifiers and any sensitive expressions from shared output; never share credentials. No application/schema equality claim can be made until those results are reconciled.

1. Open the intended project at [Supabase Dashboard](https://supabase.com/dashboard). In the left sidebar open **SQL Editor → New query**.
2. Open `database/verification/inspect_live_foundation.sql` locally, copy the full file into the editor and select **Run**. If the editor only displays the last result, run each individual `SELECT` separately in a new query. Copy the result grids with their column headings. Include empty grids or errors so absence can be distinguished from a missing result.
3. Open **Storage → Files** to inspect the bucket list. Open **Storage → Policies** and inspect policies for `objects` and `buckets`. Record privacy, limits, roles, operations and policy expressions where visible. Keep this step read-only. [Supabase Storage dashboard guide](https://supabase.com/docs/guides/storage/quickstart)
4. Share only sanitized catalog and policy output. Redact project identifiers, private bucket names and any sensitive literals consistently. If the five target tables exist, run `database/verification/verify_foundation.sql` as a separate query and share its outputs too. Use the 4B permission script only when reviewing an approved isolated deployment.

The scripts in `database/proposals/` are **write-capable review drafts**, separate from these read-only queries. Do not execute them under this phase's approval. The worker draft creates NOLOGIN roles only, grants no worker RPCs and cannot operate a worker. No production/development role, policy, setting or bucket was changed.

## Isolation and Storage gate

Live permission tests were not run. The opt-in Python integration suite requires an explicitly approved isolated project, pre-existing owner-A/owner-B workspace fixtures and test user tokens supplied privately through environment variables. It performs reads only; default runs skip both live tests. It does not validate inserts/updates/deletes, worker procedures or Storage isolation. Those remain required later gates.

Before uploads, verify a private bucket, approved size/MIME policy, immutable server-generated object paths, owner/path isolation, no public listing/download, scoped signing/streaming credential, lease-bound download checks, expiry/purge and restore policy. No Storage credential or permissive policy was invented to bypass the blocked gate. No real customer data or public signup should be enabled until the corresponding release requirements are reviewed.
