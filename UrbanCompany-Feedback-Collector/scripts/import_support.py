"""Offline export decoders. No network access, credentials or scraping."""
import csv
from datetime import datetime, timezone
import io
import json

from pathlib import Path
_CAPACITY = json.loads((Path(__file__).resolve().parents[2] / "voice-of-customer-intelligence/frontend/capacity.json").read_text())
MAX_BYTES = _CAPACITY["input_bytes"]
MAX_ROWS = _CAPACITY["max_rows"]
MAX_SIDECAR_BYTES = _CAPACITY["expanded_bytes"]
MAX_FILES = 10


def review_text(title, body):
    if not isinstance(body, str): return body
    return "\n".join([title, body]) if isinstance(title, str) and title.strip() and title.strip() != body.strip() else body


def epoch_timestamp(value):
    # Reddit defines created_utc as an epoch in UTC. Whole seconds can be
    # represented exactly; do not round arbitrary floating-point precision.
    if type(value) is int or (type(value) is float and value.is_integer()):
        try: return datetime.fromtimestamp(int(value), timezone.utc).isoformat()
        except (ValueError, OSError, OverflowError): return ""
    return ""


def bounded_read(path, limit=MAX_BYTES):
    with path.open("rb") as stream:
        value = stream.read(limit + 1)
    if len(value) > limit: raise ValueError("INPUT_BYTES_LIMIT")
    return value


def decode_rows(data, encoding, adapter="mapped", suffix=".csv"):
    if encoding not in ("utf-8", "utf-8-sig", "cp1252", "windows-1252"):
        raise ValueError("UNSUPPORTED_ENCODING")
    text = data.decode(encoding).removeprefix("\ufeff")
    if adapter == "mapped" and suffix.lower() == ".csv":
        reader = csv.DictReader(io.StringIO(text), strict=True)
        if not reader.fieldnames or len(set(reader.fieldnames)) != len(reader.fieldnames): raise ValueError("CSV_HEADER")
        for index, row in enumerate(reader, 1):
            if index > MAX_ROWS: raise ValueError("ROW_LIMIT")
            if None in row: raise ValueError("CSV_ROW_WIDTH")
            yield row
        return
    payload = json.loads(text)
    if adapter == "mapped":
        rows = payload
    elif adapter in ("google_play", "trustpilot"):
        rows = payload.get("reviews")
    elif adapter == "apple_app_store":
        rows = payload.get("data")
    elif adapter == "youtube":
        rows = payload.get("items")
    elif adapter == "reddit":
        rows = payload.get("data", {}).get("children")
    else:
        raise ValueError("UNSUPPORTED_OFFLINE_ADAPTER")
    if not isinstance(rows, list) or len(rows) > MAX_ROWS: raise ValueError("JSON_RECORD_ARRAY_REQUIRED_OR_ROW_LIMIT")
    for row in rows:
        if not isinstance(row, dict):
            yield {"_error": "RECORD_OBJECT_REQUIRED"}; continue
        if adapter == "mapped": yield row; continue
        if adapter == "google_play":
            comments = [c["userComment"] for c in row.get("comments", []) if isinstance(c, dict) and isinstance(c.get("userComment"), dict)]
            if len(comments) != 1:
                yield {"_error": "USER_COMMENT_MISSING_OR_AMBIGUOUS"}; continue
            c = comments[0]
            yield {"record_id": row.get("reviewId"), "feedback_text": c.get("originalText", c.get("text")), "rating": c.get("starRating"), "language": c.get("reviewerLanguage"),
                "_metadata": {"last_modified": {k: c.get("lastModified", {}).get(k) for k in ("seconds", "nanos")}, "app_version": c.get("appVersionName"), "date_semantics": "API provides lastModified, not original creation time"}}
        elif adapter == "apple_app_store":
            if row.get("type") != "customerReviews":
                yield {"_error": "NOT_CUSTOMER_REVIEW_RESOURCE"}; continue
            c = row.get("attributes", {})
            yield {"record_id": row.get("id"), "feedback_text": review_text(c.get("title"), c.get("body")), "rating": c.get("rating"), "original_date": c.get("createdDate"), "_metadata": {"title": c.get("title"), "territory": c.get("territory")}}
        elif adapter == "trustpilot":
            yield {"record_id": row.get("id"), "feedback_text": review_text(row.get("title"), row.get("text")), "rating": row.get("stars"), "original_date": row.get("createdAt"), "language": row.get("language"),
                "_metadata": {"title": row.get("title"), "updated_at": row.get("updatedAt"), "experienced_at": row.get("experiencedAt"), "is_verified_by_source": row.get("isVerified")}}
        elif adapter == "youtube":
            c = row.get("snippet", {}).get("topLevelComment", {}); s = c.get("snippet", {})
            yield {"record_id": c.get("id"), "feedback_text": s.get("textOriginal"), "original_date": s.get("publishedAt"), "feedback_kind": row.get("feedback_kind", "discussion"), "_metadata": {"video_id": s.get("videoId"), "updated_at": s.get("updatedAt")}}
        elif adapter == "reddit":
            c = row.get("data", {})
            original_date = c.get("original_date") or epoch_timestamp(c.get("created_utc"))
            yield {"record_id": c.get("name") or c.get("id"), "feedback_text": c.get("body", c.get("selftext")), "feedback_kind": row.get("feedback_kind", "discussion"),
                "original_date": original_date, "_error": "EPOCH_PRECISION_REQUIRES_EXPLICIT_CONVERSION" if c.get("created_utc") is not None and not original_date else None,
                "_metadata": {"created_utc": c.get("created_utc"), "subreddit": c.get("subreddit"), "title": c.get("title")}}


def approval(dataset, synthetic):
    if dataset.get("permission") != "authorized": raise ValueError("IMPORT_NOT_AUTHORIZED")
    if dataset.get("dataset_type") != ("synthetic" if synthetic else "real"): raise ValueError("MIXED_OR_UNDECLARED_DATASET_TYPE")
    proof = dataset.get("approval", {})
    for field in ("reference", "scope", "license", "user_approval_reference", "source_identity", "collection_method", "retention_policy"):
        if not isinstance(proof.get(field), str) or not proof[field].strip() or len(proof[field]) > 1000 or proof[field].strip().casefold() in ("pending", "unknown", "unverified", "tbd", "todo"):
            raise ValueError("APPROVAL_EVIDENCE_REQUIRED:" + field)
    if proof["scope"] != "internal_customer_feedback_analysis": raise ValueError("APPROVAL_SCOPE_INVALID")
    if proof["collection_method"] not in ("manual_export", "owner_api_export", "licensed_dataset_export"):
        raise ValueError("UNSUPPORTED_COLLECTION_METHOD")
    expected = {"google_play": "com.urbanclap.urbanclap", "apple_app_store": "1032480595", "trustpilot": "www.urbancompany.com"}
    if dataset["source"] in expected and proof["source_identity"] != expected[dataset["source"]]:
        raise ValueError("URBAN_COMPANY_SOURCE_IDENTITY_MISMATCH")
    if dataset["source"] == "kaggle" and proof["source_identity"] == "hardikmirani/urban-company-india-services-data":
        raise ValueError("SERVICE_CATALOGUE_NOT_REVIEWS")
    if not synthetic and dataset["source"] == "youtube" and dataset.get("adapter") == "youtube" and not proof.get("derived_analysis_permission_reference"):
        raise ValueError("YOUTUBE_DERIVED_ANALYSIS_PERMISSION_REQUIRED")
    return proof


def pending_hashes():
    """Reuse registered provenance and companion hashes for offline import restrictions."""
    from pathlib import Path
    registry = json.loads((Path(__file__).resolve().parents[1] / "config/kaggle_manifest.json").read_text(encoding="utf-8"))
    blocked = set()
    for dataset in registry["datasets"]:
        metadata = dataset.get("metadata", {})
        if dataset.get("permission") != "authorized" or metadata.get("lifecycle_status") == "pending_review":
            blocked.add(metadata.get("input_sha256"))
            blocked.update(a["sha256"] for a in metadata.get("related_artifacts", []))
    changed = True
    while changed:
        before = len(blocked)
        for dataset in registry["datasets"]:
            metadata = dataset.get("metadata", {})
            if blocked.intersection(metadata.get("derived_from_sha256", [])):
                blocked.add(metadata.get("input_sha256"))
                blocked.update(a["sha256"] for a in metadata.get("related_artifacts", []))
        changed = len(blocked) != before
    return blocked - {None}
