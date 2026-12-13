"""Offline, permission-gated normalization. No model inference or network access."""
from collections import Counter
import hashlib
import io
import json
from pathlib import Path
import re
import shutil
import tempfile
from urllib.parse import urlsplit, urlunsplit, parse_qsl, urlencode

from import_support import approval, bounded_read, pending_hashes, MAX_BYTES, MAX_ROWS, MAX_FILES, MAX_SIDECAR_BYTES
MAX_REPEATED_REFERENCES = 20

ADAPTERS = {
    "youtube_excel": ("youtube", "youtube_comment_id", "text", None, "source_url"),
    "google_play_flat": ("google_play", "review_id", "text", "date", "source_url"),
    "reddit_flat": ("reddit", "id", "body", "createdAt", "permalink"),
    "youtube_flat_1": ("youtube", "cid", "comment", None, "pageUrl"),
    "youtube_flat_2": ("youtube", "id", "text", None, "inputSource"),
    "quora_flat": ("quora", "aid", "content", "creationTime", "url"),
}
SERVICE = re.compile(r"\b(ac|air condition(?:er|ing)?|salon|beauty|clean(?:er|ing)|plumb(?:er|ing)|electric(?:ian|al)|carpent(?:er|ry)|appliance repair|pest control|paint(?:er|ing)|massage|repair|installation)\b", re.I)
JOURNEY = re.compile(r"\b(book(?:ing|ed)?|cancel(?:lation|led|ed)?|refund|pric(?:e|ing)|quality|customer support|repeat booking)\b", re.I)
EXPERIENCE = re.compile(r"\b(i|my|we|our|arrived|late|charged|paid|cancelled|canceled|refused|damaged|excellent|poor|bad|terrible|dirty|broken|professional|technician)\b", re.I)
EXCLUSIONS = {
    "INSTAHELP_ONLY": r"\binsta\s*help\b",
    "PRODUCT_ONLY": r"\b(native|m[1234] pro|water purifier|ro purifier|product delivery)\b",
    "EMPLOYMENT_OR_PARTNER_EARNINGS": r"\b(recruit(?:ment|ing)?|vacanc(?:y|ies)|job opening|salary|employment|recruiter|partner earnings|partner income|earnings as a partner|hiring)\b",
    "PROMOTIONAL_SPAM": r"\b(promo code|coupon code|subscribe to my|dm me|limited time offer|use my referral)\b",
}

def filter_service(text, known_service_context=False):
    service = bool(SERVICE.search(text))
    journey = bool(JOURNEY.search(text))
    experience = bool(EXPERIENCE.search(text))
    matches = [reason for reason, pattern in EXCLUSIONS.items() if re.search(pattern, text, re.I)]
    if matches:
        if service or (journey and matches != ["INSTAHELP_ONLY"]):
            return "uncertain", "MIXED_SERVICE_AND_EXCLUDED_CONTENT"
        return "excluded", matches[0]
    if (service or (journey and (known_service_context or re.search(r"urban company|urbanclap", text, re.I)))) and experience:
        return "included", "SERVICE_EXPERIENCE_EVIDENCE"
    if service or journey:
        return "uncertain", "SERVICE_CONTEXT_OR_EXPERIENCE_UNCLEAR"
    return "excluded", "UNRELATED_CONTENT"

def string(row, key, optional=True):
    value = row.get(key)
    if value is None and optional:
        return ""
    if not isinstance(value, str):
        raise ValueError("FIELD_TYPE_INVALID")
    return value.strip()

def adapt(row, adapter, F, N, fallback_id=None, preserve_unknown_dates=False):
    if not isinstance(row, dict):
        raise ValueError("RECORD_OBJECT_REQUIRED")
    source, id_key, text_key, date_key, url_key = ADAPTERS[adapter]
    identity = row.get(id_key) or (row.get("id") if adapter == "youtube_excel" else None) or fallback_id
    if isinstance(identity, bool) or not isinstance(identity, (str, int)) or not str(identity).strip():
        raise ValueError("SOURCE_IDENTIFIER_REQUIRED")
    text = string(row, text_key)
    if adapter == "reddit_flat":
        title = string(row, "title")
        text = "\n".join(part for part in (title, text) if part)
    if not text:
        raise ValueError("EMPTY_TEXT")
    kind = string(row, "_type" if source == "reddit" else "type") or ("answer" if source == "quora" else "review" if source == "google_play" else "comment")
    if kind not in {"review", "post", "comment", "reply", "answer", "developer_reply"}:
        raise ValueError("RECORD_TYPE_UNSUPPORTED")
    if source == "google_play" and string(row, "app_id") not in ("", "com.urbanclap.urbanclap"):
        raise ValueError("CONSUMER_APP_REQUIRED")
    clean = F.redact_model_input(" ".join(F.normalize_text(text).split()))
    raw_date = string(row, date_key) if date_key else ""
    date_metadata = None
    instant = ""
    def recorded_date(value):
        try:
            return N.preserved_date(value, N.InputFile(io.BytesIO(), source), N.timestamp)
        except F.InvalidFeedback as error:
            if not preserve_unknown_dates or str(error) not in {"DATE_FORMAT_REQUIRED", "INVALID_SOURCE_DATE"}:
                raise
            return "", {"original":value, "local":None, "precision":"unknown", "timezone":None,
                        "trend_eligible":False, "reason":str(error)}
    if raw_date:
        instant, date_metadata = recorded_date(raw_date)
    rating = row.get("rating") if source == "google_play" else None
    if rating is not None and (type(rating) is not int or not 1 <= rating <= 5):
        raise ValueError("INVALID_RATING")
    url = string(row, url_key)
    if url.startswith("/") and source == "reddit":
        url = "https://www.reddit.com" + url
    if url:
        parsed = urlsplit(url)
        if parsed.username or parsed.password or re.search(r"/(?:user|users|profile|channel)/", parsed.path, re.I):
            raise ValueError("SOURCE_URL_NOT_CONTENT")
        # Remove tracking and author-bearing query parameters.
        url = urlunsplit((parsed.scheme, parsed.netloc, parsed.path, urlencode([(key, value) for key, value in parse_qsl(parsed.query) if key in {"id", "v", "lc"}]), ""))
    canonical = {"original_text": clean, "external_record_id": source + ":" + str(identity),
        "source_url": "" if urlsplit(url).query else url, "source_created_at": instant, "language_code": "",
        "rating_value": "" if rating is None else str(rating),
        "rating_scale_min": "" if rating is None else "1", "rating_scale_max": "" if rating is None else "5"}
    if url:
        parsed = urlsplit(url)
        F.validate_feedback({**canonical, "source_url": urlunsplit((parsed.scheme, parsed.netloc, parsed.path, "", ""))})
    F.validate_feedback(canonical)
    creator = (adapter == "youtube_excel" and str(row.get("is_creator", "")).lower() in ("true", "1")) or kind == "developer_reply" or row.get("authorIsChannelOwner") is True or (
        isinstance(row.get("author"), dict) and row["author"].get("isChannelOwner") is True)
    status, reason = ("excluded", "CONFIRMED_CREATOR_RESPONSE") if creator else filter_service(clean, source == "google_play")
    # Field allowlist intentionally excludes author objects, names, avatars and developer replies.
    metadata = {"record_type": kind, "review_date": date_metadata, "source_url": url,
        "canonical_url_omission": "QUERY_NOT_SUPPORTED_BY_CANONICAL_CONTRACT" if urlsplit(url).query else None}
    if adapter.startswith("youtube_flat"):
        metadata["relative_publication_label"] = F.redact_model_input(string(row, "publishedTimeText" if adapter.endswith("1") else "publishedTime"))
    if adapter == "youtube_excel":
        metadata["record_type"] = "reply" if row.get("reply_to") else "comment"
        published = string(row, "published_at")
        if re.match(r"^\d{4}-\d{2}-\d{2}", published):
            canonical["source_created_at"], metadata["review_date"] = recorded_date(published)
        else:
            metadata["relative_publication_label"] = F.redact_model_input(published)
    if source == "google_play":
        metadata["app_version"] = string(row, "app_version")
    return {"canonical": canonical, "metadata": metadata, "status": status, "reason": reason}

def run(manifest, output, F, N):
    config = json.loads(bounded_read(manifest, 32768).decode("utf-8-sig"))
    if type(config.get("synthetic")) is not bool:
        raise ValueError("EXPLICIT_DATASET_TYPE_REQUIRED")
    datasets = config.get("datasets")
    if not isinstance(datasets, list) or not 1 <= len(datasets) <= MAX_FILES:
        raise ValueError("FILE_COUNT_LIMIT")
    blocked = pending_hashes()
    prepared = []
    total_bytes = 0
    # Gate every file and declared parent before parsing any feedback.
    for dataset in datasets:
        approval(dataset, config["synthetic"])
        if not config["synthetic"] and dataset.get("source") == "youtube" and not dataset["approval"].get("derived_analysis_permission_reference"):
            raise ValueError("YOUTUBE_DERIVED_ANALYSIS_PERMISSION_REQUIRED")
        if dataset.get("adapter") not in ADAPTERS or ADAPTERS[dataset["adapter"]][0] != dataset.get("source"):
            raise ValueError("SOURCE_ADAPTER_MISMATCH")
        parents = dataset.get("metadata", {}).get("derived_from_sha256", [])
        if dataset.get("sha256") in blocked or blocked.intersection(parents):
            raise ValueError("DATASET_AUTHORIZATION_PENDING")
        data = bounded_read(manifest.parent / dataset["path"])
        total_bytes += len(data)
        if total_bytes > MAX_BYTES:
            raise ValueError("AGGREGATE_BYTES_LIMIT")
        fingerprint = hashlib.sha256(data).hexdigest()
        if fingerprint in blocked:
            raise ValueError("DATASET_AUTHORIZATION_PENDING")
        if fingerprint != dataset.get("sha256"):
            raise ValueError("DATASET_HASH_MISMATCH")
        prepared.append((dataset, data, fingerprint))
    records = []
    outcomes = []
    identities = {}
    content = {}
    total_rows = 0
    for dataset, data, fingerprint in prepared:
        if dataset["adapter"] == "youtube_excel":
            from xlsx_support import worksheet
            rows = worksheet(data)
        else:
            rows = json.loads(data.decode(dataset.get("encoding", "utf-8-sig")))
        if not isinstance(rows, list):
            raise ValueError("JSON_RECORD_ARRAY_REQUIRED")
        for number, row in enumerate(rows, 1):
            total_rows += 1
            if total_rows > MAX_ROWS:
                raise ValueError("AGGREGATE_ROWS_LIMIT")
            provenance = {"sha256": fingerprint, "row": number, "source": dataset["source"],
                "adapter": dataset["adapter"], "approval_reference": dataset["approval"]["reference"],
                "filename": Path(dataset["path"]).name}
            try:
                result = adapt(row, dataset["adapter"], F, N, F.digest(f"{fingerprint}:{number}"))
            except (ValueError, F.InvalidFeedback) as error:
                outcomes.append({**provenance, "status": "rejected", "reason": str(error)})
                continue
            identity = result["canonical"]["external_record_id"]
            digest = F.digest(result["canonical"]["original_text"])
            if identity in identities:
                prior = identities[identity]
                prior["provenance"].append(provenance)
                if prior["canonical"] != result["canonical"] or prior["status"] != result["status"]:
                    prior["status"], prior["reason"] = "uncertain", "CONFLICTING_SOURCE_IDENTIFIER"
                outcomes.append({**provenance, "status": "duplicate", "record_id": identity})
                continue
            result["provenance"] = [provenance]
            result["repeated_content_with"] = list(content.get(digest, [])[:MAX_REPEATED_REFERENCES])
            content.setdefault(digest, []).append(identity)
            identities[identity] = result
            records.append(result)
    for record in records:
        group = content[F.digest(record["canonical"]["original_text"])]
        record["content_digest"] = F.digest(record["canonical"]["original_text"])
        record["repeated_content_count"] = len(group) - 1
        record["repeated_content_with"] = [identity for identity in group[:MAX_REPEATED_REFERENCES + 1] if identity != record["canonical"]["external_record_id"]][:MAX_REPEATED_REFERENCES]
    counts = Counter(record["status"] for record in records)
    if output.exists():
        raise FileExistsError("OUTPUT_EXISTS")
    output.parent.mkdir(parents=True, exist_ok=True)
    staging = Path(tempfile.mkdtemp(prefix=".normalization-", dir=output.parent))
    try:
        import csv
        with (staging / "canonical.csv").open("w", encoding="utf-8", newline="") as stream:
            fields = sorted(next(iter(records))["canonical"]) if records else sorted(F.COLUMNS)
            writer = csv.DictWriter(stream, fieldnames=fields)
            writer.writeheader()
            writer.writerows(record["canonical"] for record in records if record["status"] == "included")
        if (staging / "canonical.csv").stat().st_size > MAX_BYTES:
            raise ValueError("NORMALIZED_BYTES_LIMIT")
        result = {"synthetic": config["synthetic"], "counts": dict(counts), "records": records, "outcomes": outcomes,
            "derived_from_sha256": [fingerprint for _, _, fingerprint in prepared],
            "privacy_note": "Names and profile fields excluded; text redaction does not guarantee anonymity."}
        written = 0
        with (staging / "normalization.json").open("wb") as stream:
            for chunk in json.JSONEncoder(ensure_ascii=False, indent=2).iterencode(result):
                encoded = chunk.encode("utf-8")
                written += len(encoded)
                if written > MAX_SIDECAR_BYTES:
                    raise ValueError("SIDECAR_BYTES_LIMIT")
                stream.write(encoded)
        staging.rename(output)
    finally:
        if staging.exists():
            shutil.rmtree(staging)
    return dict(counts)
