# Voice of Customer Intelligence

For the current local demo, setup commands and submission limitations, see the [final inspection report](docs/FINAL_INSPECTION_REPORT.md). The dated examples below document earlier workflows.

A reusable AI-powered Voice of Customer (VoC) and social listening platform, initially scoped to an Urban Company graduation project.

## Local Phase 5/6 demonstration (8 December 2026)

CSV ingestion now runs a zero-download, standard-library Naive Bayes model for sentiment and complaint evidence, followed by 71-dimensional hybrid embeddings, cosine search, automatic clustering, recurring/emerging issue candidates and evidence-linked proposed actions. This is a small English statistical baseline; no real-world accuracy is claimed. Live worker/Storage/Auth isolation remain pending. The operator verified the existing five RLS-enabled tables, 17 policies and pgcrypto 1.3; do not reapply the initial migration.

From the repository root in PowerShell:

```powershell
.venv/Scripts/python.exe scripts/generate_synthetic_feedback.py
.venv/Scripts/python.exe -m engine.discovery.pipeline fixtures/synthetic/synthetic_uc_250.csv --source synthetic-uc-demo --as-of 2026-12-08T00:00:00+00:00 --output fixtures/reports/synthetic_dashboard.json --query "appointment delay"
.venv/Scripts/python.exe -m unittest discover -s tests -v
cd frontend
npm run dev
```

Open `http://127.0.0.1:3000/demo` for the local dashboard. Analyze `fixtures/synthetic/synthetic_uc_250.csv` through the existing API, or select `fixtures/reports/synthetic_dashboard.json` (JSON stays in the browser). CSV requires `VOC_LOCAL_DEMO=true` and `VOC_PYTHON_PATH` pointing to the existing Python executable; see [frontend setup](frontend/README.md#synthetic-dashboard). The standard server commands bind only to loopback. No login is required. The original `python -m engine.ingestion ... --source ...` command also runs AI now, with optional `--output` and `--as-of`. Deduplication persists only within one invocation; discovery is a single-source local snapshot. Regenerate after changing model configuration. Reports contain redacted evidence and must stay local for non-synthetic data.

Final dashboard tools now include one-click sample analysis, interactive Python semantic retrieval with complaint-only filtering, full JSON/issue-CSV exports with formula protection, normalized trend bars and a snapshot-derived executive summary. Semantic retrieval is separate from keyword issue filtering; similarity scores are not confidence or accuracy. JSON stays in the browser until you explicitly request local semantic search. See [dashboard usage and limits](frontend/README.md#final-mvp-tools).

Remaining catalog review: [consolidated read-only query](database/verification/verify_remaining_consolidated.sql). Current implementation and limitations: [PROJECT_STATUS.md](PROJECT_STATUS.md). Historical descriptions below predate this checkpoint.

## Current status

Implemented locally: project structure/docs, Next.js/TypeScript/Tailwind frontend, public Supabase helper, landing/service check, server-handled login/signup/logout and PKCE sessions, protected account/owner-read APIs, isolated Python security configuration and offline/local HTTP tests. Successful live Auth, schema and tenant permissions remain unverified.

Prepared locally for review: initial five-table migration plus Phase 4A permission drafts; no SQL was applied by this work and remote migration state is unknown. Signup is disabled locally by default pending controlled testing. Ingestion, AI, pgvector, n8n orchestration, worker execution and intelligence features remain planned.

## Planned capabilities

- CSV review uploads that automatically trigger processing through self-hosted n8n.
- YouTube comments, officially permitted Instagram comments and mentions, and X ingestion where API access permits.
- ETL, structured LLM sentiment and aspect-based sentiment analysis (ABSA), topic classification, clustering, and pain-point discovery.
- Open-source embeddings, pgvector semantic search, an evidence-backed RAG chatbot, and a product intelligence dashboard.

## Approved architecture

Next.js with Tailwind CSS provides the UI. Supabase PostgreSQL is the approved database; pgvector is planned for vector search. Self-hosted n8n Community Edition will orchestrate Python processing. FastAPI is optional and will be introduced only if a concrete API boundary requires it. Planned AI analysis uses an LLM with validated structured output; embeddings start with an open-source model.

The target development cost is **₹0**, using existing local hardware and the approved Supabase project within free-tier limits. No paid services or paid API access are assumed. External API availability and local model feasibility must be verified before implementation. Supabase was explicitly approved in subsequent frontend and database milestones.

## Repository layout

```text
voice-of-customer-intelligence/
  frontend/                 Next.js UI and localhost API
  backend/                  Reserved service boundary
  engine/                   Ingestion, ETL, classification, discovery, evaluation
  database/                 migrations/, schemas/, proposals/, verification/
  workflows/                Reserved workflow definitions
  fixtures/                 synthetic/, reports/, evaluation/golden_set/
  data/                     raw/, processed/, validation/, metadata/ (ignored)
  scripts/                  Local entry points and checks
  tests/                    Offline Python tests and gated live tests
  artifacts/                benchmarks/, evaluation/ (ignored outputs)
  docs/                     Architecture and protocols
```

Initially empty leaf directories contain `.gitkeep` files to preserve the structure in Git. The project already has a Git repository; do not initialize another repository.

## Documentation

- [Golden-set review and evaluation protocol](docs/EVALUATION_PROTOCOL.md)

- [Project overview](docs/PROJECT_OVERVIEW.md)
- [Architecture and processing flow](docs/ARCHITECTURE.md)
- [Implementation plan and next milestone](docs/IMPLEMENTATION_PLAN.md)
- [Technology stack](docs/TECH_STACK.md)
- [Development guidelines](docs/DEVELOPMENT_GUIDELINES.md)
- [Database migration review and SQL Editor guide](database/README.md)
- [Initial data model](database/schemas/DATA_MODEL.md)
- [Frontend development](frontend/README.md)
- [Phase 3 runtime assessment](docs/RUNTIME_ASSESSMENT.md)
- [Processing and ingestion contracts](docs/PROCESSING_CONTRACTS.md)
- [Security, access and privacy contracts](docs/SECURITY_CONTRACTS.md)
- [Environment configuration names](docs/ENVIRONMENT_CONTRACT.md)
- [Behavioral tests and acceptance gates](docs/ACCEPTANCE_CRITERIA.md)
- [Phase 4A implementation, tests and setup](docs/PHASE4A_IMPLEMENTATION.md)
- [Read-only Supabase verification and blockers](docs/SUPABASE_VERIFICATION.md)

Phase 3 contracts have a locally implemented Phase 4A Auth/Python/test subset. Read-only Auth settings are reachable; the live schema and effective Storage/tenant/worker permissions remain unverified. No migrations or live configuration changes were performed. Review [PROJECT_STATUS.md](PROJECT_STATUS.md) for evidence and limits. Close the remaining Phase 4A verification gates before separately approving Phase 4B.

## Windows starting point

Run the local synthetic CSV demo from the project root with Python 3.14:

```powershell
.\.venv\Scripts\python.exe -m engine.ingestion --source demo fixtures/synthetic/synthetic_feedback.csv fixtures/synthetic/synthetic_feedback.csv
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
```

The first pass should report four accepted, one duplicate and one rejected row. The replay should report five duplicates and one rejection. The CLI counts locally accepted records as `inserted`; its deduplication index exists for the lifetime of the command. Analysis is reported as `not_run`. See [Supabase verification](docs/SUPABASE_VERIFICATION.md) and the [discovery implementation sequence](docs/AI_DISCOVERY_SEQUENCE.md).

Open PowerShell and enter the project directory:

```powershell
Set-Location -LiteralPath 'Z:\Urban Company\voice-of-customer-intelligence'
Get-Content -LiteralPath '.\docs\IMPLEMENTATION_PLAN.md' -Encoding UTF8
```

To run the installed frontend, use `Set-Location -LiteralPath '.\frontend'` followed by `npm run dev`, then open `http://localhost:3000/login`. The existing `.env.local` remains ignored. Set `VOC_APP_ORIGIN` explicitly for production or a different development origin; keep signup disabled until controlled testing is approved. The connection check verifies service reachability only, not database permissions or schema readiness.

Do not apply the proposed migration automatically. Review it first, then follow the manual SQL Editor guide only after approval. No database changes, ingestion, AI workflows, or n8n configuration have been executed during this database preparation task. No commits or pushes were made.
