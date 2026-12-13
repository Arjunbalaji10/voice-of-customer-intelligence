# Static synthetic demonstration

A separate, snapshot-only site based on standalone release `9392aca848e473a9e8140dbe4c1dc8f817100d34`. No standalone application file is modified. The release and its manifests remain the historical source baseline; this directory is the intentional addition on `hosted-demo/static-synthetic`.

## Render settings

- Service type: **Static Site**
- Branch: **hosted-demo/static-synthetic**
- Root directory: **leave blank (repository root)**
- Build command: `npm --prefix static-demo ci --include=dev && npm --prefix static-demo run build`
- Publish directory: **static-demo/dist**
- Environment variables: **none required**. Use Node.js 22 or newer; verified with Node.js 24.21.0. To explicitly choose the verified version in Render, optionally set `NODE_VERSION=24.21.0`.
- Routes: `/` and `/evaluation.html`. No SPA rewrite is needed.

Keep the build at repository root so the approved source assets in the application sibling directory are available. Dependencies and generated `dist` are excluded by the existing root rules. No Dockerfile, Python runtime, Supabase setup, credentials or hosted authentication is needed.

For local build: run the same build command above from repository root, then serve `static-demo/dist` with any static HTTP server.

## Reused source and data

The site imports the existing `RankedBars` and `SentimentStack` components, evaluation scorecard/classification/evidence/discovery components, display helpers, typography and style layers. It reads only these approved precomputed outputs:

- `voice-of-customer-intelligence/fixtures/reports/synthetic_dashboard.json`
- `voice-of-customer-intelligence/artifacts/evaluation/20261208T185836Z-bd0438959835.json`
- `voice-of-customer-intelligence/artifacts/evaluation/20261208T185836Z-bd0438959835.md`

The build checks the preserved release-manifest hash and all three output hashes, confirms that every dashboard record is marked synthetic and the benchmark declares synthetic data, and rejects backend dependencies in the bundled source graph. It copies only local fonts/licences, the monogram and those three approved downloads into the output.

The 250-record snapshot contains 182 negative and 68 positive model classifications and 10 issue clusters. The benchmark is a separate frozen synthetic evaluation; its metrics are not dashboard-snapshot accuracy. Topic/pain-point counts on the dashboard describe stored model assignments, not new scoring or live inference. Recommendations and synthetic evidence quotes are the original stored outputs.

## Limitations and preservation

Dark is the default for this isolated demo; Light selection persists locally. Purple headings, existing fonts and rounded surfaces are retained. The standalone release's default Light appearance and theme implementation are unchanged.

There is no live CSV processing, live semantic search, server-backed Ask AI, account functionality, model execution or backend API. These capabilities are explicitly labeled unavailable rather than simulated. No generated responses or fabricated performance values are used. Static JSON/Markdown downloads contain approved synthetic data only. The site's source contains a small amount of additional layout CSS for its isolated navigation and read-only presentation.

No runtime authentication boundary is bypassed: the static site does not expose the standalone application's APIs at all. Do not copy private studies or private configuration into the build context or public directory.
