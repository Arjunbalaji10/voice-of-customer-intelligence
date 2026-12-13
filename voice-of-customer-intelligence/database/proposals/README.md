# Phase 4A SQL review drafts

These files have **not been executed or PostgreSQL-validated**. They are not in the migration directory and are not authorized for application. Live schema drift must be reconciled first. Privileged execution requires separate approval; do not copy these files into an automated startup script.

- `phase4a_worker_permissions.sql`: deny-by-default NOLOGIN roles and inherited privilege preflight. No password, worker scopes, queues, function grants or runnable worker identity is provisioned. This establishes a reviewable privilege starting point, not completed worker access. Review PUBLIC schema/function/default privileges, role ownership/memberships and managed pooler identity before enabling any login. Future exact RPC signatures, minimal function-owner RLS policies and lease/tenant tests remain required.
- `phase4a_owner_write_hardening.sql`: proposed removal of direct owner import/raw-record writes while retaining reads and RLS. It explicitly revokes column UPDATE grants too. Do not apply it separately from the reviewed enqueue/worker plan; it changes live permissions and may affect other clients. Unknown extra grants/inherited rights need catalog reconciliation.

The initial foundation migration is unchanged. Put any eventually approved forward SQL into a new migration after review; do not rewrite remote history. No destructive recovery script is provided. Test application transactionally in an approved disposable environment before any live use.

Phase 4B review adds [collection schema SQL](phase4b_collection_schema.sql) and [read-only permission checks](../verification/verify_phase4b_permissions.sql). The candidate stages private manifests, runs, stages, dispatch, scopes, outcomes, normalized records and download capabilities with RLS and zero client grants. It leaves existing import privileges in place until reviewed replacements are ready.

Review in this order:

1. Reconcile the live foundation and confirm `voc_private` will stay outside the Data API exposure list. Hash and approve the exact SQL for an isolated project before applying.
2. Inspect role attributes, membership, effective grants and inherited EXECUTE using the read-only checks. In the schema-only stage, private tables should all have RLS enabled and zero runtime/owner-client grants. Verify the expected role/table counts as well as denials.
3. Draft the activation migration with exact-signature trusted enqueue, schedule, claim, heartbeat, commit, cancel and cleanup procedures. Resolve tenant lineage from authoritative IDs, use session identity and generation fencing, and commit outcomes and counts atomically. Review Storage policies and credential scope alongside the procedures. Pair write revocation with working replacements.
4. Run approved isolated tests with owner A, owner B, anonymous and actual worker/control logins. Check own/foreign reads and writes, private Storage paths, stale or revoked lease commits, direct table denials, and a concurrent replay. Stage two can proceed only once these tests and migration review are complete.

For read-only inventory use [inspect_live_foundation.sql](../verification/inspect_live_foundation.sql) and [verification evidence](../../docs/SUPABASE_VERIFICATION.md). Neither static review nor admin SQL results prove RLS behavior under real user/worker roles.
