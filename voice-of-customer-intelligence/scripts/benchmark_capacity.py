"""Deterministic synthetic-only capacity measurements in isolated processes."""
import argparse
import csv
from datetime import datetime, timezone
import io
import json
from pathlib import Path
import subprocess
import sys
import tempfile
from time import perf_counter
from unittest.mock import patch

SIZES = (250, 5000, 10000, 12000, 15000)

def fixture(size, unique=False):
    if not 1 <= size <= 15001:
        raise ValueError("Synthetic fixture size must be 1 through 15001")
    source = list(csv.DictReader(Path("fixtures/synthetic/synthetic_uc_250.csv").open(encoding="utf-8-sig")))
    if size == 250:
        return [Path("fixtures/synthetic/synthetic_uc_250.csv").read_bytes()]
    rows = []
    for index in range(size):
        row = dict(source[index % len(source)])
        if not unique and index and index % 20 == 0:
            row = dict(rows[-1])
        else:
            row["original_text"] += f" Synthetic case {index}: the household booked a scheduled service and recorded this experience for a fictional evaluation."
            if index % 9 == 0:
                row["rating_value"] = ""
        if "rating_value" not in row:
            row["rating_value"] = str(1 + index % 5)
        row["rating_scale_min"], row["rating_scale_max"] = ("1", "5") if row["rating_value"] else ("", "")
        rows.append(row)
    files = []
    for part in range(4):
        stream = io.StringIO(newline="")
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows[part::4])
        files.append(stream.getvalue().encode("utf-8"))
    return files

def worker(size, unique=False):
    from engine.ingestion import browser
    from engine.discovery.pipeline import semantic_search, performance_metrics
    from engine.ingestion.storage import encoded
    captured = {}
    events = {}
    pipeline = browser.run_pipeline
    def analysis(*args, **kwargs):
        report = pipeline(*args, **kwargs)
        captured["report"] = report
        return report
    def progress(stage, status, *_):
        events[(stage, status)] = perf_counter()
    files = fixture(size, unique)
    result = {"input_records": size, "unique_fixture": unique, "input_bytes": sum(map(len, files))}
    with tempfile.TemporaryDirectory(prefix="voc-capacity-") as name:
        directory = Path(name)
        config = []
        for index, data in enumerate(files):
            (directory / f"input-{index}.csv").write_bytes(data)
            config.append({"source": ["synthetic_play", "synthetic_reddit", "synthetic_youtube", "synthetic_quora"][index], "authorized": True, "preserve_partial_dates": True, "dataset": {"type": "synthetic"}})
        (directory / "config.json").write_text(json.dumps(config))
        began = perf_counter()
        try:
            with patch.object(browser, "run_pipeline", analysis):
                output = browser.process(directory, compact=True, progress=progress)
            result.update(status="succeeded", counts=output["import"]["counts"], dashboard_bytes=len(encoded(output)),
                          archive_bytes=(directory / "details.gz").stat().st_size, normalized_bytes=(directory / "normalized.csv").stat().st_size)
        except Exception as error:
            result.update(status="blocked", error=str(error))
        result["processing_seconds"] = perf_counter() - began
        report = captured.get("report")
        if report:
            result["accepted_records"] = len(report["analysis"]["records"])
            result["report_json_bytes"] = len(encoded(report))
            result["sentiment"] = report["analysis"]["sentiment_counts"]
            result["clusters"] = len(report["discovery"]["clusters"])
            result["recommendations"] = sum(bool(c["recommendation"]) for c in report["discovery"]["clusters"])
            result["traced_memory_mib_before_serialization"] = report["performance"]["peak_traced_mib"]
            began_search = perf_counter()
            hits = semantic_search(report, "late service arrival", complaints_only=True)
            result["search_seconds"] = perf_counter() - began_search
            result["search_hits"] = len(hits)
        if ("clustering", "completed") in events:
            result["clustering_seconds"] = events[("clustering", "completed")] - events[("clustering", "processing")]
        result["whole_process_peak_working_set_mib"] = performance_metrics(began).get("process_peak_working_set_mib")
    return result

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--worker", type=int)
    parser.add_argument("--emit-fixture", type=Path)
    parser.add_argument("--unique", action="store_true")
    parser.add_argument("--label", default="before")
    parser.add_argument("--sizes", default=",".join(map(str, SIZES)))
    parser.add_argument("--worker-timeout", type=int, default=180)
    args = parser.parse_args()
    if not 1 <= args.worker_timeout <= 360:
        parser.error("Measurement timeout must be between 1 and 360 seconds")
    if args.emit_fixture:
        args.emit_fixture.mkdir(parents=True, exist_ok=True)
        for index, data in enumerate(fixture(args.worker or 15000, args.unique)):
            (args.emit_fixture / f"input-{index}.csv").write_bytes(data)
        return
    if args.worker:
        print(json.dumps(worker(args.worker, args.unique)))
        return
    runs = []
    destination = Path(f"artifacts/benchmarks/task11c-{args.label}.json")
    destination.parent.mkdir(parents=True, exist_ok=True)
    for size in map(int, args.sizes.split(",")):
        try:
            process = subprocess.run([sys.executable, "-m", "scripts.benchmark_capacity", "--worker", str(size)], capture_output=True, text=True, timeout=args.worker_timeout)
            run = json.loads(process.stdout) if process.returncode == 0 else {"input_records": size, "error": process.stderr[-1000:]}
        except subprocess.TimeoutExpired:
            run = {"input_records": size, "error": f"Benchmark worker exceeded {args.worker_timeout} seconds including setup"}
        runs.append(run)
        destination.write_text(json.dumps({"measured_at": datetime.now(timezone.utc).isoformat(), "memory_method": "Windows process peak working set, including serialization/search; tracemalloc snapshot before archive serialization is reported separately. One isolated process per size.", "runs": runs}, indent=2))
        print(json.dumps(run), flush=True)

if __name__ == "__main__":
    main()
