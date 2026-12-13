# Phase 3 runtime and deployment assessment

Assessed 7 December 2026. This is a local inventory and recommended deployment design, not an installation or operational readiness claim. No dependencies, services, models or database objects were installed or changed.

Phase 4A follow-up: root `.venv` created under Python 3.14.7; isolated stdlib/TLS imports passed and only pip 26.2.1 is installed. `pyproject.toml` declares no runtime dependencies. SSR 0.12.7 is the only new direct JS dependency; native Node tests require no test package. Next page workers are capped at two. No Python DB driver, AI model, n8n, Docker or database change was introduced. [Current results](PHASE4A_IMPLEMENTATION.md) supersede the historical missing-helper/venv inventory below. Model capacity remains untested.

## Verified observations

| Item | Observation | Limit |
| --- | --- | --- |
| OS/process | Windows PowerShell; 64-bit OS; 8 logical processors reported to this process | CPU model and GPU/VRAM unavailable: CIM queries returned access denied |
| Memory | Windows `GlobalMemoryStatusEx`: 7.73 GiB total, 0.86 GiB available | Point-in-time reading; not a capacity or inference benchmark |
| Node/npm | Node v24.21.0; npm 11.19.0 | Compatibility with a future pinned n8n release must be checked separately |
| Frontend | `npm ls --depth=0` passes; Next 16.5.0, React 19.3.1, TypeScript 5.9.3, Tailwind 4.3.5, Supabase JS 2.120.0 | Prior audit's lint/typecheck/build passed; not rerun for this documentation-only phase |
| Python | `python --version`: 3.14.7; pip 26.2.1 | `py -0p` says no installed Pythons; use verified `python`, not the launcher |
| Global Python metadata | Pydantic 2.13.5, torch 2.14.0, transformers 5.17.0, sentence-transformers 6.1.0 | Package metadata only; imports, CUDA, wheels and inference untested; not project dependencies |
| Missing Python distributions | psycopg, pytest, FastAPI not found by metadata | FastAPI is not required; use standard-library unittest initially |
| Tools absent from PATH | n8n, psql, Supabase CLI, Docker, Ollama | Does not prove absence elsewhere; Docker/Ollama are not prerequisites of the chosen design |
| Repository | No Python manifest/venv contract, n8n exports, CI, model configuration or deployment definition | Backend, engine and tests remain placeholders |
| Supabase | Local migration and public-client configuration exist | Remote schema, extensions, storage, plan limits and access remain unverified; last audit's settings request failed |

## Runtime decisions and feasibility

Keep the installed frontend versions/lockfile. Do not upgrade as part of this phase. Python's global environment is shared and contains unrelated packages: create an isolated project venv and lock only selected dependencies in the next approved implementation. First try the verified Python 3.14 interpreter; prove wheels/imports in the venv before selecting it as the engine baseline. If chosen AI packages cannot run there, propose an additional supported Python version with evidence rather than silently replacing the interpreter.

CSV parsing, hashing, Unicode handling, bounded JSON and unit tests can start with Python's standard library. Proposed additions, not installed: one PostgreSQL driver (`psycopg`, exact compatible version chosen during scaffold), and Pydantic for strict AI contracts when that stage is implemented. Embedding/model packages are selected only after a feasibility benchmark. Do not adopt globally present Chroma, hosted-LLM SDKs, scraping libraries or other alternative infrastructure merely because they are installed.

Next.js currently has neither an SSR Auth helper nor a direct PostgreSQL driver. Proposed minimal additions when their boundaries are implemented: `@supabase/ssr` for the supported cookie/PKCE client integration and one Node PostgreSQL driver (`pg`) for restricted internal control procedures. Select compatible exact versions and record lockfile/test evidence then; do not install both REST and direct-DB libraries for the same responsibility. User-facing database operations retain the existing Supabase SDK under the user JWT. These are necessary candidates for the selected design, not dependencies introduced in Phase 3.

Local LLM feasibility is **unproven and currently memory-constrained**. Do not load a model in this phase. Begin future benchmarks with one CPU worker, serial stages, bounded batches and no concurrent LLM/embedding processes. Record model license/revision, download/disk requirements, peak RSS, minimum free memory, tokens/second, latency, output validity and accuracy on approved non-customer fixtures. Require at least 1 GiB free-memory headroom during the benchmark, no sustained paging/OOM, and a full bounded test batch completing within its declared timeout. Failure blocks AI activation; it does not authorize a paid provider. A small embedding model may be feasible after freeing memory, but no model, dimension or performance is verified yet. Model selection/dimension is a gate before pgvector DDL.

## Recommended development topology

- Next.js Node server on loopback port 3000: UI, Auth callbacks, user-scoped APIs, validated upload, private n8n control endpoints. Production uses `build` then `start`; static export cannot serve these APIs.
- Supabase hosted PostgreSQL/Auth and a future private Storage bucket: durable records, inputs and jobs. Confirm free-tier capacity/region and object availability before provisioning.
- Self-hosted n8n CE on loopback port 5678: periodic recovery/dispatch, stage sequencing, bounded retries and run visibility. Its local encrypted state is not the application system of record.
- Python worker process: polls restricted PostgreSQL procedures; executes reusable engine modules. No inbound worker HTTP port and no shell-command interpolation. No FastAPI or broker required.
- Database is the durable coordination boundary; n8n never receives raw CSVs, review text, user access/refresh tokens or database administrator credentials. See [security](SECURITY_CONTRACTS.md) and [processing](PROCESSING_CONTRACTS.md).

Pin a maintained n8n release and verify its Node support before installing. Execute Command is disabled by default in recent n8n documentation; this design does not depend on enabling it. Storage for n8n's own runtime metadata is separate from the app schema; retain the edition's supported default initially, with no Redis/queue mode or additional database service.

For a local demonstration, start and supervise each process independently, record ports/readiness and graceful shutdown, and keep the workstation awake. PostgreSQL jobs survive process restarts, but local compute cannot progress while the workstation is off. Before any public deployment require TLS/reverse proxy, request/body/rate limits, hardened OS accounts, persistent storage/backups, secret injection, firewall/private worker egress, Auth redirect allowlist and restore testing. Do not expose n8n's editor publicly. A serverless frontend alone cannot host the persistent Python worker or n8n; no hosting provider or paid deployment is selected.

## Required gates

Read-only live schema inventory; compatible isolated Python/driver startup; n8n version/security review; Supabase connection/pooler/TLS and restricted-role support; private bucket/quota review; runtime memory benchmark; owner-approved retention. Network access and dependency vulnerability checks remain unresolved from the audit. Tool absence does not authorize installation.

References checked for design guidance on 7 December 2026: [Next.js self-hosting](https://nextjs.org/docs/app/guides/self-hosting), [n8n blocked nodes](https://docs.n8n.io/hosting/securing/blocking-nodes/), [n8n Execute Command documentation](https://github.com/n8n-io/n8n-docs/blob/main/docs/integrations/builtin/core-nodes/n8n-nodes-base.executecommand/README.md). These references do not verify the local or remote deployment.
