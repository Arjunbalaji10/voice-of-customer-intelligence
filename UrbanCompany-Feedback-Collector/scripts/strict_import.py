"""Approved offline imports using the existing collector/engine contracts."""
from collections import Counter
import csv
from datetime import datetime
import hashlib
import io
import json
from pathlib import Path
import re
import tempfile
import unicodedata

from import_support import pending_hashes as registered_pending_hashes, bounded_read, decode_rows, approval, MAX_BYTES, MAX_ROWS, MAX_FILES

SOURCES = {"google_play", "apple_app_store", "kaggle", "trustpilot", "reddit", "youtube"}
FIELDS = ["platform", "record_id", "source_record_id", "feedback_text", "rating", "original_date", "source_url", "language", "rating_scale_min", "rating_scale_max", "feedback_kind", "date_precision", "status", "reason", "dataset_sha256", "input_row", "metadata_json"]


def safe_metadata(value, redact, key=""):
    # Only source-defined free text needs review-content redaction. Numeric
    # epoch strings, IDs and timestamps are metadata, not telephone numbers.
    if isinstance(value, str): return redact(value) if key == "title" else value
    if isinstance(value, dict): return {k: safe_metadata(v, redact, k) for k, v in value.items()}
    if isinstance(value, list): return [safe_metadata(v, redact) for v in value]
    return value


def csv_bytes(fields, rows):
    stream = io.StringIO(newline=""); writer = csv.DictWriter(stream, fieldnames=fields); writer.writeheader(); writer.writerows(rows)
    return stream.getvalue().encode("utf-8")


def run(manifest, out, F, C, N, cols):
    config = json.loads(bounded_read(manifest, 32768).decode("utf-8-sig"))
    if type(config.get("synthetic")) is not bool: raise ValueError("EXPLICIT_DATASET_TYPE_REQUIRED")
    synthetic = config["synthetic"]; datasets = config.get("datasets")
    if not isinstance(datasets, list) or not 1 <= len(datasets) <= MAX_FILES: raise ValueError("FILE_COUNT_LIMIT")
    pending_hashes = registered_pending_hashes()
    for d in datasets:
        if d.get("source") not in SOURCES: raise ValueError("SOURCE_UNSUPPORTED")
        approval(d, synthetic)
        if not re.fullmatch(r"[a-f0-9]{64}", d.get("sha256", "")): raise ValueError("DATASET_HASH_REQUIRED")
        if d["sha256"] in pending_hashes or pending_hashes.intersection(d.get("metadata", {}).get("derived_from_sha256", [])): raise ValueError("DATASET_AUTHORIZATION_PENDING")
        mapping = d.get("columns", {})
        if not isinstance(mapping, dict) or not set(mapping) <= {"feedback_text", "record_id", "rating", "original_date", "source_url", "language", "rating_scale_min", "rating_scale_max", "feedback_kind"} or not all(isinstance(v, str) and v for v in mapping.values()):
            raise ValueError("COLUMN_MAPPING_INVALID")
    master = []; compatible = []; outcomes = []; provenance = []; manifests = []
    identities = {}; texts = {}; exported_texts = {}; total_bytes = 0; total_rows = 0
    missing = Counter(); rating_counts = Counter(); dates = []; per_source = {}
    for index, d in enumerate(datasets):
        proof = d["approval"]; source = d["source"]; data = bounded_read(manifest.parent / d["path"])
        total_bytes += len(data)
        if total_bytes > MAX_BYTES: raise ValueError("AGGREGATE_BYTES_LIMIT")
        fingerprint = hashlib.sha256(data).hexdigest()
        if fingerprint != d["sha256"]: raise ValueError("DATASET_HASH_MISMATCH")
        stat = per_source.setdefault(source, Counter({name: 0 for name in ("original_records", "accepted", "duplicate", "rejected", "excluded")}))
        manifests.append({"source": source, "permission": "authorized", "dataset_type": d["dataset_type"], "sha256": fingerprint, "bytes": len(data), "approval": proof, "adapter": d.get("adapter", "mapped"), "encoding": d.get("encoding", "utf-8-sig")})
        rows = decode_rows(data, d.get("encoding", "utf-8-sig"), d.get("adapter", "mapped"), Path(d["path"]).suffix)
        for number, row in enumerate(rows, 1):
            total_rows += 1; stat["original_records"] += 1
            if total_rows > MAX_ROWS: raise ValueError("AGGREGATE_ROWS_LIMIT")
            outcome = {"dataset": index, "sha256": fingerprint, "row": number, "source": source}
            if not isinstance(row, dict): row = {"_error": "RECORD_OBJECT_REQUIRED"}
            def get(key):
                value = row.get(d.get("columns", {}).get(key, key), "")
                if value is None: return ""
                if key in ("feedback_text", "original_date", "source_url", "language", "feedback_kind") and not isinstance(value, str): raise ValueError("FIELD_TYPE_INVALID")
                if not isinstance(value, (str, int, float)): raise ValueError("FIELD_TYPE_INVALID")
                return str(value).strip()
            try:
                text = " ".join(unicodedata.normalize("NFC", get("feedback_text")).split())
                kind = get("feedback_kind") or ("discussion" if source in ("reddit", "youtube") else "customer_review")
                original_id = get("record_id")
                original_date = get("original_date"); rating = get("rating")
                low = get("rating_scale_min") or str(d.get("rating_scale_min", "")); high = get("rating_scale_max") or str(d.get("rating_scale_max", ""))
                url = get("source_url"); language = get("language")
            except ValueError:
                outcomes.append(dict(outcome, status="rejected", reason="FIELD_TYPE_INVALID")); stat["rejected"] += 1; continue
            for key, value in (("rating", rating), ("original_date", original_date), ("source_url", url), ("language", language), ("source_record_id", original_id)):
                if not value: missing[key] += 1
            reason = row.get("_error") if row.get("_error") in ("RECORD_OBJECT_REQUIRED", "USER_COMMENT_MISSING_OR_AMBIGUOUS", "NOT_CUSTOMER_REVIEW_RESOURCE", "EPOCH_PRECISION_REQUIRES_EXPLICIT_CONVERSION") else None
            if not text: reason = reason or "EMPTY_TEXT"
            if not synthetic and text.upper().startswith("[SYNTHETIC"): reason = "SYNTHETIC_RECORD_IN_REAL_BATCH"
            if reason:
                outcomes.append(dict(outcome, status="rejected", reason=reason)); stat["rejected"] += 1; continue
            identity_basis = original_id or F.digest(json.dumps([text, original_date, url], ensure_ascii=False))
            identity = source + ":" + F.digest(json.dumps([proof["source_identity"], identity_basis], ensure_ascii=False))
            clean = F.redact_model_input(text)
            m = dict(zip(FIELDS, [source, identity, original_id, clean, rating, original_date, url, language, low, high, kind, "unknown", "", "", fingerprint, number,
                json.dumps(safe_metadata({"approval_reference": proof["reference"], "source_identity": proof["source_identity"], "native": row.get("_metadata", {}) if d.get("adapter", "mapped") != "mapped" else {}}, F.redact_model_input), ensure_ascii=False)]))
            # Metadata has an explicit source-adapter whitelist; do not retain
            # reviewer names, profiles, device details or arbitrary raw fields.
            status = "accepted"; reason = None
            if kind != "customer_review": status = "excluded"; reason = "NOT_CUSTOMER_REVIEW"
            elif source in ("reddit", "youtube") and not proof.get("customer_review_selection_reference"):
                status = "excluded"; reason = "CUSTOMER_EXPERIENCE_SELECTION_REQUIRED"
            elif identity in identities or text in texts or clean in exported_texts:
                status = "duplicate"; reason = "IDENTITY_OR_NORMALIZED_TEXT_DUPLICATE"
                outcome["duplicate_of"] = identities.get(identity) or texts.get(text) or exported_texts.get(clean)
            export = dict(zip(cols, [clean, identity, url, "", language, rating, low if rating else "", high if rating else ""]))
            if status == "accepted":
                try:
                    spec = N.InputFile(io.BytesIO(), source=source, authorized=True, date_format=d.get("date_format"), timezone_offset=d.get("timezone_offset"))
                    export["source_created_at"], m["date_precision"] = N.timestamp(original_date, spec)
                    F.validate_feedback(export)
                except F.InvalidFeedback as error:
                    status = "rejected"; reason = str(error)
            m["status"] = status; m["reason"] = reason or ""
            if reason == "DATE_PRECISION_UNREPRESENTABLE": m["date_precision"] = "date_only_or_missing_time_components"
            if status != "duplicate": master.append(m)
            outcome.update(status=status)
            if reason: outcome["reason"] = reason
            outcomes.append(outcome); stat[status] += 1
            if status == "duplicate":
                provenance.append({**outcome, "record_id": outcome["duplicate_of"], "source_record_id": original_id, "approval_reference": proof["reference"]})
            if status != "accepted": continue
            identities[identity] = identity; texts[text] = identity; exported_texts[clean] = identity
            compatible.append(export)
            provenance.append({**{k: v for k, v in outcome.items() if k != "status"}, "record_id": identity, "source_record_id": original_id, "date_precision": m["date_precision"], "approval_reference": proof["reference"]})
            if rating: rating_counts[f"{low}:{high}:{rating}"] += 1
            if export["source_created_at"]: dates.append(datetime.fromisoformat(export["source_created_at"]))
    counts = {name: sum(o["status"] == name for o in outcomes) for name in ("accepted", "duplicate", "rejected", "excluded")}
    engine = csv_bytes(cols, compatible)
    result = C.ingest_csv(io.BytesIO(engine), source_id="feedback-collector") if compatible else None
    if result and (result.counts()["rejected"] or result.counts()["duplicate"] or result.counts()["inserted"] != counts["accepted"]): raise ValueError("ENGINE_CONTRACT_FAILED")
    report = {"synthetic": synthetic, "live_collection_enabled": False, "original_records": total_rows, "counts": counts,
        "authorized_real_unique": 0 if synthetic else counts["accepted"], "by_source": {s: dict(v) for s, v in per_source.items()},
        "missing_fields_original_records": dict(missing), "rating_distribution_accepted_scale_min_max_value": dict(rating_counts),
        "date_range_accepted": {"min": min(dates).isoformat() if dates else None, "max": max(dates).isoformat() if dates else None},
        "outcomes": outcomes, "provenance": provenance, "engine_validation": result.counts() if result else {"status": "not_run_no_eligible_records"},
        "limitations": ["Exact identity/normalized/redacted-text deduplication is not proof of independent customer identity.", "General social discussions are excluded from the customer-review target.", "Date-only, unknown-timezone and incompatible supplied URLs remain in the redacted master with explicit reasons; none are silently omitted to export.", "Original raw exports are not rewritten. Unmapped personal fields are not retained."]}
    name = "synthetic_import.csv" if synthetic else "urban_company_real_reviews.csv"
    files = {"processed/master_feedback.csv": csv_bytes(FIELDS, master)}
    if compatible: files["processed/" + name] = engine
    manifest_value = {"synthetic": synthetic, "sources": manifests, "counts": counts, "target": 5000, "target_met": not synthetic and counts["accepted"] >= 5000,
        "engine_csv": "processed/" + name if compatible else None, "outputs": {p: {"bytes": len(v), "sha256": hashlib.sha256(v).hexdigest()} for p, v in files.items()}}
    files["reports/collection_manifest.json"] = json.dumps(manifest_value, indent=2, ensure_ascii=False).encode("utf-8")
    files["reports/data_quality.json"] = json.dumps(report, indent=2, ensure_ascii=False).encode("utf-8")
    if any(len(value) > MAX_BYTES for value in files.values()): raise ValueError("OUTPUT_BYTES_LIMIT")
    if out.exists(): raise FileExistsError("Choose a fresh output directory")
    out.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix=".collector-", dir=out.parent) as stage:
        staged = Path(stage) / "batch"; staged.mkdir()
        for relative, payload in files.items():
            target = staged / relative; target.parent.mkdir(parents=True, exist_ok=True); target.write_bytes(payload)
        staged.rename(out)
    print(json.dumps({"synthetic": synthetic, "counts": counts, "authorized_real_unique": report["authorized_real_unique"]}))
    return report
