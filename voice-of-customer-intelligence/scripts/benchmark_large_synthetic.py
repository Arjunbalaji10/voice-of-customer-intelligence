"""Isolated real adapter runs. Instrumentation lives only in this benchmark."""
import argparse
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import platform
import subprocess
import sys
import tempfile
from time import perf_counter
from unittest.mock import patch

from engine.ingestion import browser
from engine.discovery.questions import answer_question
from engine.classification.local_model import LocalModel
from engine.ingestion.csv_import import InvalidCSV


def worker(size, compact=False):
    timings = {}; events = []; captured = {}; pipeline = browser.run_pipeline
    normalize = browser.normalize_files; dumps = json.dumps
    start = perf_counter()
    model_times = {"sentiment_seconds": 0, "complaints_seconds": 0, "embeddings_seconds": 0}
    frames = []
    def measured(method, key):
        def call(*args, **kwargs):
            began = perf_counter(); frame = {"children": 0}; frames.append(frame)
            try: return method(*args, **kwargs)
            finally:
                elapsed = perf_counter() - began; frames.pop()
                model_times[key] += elapsed - frame["children"]
                if frames: frames[-1]["children"] += elapsed
        return call

    def progress(stage, status, processed, total):
        events.append({"stage": stage, "status": status, "processed": processed, "total": total, "elapsed": perf_counter() - start})

    def normalization(specs):
        began = perf_counter(); batch = normalize(specs)
        timings["normalization_seconds"] = perf_counter() - began
        captured["counts"] = batch.counts(); captured["normalized_bytes"] = len(batch.engine_csv)
        return batch

    def analysis(*args, **kwargs):
        report = pipeline(*args, **kwargs); captured["report"] = report
        return report

    def encode(value, *args, **kwargs):
        encoded = dumps(value, *args, **kwargs)
        if isinstance(value, dict) and "report" in value and "import" in value and value["report"].get("storage") != "session-v1":
            captured["envelope"] = value; captured["result_bytes"] = len(encoded.encode("utf-8"))
        return encoded

    source = Path(f"fixtures/synthetic/synthetic_uc_{size}.csv")
    with tempfile.TemporaryDirectory(prefix="voc-benchmark-") as name:
        directory = Path(name)
        (directory / "input-0.csv").write_bytes(source.read_bytes())
        (directory / "config.json").write_text(dumps([{"source": source.stem, "authorized": True}]), encoding="utf-8")
        try:
            with patch.object(browser, "normalize_files", normalization), patch.object(browser, "run_pipeline", analysis), patch.object(browser.json, "dumps", encode), patch.object(LocalModel, "analyze_sentiment", measured(LocalModel.analyze_sentiment, "sentiment_seconds")), patch.object(LocalModel, "classify_complaints", measured(LocalModel.classify_complaints, "complaints_seconds")), patch.object(LocalModel, "embed", measured(LocalModel.embed, "embeddings_seconds")):
                output = browser.process(directory, progress=progress, compact=compact)
            if compact:
                captured["archive_bytes"] = (directory / "details.gz").stat().st_size
                captured["dashboard_bytes"] = len(dumps(output, ensure_ascii=False).encode("utf-8"))
                captured["staged_temp_file_bytes"] = sum(p.stat().st_size for p in directory.iterdir() if p.is_file())
            status = "succeeded"; error = None
        except InvalidCSV as failure:
            status = "rejected_by_limit"; error = str(failure)
        total = perf_counter() - start
    report = captured.get("report", {})
    def at(stage, state):
        return next((event["elapsed"] for event in events if event["stage"] == stage and event["status"] == state), None)
    ingestion = at("ingestion", "processing"); clustering = at("clustering", "processing"); evidence = at("evidence", "completed")
    # The existing record loop interleaves MVP and embeddings. Report its shared
    # interval rather than falsely attributing it wholly to either engine.
    timings.update({"mvp_and_embeddings_seconds": clustering - ingestion if clustering is not None else None,
                    "discovery_after_embeddings_seconds": evidence - clustering if evidence is not None else None,
                    "total_adapter_seconds": total})
    timings.update(model_times)
    timings["mvp_model_calls_seconds"] = model_times["sentiment_seconds"] + model_times["complaints_seconds"]
    timings["discovery_embeddings_and_postprocessing_seconds"] = model_times["embeddings_seconds"] + (timings["discovery_after_embeddings_seconds"] or 0)
    envelope = captured.get("envelope")
    qa = {"status": "not_available"}
    if envelope:
        qa_input = {"report": envelope["report"], "import": {"provenance": envelope["import"]["provenance"]}}
        qa_bytes = len(dumps({"envelope": qa_input, "question": "How many reviews are negative?"}, ensure_ascii=False).encode())
        if compact or qa_bytes <= 5 * 1024 * 1024:
            began = perf_counter(); answer = answer_question(qa_input, "How many reviews are negative?")
            qa = {"status": answer["status"], "seconds": perf_counter() - began, "input_bytes": len(dumps({"question": "How many reviews are negative?"}).encode()) if compact else qa_bytes, "scope": "Python function including validation/retrieval model startup; not HTTP"}
        else:
            qa = {"status": "blocked_by_question_input_limit", "input_bytes": qa_bytes, "seconds": None}
    clusters = report.get("discovery", {}).get("clusters", [])
    return {"input_records": size, "input_bytes": source.stat().st_size, "status": status, "error": error,
            "whole_worker_process_peak_mib": browser.performance_metrics(start).get("process_peak_working_set_mib"),
            **{key: value for key, value in captured.items() if key not in ("report", "envelope")}, "timings": timings,
            "memory": report.get("performance"), "sentiment": report.get("analysis", {}).get("sentiment_counts"),
            "clusters": len(clusters), "recurring": sum(c["recurring"] for c in clusters),
            "emerging": sum(c["trend"]["emerging_candidate"] for c in clusters), "recommendations": sum(bool(c["recommendation"]) for c in clusters),
            "qa": qa, "events": events}


def main():
    parser = argparse.ArgumentParser(); parser.add_argument("--worker", type=int); parser.add_argument("--compact", action="store_true"); args = parser.parse_args()
    if args.worker:
        print(json.dumps(worker(args.worker, compact=args.compact))); return
    runs = []
    for size in (250, 1000, 2500, 5000):
        began = perf_counter()
        try:
            process = subprocess.run([sys.executable, "-m", "scripts.benchmark_large_synthetic", "--worker", str(size)], capture_output=True, text=True, timeout=60, check=True)
            run = json.loads(process.stdout)
        except subprocess.TimeoutExpired:
            run = {"input_records": size, "status": "timeout", "error": "60-second benchmark subprocess ceiling"}
        except subprocess.CalledProcessError as error:
            run = {"input_records": size, "status": "worker_failed", "exit_code": error.returncode}
        run["subprocess_seconds_including_qa"] = perf_counter() - began; runs.append(run)
        print(json.dumps({key: value for key, value in run.items() if key != "events"}), flush=True)
    report = {"measured_at": datetime.now(timezone.utc).isoformat(), "synthetic_only": True, "environment": {"python": sys.version, "platform": platform.platform(), "cpu": platform.processor(), "logical_cpus": os.cpu_count()},
              "limitations": ["One fresh process per size; not a statistical latency study or accuracy evaluation.", "MVP model-call timing excludes initialization, contract checks and pain-point extraction. Nested sentiment calls are subtracted from complaint-method time to avoid double counting. Shared MVP/embedding interval includes other costs. Discovery timing sums embed calls and post-embedding pipeline work; no independent sequential engines exist.", "tracemalloc excludes interpreter/native allocations; Windows PeakWorkingSetSize includes interpreter/native process memory. Existing adapter samples memory before envelope serialization and QA, not whole-run peak.", "Adapter uses current UTC for trends; timing and temporal signals vary with execution date.", "No configured hard RAM cap; bounded inputs/results are not an OS memory quota."], "runs": runs}
    destination = Path("artifacts/benchmarks/task7a.json"); destination.parent.mkdir(parents=True, exist_ok=True)
    destination.write_text(json.dumps(report, indent=2), encoding="utf-8")


if __name__ == "__main__": main()
