"""Fixed-workspace browser adapter; no user-controlled paths or inference changes."""
import argparse
from contextlib import ExitStack
from datetime import datetime, timezone
from io import BytesIO
import json
from pathlib import Path
import re
from time import perf_counter
import tracemalloc

from engine.ingestion.normalize import InputFile, normalize_files, MAX_FILES, MAX_TOTAL_BYTES
from engine.ingestion.limits import RESULT_BYTES
from engine.ingestion.csv_import import _bounded_read, _rows, InvalidCSV
from engine.etl.feedback import redact_model_input, digest
from engine.discovery.pipeline import run_pipeline, performance_metrics
from engine.ingestion.combine import merge
from engine.ingestion.review_metadata import annotate, personal_column


def process(directory, preview=False, mode="new", progress=None, compact=False):
    if mode not in ("new", "combined"):
        raise InvalidCSV("ANALYSIS_MODE_INVALID")
    config_path = directory / "config.json"
    if config_path.stat().st_size > 32768:
        raise InvalidCSV("CONFIG_TOO_LARGE")
    config = json.loads(config_path.read_text(encoding="utf-8"))
    if not isinstance(config, list) or not 1 <= len(config) <= MAX_FILES:
        raise InvalidCSV("FILE_COUNT_LIMIT")
    allowed = {"source", "authorized", "encoding", "mapping", "rating_scale", "date_format", "timezone_offset", "preserve_partial_dates", "language_guard", "customer_role", "role_column", "role_evidence", "dataset"}
    declarations = [c.get("dataset") for c in config if isinstance(c, dict)]
    declaration = None
    if any(d is not None for d in declarations):
        if len(declarations) != len(config) or any(not isinstance(d, dict) or d.get("type") not in ("real", "synthetic") for d in declarations): raise InvalidCSV("DATASET_TYPE_REQUIRED")
        if len({d["type"] for d in declarations}) != 1: raise InvalidCSV("DATASET_TYPE_MISMATCH")
        for d in declarations:
            if d["type"] == "real" and d.get("authorization_status") != "user_declared" and any(not isinstance(d.get(k), str) or not d[k].strip() or len(d[k]) > 2000 for k in ("provenance", "permission_reference")): raise InvalidCSV("REAL_DATA_PROVENANCE_REQUIRED")
        declaration = {"type": declarations[0]["type"], "sources": [{"source": c["source"], "provenance": d.get("provenance"), "permission_reference": d.get("permission_reference"), **{k: d[k] for k in ("authorization_status", "sha256", "lifecycle_status", "usage_scope") if k in d}} for c, d in zip(config, declarations)]}
    with ExitStack() as stack:
        specs = []
        for index, options in enumerate(config):
            if not isinstance(options, dict) or set(options) - allowed or options.get("authorized") is not True:
                raise InvalidCSV("IMPORT_NOT_AUTHORIZED")
            specs.append(InputFile(stack.enter_context((directory / f"input-{index}.csv").open("rb")), **{k: v for k, v in options.items() if k != "dataset"}))
        if preview:
            previews = []; total = 0
            for spec in specs:
                data = _bounded_read(spec.stream); total += len(data)
                if total > MAX_TOTAL_BYTES:
                    raise InvalidCSV("AGGREGATE_BYTES_LIMIT")
                if spec.encoding not in ("utf-8", "utf-8-sig", "cp1252", "windows-1252"):
                    raise InvalidCSV("CSV_ENCODING")
                try:
                    text = data.decode(spec.encoding).removeprefix("\ufeff")
                except UnicodeDecodeError:
                    raise InvalidCSV("CSV_ENCODING") from None
                if re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]", text):
                    raise InvalidCSV("CSV_BINARY")
                rows = _rows(text); header = next(rows, [])
                if not header or len(set(header)) != len(header) or any(len(h) > 200 for h in header):
                    raise InvalidCSV("CSV_HEADER")
                samples = []
                for _ in range(3):
                    row = next(rows, None)
                    if row is None: break
                    samples.append(["[excluded personal field]" if personal_column(h) else redact_model_input(v)[:200] for h, v in zip(header, row)])
                previews.append({"columns": header, "rows": samples})
            return {"previews": previews}
        start = perf_counter(); tracemalloc.start()
        try:
            if progress: progress("normalization", "processing", None, None)
            batch = normalize_files(specs)
            if progress: progress("normalization", "completed", batch.counts()["uploaded"], batch.counts()["uploaded"])
            if progress: progress("preparation", "processing", None, None)
            previous_count = 0
            history = []
            if mode == "combined":
                with (directory / "previous.csv").open("rb") as stream:
                    previous = _bounded_read(stream)
                prior_archive = directory / "previous_details.gz"
                if prior_archive.exists():
                    from engine.ingestion.storage import unpack
                    if prior_archive.stat().st_size > RESULT_BYTES:
                        raise InvalidCSV("PREVIOUS_METADATA_TOO_LARGE")
                    prior = unpack(prior_archive.read_bytes())["import"]
                else:
                    metadata = directory / "previous.json"
                    if metadata.stat().st_size > MAX_TOTAL_BYTES:
                        raise InvalidCSV("PREVIOUS_METADATA_TOO_LARGE")
                    prior = json.loads(metadata.read_text(encoding="utf-8"))
                if declaration:
                    previous_type = prior.get("dataset", {}).get("type")
                    if previous_type != declaration["type"]: raise InvalidCSV("DATASET_TYPE_MISMATCH")
                    declaration["sources"] = [*prior["dataset"].get("sources", []), *declaration["sources"]]
                canonical, counts, outcomes, provenance, keys, previous_count = merge(previous, prior, batch)
                history = prior.get("history", [])
            else:
                canonical, counts, outcomes, keys = batch.engine_csv, batch.counts(), batch.outcomes, batch.deduplication_keys
                provenance = [dict(p, import_number=1) for p in batch.provenance]
            if not counts["accepted"] and not previous_count:
                return {"error": "NO_ELIGIBLE_RECORDS", "import": {"files": len(specs), "counts": batch.counts(), "outcomes": batch.outcomes}}
            if progress: progress("preparation", "completed", previous_count + counts["accepted"], previous_count + counts["accepted"])
            report = run_pipeline(BytesIO(canonical), source="normalized-upload", as_of=datetime.now(timezone.utc), progress=progress)
            if report["analysis"]["status"] != "succeeded":
                raise InvalidCSV("AI_PROCESSING_FAILED")
            report["performance"] = performance_metrics(start)
            if declaration: annotate(report, provenance, declaration)
            provenance = [dict(p, engine_record_id=digest(f"normalized-upload:external:{p['record_id']}")) for p in provenance]
            from engine.discovery.customer_research import build_research
            report["customer_research"] = build_research(report, provenance, selected_count=counts["uploaded"] + previous_count,
                excluded_languages=sum(o.get("reason") == "UNSUPPORTED_LANGUAGE_TRANSLATION_REQUIRED" for o in outcomes))
            history = [*history, {"files": len(specs), "counts": counts}]
            sources = {}
            for p in provenance:
                sources.setdefault(p["source"], set()).add(p["record_id"])
            result = {"report": report, "import": {"files": len(specs), "counts": counts, "outcomes": outcomes, "provenance": provenance,
                "deduplication_keys": keys, "history": history, "mode": mode, "previous_accepted": previous_count,
                "source_breakdown": {source: len(ids) for source, ids in sources.items()}}}
            if declaration: result["import"]["dataset"] = report["dataset"]
            if compact:
                from engine.ingestion.storage import pack
                result, archive = pack(result)
                (directory / "details.gz").write_bytes(archive)
            encoded = json.dumps(result, ensure_ascii=False, allow_nan=False).encode("utf-8")
            if len(encoded) > MAX_TOTAL_BYTES:
                raise InvalidCSV("RESULT_TOO_LARGE")
            (directory / "normalized.csv").write_bytes(canonical)
            return result
        finally:
            tracemalloc.stop()


def main():
    parser = argparse.ArgumentParser(); parser.add_argument("directory", type=Path); parser.add_argument("--preview", action="store_true")
    parser.add_argument("--mode", choices=("new", "combined"), default="new")
    parser.add_argument("--compact", action="store_true")
    args = parser.parse_args()
    def progress(stage, status, processed, total):
        print(json.dumps({"stage": stage, "status": status, "processed": processed, "total": total}), flush=True)
    try:
        result = process(args.directory, args.preview, args.mode, progress=None if args.preview else progress, compact=args.compact)
    except InvalidCSV as error:
        result = {"error": str(error)}
    except (ValueError, TypeError, KeyError, OSError):
        result = {"error": "INVALID_UPLOAD_CONFIGURATION"}
    (args.directory / "output.json").write_text(json.dumps(result, ensure_ascii=False, allow_nan=False), encoding="utf-8")


if __name__ == "__main__":
    main()
