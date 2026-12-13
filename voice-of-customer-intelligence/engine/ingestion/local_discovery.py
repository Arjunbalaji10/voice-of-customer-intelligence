"""Fixed local CSV discovery. Streams files sequentially without browser upload framing."""
import argparse
from collections import Counter
from dataclasses import asdict
import csv
from datetime import datetime, timezone
import hashlib
from io import BytesIO, StringIO
import json
from pathlib import Path
import re
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode
from time import perf_counter
import tracemalloc
import sys
sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "UrbanCompany-Feedback-Collector/scripts"))
from service_normalization import filter_service

from engine.etl.feedback import COLUMNS, digest, normalize_text, redact_model_input, validate_feedback
from engine.ingestion.language import prepare
from engine.ingestion.normalize import InputFile, timestamp
from engine.ingestion.review_metadata import preserved_date, annotate
from engine.ingestion.storage import pack
from engine.ingestion.limits import LOCAL_FILE_BYTES, LOCAL_BATCH_BYTES, MAX_ROWS
from engine.discovery.pipeline import run_pipeline, performance_metrics
from engine.discovery.customer_research import build_research

SOURCES = {"google_play", "reddit", "youtube", "quora", "kaggle"}
MAX_LOCAL_BYTES = LOCAL_BATCH_BYTES

def content_reference(value):
    if not value:
        return ""
    parsed = urlsplit(value)
    if re.search(r"/(?:user|users|profile|channel|u)/|/@", parsed.path, re.I):
        raise ValueError("SOURCE_URL_NOT_CONTENT")
    base = urlunsplit((parsed.scheme, parsed.netloc, parsed.path, "", ""))
    validate_feedback({"original_text": "source reference", "source_url": base})
    return urlunsplit((parsed.scheme, parsed.netloc, parsed.path,
        urlencode([(key, item) for key, item in parse_qsl(parsed.query) if key in {"id", "v", "lc"}]), ""))

def source_identity(raw, fingerprint, number):
    source = raw["source"].strip()
    external = raw.get("external_record_id") or digest(f"{fingerprint}:{number}")
    bare = external.removeprefix(source + ":")
    # The Excel collector's fallback `id` is an export-local row identifier.
    if source == "youtube" and raw.get("origin_filename", "").lower().endswith(".xlsx") and bare.isdecimal():
        return f"youtube:export:{raw.get('origin_sha256') or fingerprint}:{bare}"
    return external if external.startswith(source + ":") else source + ":" + external


def reconcile(versions):
    """All versions are considered before any version can reach inference."""
    fields = []
    merged = dict(versions[0][0])
    for field in sorted(COLUMNS - {"external_record_id"}):
        values = {}
        for raw, _ in versions:
            value = raw.get(field) or ""
            if not value: continue
            key = normalize_text(value)
            if field == "source_created_at":
                try:
                    canonical, date = preserved_date(value, InputFile(BytesIO(), raw["source"]), timestamp)
                    key = datetime.fromisoformat(canonical).astimezone(timezone.utc).isoformat() if canonical else json.dumps([date["local"], date["precision"], date["timezone"]])
                except ValueError: pass  # Invalid dates are rejected by existing validation.
            if field == "language_code": key = value.casefold()
            values.setdefault(key, value)
        if len(values) > 1: fields.append(field)
        elif values: merged[field] = next(iter(values.values()))
    if fields:
        return None, "CONFLICTING_FEEDBACK_TEXT" if "original_text" in fields else "CONFLICTING_METADATA", fields
    if any(raw.get("record_type") in {"developer_reply", "creator_response"} for raw, _ in versions):
        merged["record_type"] = "creator_response"
    return merged, None, []


def process(directory, work, progress=None):
    start = perf_counter()
    tracemalloc.start()
    try:
        files = sorted(path for path in directory.iterdir() if path.suffix.lower() == ".csv")
        if not files or len(files) > 32:
            raise ValueError("Place 1 to 32 standardized source CSV files in the preloaded directory.")
        output = StringIO(newline="")
        writer = csv.DictWriter(output, fieldnames=sorted(COLUMNS), lineterminator="\n")
        writer.writeheader()
        provenance = []
        seen = {}
        groups = {}
        quarantine = []
        reconciliation = Counter()
        reconciliation_audit = []
        content = Counter()
        counts = Counter(uploaded=0, accepted=0, duplicate=0, rejected=0)
        reasons = Counter()
        outcomes = []
        languages = []
        total_bytes = 0
        fingerprints = {}
        for path in files:
            if path.is_symlink() or not path.is_file():
                raise ValueError("Symbolic source paths are not supported.")
            size = path.stat().st_size
            total_bytes += size
            if size > LOCAL_FILE_BYTES or total_bytes > MAX_LOCAL_BYTES:
                raise ValueError("Local source files exceed the bounded 64 MiB batch.")
            sha = hashlib.sha256()
            hashed_bytes = 0
            with path.open("rb") as stream:
                for chunk in iter(lambda: stream.read(65536), b""):
                    hashed_bytes += len(chunk)
                    if hashed_bytes > LOCAL_FILE_BYTES:
                        raise ValueError("A source file grew beyond the local byte budget.")
                    sha.update(chunk)
            fingerprint = sha.hexdigest()
            fingerprints[path.name] = fingerprint
            with path.open(encoding="utf-8-sig", newline="") as stream:
                reader = csv.DictReader(stream, strict=True)
                if not reader.fieldnames or len(set(reader.fieldnames)) != len(reader.fieldnames) or not {"source", "original_text"} <= set(reader.fieldnames):
                    raise ValueError("Standardized CSVs require source and original_text columns.")
                for number, raw in enumerate(reader, 1):
                    counts["uploaded"] += 1
                    if counts["uploaded"] > MAX_ROWS:
                        raise ValueError("The current local record ceiling is 15000.")
                    if None in raw or any(value is None or "\x00" in value for value in raw.values()):
                        raise ValueError("Malformed CSV row.")
                    source = (raw.get("source") or "").strip()
                    if source not in SOURCES: raise ValueError("Unknown source identifier.")
                    identity = source_identity(raw, fingerprint, number)
                    necessary = COLUMNS | {"source", "record_type", "origin_sha256", "origin_filename", "origin_row", "origin_worksheet_row", "relative_publication_label", "source_reference", "source_date_original", "source_date_reason"}
                    raw = {key: value for key, value in raw.items() if key in necessary}
                    reference = {"source":source,"file":path.name,"row":number,"sha256":fingerprint,"record_id":identity,
                        "record_type":raw.get("record_type") or "unknown", "original_text":redact_model_input(normalize_text(raw.get("original_text") or ""))}
                    for key in necessary - COLUMNS - {"source", "record_type"}:
                        if raw.get(key): reference[key] = raw[key]
                    reference["source_created_at"] = raw.get("source_created_at") or ""
                    groups.setdefault(identity, []).append((raw, reference))
                    if ":export:" in identity: reconciliation["export_scoped_records"] += 1
            if progress:
                progress("normalization", "processing", counts["uploaded"], None)
        for identity, versions in groups.items():
            raw, reason, fields = reconcile(versions)
            references = [reference for _, reference in versions]
            if reason:
                reconciliation["quarantined"] += len(versions)
                quarantine.append({"reason":reason,"differing_fields":fields,"records":references})
                continue
            if len(versions) > 1:
                counts["duplicate"] += len(versions) - 1
                kind = "exact_duplicate" if all(all(v.get(k) == versions[0][0].get(k) for k in COLUMNS) for v, _ in versions[1:]) else "compatible_metadata"
                reconciliation[kind] += len(versions) - 1
                reconciliation_audit.append({"kind":kind,"references":[{k:v for k,v in ref.items() if k in {"file","row","origin_row","origin_worksheet_row","sha256"}} for ref in references]})
            source = raw["source"]
            fingerprint = references[0]["sha256"]
            number = references[0]["row"]
            path = directory / references[0]["file"]
            text = redact_model_input(normalize_text(raw["original_text"] or ""))
            language = prepare(text, raw.get("language_code") or "")
            identity = source_identity(raw, fingerprint, number)
            info = dict(references[0])
            info["language"] = asdict(language)
            signature = digest(json.dumps([text, *[raw.get(key) or "" for key in sorted(COLUMNS - {"original_text", "external_record_id", "language_code"})]], ensure_ascii=False))
            for field in ("origin_sha256", "origin_filename", "relative_publication_label"):
                if raw.get(field): info[field] = redact_model_input(raw[field][:2048])
            if raw.get("record_type") in {"developer_reply", "creator_response"}:
                counts["rejected"] += 1
                reasons["CONFIRMED_CREATOR_RESPONSE"] += 1
                outcomes.append({"file":path.name,"row":number,"status":"excluded","reason":"CONFIRMED_CREATOR_RESPONSE"})
                continue
            if language.translation_status == "unsupported_requires_translation":
                counts["rejected"] += 1
                reasons["UNSUPPORTED_LANGUAGE"] += 1
                outcomes.append({"file":path.name,"row":number,"status":"uncertain","reason":"UNSUPPORTED_LANGUAGE"})
                languages.append({**info, "original_text": text, "language": language.detected_language})
                continue
            status, reason = filter_service(text, source == "google_play")
            if status != "included":
                counts["rejected"] += 1
                reasons[reason] += 1
                outcomes.append({"file":path.name,"row":number,"status":status,"reason":reason})
                continue
            row = {key: raw.get(key) or "" for key in COLUMNS}
            row["original_text"] = text
            row["external_record_id"] = identity
            try:
                info["source_url"] = content_reference(raw.get("source_reference") or row["source_url"])
                row["source_created_at"], date = preserved_date(row["source_created_at"], InputFile(BytesIO(), source), timestamp)
                validate_feedback(row)
            except ValueError as error:
                counts["rejected"] += 1
                reasons[str(error)] += 1
                outcomes.append({"file":path.name,"row":number,"status":"rejected","reason":str(error)})
                continue
            seen[identity] = signature
            content[digest(text)] += 1
            writer.writerow(row)
            if output.tell() > LOCAL_FILE_BYTES:
                raise ValueError("Normalized feedback exceeds the bounded engine input budget.")
            for reference in references:
                provenance.append({**reference, "engine_record_id": digest(f"normalized-upload:external:{identity}"), "review_date": date,
                    "language": asdict(prepare(redact_model_input(normalize_text(reference["original_text"])), raw.get("language_code") or ""))})
            counts["accepted"] += 1
        assert counts["uploaded"] == counts["accepted"] + counts["duplicate"] + counts["rejected"] + reconciliation["quarantined"]
        (work / "reconciliation.json").write_text(json.dumps({"counts":dict(counts), "reconciliation":dict(reconciliation), "duplicates":reconciliation_audit, "quarantine":quarantine},ensure_ascii=False),encoding="utf-8")
        canonical = output.getvalue().encode("utf-8")
        if len(canonical) > LOCAL_FILE_BYTES:
            raise ValueError("Normalized canonical feedback exceeds the local 32 MiB bound.")
        if not counts["accepted"]:
            raise ValueError("No feedback is ready for English-language discovery.")
        if progress:
            progress("normalization", "completed", counts["uploaded"], counts["uploaded"])
        report = run_pipeline(BytesIO(canonical), source="normalized-upload", as_of=datetime.now(timezone.utc), progress=progress, input_byte_limit=LOCAL_FILE_BYTES)
        report["performance"] = performance_metrics(start)
        report["processing_statistics"] = {"input_records":counts["uploaded"], "duplicates":counts["duplicate"],
            "quarantined":reconciliation["quarantined"], "relevant_feedback":counts["accepted"],
            "excluded":sum(o["status"] in {"excluded", "uncertain"} for o in outcomes),
            "validation_rejected":sum(o["status"] == "rejected" for o in outcomes),
            "successfully_analyzed":len(report["analysis"]["records"]), "analysis_failures":len(report["analysis"]["errors"])}
        by_id = {item["record_id"]: item for item in report["analysis"]["records"]}
        for item in provenance:
            record = by_id.get(item["engine_record_id"])
            if record:
                record["original_feedback"] = record["model_input"]
        # Only the exact bundled fictional fixture inventory establishes synthetic type.
        # Arbitrary preloaded inputs retain the existing real-data contract.
        synthetic_manifest = Path(__file__).resolve().parents[2] / "fixtures/synthetic/discovery/manifest.json"
        synthetic = False
        if synthetic_manifest.exists():
            fixture = json.loads(synthetic_manifest.read_text(encoding="utf-8"))
            if fixture.get("dataset_type") != "synthetic" or not isinstance(fixture.get("files"), dict):
                raise ValueError("Invalid synthetic fixture inventory.")
            synthetic = fingerprints == fixture["files"]
            if not synthetic and (directory.resolve() == synthetic_manifest.parent.resolve() or set(fingerprints.values()) & set(fixture["files"].values())):
                raise ValueError("Synthetic fixture inventory changed or mixed with other data.")
        declaration = {"type":"synthetic" if synthetic else "real", "sources":[{"source":source} for source in sorted({p["source"] for p in provenance})]}
        annotate(report, provenance, declaration)
        report["dataset"]["limitations"][0] = "Developer-prepared source inventory; source attribution does not establish customer identity or population representativeness."
        report["customer_research"] = build_research(report, provenance, counts["uploaded"], reasons["UNSUPPORTED_LANGUAGE"])
        full = {"report":report, "import":{"files":len(files),"counts":dict(counts),"outcomes":outcomes,"provenance":provenance,
            "history":[{"files":len(files),"counts":dict(counts)}],"mode":"new","previous_accepted":0,
            "source_breakdown":dict(Counter(identity.split(":", 1)[0] for identity in seen)),
            "filter_reasons":dict(reasons), "language_holdout":languages,
            "reconciliation":dict(reconciliation), "reconciliation_audit":reconciliation_audit, "quarantine":quarantine}}
        summary, archive = pack(full)
        summary["import"].pop("language_holdout", None)
        summary["import"].pop("quarantine", None)
        (work/"details.gz").write_bytes(archive)
        (work/"normalized.csv").write_bytes(canonical)
        summary["local_measurements"] = {"seconds":perf_counter()-start, "input_bytes":total_bytes,
            "completed_at": datetime.now(timezone.utc).isoformat(),
            "archive_bytes":len(archive),"memory":performance_metrics(start), "repeated_content_records":sum(n-1 for n in content.values())}
        return summary
    finally:
        tracemalloc.stop()

if __name__ == "__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("directory",type=Path)
    parser.add_argument("work",type=Path)
    args=parser.parse_args()
    def progress(stage,status,processed,total):
        print(json.dumps(dict(stage=stage,status=status,processed=processed,total=total)),flush=True)
    try:
        result=process(args.directory,args.work,progress)
    except (ValueError,OSError,KeyError,csv.Error) as error:
        result={"error":str(error)}
    (args.work/"output.json").write_text(json.dumps(result,ensure_ascii=False),encoding="utf-8")
