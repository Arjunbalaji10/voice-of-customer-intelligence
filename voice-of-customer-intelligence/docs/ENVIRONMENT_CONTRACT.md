# Environment configuration contract

Phase 3 baseline, updated by Phase 4A. Names only; no credential templates or values were created. Public Supabase configuration, `VOC_APP_ORIGIN` and the signup flag are now validated in the frontend. Python validates future worker connection/logging configuration without opening a connection. Other feature names remain proposed. Never dump environment, connection strings or SDK errors into logs.

| Variable | Consumer | Classification / requirement |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Browser/public SDK and Next | Existing public configuration; valid approved project origin, HTTPS except loopback development |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Browser/public SDK and Next | Existing public publishable key only; not a secret/service-role key |
| `VOC_APP_ORIGIN` | Next | Exact origin for Origin checks/redirect construction; HTTPS outside loopback |
| `VOC_AUTH_SIGNUP_ENABLED` | Next | Implemented boolean `true`/`false`; default false. Enable only for explicitly approved controlled signup testing. Does not change remote Supabase signup settings |
| `VOC_CONTROL_DATABASE_URL` | Next internal control handlers | Secret restricted-role PostgreSQL connection; no admin/table-owner URL |
| `VOC_WORKER_DATABASE_URL` | Python | Secret dedicated worker-role connection; different from web/control login |
| `VOC_DB_SSL_ROOT_CERT` | Next/Python DB clients | CA file path, if provider requires it; certificate and hostname verification mandatory; never sslmode=disable |
| `VOC_INPUT_BUCKET` | Next | Private bucket identifier, not a signed URL; required only for upload feature |
| `VOC_STORAGE_SIGNING_CREDENTIAL` | Isolated Next storage adapter | Secret least-privilege signing/upload credential; exact supported mechanism/scope must be proven before provisioning, not a generic service-role placeholder |
| `VOC_N8N_WAKE_URL` | Next | Private fixed webhook URL; no credentials in URL, not client-controlled |
| `VOC_N8N_WAKE_SECRET` | Next/n8n Header Auth | Secret for Next -> n8n wake only |
| `VOC_CONTROL_API_ORIGIN` | n8n/Python | Fixed private Next origin for control/input routes; no arbitrary callback forwarding; workers use a job capability, not the n8n secret |
| `VOC_N8N_CONTROL_SECRET` | n8n/Next | Distinct secret for n8n -> Next control only |
| `N8N_ENCRYPTION_KEY` | n8n | Secret stable key for its supported credential encryption; preserve securely for recovery |
| `VOC_PYTHON_EXECUTABLE` | Operator process launcher | Absolute approved venv interpreter path; not an HTTP input or shell fragment |
| `VOC_MODEL_CACHE_DIR` | Python | Private local artifact path, no customer data; ignored from Git |
| `VOC_ANALYSIS_MODEL_ID`, `VOC_ANALYSIS_MODEL_REVISION` | Python | Immutable locally available model selection, required only when classification enabled |
| `VOC_EMBEDDING_MODEL_ID`, `VOC_EMBEDDING_MODEL_REVISION`, `VOC_EMBEDDING_DIMENSION` | Python | Reviewed model/positive dimension; must match DB schema and query model |
| `VOC_LOG_LEVEL` | Next/Python | allowlist error/warn/info; production defaults info, payload logging forbidden at every level |
| `VOC_RETENTION_POLICY_VERSION` | Next/operator jobs | References a reviewed durable policy; not a way to extend retention without review |

Application runtime port/host, n8n editor/public URL and execution-pruning settings must use the selected version's supported options during deployment. Do not invent or copy unsupported settings from another release. Supabase Auth redirect allowlists/email configuration are managed project settings, not automatically configured by `VOC_APP_ORIGIN`.

Phase 4A production Auth fails closed if `VOC_APP_ORIGIN` is absent; development defaults to loopback `http://localhost:3000`. No configured values were written during implementation. Worker config requires a `voc_worker_` role prefix, `sslmode=verify-full`, no unknown connection options, and safe log level; this cannot prove actual role privileges or TLS until a connection is approved. Node control/Storage settings have no implementation yet.

Live read-only integration tests use a separate explicitly approved isolated configuration: `VOC_LIVE_TEST_APPROVED` (exact `READ_ONLY_APPROVED`), `VOC_TEST_ENVIRONMENT` (exact `isolated`), `VOC_TEST_SUPABASE_URL`, `VOC_TEST_PUBLISHABLE_KEY`, `VOC_TEST_OWNER_A_TOKEN`, `VOC_TEST_OWNER_B_TOKEN`, `VOC_TEST_WORKSPACE_A_ID`, `VOC_TEST_WORKSPACE_B_ID`. Owner tokens are secrets. Tests do not load frontend `.env.local` or create fixtures. See [implementation runbook](PHASE4A_IMPLEMENTATION.md).

Use separate local ignored environment files or OS-injected secrets for Next, worker and n8n; do not share the entire frontend environment with subprocesses. Secrets never get a `NEXT_PUBLIC_` prefix or appear in workflow exports. A clean install must use names-only setup documentation and obtain secret values privately. Keep `.env.local` ignored; no credentials were read into these documents.

Validate only enabled-feature requirements at process startup; missing/invalid configuration makes that feature unavailable with a fixed safe error. Do not let missing optional AI configuration break the landing page. Database credentials must identify the expected restricted role and project, with TLS/pooler compatibility verified. Rotate each role/secret independently; revocation must be testable. Do not put database passwords into CLI arguments or connection probes that print URLs.

Upload limits, lease timings, retention durations and retry policy live in versioned validated application configuration plus durable run/policy snapshots; they are not free-form environment overrides in v1. No hosted LLM key, social API token, service-role key or database admin URL is required by the current frontend or initial processing design. Add connector-specific names only after connector approval.
