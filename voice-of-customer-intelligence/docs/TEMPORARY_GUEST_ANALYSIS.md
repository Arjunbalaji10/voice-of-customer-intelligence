# Temporary localhost guest analysis

Approved scope, 10 December 2026. This exception applies only to explicitly enabled, loopback-bound guest analysis. It does not change authenticated application authorization, Supabase schema, RLS, or private-storage requirements.

Guest uploads and results must be temporary, isolated by session, expire, and remain outside public directories. No SQLite, persistent history, Supabase guest records, or new storage integration is approved. Retain the existing opt-in and exact Origin checks; verify loopback binding rather than treating a supplied Host header as proof of network locality.

The target workflow is CSV selection or drag and drop, explicit encoding and column mapping, new or combined temporary analysis, actual backend progress, existing classification and discovery, evidence-grounded questions, and permitted redacted exports. Preserve previous successful results on failure. Enforce per-file and aggregate byte/row limits without truncation.

Use synthetic or independently authorized fixtures for development. The collector's Kaggle manifest remains permission-pending. Neither this scope approval nor a user's upload alone resolves known pending third-party rights.

## Focused inspection findings

- High: `frontend/src/app/api/demo/analyze/route.ts` is a synchronous single-file endpoint. It has no session, progress events, or combined-analysis state, and removes temporary inputs after each request.
- High: `frontend/src/lib/demo/local.ts` checks opt-in, Host and Origin but does not establish the server's bind address. Preserve these checks and add a deployment/binding safeguard before expanding access.
- Medium: `engine/ingestion/csv_import.py` accepts only the canonical UTF-8 contract. Its identity-based deduplication does not itself deduplicate equivalent text across uploaded files.
- Medium: `engine/etl/feedback.py` requires explicit rating scales and timezone-aware timestamps. Missing scale, date order or timezone must not be guessed.
- Reusable: `engine/discovery/pipeline.py` already performs local sentiment, complaints, pain-point extraction, embeddings, clustering, trend candidates and evidence-linked actions. Keep frozen implementations and evaluation references unchanged.
- Reusable: the sibling collector normalizes NFC text, redacts email/phone values, checks permission, validates canonical feedback and deduplicates text. Its command-line module changes `sys.modules` during import; do not import it into a long-lived web process without isolating that behavior.
- Reusable: `/demo` already renders sentiment, clusters, recommendations, search, exports and model limitations; `/demo/evaluation` provides the existing evaluation dashboard.

## Implementation status

Task 1 normalization, Task 2 temporary session infrastructure, Task 3 browser upload/pipeline integration and [Task 4 New/Combined Analysis](BROWSER_UPLOAD.md) are implemented. Detailed live progress remains future work. The upload route stores normalized data plus a report/import envelope; the older single-file analyze route described below remains separate.

## Guest launcher and session API

From `frontend`, set `$env:VOC_LOCAL_DEMO='true'` and `$env:VOC_PYTHON_PATH=(Resolve-Path '../.venv/Scripts/python.exe').Path`, then run `npm run guest:dev`. For a built application use `npm run build` followed by `npm run guest:start`. Open `http://127.0.0.1:3000/demo`. Do not proxy this server. The dedicated launcher hard-binds IPv4 loopback, verifies both socket addresses, removes client transport markers and injects a fresh process-secret marker. Ordinary `next dev/start` does not enable guest API access. Host/Origin checks remain mandatory; forwarded-host/Forwarded requests are rejected. No public deployment readiness is claimed.

`POST /api/demo/session` creates a session or reads the current one; `GET` reads with an explicit same-origin Origin header; `DELETE` resets and clears the cookie. POST is suitable for browser polling because browser GET requests do not always include Origin. Responses are no-store. Cookies are host-only, HttpOnly, SameSite=Strict, scoped to `/api/demo`; Secure is intentionally absent for the approved HTTP-loopback transport. IDs use 32 cryptographically random bytes and are not accepted as URL parameters. Invalid/expired cookies fail closed (401); clear the cookie through the browser to create a new session after expiry.

`guestSessions.run(id, work)` reserves processing capacity, supplies an AbortSignal and atomically commits bounded normalized bytes and results only on success. Failures retain the previous successful data/result. `read`, `normalized`, `reset` and `sweep` are reusable Task 3 entry points. Only pass validated Task 1 output as normalized data; its 10-file/10,000-row/5-MiB limits remain authoritative. Work must observe cancellation and await resource cleanup before settling; `executeGuest` and `withGuestDirectory` are provided for subprocess/file work. The analysis route stores validated successful reports when a session cookie is present. Its legacy single-file client remains stateless without a cookie; it does not yet populate normalized data. Task 3 must connect the normalization layer and session-aware browser client. No arbitrary normalized-data write API is exposed.

Default limits: four sessions, absolute 30-minute lifetime, one session analysis at a time, 60-second subprocess/run timeout, 5 MiB normalized data and 5 MiB serialized result per session. Configure downward or within hard ceilings through `VOC_GUEST_SESSIONS` (max 16), `VOC_GUEST_LIFETIME_MS` (max 3600000), `VOC_GUEST_CONCURRENT` (max 2), and `VOC_GUEST_TIMEOUT_MS` (max 120000). Existing analysis still conservatively permits one subprocess. Expiry sweeps run every 15 seconds and on access; reset/expiry abort work and discard results. Retained payload default bound is 40 MiB plus JS/object/transient overhead. Upload bodies are stream-bounded to 5 MiB plus 64 KiB multipart framing and have a 10-second read deadline. Temporary input is limited to 5 MiB; output is checked every 50 ms and killed above 5 MiB, so this is a monitored bound with possible write overshoot, not an OS disk quota. Results are checked again before reading/storing.

State is single-process and vanishes on restart; no database is used. Abrupt OS/process termination can leave temporary files in the OS temp directory; normal failure, cancellation and timeout paths remove them. No restart recovery or crash-proof secure erasure is claimed. Local processes sharing the OS account and same-host browser applications are outside this isolation boundary. Synthetic fixtures alone were used; pending Kaggle authorization is unchanged.
