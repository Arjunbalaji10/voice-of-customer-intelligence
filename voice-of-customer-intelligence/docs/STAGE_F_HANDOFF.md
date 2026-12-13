# Stage F candidate stabilization

Manual browser verification and independent blind acceptance are pending. This handoff authorizes neither holdout scoring nor deployment.

## Verify and reproduce locally

From the repository root, use the existing Python 3.14.7 environment and the locked Node version. To verify the original locked bundle, retain its generated artifacts byte-for-byte. Reproduction writes to a fresh directory because timing fields vary between runs.

```powershell
.venv/Scripts/python.exe -B scripts/stabilize_stage_f.py verify
New-Item -ItemType Directory -Force artifacts/stage_f-reproduction | Out-Null
.venv/Scripts/python.exe -B -m engine.discovery.pipeline fixtures/synthetic/synthetic_uc_250.csv --source synthetic-uc-demo --as-of 2026-12-08T00:00:00+00:00 --output artifacts/stage_f-reproduction/current-candidate-demo.json
.venv/Scripts/python.exe -B -m engine.discovery.pipeline fixtures/synthetic/root_cause/development.csv --source synthetic-stage-f-factors --as-of 2026-12-08T00:00:00+00:00 --output artifacts/stage_f-reproduction/current-candidate-factors.json
.venv/Scripts/python.exe -B scripts/evaluate_stage_e.py --output artifacts/stage_e/local-reproduction.json
Set-Location frontend
$env:VOC_LOCAL_DEMO = 'true'
$env:VOC_PYTHON_PATH = (Resolve-Path '../.venv/Scripts/python.exe').Path
npm run dev -- --port 3000
```

Open `http://localhost:3000/demo` and load the current candidate demo JSON. Confirm the sentiment and complaint summaries, then search for “unexpected surcharge” with complaints-only enabled. Expand a hit and check the method, extracted excerpt and full record. Switch to all feedback and search for “excellent spotless cleaning”. Open the factors snapshot and verify contested issues abstain and any supported hypothesis is marked for human review. Try an empty search and a malformed JSON file. Previously published snapshots from an older classifier revision should request reanalysis for live search. At `http://localhost:3000/demo/evaluation`, use the built-in baseline control and verify the original strict P@5 of 23.33% and ceiling of 66.67%.

The lock pins the production Python and frontend source, evaluation tooling and data manifests within scope, dependency declarations, runtime versions and the original and generated artifacts. Keep the lock and its SHA-256 in the review record or a separately controlled copy. Any candidate changes require a new version and a new lock. Use only local synthetic data in this workflow.

## Independent custodian

1. After separate approval, receive the AI-authored holdout inputs in an isolated review workspace. Adjudicate without model predictions, development tuning notes or developer access to the answer key. Verify every record, sentiment, complaint category, evidence span and query relevance scope. Check semantic overlap against development and seed corpora, class and category coverage, same-category distractors and expected-empty judgments in both modes. Record review date, reviewer, adjudication decisions and residual overlap.
2. Bind the separately stored private answer key to the exact holdout input SHA-256. Record the answer-key SHA-256 and review reference before inference. Independent human adjudication improves reference quality. The examples are still synthetic and do not establish production accuracy or annotation agreement.
3. Verify the Stage F lock against its separately recorded digest. Obtain a verified replayable checkout of the preserved pre-improvement Stage A implementation and verify its recorded source hashes and development replay. The saved report is a comparison artifact, and the current source uses newer classification and retrieval. Secure a separately verified baseline source bundle before scoring if a matching checkout is unavailable.
4. Preregister the comparison with fixed load/scoring configuration, Python version, split-specific source, as-of timestamp, k=5, approved scoring formulas and the combined-candidate gates in the Stage A runbook. Use the exact same held-out bytes, private references and scoring code for both implementations. Verify any adapters and provenance checks on non-holdout fixtures before use. The Stage A CLI source lock covers its original inventory and should be checked in addition to the expanded Stage F lock.
5. Run both implementations in custody only after authorization and share paired aggregate results, gate outcomes, support and limitations after scoring. Keep private case results and labels isolated. Record every attempt. Further tuning requires independent acceptance data. Any frozen rerun or deployment needs separate authorization.

Known issues include the conduct-category span regression, a limited curated English vocabulary, small synthetic development sets, possible development overfitting and unverified production scalability.
