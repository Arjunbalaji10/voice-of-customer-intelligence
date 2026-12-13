# Project overview

## Objective

Turn customer feedback into traceable product intelligence. Urban Company is the initial project context; processing and data contracts should remain reusable across organizations and feedback sources.

## Status

Implemented locally: repository/docs, Next.js/TypeScript/Tailwind frontend, public Supabase helper, service check, server-side Auth/PKCE/session foundation, protected account/owner-read APIs, isolated Python configuration and offline/local HTTP tests. Successful live Auth/tenant access is unverified; see [Phase 4A evidence](PHASE4A_IMPLEMENTATION.md).

Prepared, not applied: a five-table Supabase PostgreSQL foundation for workspaces, projects, sources, imports, and original feedback, including owner-scoped RLS. See the [data model](../database/schemas/DATA_MODEL.md). No review data has been inserted.

Planned: all ingestion, processing, analysis, search, chatbot and dashboard capabilities below. Auth code now exists locally, but live confirmation/login tests and RLS/Storage/worker verification remain pending. Supabase service reachability does not prove schema readiness or tenant data access.

## Planned scope

| Capability | Intended outcome |
| --- | --- |
| CSV upload | Accept review files and automatically initiate the complete processing pipeline through n8n |
| YouTube ingestion | Collect comments through officially supported access |
| Instagram ingestion | Collect comments and mentions only where official permissions allow |
| X ingestion | Collect data only where available API access permits |
| ETL | Validate, normalize, deduplicate, and retain source provenance |
| Sentiment and ABSA | Produce validated structured sentiment and aspect-level results |
| Topics and clustering | Classify feedback and discover recurring themes |
| Pain-point discovery | Surface recurring customer problems with supporting feedback |
| Embeddings and search | Retrieve semantically similar feedback using pgvector |
| RAG chatbot | Answer from retrieved evidence with source references |
| Dashboard | Present trends, topics, aspects, and supporting evidence |

## Success criteria for future implementation

A valid CSV upload should start an observable n8n run without a manual execution step. Processing should preserve lineage from source feedback to analysis, retrieval results, and chatbot evidence. Failed processing should be visible and safely retryable. Unsupported or unaffordable social connectors must remain disabled without blocking CSV processing.

## Constraints and exclusions

Target development cost is ₹0 using existing hardware and the approved Supabase project within free-tier limits. Do not assume free social API access or free hosted LLM inference. Local runtime and model choices require hardware assessment. Paid infrastructure and additional technologies require an explanation and user approval.

Phase 4A implements the safe local Auth/Python/test subset of the [updated sequence](IMPLEMENTATION_PLAN.md). Applying migrations or changing live configuration requires separate explicit approval. Ingestion, AI, n8n installation and Git commits/pushes remain outside this phase. Remote schema/application state is unverified even where earlier documentation describes the local migration as unapplied. Public signup and real customer uploads remain blocked by the release gates.
