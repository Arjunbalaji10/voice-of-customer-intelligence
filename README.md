# Voice of Customer Intelligence

A reusable AI-powered Voice of Customer (VoC) and social listening platform, initially scoped to an Urban Company graduation project.

## Current status

Only the project foundation is implemented: directories, documentation, and Git ignore rules. There is no application, installed dependency, database migration, configured workflow, or working ingestion pipeline yet.

## Planned capabilities

- CSV review uploads that automatically trigger processing through self-hosted n8n.
- YouTube comments, officially permitted Instagram comments and mentions, and X ingestion where API access permits.
- ETL, structured LLM sentiment and aspect-based sentiment analysis (ABSA), topic classification, clustering, and pain-point discovery.
- Open-source embeddings, pgvector semantic search, an evidence-backed RAG chatbot, and a product intelligence dashboard.

## Approved architecture

Next.js with Tailwind CSS provides the UI. PostgreSQL stores application and analysis data; pgvector supports vector search. Self-hosted n8n Community Edition orchestrates Python processing. FastAPI is optional and will be introduced only if a concrete API boundary requires it. AI analysis uses an LLM with validated structured output; embeddings start with an open-source model.

The target development cost is **₹0**, using existing local hardware. No paid services or paid API access are assumed. External API availability and local model feasibility must be verified before implementation. No Supabase is planned.

## Repository layout

```text
voice-of-customer-intelligence/
├── frontend/
├── backend/
├── engine/
│   ├── ingestion/
│   ├── etl/
│   ├── classification/
│   ├── embeddings/
│   ├── clustering/
│   └── rag/
├── workflows/
├── database/
│   ├── migrations/
│   └── schemas/
├── docs/
├── tests/
├── .gitignore
└── README.md
```

Empty leaf directories contain `.gitkeep` files to preserve the structure in Git. The parent workspace already contains a Git repository; no nested repository is needed.

## Documentation

- [Project overview](docs/PROJECT_OVERVIEW.md)
- [Architecture and processing flow](docs/ARCHITECTURE.md)
- [Implementation plan and next milestone](docs/IMPLEMENTATION_PLAN.md)
- [Technology stack](docs/TECH_STACK.md)
- [Development guidelines](docs/DEVELOPMENT_GUIDELINES.md)

## Windows starting point

Open PowerShell and enter the project directory:

```powershell
Set-Location -LiteralPath 'Z:\Urban Company\voice-of-customer-intelligence'
Get-Content -LiteralPath '.\docs\IMPLEMENTATION_PLAN.md' -Encoding UTF8
```

There is no application start command yet. Do not install dependencies, initialize applications, create migrations, or configure n8n until the next milestone is approved. No commits or pushes were made during foundation setup.
