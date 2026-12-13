# Render Web Service candidate — isolated hosted application

Branch: `hosted-app/full-discovery`. Keep the existing Static Site on `hosted-demo/static-synthetic` operational. This candidate is not a verified live replacement until the Web Service build and HTTPS checks succeed.

## Render settings

- Type: **Web Service**; runtime: **Docker**.
- Repository: `Arjunbalaji10/voice-of-customer-intelligence`.
- Branch: `hosted-app/full-discovery`.
- Root directory: leave blank (repository root).
- Dockerfile: `./Dockerfile`; context: repository root.
- Build: Render builds the Dockerfile. It installs locked Node dependencies and runs `npm run build` in `voice-of-customer-intelligence/frontend`.
- Start: Docker CMD `node scripts/hosted-server.mjs` from `/app/voice-of-customer-intelligence/frontend`.
- Required environment: `VOC_APP_ORIGIN=https://<replacement-service>.onrender.com` (the exact public origin, with no path).
- `PORT` is supplied by Render; the launcher binds `0.0.0.0:$PORT` (default 10000).
- Health check: `/healthz`.
- One instance, one application process. Start with enough memory for Next.js and one bounded Python job; measure on Render before enabling wider access. No persistent disk is required or recommended for temporary uploads.

The image contains Node 24 and Python 3.14 from Debian Bookworm images, the existing frontend/engine, approved synthetic fixtures, collector helpers/registry, preserved synthetic evaluation, and the reviewed real aggregate/policy. It runs as an unprivileged user. Docker is not installed on the verification host, so an actual image build must still be checked on Render or a Docker-capable machine.

The image sets `VOC_PYTHON_PATH=/usr/local/bin/python3`, `PYTHONDONTWRITEBYTECODE=1`, `TMPDIR=/tmp/voc-work`, `NODE_ENV=production` and hosted mode. The launcher forces external AI processing off. No Supabase, service-role credentials, Groq key, original private reviews or private saved studies are needed.

## Original application reuse

The original Next.js workspace, navigation, charts, styles, fonts, upload form, Python normalizer and Discovery engine are reused. The local trusted launcher remains available. Hosted mode defaults to Dark while preserving Light/Dark/System selection; standalone branch behavior is unchanged.

The dataset selector separates:

1. **Real Urban Company Reviews — approved aggregates:** the Task 18G public artifact, 218 analyzed reviews from 220 source rows. It exposes only aggregate counts, sentiment, complaint/pain-point/service groups, issue cohorts, existing recommendation templates and JSON/CSV aggregate exports.
2. **Synthetic Dataset — live engine:** runs the existing offline pipeline against shipped fictional input. It supports the original session-backed evidence, clustering, pain points, recurrence/emerging flags, semantic search, retrieval-only Ask AI and full JSON/CSV exports.
3. **Your authorized CSV — live engine:** original upload/mapping/preview/analysis interface; real/synthetic declaration and affirmative authorization remain required. Real and synthetic inputs cannot be combined. Results and temporary research uploads remain in the requesting guest session.

Aggregate data cannot supply original review evidence. Search, Ask AI and fresh processing are therefore unavailable for the default aggregate itself; the UI explains how to select a live dataset. No synthetic records or invented review-level archive is substituted for the real aggregate. The 5,757-record private multi-source study is never loaded or distributed.

Frozen AI evaluation remains a separate synthetic benchmark, not measured accuracy on uploaded or real reviews. Generative AI remains disabled; Ask AI is the existing retrieval/aggregation workflow. Prepared private consolidated research packages are not recreated or substituted after live runs; incompatible panels remain honestly unavailable.

## Hosted security boundary

- Canonical Host and exact Origin admission; reject cross-site API requests and unsupported methods.
- Client-supplied internal headers are stripped. A per-boot server-only token admits requests to the existing API boundary; it is never sent to browsers.
- Secure, HttpOnly, SameSite=Strict, path-scoped, random guest cookies. Private data is isolated by the existing 256-bit bearer session, not by an account system. Never share that cookie.
- Existing 5 MiB aggregate CSV content limit, 15,000-row limit, bounded expanded/results sizes, one Python subprocess at a time, cancellation and 180-second job timeout remain.
- Additional bounded per-session/global request limits; eight sessions by default (within the existing maximum), 30-minute lifetime, bounded connection/header/request timeouts.
- Original quarantine registry and source validation stay enabled. User declarations do not establish third-party rights. Task 18G approval covers the bundled public aggregate only, not raw review redistribution or arbitrary listed datasets.
- Hosted saved-study restore reads only the current session. Live Discovery does not save a shared analysis file. Research reads only the current session's committed archive, preventing cross-session or global saved-study fallback.
- Original temporary-workspace cleanup runs on success, error, cancellation and timeout. Uploaded content is not copied into public assets or logs. SIGTERM aborts sessions and closes requests; crash/restart loses ephemeral results. No upload persistence or shared disk is introduced.
- Local/stateless legacy analysis/search/sample endpoints, account routes, auth routes and Supabase diagnostics are not exposed by the hosted launcher.

## Deployment status and manual steps

Local production-mode verification and a real Render deployment are separate. Creating the replacement Web Service requires access to the user's Render dashboard; no connected Render management API is available in this session. Keep the current Static Site unchanged. Create the Web Service with these settings, supply its exact origin, deploy this branch, verify `/healthz` and both user-session isolation/HTTPS cookies, then choose whether to point a domain at it.

Do not claim complete localhost parity: aggregate-only default data has no review-level evidence, hosted accounts/external generation are intentionally absent, and private prepared research panels require private artifacts that must not be published.
