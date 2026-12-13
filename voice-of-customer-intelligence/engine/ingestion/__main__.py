"""Run bounded CSV collection and local AI; print sanitized aggregate results."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path

from engine.discovery.pipeline import run_pipeline, performance_metrics
from time import perf_counter
import tracemalloc
from engine.ingestion.csv_import import InvalidCSV


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("files", nargs="+", type=Path)
    parser.add_argument("--source", required=True, help="Stable source identifier for this invocation.")
    parser.add_argument("--as-of", default=None, help="Optional timezone-aware exclusive trend window end.")
    parser.add_argument("--output", type=Path, help="Write dashboard JSON (one input file only). Contains redacted evidence.")
    args = parser.parse_args()
    if not args.source.strip() or args.source != args.source.strip():
        parser.error("Supply a nonblank source identifier without surrounding whitespace.")
    if args.output and len(args.files) != 1:
        parser.error("Dashboard output requires exactly one file.")
    try:
        as_of = datetime.fromisoformat(args.as_of) if args.as_of else datetime.now(timezone.utc)
        if as_of.tzinfo is None:
            raise ValueError
    except ValueError:
        parser.error("Supply a timezone-aware --as-of timestamp.")
    index = {}
    failed = False
    for number, path in enumerate(args.files, 1):
        try:
            if path.suffix.lower() != ".csv":
                raise InvalidCSV("CSV_EXTENSION")
            tracemalloc.start()
            start = perf_counter()
            with path.open("rb") as stream:
                report = run_pipeline(stream, source=args.source, as_of=as_of, known=index)
            report["performance"] = performance_metrics(start)
            tracemalloc.stop()
            if args.output:
                args.output.write_text(json.dumps(report, ensure_ascii=False, allow_nan=False, indent=2), encoding="utf-8")
        except (InvalidCSV, OSError) as error:
            tracemalloc.stop()
            code = str(error) if isinstance(error, InvalidCSV) else "CSV_READ_OR_OUTPUT_FAILED"
            print(json.dumps({"file_number": number, "status": "failed", "code": code}))
            failed = True
            continue
        print(json.dumps({"file_number": number, "status": report["collection"]["status"],
            "counts": report["collection"]["counts"], "diagnostics": report["collection"]["diagnostics"],
            "analysis": report["analysis"]["status"], "analysis_failures": len(report["analysis"]["errors"]),
            "clusters": len(report["discovery"]["clusters"])}))
        failed |= report["collection"]["status"] == "failed" or report["analysis"]["status"] != "succeeded"
    return int(failed)

if __name__ == "__main__":
    raise SystemExit(main())
