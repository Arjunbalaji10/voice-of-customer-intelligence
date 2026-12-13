# Voice of Customer Intelligence — standalone synthetic submission

This package runs the existing local browser application using fictional fixtures only. It contains the Next.js application, Python engine, bounded collector helpers, tests, synthetic evaluation inputs/reports, database foundation, fonts and licences. No private customer datasets, saved studies, installed dependencies, credentials or runtime caches are included.

**Standalone verdict: READY WITH DOCUMENTED LIMITATIONS. Feature freeze restored.** This release is a local synthetic demonstration; a public Render deployment has not been implemented or approved here. See [standalone verification](voice-of-customer-intelligence/docs/STANDALONE_VERIFICATION.md) for test results, changes and private-workspace limitations. Historical project reports describe the original workspace, not the independent package.

## Install and start

Verified on Windows with Python 3.14.7, Node.js 24.21.0 and npm 11.19.0. Keep both sibling directories together and retain the application directory name. Port 3000 must be free. Run these PowerShell commands from the repository root:

```powershell
Set-Location voice-of-customer-intelligence
python -m venv .venv
$env:VOC_PYTHON_PATH = (Resolve-Path '.venv/Scripts/python.exe').Path
$env:VOC_PRELOADED_DIRECTORY = (Resolve-Path 'fixtures/synthetic/discovery').Path
$env:VOC_ANALYSIS_STORE_DIRECTORY = Join-Path (Get-Location).Path '.cache/standalone-synthetic'
Set-Location frontend
npm ci
npm run build
npm start
```

Open **http://127.0.0.1:3000/demo**. Stop the foreground launcher with Ctrl+C. On later starts, repeat the environment assignments from the repository root, then run `npm start` from `frontend`.

The Python engine uses the standard library for this local demonstration: no pip packages, model downloads, AI service key or hosted account are required. The launcher also defaults to the bundled synthetic input directory, an isolated `.cache/standalone-synthetic` store, and the repository's platform-specific `.venv` Python executable. Explicit assignments above avoid inherited private-workspace overrides. Runtime outputs and the virtual environment are created only after installation; do not redistribute them.

The trusted launcher binds to IPv4 loopback on port 3000 and generates its internal token. Preserve its Host, Origin, forwarding, session and revision checks. Start through `npm start`, not a separate untrusted proxy or direct `next start` command.

## Browser demonstration

1. A fresh package displays an explicit no-saved-analysis state. No private study is needed.
2. Select **AI Discovery Engine**, then **Run AI Discovery**. The shipped 250 source-shaped fictional rows produce 240 analyzed records after deduplication. The result is labeled synthetic; the platform names describe simulated source shapes.
3. Open **Dashboard** to inspect visualization. In Discovery, search supporting reviews for `late technician`. The Research Assistant displays existing evidence, without generating answers. Its existing hybrid search includes relevance gating and stored-vector cosine ranking.
4. For a separate browser upload, open **Research Assistant**, select **Your research dataset**, choose **Synthetic Data**, and select `fixtures/synthetic/synthetic_uc_250.csv` from the repository. Confirm upload/analysis authorization, then select **Prepare research dataset**. Search `appointment delay`. This upload can also be prepared before running Discovery. It occupies a separate temporary research slot and does not replace dashboard analysis.
5. Open **Reports & Exports**. **Download JSON** exports the complete current synthetic analysis; **Download issue CSV** exports the current issue summary. Missing private prepared reports are explicitly unavailable.
6. Open **http://127.0.0.1:3000/demo/evaluation** and select **Load first evaluation baseline**. Inspect the synthetic benchmark, then download its original JSON or preserved Markdown. This is a separate frozen synthetic benchmark, not measured accuracy on the newly uploaded data.
7. Test Dark mode and Use system appearance. A fresh preference starts in Light; stored choices survive reload.

The current Ask AI experience is retrieval-only. Existing generation requests remain disabled (HTTP 410). Do not enable external generation to perform this demonstration. Temporary research uploads expire with the session/restart. Run Discovery's synthetic snapshot persists in the isolated analysis store.

## CLI and synthetic evaluation

From the application repository root after creating `.venv`:

```powershell
.\.venv\Scripts\python.exe -m engine.discovery.pipeline fixtures/synthetic/synthetic_uc_250.csv --source synthetic-uc-demo --as-of 2026-12-08T00:00:00+00:00 --output ../synthetic-demo.json --query "appointment delay"
.\.venv\Scripts\python.exe -m scripts.evaluate_golden_set --as-of 2026-12-08T00:00:00+00:00
```

The evaluator prints a new JSON path under `artifacts/evaluation`; import that file with **Import evaluation JSON**. It does not replace the included baseline, frozen inputs, models or scoring formulas.

## Verification commands

From the application root:

```powershell
.\.venv\Scripts\python.exe -m unittest discover -s tests
Set-Location frontend
npm test
npm run typecheck
npm run lint
npm run build
```

All existing tests remain intact. The complete suites intentionally report private-workspace-dependent failures: three Python errors and seventeen frontend failures require excluded saved studies. Do not provision private data, weaken tests or invent replacement private studies to hide those results. See the verification report for exact affected files and counts. Hosted account/database checks and the opt-in large capacity test are outside the verified local demonstration.

## Distribution and authorization

The sibling collector includes only three reusable source files and a metadata-minimized quarantine registry. Its 13 entries retain permission states, blocking hashes, lineage, companion hashes and the existing Kaggle-specific branch. It grants no new permission. Never replace it with an empty registry, and keep private approval overrides outside the package.

Synthetic labeling for fixed Discovery is bound to the exact bundled CSV inventory in `fixtures/synthetic/discovery/manifest.json`. Changed or mixed fixture batches are rejected; arbitrary preloaded inputs retain the existing real-data contract. The demonstrated configuration does not provision real datasets. Review and authorization requirements remain in force for any separately provisioned real-data workflow.

Hosted Supabase account/database behavior is not configured or verified here; `/account` returns HTTP 503 without its required configuration. Private prepared research panels, original customer evidence and private saved-study tests remain unavailable. Evaluation has the existing disclosed accuracy/independence limitations. No production-readiness claim is made.

Historical Golden Set drafts and history are omitted from this package; originals remain preserved. Current frozen inputs and their references remain unchanged. A duplicate-content inspection retained only two identical `.gitattributes` files whose scopes differ. Historical documentation/workflows retained for project context may describe private inputs or machine-specific paths; they are not prerequisites for this walkthrough.

`PACKAGE_MANIFEST.txt` is the unchanged Task 17F baseline. `PUBLICATION_CHANGES.json` records the intentional publication-only differences, and `PUBLICATION_MANIFEST.txt` inventories this release checkout. See [publication review](PUBLICATION_NOTES.md) for scope, verification and the pending commit/push approval. Installed dependencies, generated outputs and local verification evidence are excluded.
