# Task 7A synthetic scale benchmark

Measured: 2026-12-10T14:04:26.447846+00:00

Performance and integration measurements only. These fixtures are fictional and are not independent AI accuracy evidence. One fresh Python process per size; local guest server was running and ordinary background activity was not controlled. Values are observations, not latency guarantees.

## Inspection findings

| Severity | Path | Evidence / consequence |
|---|---|---|
| High | `engine/ingestion/browser.py:process` | Full envelope serialization is checked against 5 MiB after AI completes. The measured 2,500/5,000 workloads exceed it, preventing dashboard commits. |
| High | `frontend/src/app/api/demo/questions/route.ts:POST` | Entire report plus provenance is submitted to Python under a separate 5 MiB ceiling. The 5,000-record question snapshot exceeds it even if result storage were changed. |
| Medium | `engine/discovery/pipeline.py:run_pipeline` | Sentiment, complaint extraction and embedding run in one loop; stage wall intervals overlap. Inference/canonical records and embeddings are retained in the full result. |
| Medium | `frontend/src/lib/demo/sessions.ts` | Default single concurrent worker, four sessions, 30-minute expiry, 60-second processing timeout and 5 MiB result bound. No OS RAM quota. |
| Low | `scripts/generate_synthetic_feedback.py` and `scripts/benchmark_synthetic.py` | Reusable case vocabulary, fixed synthetic timestamps, fresh-process timing and existing process-memory measurement. The original generator and fixture were left unchanged. |

## Python adapter measurements

Times are seconds. MVP calls measure sentiment and complaint model methods only. Discovery measures embedding calls plus post-embedding clustering/signals/recommendations/root-cause work. Initialization, contract checks and pain-point work are included in the separately recorded shared-loop interval, not the MVP model-call subtotal. Subtotals do not partition total time.

| Input | Unique | Duplicates | Rejected | Normalize | MVP calls | Discovery | Total adapter | Result bytes | Commit |
|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| 250 | 239 | 11 | 0 | 0.057 | 0.160 | 0.252 | 0.733 | 571,132 | passed |
| 1000 | 950 | 50 | 0 | 0.230 | 1.137 | 1.140 | 3.343 | 2,321,595 | passed |
| 2500 | 2375 | 125 | 0 | 0.595 | 2.614 | 2.658 | 7.803 | 5,784,110 | RESULT_TOO_LARGE |
| 5000 | 4750 | 250 | 0 | 1.334 | 5.429 | 5.490 | 16.232 | 11,574,046 | RESULT_TOO_LARGE |

## Memory, signals and Python questions

Memory uses existing adapter measurements: tracemalloc Python allocation peak and Windows GetProcessMemoryInfo PeakWorkingSetSize (interpreter/native allocations included). Both are sampled before final envelope serialization and QA; they are not whole-workflow/browser/machine peak memory. No configured hard RAM limit was inferred.

| Input | Traced MiB | Process peak MiB | Sentiment counts | Clusters | Recurring | Emerging | Recommendations | Python QA seconds |
|---:|---:|---:|---|---:|---:|---:|---:|---|
| 250 | 1.63 | 35.67578125 | {"negative": 171, "positive": 68} | 10 | 7 | 1 | 7 | 0.143 |
| 1000 | 6.31 | 48.64453125 | {"positive": 202, "negative": 683, "neutral": 65} | 9 | 7 | 1 | 7 | 0.554 |
| 2500 | 15.61 | 78.921875 | {"positive": 486, "negative": 1742, "neutral": 147} | 9 | 7 | 1 | 7 | 1.374 |
| 5000 | 31.15 | 127.22265625 | {"negative": 3497, "positive": 935, "neutral": 318} | 9 | 7 | 1 | 7 | blocked_by_question_input_limit |

The 2,500-record Python question measurement uses the captured in-memory synthetic report for diagnosis only; its report was never committed by the website. The 5,000-record question was not executed because its measured snapshot exceeds the question-input limit. Signal counts use the adapter's actual execution-time UTC windows, not a fixed evaluation baseline.

## Live website API workflow

Real `browserUpload`, `questionRequest`, dashboard validators and JSON/issue CSV serializers were exercised against the running loopback launcher. Authorization remained explicit. Each run first committed the 250-record baseline so failed larger imports could be checked for preservation. Questions after a blocked large import concern that preserved baseline, not a successfully analyzed large website dataset.

| Input | New seconds | New committed | Combined seconds | Combined committed | HTTP QA seconds | Outcome |
|---:|---:|---|---:|---|---|---|
| 1000 | 4.509 | True | 6.195 | True | 1.127, 1.138, 1.466 | succeeded |
| 2500 | 11.737 | False | 14.875 | False | 0.428, 0.435, 0.465 | blocked_by_existing_limits |
| 5000 | 25.695 | False | 33.066 | False | 0.441, 0.391, 0.514 | blocked_by_existing_limits |

See `artifacts/benchmarks/task7a-http.json` for each HTTP status/error, real retained progress snapshots, export sizes, duplicate counts and isolation/preservation checks. The sequence was New -> questions -> Combined -> questions again. No 409 occurred in these measured sequences. User confirmation says Combined Analysis now works; the earlier 409 cause remains unconfirmed. Successful HTTP requests do not prove the cause was fixed.

## Resource conclusions

All generated uploads and canonical datasets fit their existing 5 MiB limits and 10,000-row ceiling. All observed Python adapter runs completed below the default 60-second processing timeout. The 2,500- and 5,000-record website analyses are blocked by result size, not upload size. The 5,000-record QA snapshot is independently too large. No records, evidence or results were truncated, and no production limit, algorithm, authorization or session control was changed. Successful complete website processing was demonstrated for 1,000 inputs; 2,500/5,000 remain blocked. Any limit change requires a separate approved design; no such increase was made.

## Fixtures and reproducibility

Run `.venv/Scripts/python.exe -m scripts.generate_large_synthetic`, then `-m scripts.benchmark_large_synthetic`. With the explicitly enabled loopback guest launcher running, run `node scripts/benchmark-large.mjs` from `frontend`, then render this document with `-m scripts.report_large_benchmark` from the repository root. The generator uses seed 7142026, source case vocabulary plus new neutral/mixed/cancellation text, service/slot/visit variation, fixed fictional timestamps and exactly 5% copied duplicate records. Manifest hashes and normalization tests validate actual counts. These are synthetic workload templates, not population-representative customer reviews.

## Manual browser verification (pending)

1. Open `http://127.0.0.1:3000/demo` using the guest launcher. Upload `synthetic_uc_1000.csv`, explicitly confirm authorization and select New Analysis.
2. Observe real AI MVP/Discovery progress and the dashboard: 950 analyzed, 50 duplicates and zero rejected. Ask questions, inspect cited excerpts and Evidence Log, and download JSON and issue CSV.
3. Reselect/authorize the same file and run Combined. Expect zero new unique, 1,000 incoming duplicates, 950 analyzed, a new revision and cleared stale log. Ask again.
4. Try the 2,500/5,000 fixtures. Expect the existing result-size rejection; check that the previous report/log remain available and no partial larger dashboard is presented.
5. Repeat at mobile and desktop widths; check responsive rendering and downloaded files. Browser automation was unavailable, so rendering, interaction responsiveness and actual download clicks remain pending.

## Environment and limitations

```json
{
  "python": "3.14.7 (tags/v3.14.7:823f032, Aug  5 2026, 10:51:32) [MSC v.1944 64 bit (AMD64)]",
  "platform": "Windows-11-10.0.26300-SP0",
  "cpu": "Intel64 Family 6 Model 140 Stepping 1, GenuineIntel",
  "logical_cpus": 8
}
```

- One fresh process per size; not a statistical latency study or accuracy evaluation.
- MVP model-call timing excludes initialization, contract checks and pain-point extraction. Nested sentiment calls are subtracted from complaint-method time to avoid double counting. Shared MVP/embedding interval includes other costs. Discovery timing sums embed calls and post-embedding pipeline work; no independent sequential engines exist.
- tracemalloc excludes interpreter/native allocations; Windows PeakWorkingSetSize includes interpreter/native process memory. Existing adapter samples memory before envelope serialization and QA, not whole-run peak.
- Adapter uses current UTC for trends; timing and temporal signals vary with execution date.
- No configured hard RAM cap; bounded inputs/results are not an OS memory quota.

## Files created and modified

Final verification: 75 frontend tests and 29 relevant Python unittest tests passed; `npm run typecheck`, `npm run lint`, `npm run build` and scoped whitespace checks passed. New tests cover seeded reproducibility, manifest hashes, real normalization counts/limits and the instrumented original 250-record reference. Existing frontend tests cover isolation, concurrency, progress, exports, failed commits and question/combine recovery.

Created: `scripts/generate_large_synthetic.py`, `scripts/benchmark_large_synthetic.py`, `scripts/report_large_benchmark.py`, `frontend/scripts/benchmark-large.mjs`, `tests/test_large_synthetic.py`; `fixtures/synthetic/synthetic_uc_1000.csv`, `synthetic_uc_2500.csv`, `synthetic_uc_5000.csv` and `large_synthetic_manifest.json`; `artifacts/benchmarks/task7a.json`, `task7a-http.json`; this document. Modified: `PROJECT_STATUS.md` and `.gitignore` (three explicit synthetic fixture exceptions). Generated machine reports stay in the existing ignored artifacts directory. No production analysis or session source files changed for Task 7A.
