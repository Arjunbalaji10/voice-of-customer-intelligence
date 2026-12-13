# Implementation plan

Updated 8 December 2026 after Phase 4A local implementation. Phase numbers here follow the user-approved sequence, replacing earlier milestone numbering. Earlier "Milestone 1 runtime/contracts" corresponds to Phase 3 below.

## Phase 4A outcome — local implementation; live/application gates pending

Approved local implementation is complete for Auth UI/server sessions, protected account/verified-user/owner-read routes, isolated Python and offline/local HTTP tests. See [implementation/file manifest](PHASE4A_IMPLEMENTATION.md). The full Phase 4A acceptance gate is **not complete**: [live catalog/Storage verification](SUPABASE_VERIFICATION.md), approved isolated user/worker permission tests, worker procedures and compatible managed privileges remain unresolved. Roles/hardening SQL are review-only and unapplied; no queue/worker execution or live Auth writes were performed. No n8n installation is authorized by this implementation.

Next required actions: obtain sanitized read-only catalog exports, reconcile schema/history, approve isolated Auth/permission fixtures, verify scoped Storage/pooler/role feasibility, then review any concrete forward schema/credential/configuration changes under separate explicit approval. Keep signup locally disabled and real data blocked. Phase 4B requires new approval and these security gates; local mocks/build success alone do not unlock ingestion. The roadmap below retains Phase 3 design history and Phase 4A requirements; steps requiring remote access/application remain pending.

## Current verified progress

- Repository/documentation foundation and frontend foundation are implemented: Next.js/TypeScript/Tailwind, public Supabase client, landing page and read-only settings endpoint.
- Audit completed; frontend build/lint/typecheck passed in that audit. Current Phase 3 direct dependency inventory passed. Vulnerability status, live Supabase schema/access and current connectivity remain unverified.
- The initial five-table SQL and catalog-check script exist locally; no migration was applied by this work. Documentation's earlier unapplied status is not proof of current remote state.
- Phase 3 runtime inventory and v1 processing/security/environment/test contracts are documented for review. Model feasibility and managed privilege support are unresolved gates, not assumed successes.
- At Phase 3 close, no Auth, upload, Python engine, n8n workflows, AI, vector schema, dashboard, RAG or tests were implemented. Phase 4A adds the local Auth/security/test subset above and only the minimal SSR helper; ingestion/AI/worker execution remain absent. No commits/pushes were made.

## Phase 3 deliverables - documented, awaiting review

| Deliverable | Reference |
| --- | --- |
| Installed runtime and capacity evidence, deployment topology, missing prerequisites | [Runtime assessment](RUNTIME_ASSESSMENT.md) |
| Module responsibilities, CSV/normalization/AI contracts, jobs, retries and error/log format | [Processing contracts](PROCESSING_CONTRACTS.md) |
| User/worker trust, RLS delta, private control authentication, retention/deletion | [Security contracts](SECURITY_CONTRACTS.md) |
| Existing and future configuration names, consumer and secret classification | [Environment contract](ENVIRONMENT_CONTRACT.md) |
| Behavioral scenarios and measurable phase gates | [Acceptance criteria](ACCEPTANCE_CRITERIA.md) |

Verified local facts: Node 24.21.0/npm 11.19.0, Python 3.14.7, 8 logical processors, 7.73 GiB RAM with 0.86 GiB available at measurement. n8n/psql/Supabase CLI absent from PATH; Python launcher did not discover its interpreter. Global model package metadata does not establish working inference. No model download or benchmark was run.

## Phase 4A requirements — implementation approved; remote changes need separate approval

1. Review Phase 3 contracts and proposed retention with the owner. Resolve intended deployment and permitted test resources. Preserve the approved stack and zero-cost target.
2. Inventory the intended Supabase project read-only: tables/functions/grants/policies, migration history, Auth configuration, private Storage options, quotas/region, restricted role/pooler/TLS support. Record verified results without credentials. If existing objects differ from SQL, reconcile before proposing application.
3. Draft separate forward SQL for hardening direct writes, user enqueue/cancel/retry, private jobs/leases/scopes/row outcomes, restricted worker/control procedures and deletion controls. Design Storage policies/capabilities. Preserve the existing migration while live history is unknown. Have narrow role/function privileges reviewed before SQL execution.
4. Establish an isolated Python venv/manifest using the verified interpreter if compatible; prove the minimal driver and standard-library tests run. Add no FastAPI, broker or alternate vector store. Select/pin compatible n8n and Node versions before installing; configure privately only within approved scope.
5. Implement minimal Auth/session handling and per-request user clients; verify sign-in/current-user checks, Origin/CSRF, safe redirects and protected metadata/status access. Keep workers/control credentials separate.
6. Present concrete migration/checksum/manual execution and recovery plan. **Do not apply database changes until separately approved**, even if code/scaffold implementation is approved. Supabase Storage configuration is also a reviewed remote change.
7. Once separately approved and applied, execute catalog checks and genuine owner-A/owner-B/anonymous/restricted-worker tests. Privileged SQL Editor success is insufficient. Implement only the control/worker claim/heartbeat/commit skeleton needed to prove the security boundary.

Exit: AUTH/TENANT/WORKER/CONTROL gates pass, restricted transport/Storage validated, reproducible isolated startup, roles and schema changes recorded. A failed restricted-role/Storage feasibility test blocks this architecture; return with evidence rather than using an unnoticed service-role fallback.

## Phase 4B - CSV collection slice, requires approval

Implement bounded upload/private storage, preflight/hash, atomic enqueue, n8n wake/recovery, polling Python CSV ETL, row outcomes/counters, status/cancellation/retry and expiry/deletion. No model inference is needed for this slice. Pass CSV/IDEMP/FLOW/PRIVACY/OPS tests with fault injection and maximum-limit fixtures; demonstrate automatic ingestion through n8n. Report collection complete, not AI complete. Before real data, confirm retention and pass active-store deletion plus backup-restore suppression tests.

## Phase 5 - model feasibility and AI enrichment, requires approval

Benchmark licensed local candidates on approved fixtures, record peak memory/latency and >=1 GiB headroom. If no viable local model exists within existing hardware/budget, keep AI disabled and report the blocker. Do not introduce a hosted provider or paid resources silently. Freeze model revisions, embedding dimension, chunking and taxonomy; only then propose analysis/pgvector forward migrations for separate application approval. Implement validated classification, embeddings and project clustering with versioned provenance; pass model/evaluation gates. Extend the automatic n8n pipeline and keep all required stage completion visible.

## Later phases

| Phase | Scope | Exit evidence |
| --- | --- | --- |
| 6. Intelligence experience | Evidence-linked dashboard, semantic search, pain points and RAG | Tenant-filtered retrieval, valid grounded citations, abstention and deletion/cache tests; reviewed evaluation thresholds |
| 7. Permitted social connectors | YouTube first; Instagram/X only if access/budget permits | Official permission/cost check, source identity, provenance, pagination/rate limits and idempotency tests |
| 8. Demonstration/operations | Reproducible local runbook, evaluation, vulnerability/dependency checks, recovery | Supported pinned versions, test results/limitations, private restore exercise and no fabricated business metrics |

The full end goal remains automatic CSV -> n8n -> Python analysis/embeddings/clustering -> evidence-backed intelligence. A collection-only slice is an explicitly limited intermediate release, not completion of that goal. Phase 4A approval covers its safe local implementation only; Phase 4B, database/configuration writes and commits require separate approval.
