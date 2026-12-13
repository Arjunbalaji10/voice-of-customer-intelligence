"""Prepare authorized synthetic feedback files for CSV v1 ingestion."""
import argparse
from collections import Counter, defaultdict
import csv
from datetime import datetime
from hashlib import sha256
from io import BytesIO, StringIO
import json
from pathlib import Path
import re
import sys
from tempfile import TemporaryDirectory

ROOT = Path(__file__).resolve().parents[1]
if __name__ == "__main__":
    sys.path.insert(0, str(ROOT))

from engine.etl.feedback import (InvalidFeedback, REDACTION_VERSION, digest,
                                 redact_model_input, validate_feedback)
from engine.ingestion.csv_import import MAX_BYTES, MAX_ROWS, ingest_csv

SOURCES = {"google_play", "apple_app_store", "reddit", "youtube",
           "public_complaints", "first_party"}
GEOGRAPHIES = {"verified_indian_customer_location", "indian_service_context", "unknown"}
START = datetime.fromisoformat("2025-12-08T00:00:00+05:30")
END = datetime.fromisoformat("2026-12-09T00:00:00+05:30")
COLUMNS = ("original_text", "external_record_id", "source_url", "source_created_at",
           "language_code", "rating_value", "rating_scale_min", "rating_scale_max")
SAFE_REF = re.compile(r"[A-Za-z][A-Za-z0-9_.:-]{0,127}")
REQUIRED_META = ("collection_method", "authorization_reference", "permitted_processing_purpose",
                 "retention_requirements", "geography_evidence")
FORMULA = re.compile(r"^[\s\x00-\x1f\x7f-\x9f]*[=+@-]|^[\t\r\n]")


def safe_ref(value):
    return isinstance(value, str) and bool(SAFE_REF.fullmatch(value))


def require_metadata(meta):
    if not isinstance(meta, dict) or meta.get("dataset_type") != "synthetic":
        raise ValueError("SYNTHETIC_BATCH_REQUIRED")
    if any(not safe_ref(meta.get(key)) for key in (*REQUIRED_META, "batch_id", "source_id")):
        raise ValueError("INVALID_BATCH_METADATA")
    if not re.fullmatch(r"synthetic-[a-z0-9][a-z0-9_-]*", meta["batch_id"]) or meta["source_id"] not in SOURCES:
        raise ValueError("INVALID_BATCH_ID_OR_SOURCE")
    stamp = meta.get("collection_timestamp")
    if not isinstance(stamp, str) or not stamp:
        raise ValueError("INVALID_COLLECTION_TIMESTAMP")
    validate_feedback({"original_text": "Synthetic metadata check", "source_created_at": stamp})


def inspect_row(row):
    if not isinstance(row, dict) or row.get("dataset_type") != "synthetic":
        return "rejected", "SYNTHETIC_RECORD_REQUIRED", None
    text = row.get("original_text")
    if not isinstance(text, str) or not text.strip() or "\0" in text or len(text) > 20_000:
        return "rejected", "INVALID_TEXT", None
    values = {key: row.get(key, "") for key in COLUMNS if key not in
              {"external_record_id", "language_code", "original_text"}}
    if any(not isinstance(value, str) or "\0" in value for value in values.values()):
        return "rejected", "INVALID_FIELD", None
    values.update(original_text=redact_model_input(text), language_code="en")
    try:
        feedback = validate_feedback(values)
    except InvalidFeedback as error:
        return "rejected", str(error), None
    if feedback.source_created_at is None or not START <= feedback.source_created_at < END:
        return "rejected", "DATE_OUTSIDE_WINDOW_OR_MISSING", None
    if row.get("geography") != "verified_indian_customer_location":
        return "rejected", "CUSTOMER_LOCATION_NOT_VERIFIED", None
    if not safe_ref(row.get("geography_evidence")):
        return "review_required", "LOCATION_EVIDENCE_MISSING", None
    language = row.get("language_screening")
    if language in ("translated_only", "not_english"):
        return "rejected", "NOT_ORIGINAL_ENGLISH", None
    if language != "original_english":
        return "review_required", "LANGUAGE_SCREENING_REQUIRED", None
    if row.get("relevance_screening") in ("irrelevant", "non_firsthand"):
        return "rejected", "NOT_RELEVANT_FIRSTHAND", None
    if row.get("relevance_screening") != "firsthand_relevant":
        return "review_required", "RELEVANCE_SCREENING_REQUIRED", None
    if row.get("privacy_review") != "passed":
        return "review_required", "PRIVACY_REVIEW_REQUIRED", None
    if not safe_ref(row.get("source_record_locator")):
        return "review_required", "STABLE_LOCATOR_REQUIRED", None
    values["source_created_at"] = feedback.source_created_at.isoformat()
    return "accepted", None, values


def csv_bytes(rows, spreadsheet=False):
    output = StringIO(newline="")
    writer = csv.DictWriter(output, fieldnames=COLUMNS)
    writer.writeheader()
    for row in rows:
        writer.writerow({key: "'" + value if spreadsheet and FORMULA.search(value) else value
                         for key, value in row.items()})
    return output.getvalue().encode("utf-8")


def prepare(raw):
    if len(raw) > MAX_BYTES:
        raise ValueError("INPUT_TOO_LARGE")
    batch = json.loads(raw.decode("utf-8-sig"))
    if not isinstance(batch, dict):
        raise ValueError("INVALID_BATCH")
    meta = batch.get("metadata")
    require_metadata(meta)
    records = batch.get("records")
    if not isinstance(records, list) or not 1 <= len(records) <= MAX_ROWS:
        raise ValueError("INVALID_RECORD_COUNT")

    # Inspect all versions before accepting any row with a conflicting ID.
    groups = defaultdict(set)
    for row in records:
        if isinstance(row, dict) and safe_ref(row.get("source_record_locator")):
            groups[row["source_record_locator"]].add(digest(json.dumps(row, sort_keys=True)))

    source = meta["source_id"]
    manifest = {"metadata": {key: meta[key] for key in
                (*REQUIRED_META, "batch_id", "source_id", "dataset_type", "collection_timestamp")},
                "input_sha256": sha256(raw).hexdigest(), "redaction_version": REDACTION_VERSION,
                "records": []}
    summary = {"dataset_type": "synthetic", "total_input_records": len(records),
               "source_distribution": {source: len(records)}}
    outcomes = Counter()
    geography = Counter()
    ratings = Counter()
    reasons = Counter()
    accepted = []
    seen = set()
    for ordinal, row in enumerate(records, 1):
        status, reason, values = inspect_row(row)
        row = row if isinstance(row, dict) else {}
        locator = row.get("source_record_locator")
        locator = locator if safe_ref(locator) else None
        region = row.get("geography")
        region = region if isinstance(region, str) and region in GEOGRAPHIES else "unknown"
        geography[region] += 1
        if status == "accepted":
            if len(groups[locator]) > 1:
                status, reason = "review_required", "CONFLICTING_RECORD_VERSIONS"
            elif locator in seen:
                status, reason = "duplicate", "EXACT_DUPLICATE"
            else:
                seen.add(locator)
                values["external_record_id"] = digest(f"feedback-v1:{source}:{locator}")
                accepted.append(values)
                if values["rating_value"]:
                    ratings[values["rating_value"]] += 1
        outcomes[status] += 1
        if reason:
            reasons[reason] += 1
        publication = row.get("source_created_at")
        try:
            published = validate_feedback({
                "original_text": "Synthetic timestamp check",
                "source_created_at": publication if isinstance(publication, str) else "",
            }).source_created_at
        except InvalidFeedback:
            published = None
        location_ref = row.get("geography_evidence")
        # Opaque locator digest plus exact-file hash and ordinal permit restricted
        # lookup without copying source identifiers into validation artifacts.
        manifest["records"].append({
            "input_ordinal": ordinal,
            "source_record_locator": digest(f"{source}:{locator}") if locator else None,
            "original_publication_timestamp": published.isoformat() if published else None,
            "geography": region,
            "geography_evidence": digest(location_ref) if safe_ref(location_ref) else None,
            "screening_outcome": status,
            "reason": reason,
            "processed_record_identifier": values["external_record_id"] if status == "accepted" else None,
        })
    summary.update({key: outcomes[key] for key in ("accepted", "rejected", "duplicate", "review_required")})
    summary.update(geography_distribution=dict(geography), rating_distribution=dict(ratings),
                   exclusion_reasons=dict(reasons))
    files = {"manifest.json": json.dumps(manifest, indent=2).encode(),
             "summary.json": json.dumps(summary, indent=2).encode()}
    if accepted:
        canonical = csv_bytes(accepted)
        if ingest_csv(BytesIO(canonical), source_id=source).counts()["inserted"] != len(accepted):
            raise ValueError("OUTPUT_CSV_VALIDATION_FAILED")
        files.update({"engine.csv": canonical, "spreadsheet.csv": csv_bytes(accepted, spreadsheet=True)})
    return meta["batch_id"], files


def publish(batch_id, files):
    root = ROOT / "data" / "processed"
    target = root / batch_id
    # Exclusive reservation serializes publishers using this entry point.
    lock = root / f".{batch_id}.lock"
    lock.mkdir()
    try:
        if target.exists():
            raise FileExistsError
        with TemporaryDirectory(dir=root, prefix=".prepare-") as temp:
            staged = Path(temp) / "bundle"
            staged.mkdir()
            for name, payload in files.items():
                (staged / name).write_bytes(payload)
            staged.rename(target)
    finally:
        lock.rmdir()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("input", type=Path)
    args = parser.parse_args()
    try:
        with args.input.open("rb") as stream:
            batch_id, files = prepare(stream.read(MAX_BYTES + 1))
        publish(batch_id, files)
    except FileExistsError:
        print("BATCH_OUTPUT_EXISTS_OR_BUSY", file=sys.stderr)
        return 1
    except (ValueError, OSError, UnicodeError, RecursionError):
        print("BATCH_INVALID_OR_UNAVAILABLE", file=sys.stderr)
        return 1
    print(files["summary.json"].decode())
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
