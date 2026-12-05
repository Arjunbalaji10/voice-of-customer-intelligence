# Project overview

## Objective

Turn customer feedback into traceable product intelligence. Urban Company is the initial project context; processing and data contracts should remain reusable across organizations and feedback sources.

## Status

Implemented: repository folders, foundation documentation, and ignore rules only.

Planned: all ingestion, processing, analysis, search, chatbot, and dashboard capabilities described below. None of these currently operates.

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

Target development cost is ₹0 using existing hardware. Do not assume free social API access or free hosted LLM inference. Local runtime and model choices require hardware assessment. Paid infrastructure, Supabase, and additional technologies require an explanation and user approval.

Foundation setup excludes application implementation, dependency installation, migrations, n8n configuration, and Git commits or pushes. Implementation starts only after user approval.
