"""Lossless temporary representation; inference/export contracts stay unchanged."""
import gzip
import json

from engine.ingestion.csv_import import InvalidCSV

# New expansion guard on server-generated archives, not an upload allowance.
from engine.ingestion.limits import RESULT_BYTES, EXPANDED_BYTES as MAX_EXPANDED_BYTES


def encoded(value):
    return json.dumps(value, ensure_ascii=False, allow_nan=False, separators=(",", ":")).encode("utf-8")


def unpack(data):
    from io import BytesIO
    if len(data) > RESULT_BYTES: raise InvalidCSV("ARCHIVE_BYTES_LIMIT")
    with gzip.GzipFile(fileobj=BytesIO(data)) as stream:
        raw = stream.read(MAX_EXPANDED_BYTES + 1)
    if len(raw) > MAX_EXPANDED_BYTES: raise InvalidCSV("ARCHIVE_EXPANSION_LIMIT")
    return json.loads(raw)


def dashboard(envelope):
    report = envelope["report"]
    # Only references already displayed in existing issue/recommendation/root
    # panels are embedded. All other details remain losslessly in the archive.
    ids = set()
    clusters = report["discovery"]["clusters"]
    for cluster in clusters:
        ids.update(e["record_id"] for e in cluster["representative_feedback"])
        ids.update((cluster.get("recommendation") or {}).get("evidence_record_ids", []))
    root = report["discovery"].get("root_cause")
    if root:
        for issue in root["issues"]:
            for factor in issue["factors"]:
                ids.update(e["record_id"] for e in factor["evidence"])
    for question in report.get("customer_research", {}).get("questions", []):
        ids.update(item["record_id"] for item in question["evidence"])
    records = report["analysis"]["records"]
    summary = {**report, "storage": "session-v1", "analysis": {**report["analysis"],
        "record_count": len(records), "records_scope": "Dashboard references only; complete records available on demand", "complaint_count": sum(bool(r["complaints"]["aspects"]) for r in records),
        "records": [{k: v for k, v in r.items() if k not in ("embedding", "input_hash", "embedding_input_hash")} for r in records if r["record_id"] in ids]},
        "discovery": {**report["discovery"], "clusters": [{k: v for k, v in c.items() if k != "record_ids"} for c in clusters]}}
    metadata = envelope["import"]
    return {"report": summary, "import": {**{k: v for k, v in metadata.items() if k not in ("provenance", "deduplication_keys", "outcomes")},
        "provenance": [], "outcomes": [{k: v for k, v in o.items() if k != "language"} for o in metadata["outcomes"] if o["status"] == "rejected"], "details_available": True}}


def pack(envelope):
    raw = encoded(envelope)
    if len(raw) > MAX_EXPANDED_BYTES: raise InvalidCSV("ARCHIVE_EXPANSION_LIMIT")
    archive = gzip.compress(raw, mtime=0)
    summary = dashboard(envelope)
    if len(archive) + len(encoded(summary)) > RESULT_BYTES:
        raise InvalidCSV("RESULT_TOO_LARGE")
    return summary, archive


def profile(envelope):
    report = envelope["report"]; records = report["analysis"]["records"]
    summary, archive = pack(envelope)
    return {"full_compact_json_bytes": len(encoded(envelope)), "archive_bytes": len(archive), "dashboard_bytes": len(encoded(summary)),
        "major_fields_bytes": {"records": len(encoded(records)), "discovery": len(encoded(report["discovery"])), "import": len(encoded(envelope["import"])),
            **{field: sum(len(encoded(r.get(field))) for r in records) for field in ("model_input", "embedding", "complaints", "sentiment", "pain_points")}},
        "note": "Record subfields overlap the records total; sizes exclude their JSON property names."}
