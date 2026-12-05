# Implementation plan

## Milestone 0: foundation — complete

Created the requested directory structure, six Markdown documents, Git ignore rules, and empty-directory markers. No application features, dependencies, migrations, or n8n configuration exist. No Git commit or push was made.

## Approval gate

Stop after foundation setup. Every milestone below is planned and requires user approval before starting implementation. Commands below are read-only preparation, not authorization to install or configure anything.

## Milestone 1: runtime assessment and contract design — next

1. Obtain approval to begin this milestone.
2. Inventory installed tools and available memory using the PowerShell commands below. A missing command means the prerequisite is unavailable; it does not authorize installation.
3. Record compatible runtime versions and propose any missing prerequisites without installing them.
4. Assess local LLM and embedding feasibility against available hardware and the ₹0 budget. Identify any hardware constraint that prevents local inference.
5. Define the CSV contract: required and optional columns, encoding, upload limits, invalid-row handling, and provenance. Use synthetic examples only when approved as part of contract design; do not invent business results.
6. Define feedback, batch, processing state, analysis, and evidence contracts. Specify deduplication, retry behavior, LLM output validation, and embedding dimensions before migrations.
7. Specify the automatic upload-to-n8n handoff, authenticated trigger, input storage, failure visibility, and n8n-to-Python execution boundary. Justify FastAPI only if needed.
8. Review the resulting contracts and runtime decisions before scaffold installation or implementation.

From the existing workspace, run:

```powershell
Set-Location -LiteralPath 'Z:\Urban Company\voice-of-customer-intelligence'
Get-Content -LiteralPath '.\docs\ARCHITECTURE.md' -Encoding UTF8
Get-Command node, npm, py, python, psql, git -ErrorAction SilentlyContinue |
    Select-Object Name, Source
Get-CimInstance -ClassName Win32_OperatingSystem |
    Select-Object Caption, OSArchitecture, TotalVisibleMemorySize, FreePhysicalMemory
```

Run version checks only for commands found above:

```powershell
node --version
npm --version
py --version
python --version
psql --version
git --version
```

Use whichever Python launcher is present; both are not required. `psql` availability only verifies the client, not a running PostgreSQL server or pgvector support. Memory values are reported in KiB. Do not install n8n or a model runtime during this assessment.

Milestone 1 is complete when the local runtime inventory, model feasibility, CSV and data contracts, execution boundaries, and acceptance criteria are documented and reviewed. No feature implementation or database migration is needed for that milestone.

## Later milestones — planned, not started

| Milestone | Scope | Completion evidence |
| --- | --- | --- |
| 2. Application and storage scaffolding | Approved dependency setup, Next.js/Tailwind, Python packaging, reviewed PostgreSQL/pgvector schema and migrations | Local startup and storage checks; documented runtime versions |
| 3. CSV vertical slice | Upload, authenticated automatic n8n trigger, Python ETL, structured sentiment/ABSA/topics, embeddings, clustering, and persisted completion state | One CSV automatically traverses the full processing path; retries and failures are observable |
| 4. Intelligence experience | Dashboard, semantic search, pain-point views, and RAG chatbot | Evidence-linked results and grounded answers; insufficient-evidence behavior verified |
| 5. Permitted social connectors | YouTube, then Instagram and X where official access and budget allow | Permission and cost checks, provenance, rate-limit handling, and idempotent ingestion |
| 6. Quality and project demonstration | Evaluation, privacy handling, reproducible local operation, and graduation-project walkthrough | Reviewed examples, meaningful checks, and documented limitations |

Do not equate an exported workflow, a scaffold, or a UI mockup with a working pipeline. Record implementation status as capabilities become operational.
