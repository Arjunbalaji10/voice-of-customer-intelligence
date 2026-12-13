# Development guidelines

## Current scope

Phase 4A authorized local Auth/session/authorization implementation, isolated Python, minimal essential dependencies, review-only SQL and automated tests. That local work is implemented; live Auth/tenant/worker/Storage verification remains blocked. It does not authorize migrations, live configuration/privileged changes, commits, pushes, real uploads, heavy models, FastAPI, n8n installation or Phase 4B. Live permission tests require an explicitly approved isolated environment; default tests remain offline. Stop before privileged/destructive/remote writes and obtain explicit approval. Keep verified observations, proposed requirements, remote database state and working features distinct.

The Phase 3 baseline is [processing](PROCESSING_CONTRACTS.md), [security/privacy](SECURITY_CONTRACTS.md), [environment configuration](ENVIRONMENT_CONTRACT.md), [runtime evidence](RUNTIME_ASSESSMENT.md), and [acceptance criteria](ACCEPTANCE_CRITERIA.md). [Phase 4A results](PHASE4A_IMPLEMENTATION.md) record the implemented subset and tests. Numeric defaults are design decisions, not measured capacity. Any deviation must update the contract and its behavioral tests before release.

## Working practices

- Inspect existing files and applicable repository instructions before changing anything. Preserve user work and avoid overwriting files.
- Keep UI concerns in `frontend/`, reusable processing in `engine/`, workflow definitions in `workflows/`, and database artifacts in `database/`.
- Keep `backend/` empty until a concrete backend boundary is justified. Do not create FastAPI solely because a folder exists.
- Prefer small modules with explicit inputs, outputs, failure behavior, and source provenance. Keep source adapters separate from shared ETL and analysis.
- Use Windows-compatible PowerShell instructions and quote paths containing spaces. Document prerequisites before execution.
- Select compatible versions before installation and maintain appropriate lockfiles once dependencies are approved.
- Do not introduce fake business behavior, fabricated metrics, or sample analysis presented as real results.

## Data and AI standards for future work

Validate inputs, define deduplication keys, and preserve lineage. Treat uploaded text as untrusted data, including when inserted into LLM prompts. Use schema-validated structured LLM output and retain model and prompt versions. Evaluate sentiment, ABSA, retrieval, and evidence grounding using reviewed examples when these features are implemented.

Design meaningful tests around contracts, malformed input, idempotent retries, failed stages, and grounded responses. Do not add tests that merely confirm empty folders or repeat implementation details. Foundation setup needs structural and documentation checks only.

For upcoming implementation, use the acceptance matrix IDs in change reviews. Test crashes around commits, replayed jobs, stale leases, real restricted roles and two actual authenticated owners. Do not claim isolation from an empty anonymous response or an admin query. Use approved synthetic test fixtures only, kept distinct from product data and findings. CSV/normalization can begin with the standard library; do not import packages from the shared global Python environment as undeclared project dependencies.

Keep per-request user clients separate from worker/control connections. Do not grant routine workers a service-role key. Worker writes must validate DB-derived tenant lineage, explicit workspace scope and current lease generation atomically. Narrow RPCs and private queue schemas need grant review; SECURITY DEFINER functions need fixed search_path, minimal non-login ownership and negative tests. Revoke direct owner edits of outcomes before trusting worker completion.

n8n schedules and retries durable stages; Python executes them. Do not add nested retry loops or shell-command nodes, pass raw data/tokens through workflow state, or return 503 after an import has already been durably accepted solely because its wake request failed. Share no raw customer data with hosted models without separate approval.

## Secrets and customer data

Never commit credentials, environment files, raw customer feedback, generated vectors, database dumps, or local workflow state. `.gitignore` excludes common local artifacts but cannot sanitize file contents or remove already tracked secrets. Review changes before any future commit.

Future workflow exports must omit credentials, tokens, private URLs, and customer payloads. Sanitize logs and avoid raw customer text in routine diagnostics. Use official social APIs within granted permissions; do not circumvent platform restrictions. Define retention and deletion requirements before processing real customer data.

Apply the proposed retention defaults only after owner confirmation. Real-data release requires deletion/restore tests and private object access verification. Preserve raw text separately from normalized/redacted analysis inputs; no logs or fixtures containing customer payloads. Environment validation must report variable names/safe error codes only. Model packages, weights, dimensions and benchmark results must be reviewed before enabling AI or drafting vector storage.

## Architecture changes

Preserve Next.js, Tailwind CSS, Supabase PostgreSQL, planned pgvector, self-hosted n8n Community Edition, and Python as the approved baseline. Supabase is now explicitly authorized. Use an LLM with structured output and initially open-source embeddings. Explain and request approval before introducing paid infrastructure or additional technology. Keep the ₹0 development target explicit and report constraints honestly.

## Database changes

Keep forward SQL migrations in `database/migrations/` and the current design in `database/schemas/`. Enable RLS and specify grants when creating exposed tables. Preserve source identity and original feedback; do not overwrite raw text with cleaned or AI-produced content. Never add service-role credentials to SQL, browser code, environment examples, logs, or documentation. Never seed fake reviews. Review tenant isolation using non-privileged authenticated contexts after manual application; SQL Editor as `postgres` can bypass RLS. Once a migration has been applied, use a new migration for changes rather than rewriting its history.

## Future change review

Report what changed, what was verified, what remains planned, and any material limitation. Run checks appropriate to the approved change. Do not claim live API access, successful inference, or end-to-end execution without evidence.
