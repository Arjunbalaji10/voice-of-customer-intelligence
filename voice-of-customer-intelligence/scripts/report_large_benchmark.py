"""Render only measured Task 7A values; keep failures visible."""
import json
from pathlib import Path


def main():
    measured = json.loads(Path("artifacts/benchmarks/task7a.json").read_text())
    http = json.loads(Path("artifacts/benchmarks/task7a-http.json").read_text())
    lines = ["# Task 7A synthetic scale benchmark", "", f"Measured: {measured['measured_at']}", "",
             "Performance and integration measurements only. These fixtures are fictional and are not independent AI accuracy evidence. One fresh Python process per size; local guest server was running and ordinary background activity was not controlled. Values are observations, not latency guarantees.", "",
             "## Inspection findings", "",
             "| Severity | Path | Evidence / consequence |", "|---|---|---|",
             "| High | `engine/ingestion/browser.py:process` | Full envelope serialization is checked against 5 MiB after AI completes. The measured 2,500/5,000 workloads exceed it, preventing dashboard commits. |",
             "| High | `frontend/src/app/api/demo/questions/route.ts:POST` | Entire report plus provenance is submitted to Python under a separate 5 MiB ceiling. The 5,000-record question snapshot exceeds it even if result storage were changed. |",
             "| Medium | `engine/discovery/pipeline.py:run_pipeline` | Sentiment, complaint extraction and embedding run in one loop; stage wall intervals overlap. Inference/canonical records and embeddings are retained in the full result. |",
             "| Medium | `frontend/src/lib/demo/sessions.ts` | Default single concurrent worker, four sessions, 30-minute expiry, 60-second processing timeout and 5 MiB result bound. No OS RAM quota. |",
             "| Low | `scripts/generate_synthetic_feedback.py` and `scripts/benchmark_synthetic.py` | Reusable case vocabulary, fixed synthetic timestamps, fresh-process timing and existing process-memory measurement. The original generator and fixture were left unchanged. |", "",
             "## Python adapter measurements", "",
             "Times are seconds. MVP calls measure sentiment and complaint model methods only. Discovery measures embedding calls plus post-embedding clustering/signals/recommendations/root-cause work. Initialization, contract checks and pain-point work are included in the separately recorded shared-loop interval, not the MVP model-call subtotal. Subtotals do not partition total time.", "",
             "| Input | Unique | Duplicates | Rejected | Normalize | MVP calls | Discovery | Total adapter | Result bytes | Commit |",
             "|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|"]
    for run in measured["runs"]:
        c = run["counts"]; t = run["timings"]
        lines.append(f"| {run['input_records']} | {c['accepted']} | {c['duplicate']} | {c['rejected']} | {t['normalization_seconds']:.3f} | {t['mvp_model_calls_seconds']:.3f} | {t['discovery_embeddings_and_postprocessing_seconds']:.3f} | {t['total_adapter_seconds']:.3f} | {run['result_bytes']:,} | {run['error'] or 'passed'} |")
    lines += ["", "## Memory, signals and Python questions", "",
              "Memory uses existing adapter measurements: tracemalloc Python allocation peak and Windows GetProcessMemoryInfo PeakWorkingSetSize (interpreter/native allocations included). Both are sampled before final envelope serialization and QA; they are not whole-workflow/browser/machine peak memory. No configured hard RAM limit was inferred.", "",
              "| Input | Traced MiB | Process peak MiB | Sentiment counts | Clusters | Recurring | Emerging | Recommendations | Python QA seconds |", "|---:|---:|---:|---|---:|---:|---:|---:|---|"]
    for r in measured["runs"]:
        qa = r["qa"]; seconds = f"{qa['seconds']:.3f}" if qa.get("seconds") is not None else qa["status"]
        lines.append(f"| {r['input_records']} | {r['memory']['peak_traced_mib']:.2f} | {r['memory'].get('process_peak_working_set_mib', 'unavailable')} | {json.dumps(r['sentiment'])} | {r['clusters']} | {r['recurring']} | {r['emerging']} | {r['recommendations']} | {seconds} |")
    lines += ["", "The 2,500-record Python question measurement uses the captured in-memory synthetic report for diagnosis only; its report was never committed by the website. The 5,000-record question was not executed because its measured snapshot exceeds the question-input limit. Signal counts use the adapter's actual execution-time UTC windows, not a fixed evaluation baseline.", "", "## Live website API workflow", "",
              "Real `browserUpload`, `questionRequest`, dashboard validators and JSON/issue CSV serializers were exercised against the running loopback launcher. Authorization remained explicit. Each run first committed the 250-record baseline so failed larger imports could be checked for preservation. Questions after a blocked large import concern that preserved baseline, not a successfully analyzed large website dataset.", "",
              "| Input | New seconds | New committed | Combined seconds | Combined committed | HTTP QA seconds | Outcome |", "|---:|---:|---|---:|---|---|---|"]
    for r in http["runs"]:
        new = r["new_analysis"]; combined = r["combined_analysis"]
        lines.append(f"| {r['input_records']} | {new['seconds']:.3f} | {new['committed']} | {combined['seconds']:.3f} | {combined['committed']} | {', '.join(f'{n:.3f}' for n in r['question_seconds'])} | {r['status']} |")
    lines += ["", "See `artifacts/benchmarks/task7a-http.json` for each HTTP status/error, real retained progress snapshots, export sizes, duplicate counts and isolation/preservation checks. The sequence was New -> questions -> Combined -> questions again. No 409 occurred in these measured sequences. User confirmation says Combined Analysis now works; the earlier 409 cause remains unconfirmed. Successful HTTP requests do not prove the cause was fixed.", "",
              "## Resource conclusions", "",
              "All generated uploads and canonical datasets fit their existing 5 MiB limits and 10,000-row ceiling. All observed Python adapter runs completed below the default 60-second processing timeout. The 2,500- and 5,000-record website analyses are blocked by result size, not upload size. The 5,000-record QA snapshot is independently too large. No records, evidence or results were truncated, and no production limit, algorithm, authorization or session control was changed. Successful complete website processing was demonstrated for 1,000 inputs; 2,500/5,000 remain blocked. Any limit change requires a separate approved design; no such increase was made.", "",
              "## Fixtures and reproducibility", "",
              "Run `.venv/Scripts/python.exe -m scripts.generate_large_synthetic`, then `-m scripts.benchmark_large_synthetic`. With the explicitly enabled loopback guest launcher running, run `node scripts/benchmark-large.mjs` from `frontend`, then render this document with `-m scripts.report_large_benchmark` from the repository root. The generator uses seed 7142026, source case vocabulary plus new neutral/mixed/cancellation text, service/slot/visit variation, fixed fictional timestamps and exactly 5% copied duplicate records. Manifest hashes and normalization tests validate actual counts. These are synthetic workload templates, not population-representative customer reviews.", "",
              "## Manual browser verification (pending)", "",
              "1. Open `http://127.0.0.1:3000/demo` using the guest launcher. Upload `synthetic_uc_1000.csv`, explicitly confirm authorization and select New Analysis.",
              "2. Observe real AI MVP/Discovery progress and the dashboard: 950 analyzed, 50 duplicates and zero rejected. Ask questions, inspect cited excerpts and Evidence Log, and download JSON and issue CSV.",
              "3. Reselect/authorize the same file and run Combined. Expect zero new unique, 1,000 incoming duplicates, 950 analyzed, a new revision and cleared stale log. Ask again.",
              "4. Try the 2,500/5,000 fixtures. Expect the existing result-size rejection; check that the previous report/log remain available and no partial larger dashboard is presented.",
              "5. Repeat at mobile and desktop widths; check responsive rendering and downloaded files. Browser automation was unavailable, so rendering, interaction responsiveness and actual download clicks remain pending.", "",
              "## Environment and limitations", "", "```json", json.dumps(measured["environment"], indent=2), "```", ""]
    lines += [f"- {item}" for item in measured["limitations"]]
    lines += ["", "## Files created and modified", "",
              "Created: `scripts/generate_large_synthetic.py`, `scripts/benchmark_large_synthetic.py`, `scripts/report_large_benchmark.py`, `frontend/scripts/benchmark-large.mjs`, `tests/test_large_synthetic.py`; `fixtures/synthetic/synthetic_uc_1000.csv`, `synthetic_uc_2500.csv`, `synthetic_uc_5000.csv` and `large_synthetic_manifest.json`; `artifacts/benchmarks/task7a.json`, `task7a-http.json`; this document. Modified: `PROJECT_STATUS.md` and `.gitignore` (three explicit synthetic fixture exceptions). Generated machine reports stay in the existing ignored artifacts directory. No production analysis or session source files changed for Task 7A."]
    Path("docs/LARGE_SCALE_BENCHMARK.md").write_text("\n".join(lines) + "\n", encoding="utf-8")


if __name__ == "__main__": main()
