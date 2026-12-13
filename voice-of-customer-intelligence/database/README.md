# Database foundation

Phase 4A: the initial migration remains unchanged and no SQL was applied. Remote application state is unverified. See [live verification evidence](../docs/SUPABASE_VERIFICATION.md), the new [read-only catalog inspector](verification/inspect_live_foundation.sql), and [write-capable review drafts](proposals/README.md). Auth code now exists locally, but real user/worker/Storage isolation is not verified. The preparation milestone statements below are historical.

Status: **prepared for review; not applied**. Supabase PostgreSQL is the approved database. No CLI, database package, extension, Auth flow, storage bucket, real review, or fake review has been created by this task.

- [Migration: 202612050001](migrations/202612050001_initial_voc_foundation.sql)
- [Data model, deduplication, and access design](schemas/DATA_MODEL.md)
- [Read-only catalog verification queries](verification/verify_foundation.sql)

The migration creates exactly five public tables: `workspaces`, `projects`, `data_sources`, `imports`, and `source_records`. It also creates constraints, indexes, four timestamp triggers, one invoker trigger function, explicit grants, and 17 owner-scoped RLS policies. It does not enable pgvector or create ingestion/analysis/search tables.

## Manual application through Supabase SQL Editor

**Do not run this migration before the design is approved.** No automatic application script or remote connection is included.

After approval:

1. Review the complete migration and data model, especially single-owner access, raw-record immutability, source-scoped deduplication, and restrictive deletions.
2. Sign in to the intended Supabase project and confirm the project identity. Prefer a dedicated development project within the free-tier budget. No paid resources are required by this migration.
3. Open **SQL Editor** and create a new query. Use the project's administrative `postgres` role. No service-role API key or database password needs to be pasted into SQL or added to frontend environment variables.
4. First inspect the existing schema with the read-only query below. If any target table or the timestamp function already exists, stop and reconcile it with this migration. This is not an upgrade script for an unknown existing schema.
5. Open the local migration in an editor. Copy the **entire file**, including `begin;` and `commit;`, into the SQL Editor. Verify the target project again, then run the query once.
6. The transaction makes schema, privileges, and RLS visible together. If anything fails, treat it as unapplied, review the error, and check catalog state before retrying. If the editor retains an aborted transaction, execute `rollback;` to clear it. Do not remove constraints or policies to make a partial run appear successful.
7. Run the complete read-only `verification/verify_foundation.sql` file in a separate SQL Editor query. Check five tables with RLS enabled, 17 policies with the expected commands, six FKs, eight explicit indexes in addition to constraint-backed indexes, four timestamp triggers, and the effective grants.
8. Record the migration filename, file checksum, application date, target project, reviewer, and result in a private development log. SQL Editor execution does **not** automatically register this repository file in Supabase CLI migration history. No CLI migration tracking is configured here.

Preflight (read-only):

```sql
select n.nspname as schema_name, c.relname as existing_relation
from pg_catalog.pg_class c
join pg_catalog.pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public'
  and c.relname in ('workspaces', 'projects', 'data_sources', 'imports', 'source_records');

select n.nspname as schema_name, p.proname as existing_function
from pg_catalog.pg_proc p
join pg_catalog.pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'voc_set_updated_at';

select to_regclass('auth.users') as auth_users,
       to_regprocedure('auth.uid()') as auth_uid,
       current_setting('server_version') as postgres_version;
```

The first two queries should return no collisions. The last query should identify the managed Auth table and helper. The migration deliberately uses plain `CREATE`, not `IF NOT EXISTS` or `CREATE OR REPLACE`, so schema drift fails visibly. It is a one-time forward migration. Do not rerun a successfully applied file or edit it after it is applied; use a new numbered migration for future changes.

## Windows review and checksum

These commands only open/read the local file and calculate its checksum:

```powershell
Set-Location -LiteralPath 'Z:\Urban Company\voice-of-customer-intelligence'
Get-Content -LiteralPath '.\database\migrations\202612050001_initial_voc_foundation.sql' -Encoding UTF8
Get-FileHash -LiteralPath '.\database\migrations\202612050001_initial_voc_foundation.sql' -Algorithm SHA256
```

## RLS acceptance checks after application

SQL Editor normally runs with privileged access and can bypass RLS. Catalog checks prove that policies exist, not that client requests are correctly isolated. Once an Auth test flow is separately approved, test these cases with genuine authenticated user sessions and deliberately authorized test resources; no review data is seeded here:

| Case | Expected behavior |
| --- | --- |
| Publishable key without a user session | No public table access |
| Owner A accesses A's workspace chain | Permitted operations follow grants and policies |
| Owner B queries A's rows by known UUID | No visible rows |
| Owner B inserts a child under A's parent | Rejected by RLS |
| Owner A changes ownership, parent IDs, or source identity | Rejected by column privileges |
| Record references an import from another source | Rejected by composite FK |
| Duplicate external ID or fallback key within one source | Rejected by unique index; future collector handles conflict |
| Same external ID in a different source/project | Allowed as a separate namespace |
| Authenticated update/delete of raw feedback | Rejected by privileges |
| Delete a populated parent or an owner with workspaces | Rejected by FK restriction |
| Invalid status/timestamp/counter/rating combination | Rejected by CHECK constraints |

Never expose a service-role key to simulate a successful frontend query. The existing reachability check is expected to keep working while unauthenticated data access remains denied. Supabase's [RLS guide](https://supabase.com/docs/guides/database/postgres/row-level-security) explains the distinction between grants, RLS policies, and privileged bypass.

## Recovery and scope

No destructive rollback script is supplied. An initial failure rolls back transactionally; a successful migration should be corrected through a reviewed forward migration. Before any future destructive change, plan data preservation and authorized retention/deletion. Do not drop populated tables to rerun this file.

Deferred: workspace membership, Auth UI, uploads/storage, actual CSV/API ingestion, worker credentials, n8n configuration, source-edit history, every-occurrence lineage, normalization outputs, sentiment/ABSA, embeddings, clustering, RAG, and pgvector activation.
