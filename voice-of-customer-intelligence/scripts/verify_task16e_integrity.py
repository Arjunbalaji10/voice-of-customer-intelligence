"""Read-only acceptance audit of saved records; no inference, training or network."""
import csv
import gzip
import hashlib
import io
import json
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def audit(store):
    blob = store.read_bytes()
    line, payload = blob.split(b"\n", 1)
    header = json.loads(line)
    parts = []
    offset = 0
    for size, expected in zip(header["sizes"], header["hashes"], strict=True):
        part = payload[offset:offset + size]
        assert hashlib.sha256(part).hexdigest() == expected
        parts.append(part)
        offset += size
    assert offset == len(payload)
    full = json.loads(gzip.decompress(parts[1]))
    compact = json.loads(parts[2])
    report = full["report"]
    assert report["discovery"]["snapshot_id"] == compact["report"]["discovery"]["snapshot_id"]
    assert report["scope"]["file_hash"] == hashlib.sha256(parts[0]).hexdigest()
    records = report["analysis"]["records"]
    imported = full["import"]
    counts = imported["counts"]
    assert counts["uploaded"] == counts["accepted"] + counts["rejected"] + counts["duplicate"]
    assert counts["accepted"] == len(records) == compact["report"]["analysis"]["record_count"]
    assert sum(imported["source_breakdown"].values()) == len(records)
    sentiments = Counter(r["sentiment"]["sentiment"] for r in records)
    assert sentiments == report["analysis"]["sentiment_counts"]
    ids = {r["record_id"] for r in records}
    assert len(ids) == len(records)
    assert all(p["engine_record_id"] in ids for p in imported["provenance"])
    by_id = {r["record_id"]: r for r in records}
    for cluster in report["discovery"]["clusters"]:
        for evidence in cluster["representative_feedback"]:
            assert evidence["record_id"] in ids
            assert evidence["quote"] in by_id[evidence["record_id"]]["model_input"]
        if cluster["recommendation"]:
            assert set(cluster["recommendation"]["evidence_record_ids"]) <= ids
    rows = list(csv.DictReader(io.StringIO(parts[0].decode("utf-8-sig"))))
    assert len(rows) == len(records)
    ratings = Counter()
    for row in rows:
        if row["rating_value"] and row["rating_scale_min"] == "1" and row["rating_scale_max"] == "5":
            value = float(row["rating_value"])
            if value.is_integer() and 1 <= value <= 5:
                ratings[str(int(value))] += 1
    valid = sum(ratings.values())
    rating_sum = sum(int(k) * n for k, n in ratings.items())
    return {
        "snapshot": report["discovery"]["snapshot_id"], "counts": counts,
        "sentiment": dict(sentiments), "classified_complaints": sum(bool(r["complaints"]["aspects"]) for r in records),
        "rating_distribution": dict(ratings), "valid_ratings": valid,
        "rating_sum": rating_sum, "average_rating": rating_sum / valid if valid else None,
        "missing_or_unusable_ratings": len(records) - valid,
        "source_breakdown": imported["source_breakdown"],
        "supported_hypotheses": sum(len(i["hypotheses"]) for i in report["discovery"]["root_cause"]["issues"]),
        "clusters": len(report["discovery"]["clusters"]), "passed": True,
    }


if __name__ == "__main__":
    original = audit(ROOT / ".cache/discovery/analysis.bin")
    descriptive = json.loads((ROOT / "artifacts/research/task16b/descriptive_analytics.json").read_text(encoding="utf-8"))
    assert original["snapshot"] == descriptive["snapshot_id"]
    assert original["rating_distribution"] == descriptive["rating"]["distribution"]
    assert original["valid_ratings"] == descriptive["rating"]["valid_denominator"]
    assert original["classified_complaints"] == descriptive["unique_complaint_records"]
    assert sum(r["records"] for r in descriptive["monthly"]["rows"]) + descriptive["monthly"]["missing_month_records"] == original["counts"]["accepted"]
    results = {"original": original}
    candidate = ROOT / "artifacts/research/task16e/runtime/analysis.bin"
    if candidate.exists():
        results["acceptance_store"] = audit(candidate)
    destination = ROOT / "artifacts/research/task16e/numerical-integrity.json"
    destination.write_text(json.dumps(results, indent=2), encoding="utf-8")
    print(json.dumps(results))
