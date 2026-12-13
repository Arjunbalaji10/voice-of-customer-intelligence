# Architecture

## Current demo architecture

The trusted Next.js loopback launcher serves the dashboard and owns the session and request boundaries. The guest upload and prepared-data routes invoke the local Python pipeline and return a snapshot. The Research Assistant queries the selected snapshot through the local research API. The prepared research packages add opportunity details and downloads when their lineage matches the snapshot. Supabase is a separate account and database foundation. The private demo runs locally without it. Earlier implementation stages and the proposed durable architecture are documented below. See the [current demonstration and verification results](FINAL_INSPECTION_REPORT.md).

## Current local AI boundary ? 8 December 2026

The runnable offline path is CSV ingestion/normalization/redaction -> bundled supervised Naive Bayes sentiment and extractive complaints -> strict evidence validation -> normalized 71-dimensional topic-posterior/lexical-hash embeddings -> deterministic cosine leader clusters -> dated frequency/trend candidates and evidence-linked action templates -> local JSON -> evidence-validated Next.js `/demo` dashboard. The dashboard also posts synthetic CSV to the existing loopback/Origin-gated `/api/demo/analyze` route, which runs the same Python engine in a temporary directory and deletes its temporary files. JSON import/export stays browser-only; explicit semantic search sends the active snapshot and question to the loopback-gated `/api/demo/search`, which invokes `engine.discovery.search` and the existing `semantic_search` implementation. The bridge verifies model metadata, evidence, complaint output and vectors against the existing local model before retrieval. Complaint-only filtering occurs before ranking; scores remain cosine similarities, not confidence. `/api/demo/sample` sends the fixed bundled synthetic CSV through the existing analysis route. The browser derives executive summaries, safe CSV exports and normalized period comparisons from the validated snapshot. Metrics, charts, filters, trend candidates and reviewable action citations derive from pipeline output; no database is involved. Standard dev/start scripts bind to 127.0.0.1. The demo API fixes the synthetic trend-window end to 2026-12-08T00:00:00+00:00 for reproducibility. This path uses no network, paid API, model downloads, database writes or n8n. Cluster labels add frequent evidence terms; new unmapped negative issues can form lexical clusters. It is not an LLM or a general-purpose pretrained semantic model.

The operator reports the existing Supabase foundation verified (five RLS-enabled tables, 17 owner policies, pgcrypto 1.3). Remaining live Auth, tenant isolation, worker permission and Storage gates still apply. Durable ingestion, cross-import project snapshots, vector persistence and orchestration below remain planned. See the current root checkpoint for demo commands and measured limitations; historical status below predates the local AI implementation.

## Status and boundaries

The Next.js frontend, Tailwind setup, reusable Supabase client, read-only service check and Phase 4A server-handled Auth/protected read foundation are implemented locally. Live Auth and tenant access remain unverified. Supabase PostgreSQL is the approved database. The initial five-table migration and owner-scoped RLS are prepared locally; this project has no verified live application record. No migration was applied during the audit or Phases 3/4A. Ingestion, n8n orchestration, AI, vector search and dashboard remain planned.

See [Phase 4A implementation](PHASE4A_IMPLEMENTATION.md) for server-only HttpOnly session clients, PKCE, Origin checks, protected account/API checks, isolated Python and tests. [Live verification](SUPABASE_VERIFICATION.md) reached Auth settings but did not obtain PostgreSQL metadata or effective Storage/tenant privileges. Security contracts remain requirements wherever implementation evidence does not explicitly say otherwise.

Phase 3 runtime assessment and contracts were documented on 7 December 2026. They are future implementation requirements, not working features. See [runtime evidence](RUNTIME_ASSESSMENT.md), [processing contracts](PROCESSING_CONTRACTS.md), [security/privacy contracts](SECURITY_CONTRACTS.md), [environment names](ENVIRONMENT_CONTRACT.md), and [behavioral acceptance](ACCEPTANCE_CRITERIA.md).

| Location | Planned responsibility |
| --- | --- |
| `frontend/` | Next.js UI with Tailwind CSS; upload, dashboard, search, and chat experiences |
| `backend/` | Server integration only when needed; optional FastAPI if a concrete requirement justifies a separate Python HTTP service |
| `engine/ingestion/` | CSV and permitted social-source adapters; provenance capture |
| `engine/etl/` | Validation, normalization, deduplication, and processing coordination within Python |
| `engine/classification/` | Structured LLM sentiment, ABSA, and topic classification |
| `engine/embeddings/` | Open-source model embedding generation and version metadata |
| `engine/clustering/` | Theme grouping and evidence-linked pain-point discovery |
| `engine/rag/` | Retrieval and evidence-backed answer generation |
| `workflows/` | Future sanitized exports of n8n workflows |
| `database/schemas/` | Initial data model and read-only catalog verification SQL |
| `database/migrations/` | Initial Supabase PostgreSQL migration prepared for review; pgvector is deferred |
| `tests/` | Future meaningful validation of data contracts and behavior |

## Planned processing flow

```text
CSV upload in Next.js
  -> server-side validation and durable input/batch recording
  -> automatic authenticated n8n trigger
  -> Python ingestion and ETL
  -> structured LLM sentiment, ABSA, and topic classification
  -> open-source embeddings and clustering
  -> PostgreSQL records and pgvector vectors
  -> dashboard, semantic search, and evidence-backed RAG

Permitted social APIs -> n8n scheduling -> Python ingestion -> same processing path
```

The flow shows logical responsibilities, not configured endpoints. Phase 3 selects private Supabase Storage for durable inputs subject to privilege/quota verification; transactional PostgreSQL enqueue/dispatch records coordinate processing. Collection status and AI run status are separate. A relational database and n8n are sufficient starting points; no message broker, separate vector database, or additional infrastructure is approved.

## Orchestration and API boundary

Self-hosted n8n Community Edition owns workflow triggering, sequencing, retries, and run visibility. Python owns reusable processing logic. A successful CSV upload must eventually initiate the complete pipeline automatically through n8n.

Next.js handles web-facing integration. FastAPI is not needed for the selected design and `backend/` remains empty. n8n calls authenticated private Next.js control endpoints to schedule durable stages and poll completion. Python is a separate polling worker with restricted PostgreSQL procedure access; it claims leased jobs, processes bounded batches and commits results transactionally. There is no shell execution node or inbound Python HTTP service. n8n's scheduled recovery finds lost wake notifications; all scheduling operations are idempotent. No mechanism or deployment packaging is implemented yet.

User requests use verified sessions and owner RLS; workers use a separate restricted database login with explicit workspace/stage scopes, not a user's refresh token or routine service-role key. Database procedures enforce leases/fencing and tenant lineage. Storage download capabilities bind to a valid job/lease. The precise managed-role, pooler and Storage signing privileges must be proven before this design is considered deployable.

## Data and reliability principles

### Initial Supabase relational foundation

The proposed hierarchy is `auth.users` -> `workspaces` -> `projects` -> `data_sources`, with collection attempts in `imports` and original feedback in `source_records`. A user can own multiple businesses or research workspaces, each with multiple projects. The schema contains no Urban Company-specific table or tenant constant.

Sources have stable project-scoped identities reused across CSV/API imports. Records retain original text, source URL, optional external ID, language, original rating scale, source publication time, collection time, and first-import provenance. Source-scoped external IDs enforce deduplication; CSV rows without IDs use a file-hash/row-ordinal locator hash rather than text similarity. A composite import/source FK prevents inconsistent lineage.

The prepared migration enables RLS on all five tables, with owner-only access inherited through parent relationships, and removes `anon` table privileges. It prevents authenticated reassignment of ownership, parent IDs, or source identity and update/delete of raw records. These are static SQL findings, not verified live controls. It still permits owner INSERT of imports/raw records and UPDATE of import outcomes: a future hardening migration must narrow these to trusted operations before ingestion. Phase 4A prepares a hardening draft but does not apply it. Sign-in is implemented locally; membership is not. Restrictive FKs require the reviewed deletion dependency plan in the security contract. Admin roles can bypass RLS, so runtime tenant-isolation tests require actual authenticated contexts.

Review the [data model](../database/schemas/DATA_MODEL.md), [migration](../database/migrations/202612050001_initial_voc_foundation.sql), and [manual SQL Editor guide](../database/README.md). None was applied by this task. The frontend service reachability check does not establish schema readiness or data access. Enqueue, worker scopes/leases, row outcomes, derived records and deletion control require new reviewed schema; do not treat the existing migration as sufficient for the complete design or rewrite it while remote history is unknown.

### Future processing

- Supabase PostgreSQL is the system of record; pgvector is planned for embeddings alongside traceable feedback records and is not enabled by the initial migration.
- Plan source IDs, ingestion batches, raw and normalized feedback, analysis results, and processing state before writing migrations.
- Preserve source, source record ID where available, timestamps, batch lineage, model version, and analysis provenance.
- Validate LLM output against a defined schema; record invalid results and handle retries explicitly.
- Make retries idempotent with defined deduplication keys and stage state. Record failures and make partial runs visible.
- Keep embedding model identity, dimension, and version consistent with vector storage and queries.
- Derive pain points and chatbot claims from source evidence. Cite stable feedback references and abstain when evidence is insufficient.

## Access and cost constraints

Keep database credentials, social API tokens, LLM credentials, and n8n secrets on the server. Do not expose them through browser bundles or exported workflows. Authenticate workflow triggers and validate uploads before processing. Retain only necessary customer data and define retention and deletion rules before accepting real data.

Use official social APIs only within available access and permissions. Do not bypass restrictions through scraping. A connector that cannot operate within the ₹0 budget remains unavailable. Open-source models may run locally if hardware permits; neither a hosted LLM provider nor a model runtime has been selected.

## Offline evaluation

The standard-library evaluation package consumes reviewed, frozen synthetic inputs through the existing engine. It holds expected labels outside inference, scores end-to-end and controlled results separately, and writes ignored reports under artifacts/evaluation/. The draft and review materials live under fixtures/evaluation/golden_set/. See [the evaluation protocol](EVALUATION_PROTOCOL.md).
# Temporary guest analysis exception

The 10 December 2026 approved [temporary localhost guest scope](TEMPORARY_GUEST_ANALYSIS.md) defers persistence and permits explicitly enabled localhost analysis without login. Authenticated Supabase functionality retains its existing security requirements. The expanded guest workflow is pending implementation.

