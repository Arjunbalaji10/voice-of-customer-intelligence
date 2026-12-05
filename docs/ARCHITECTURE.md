# Architecture

## Status and boundaries

This document describes the approved target architecture. Only folders and documentation exist; the components and interfaces below are planned.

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
| `database/schemas/` | Future reviewed data contracts and schema descriptions |
| `database/migrations/` | Future versioned PostgreSQL and pgvector migrations; currently empty |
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

The flow shows logical responsibilities, not configured endpoints or guaranteed stage ordering. The implementation design must define input storage, execution boundaries, stage dependencies, and completion rules before coding. A relational database and n8n are sufficient starting points; no message broker, separate vector database, or additional infrastructure is approved.

## Orchestration and API boundary

Self-hosted n8n Community Edition owns workflow triggering, sequencing, retries, and run visibility. Python owns reusable processing logic. A successful CSV upload must eventually initiate the complete pipeline automatically through n8n.

Next.js server-side capabilities should handle web-facing integration where practical. FastAPI is conditional, not a default second application. Select an n8n-to-Python execution mechanism after assessing the local runtime; no mechanism or deployment packaging is configured yet.

## Data and reliability principles

- PostgreSQL is the system of record; pgvector stores and searches embeddings alongside traceable feedback records.
- Plan source IDs, ingestion batches, raw and normalized feedback, analysis results, and processing state before writing migrations.
- Preserve source, source record ID where available, timestamps, batch lineage, model version, and analysis provenance.
- Validate LLM output against a defined schema; record invalid results and handle retries explicitly.
- Make retries idempotent with defined deduplication keys and stage state. Record failures and make partial runs visible.
- Keep embedding model identity, dimension, and version consistent with vector storage and queries.
- Derive pain points and chatbot claims from source evidence. Cite stable feedback references and abstain when evidence is insufficient.

## Access and cost constraints

Keep database credentials, social API tokens, LLM credentials, and n8n secrets on the server. Do not expose them through browser bundles or exported workflows. Authenticate workflow triggers and validate uploads before processing. Retain only necessary customer data and define retention and deletion rules before accepting real data.

Use official social APIs only within available access and permissions. Do not bypass restrictions through scraping. A connector that cannot operate within the ₹0 budget remains unavailable. Open-source models may run locally if hardware permits; neither a hosted LLM provider nor a model runtime has been selected.
