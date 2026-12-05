# Development guidelines

## Current scope

Foundation only. Do not implement features, install dependencies, create database migrations, configure n8n, or commit or push changes until explicitly authorized. Keep planned functionality clearly separate from implemented behavior in every document.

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

## Secrets and customer data

Never commit credentials, environment files, raw customer feedback, generated vectors, database dumps, or local workflow state. `.gitignore` excludes common local artifacts but cannot sanitize file contents or remove already tracked secrets. Review changes before any future commit.

Future workflow exports must omit credentials, tokens, private URLs, and customer payloads. Sanitize logs and avoid raw customer text in routine diagnostics. Use official social APIs within granted permissions; do not circumvent platform restrictions. Define retention and deletion requirements before processing real customer data.

## Architecture changes

Preserve Next.js, Tailwind CSS, PostgreSQL, pgvector, self-hosted n8n Community Edition, and Python as the approved baseline. Use an LLM with structured output and initially open-source embeddings. Explain and request approval before introducing Supabase, paid infrastructure, or additional technology. Keep the ₹0 development target explicit and report constraints honestly.

## Future change review

Report what changed, what was verified, what remains planned, and any material limitation. Run checks appropriate to the approved change. Do not claim live API access, successful inference, or end-to-end execution without evidence.
