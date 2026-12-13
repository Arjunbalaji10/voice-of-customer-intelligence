# Frontend

Next.js App Router frontend with TypeScript and Tailwind CSS. Implemented locally: landing page, read-only service check, server-handled login/signup/logout, PKCE callback, protected account page, verified-user API and owner-checked workspace read API. Live authentication/tenant access has not been validated. The localhost-only synthetic dashboard and Python AI pipeline are implemented; durable worker execution remains pending. See [Phase 4A implementation and limits](../docs/PHASE4A_IMPLEMENTATION.md).

## Synthetic dashboard

Open `http://127.0.0.1:3000/demo`. The standard dev/start scripts bind only to loopback. No login is required. Select `fixtures/synthetic/synthetic_uc_250.csv` via **Analyze CSV**, or open `fixtures/reports/synthetic_dashboard.json` via **Open JSON report**. Both paths use the same evidence-linked report validator. CSV is sent only to the local analysis API; JSON is read in the browser. Use synthetic data only.

Before starting the server, configure these server-process variables in PowerShell (no dependency installation needed):

```powershell
$env:VOC_LOCAL_DEMO = 'true'
$env:VOC_PYTHON_PATH = (Resolve-Path '../.venv/Scripts/python.exe').Path
npm run dev
```

Run from `frontend/`. Windows uses the existing repository Python environment. On other systems, set `VOC_PYTHON_PATH` to an existing Python 3.14 executable; the engine uses the standard library. Production: `npm run build`, then set these variables and run `npm start`. Keep port 3000: the API allows only `localhost:3000` / `127.0.0.1:3000` with an exact HTTP Origin. Do not expose this demo with a tunnel or override the loopback hostname.

The CSV API fixes its trend-window end to **2026-12-08T00:00:00+00:00** for reproducible synthetic presentations. JSON preserves its original pipeline windows. Dashboard totals describe accepted rows; sentiments and extracted-complaint counts describe successful analysis. Legacy valid reports without per-record complaint fields show the complaint KPI as unavailable. Filters affect the issue list only; overview charts describe the full snapshot. Recommendation citations expand to their original report feedback.

No Supabase writes or Auth changes are involved. The model is an uncalibrated English statistical baseline; proposed actions require human review. No data is persisted after processing except the current browser state. Existing Auth routes retain their own configuration requirements.

## Final MVP tools

- **Load Sample Dataset** runs the existing `fixtures/synthetic/synthetic_uc_250.csv` through `/api/demo/sample` and the same analysis handler as CSV upload. It computes a fresh report; no dashboard numbers are cached or hardcoded.
- **Semantic feedback search** accepts natural-language questions and calls `/api/demo/search`, which invokes the existing Python embedding/cosine retrieval engine. **Complaints only** is on by default and filters records with validated extracted complaint evidence before ranking. Turn it off to include praise about the same topic. This is independent of the **Keyword issue filter**, which matches issue labels/representative quotes in the browser.
- Search returns up to eight feedback references at cosine similarity >= 0.5. **Similarity is not confidence or accuracy.** Queries such as ?Why are customers waiting for their professional?? can match late-arrival feedback without a literal phrase match. This remains a small English statistical baseline, not a general language model or chatbot.
- JSON loading and exporting run in the browser. Explicit semantic search sends the loaded report and question **only to local Python**; no database, network model, account or paid API is involved. Reports need the current model metadata, vectors and valid complaint/input evidence to search. Older supported JSON remains viewable/exportable but may require reanalysis of its synthetic CSV before semantic search works. Search rechecks evidence/vector provenance with the existing model rather than trusting uploaded flags or vectors.
- **Download JSON** preserves the complete snapshot and evidence. **Download issue CSV** exports all issues (independent of filters), normalized recent/prior complaint percentages, percentage-point changes, action proposals and evidence references. CSV cells are quoted/escaped; potentially formula-leading text is prefixed with an apostrophe, including whitespace/control-character variants. Do not remove this protection when sharing exports.
- Trend bars divide each period's complaint count by that period's eligible-record denominator, on the same 0?100% scale. Zero denominators display ?Unavailable?; insufficient-volume rates remain descriptive, not conclusions. The executive summary derives its highest-frequency complaint, emerging candidates and up to three proposed actions from the report.

All new endpoints use the same `VOC_LOCAL_DEMO=true`, exact loopback Host and Origin gate as CSV analysis. Search bodies are stream-bounded to 5 MiB, questions to 500 characters, and concurrent searches receive 429. Python has a 60-second timeout; client operations time out after 70 seconds. Temporary input/output files are cleaned up. Full-report search sends no data remotely, but only synthetic inputs are authorized for the demo.

Manual presentation check: click **Load Sample Dataset**, ask about late arrivals with complaints only enabled, compare all-feedback results for a positive query, expand an evidence reference, use the separate keyword filter, and download/reopen JSON and CSV. Inspect the two normalized trend bars and executive action links at desktop/mobile widths using keyboard navigation. Download files and real screen-reader/browser behavior require operator verification.

## AI Performance Evaluation

With the frontend running on port 3000 and `VOC_LOCAL_DEMO=true`, open `http://127.0.0.1:3000/demo/evaluation` or use **AI Evaluation** from `/demo`. Evaluation viewing requires no login, Python invocation or database connection. From the frontend directory, run `npm run dev` for development or `npm run build` followed by `npm start` for production on loopback. Set the demo opt-in in the server terminal before starting Next.js.

- **Load first evaluation baseline** reads only the approved ignored JSON at `../artifacts/evaluation/20261208T185836Z-bd0438959835.json`. Baseline JSON and Markdown downloads are checksum-checked and preserve original bytes. A missing artifact produces a visible error. Import the preserved original manually when the file is available elsewhere.
- **Import evaluation JSON** reads a file of up to 5 MiB in the tab. It requires `evaluation-v1` with frozen, human-reviewed synthetic metadata, supported review and controlled methodologies, validated metric tuples, and required cases and results. Imports carry reported provenance. The run ID is read from a matching original filename and is unavailable if the file was renamed. Unsupported, malformed and non-synthetic reports show an error. Clear the current report or reload the server baseline at any time.
- The scorecard displays denominators and support. A measured zero remains zero. An undefined metric is **Unavailable**. Strict Precision@5 retains the original 80% target, and the relevant-slot ceiling uses the frozen relevance sets. Mechanical integrity checks evidence linkage and does not establish semantic correctness. Controlled discovery uses supplied group membership. The report includes the synthetic and human-review disclosures.
- Record-level abstention accuracy, total cluster count and full per-record feedback are absent from the original JSON. Record views show the original evidence spans. Baseline-only collection counts come from the preserved Markdown companion and are identified in the UI. Imported files do not inherit those counts.

The page requires the loopback Host and local opt-in. Artifact downloads additionally require matching Origin, use fixed server paths, and disable caching. The ignored artifacts are not public assets. The viewer keeps reports in memory for the current tab and does not run evaluation or inference. After a build, run `node scripts/smoke_dashboard_local.mjs` from the repository root to check both routes and baseline-download integrity. The baseline files must be present for that check.

## Local development (PowerShell)

```powershell
Set-Location -LiteralPath 'Z:\Urban Company\voice-of-customer-intelligence\frontend'
npm run dev
```

Open `http://localhost:3000`. The existing `.env.local` must define `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Use a Supabase publishable key beginning with `sb_publishable_`, never a secret or service-role key. No environment values are committed or printed by this application. Restart the dev server after environment changes; rebuild for production changes.

`VOC_APP_ORIGIN` defines the exact trusted app origin: development defaults to `http://localhost:3000`, production requires an explicit value (HTTPS except loopback). Signup UI/handler are implemented but disabled unless `VOC_AUTH_SIGNUP_ENABLED=true`; keep disabled until controlled testing is approved. Email confirmation must return in the same browser to the exact configured `/auth/callback` URL. No Supabase redirect/email settings were changed by this implementation.

Variables prefixed with `NEXT_PUBLIC_` are public configuration under Next.js conventions, not a place for secrets. The check runs on the server and returns only a sanitized status and message. No key or project URL is displayed in the interface. The legacy public helper remains stateless; Auth uses separate request-specific SSR clients with HttpOnly host-only cookies and no browser Auth SDK. Secure/SameSite cookie options, Origin checks, verified `getUser` calls and private cache headers protect Auth routes. Proxy refreshes the protected account route and every protected handler/page checks identity independently. Workspace queries use the verified user's JWT plus an explicit owner predicate; live RLS remains unverified.

## Checks and production

```powershell
npm run lint
npm run typecheck
npm test
npm run build
npm run start
```

The landing page's **Check connection** button calls `GET /api/health/supabase`. The server reads public service settings at `/auth/v1/settings` with an eight-second timeout, no caching, and no redirects. It performs no sign-in, table queries, or writes. A successful check confirms the service is reachable with this configuration, not database access, schema readiness, or future workflow functionality. Configuration errors and unreachable services return sanitized HTTP 503 responses. No connection request occurs during the production build.

The Node test suite is offline: policy/provider mocks, the actual SSR SDK against fake HTTP responses, CSV/sample upload and errors, semantic search/evidence validation, exports/formula protection, trends/summaries and actual local Python/API synthetic integrations. The last check uses the existing Windows `.venv/Scripts/python.exe`; adjust that test path for another OS. Root Python integration tests are opt-in and skipped without approved isolated fixtures. For the built frontend's no-session HTTP checks, run `.\.venv\Scripts\python.exe scripts/smoke_auth_local.py` from the project root; it starts/stops its own loopback server. It never submits valid credentials. Check [verification evidence](../docs/SUPABASE_VERIFICATION.md) before interpreting service reachability as database readiness. No migrations were applied.

References: [Next.js installation](https://nextjs.org/docs/app/getting-started/installation), [Tailwind with Next.js](https://tailwindcss.com/docs/installation/framework-guides/nextjs), [Supabase client initialization](https://supabase.com/docs/reference/javascript/initializing).
