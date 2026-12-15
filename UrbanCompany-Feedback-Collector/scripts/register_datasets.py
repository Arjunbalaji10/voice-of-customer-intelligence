"""Offline structural registration. Never runs analysis or exports review content."""
import argparse
from collections import Counter
import hashlib
import json
import re
from pathlib import Path

SPECS = [
    ("google_play", "dataset_google-play*.json", 10000, "review_id", ("text", "date", "source_url")),
    ("reddit", "dataset_reddit*.json", 1475, "id", ("body", "createdAt", "permalink")),
    ("youtube", "*12-12-14-419.json", 297, "cid", ("comment", "pageUrl", "publishedTimeText")),
    ("youtube", "*12-30-29-440.json", 10, "id", ("text", "inputSource", "publishedTime")),
    ("quora", "dataset_quora*.json", 15, "aid", ("content", "creationTime", "url")),
]
MAX_REGISTRATION_BYTES = 32 * 1024 * 1024

def inspect_file(path, identity, required, source):
    if path.stat().st_size > MAX_REGISTRATION_BYTES:
        raise ValueError("REGISTRATION_BYTES_LIMIT")
    data = path.read_bytes()
    rows = json.loads(data.decode("utf-8-sig"))
    if not isinstance(rows, list):
        raise ValueError("RECORD_ARRAY_REQUIRED")
    missing = Counter({key: 0 for key in (identity, *required)})
    ids = Counter()
    kinds = Counter()
    invalid_ratings = 0
    invalid_objects = 0
    for row in rows:
        if not isinstance(row, dict):
            invalid_objects += 1
            continue
        for key in missing:
            value = row.get(key)
            if value is None or value == "" or (isinstance(value, str) and not value.strip()):
                missing[key] += 1
        value = row.get(identity)
        if isinstance(value, (str, int)) and not isinstance(value, bool) and str(value).strip():
            ids[str(value)] += 1
        kind = row.get("type", row.get("_type", "answer" if source == "quora" else "unspecified"))
        kinds[str(kind)] += 1
        if source == "google_play":
            rating = row.get("rating")
            if type(rating) is not int or not 1 <= rating <= 5:
                invalid_ratings += 1
    return {
        "valid_json": True, "record_count": len(rows), "invalid_record_objects": invalid_objects,
        "missing_required_fields": dict(missing), "duplicate_identifier_rows": sum(n - 1 for n in ids.values()),
        "duplicate_identifier_groups": sum(n > 1 for n in ids.values()), "record_types": dict(kinds),
        "invalid_rating_count": invalid_ratings if source == "google_play" else None,
        "sha256": hashlib.sha256(data).hexdigest(), "bytes": len(data),
    }, set(ids)

def register(root):
    manifest = root / "config/kaggle_manifest.json"
    config = json.loads(manifest.read_text(encoding="utf-8"))
    datasets = config["datasets"]
    reports = []
    youtube_ids = []
    for source, pattern, expected, identity, required in SPECS:
        matches = list((root / "raw").glob(pattern))
        if len(matches) != 1:
            raise ValueError("EXPORT_MATCH_AMBIGUOUS")
        path = matches[0]
        stats, ids = inspect_file(path, identity, required, source)
        stats["expected_count"] = expected
        stats["count_matches_expected"] = stats["record_count"] == expected
        timestamp = re.search(r"(\d{4}-\d{2}-\d{2})_(\d{2}-\d{2}-\d{2}-\d{3})", path.stem)
        metadata = {
            "input_filename": path.name, "input_sha256": stats["sha256"],
            "lifecycle_status": "pending_review", "permitted_usage_scopes": [],
            "acquisition_timestamp_from_filename": " ".join(timestamp.groups()) if timestamp else None,
            "acquisition_timestamp_semantics": "Export filename label, timezone and actual acquisition time unverified",
            "collection_method": "Third-party scraper export; collection authorization unverified",
            "source_origin": {"google_play": "https://play.google.com/store/apps/details?id=com.urbanclap.urbanclap", "reddit": "https://www.reddit.com", "youtube": "https://www.youtube.com", "quora": "https://www.quora.com"}[source],
            "usage_permissions": "unresolved", "structural_validation": stats,
            "related_artifacts": [],
        }
        prefix = path.name.split("_2026")[0]
        for csv_path in (root / "raw").glob(prefix + "*.csv"):
            metadata["related_artifacts"].append({"filename": csv_path.name,
                "sha256": hashlib.sha256(csv_path.read_bytes()).hexdigest(),
                "relationship": "Same source run companion export; byte equivalence not asserted"})
        if source == "youtube":
            metadata["related_artifacts"] = [a for a in metadata["related_artifacts"] if a["filename"] == path.with_suffix(".csv").name]
            youtube_ids.append(ids)
        entry = {"source": source, "permission": "pending", "path": "../raw/" + path.name, "encoding": "utf-8-sig", "metadata": metadata}
        old = next((i for i, d in enumerate(datasets) if d.get("path") == entry["path"]), None)
        if old is None:
            datasets.append(entry)
        elif datasets[old].get("permission") == "pending":
            datasets[old] = entry
        else:
            raise ValueError("EXISTING_REVIEW_DECISION_PRESERVED")
        reports.append({"source": source, "filename": path.name, **stats})
    overlap = len(youtube_ids[0] & youtube_ids[1])
    config["structural_registration"] = {"dataset_count": 5, "record_count": sum(r["record_count"] for r in reports), "youtube_cross_batch_identifier_overlap": overlap}
    manifest.write_text(json.dumps(config, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    return {"datasets": reports, **config["structural_registration"]}

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=Path(__file__).resolve().parents[1])
    args = parser.parse_args()
    print(json.dumps(register(args.root), indent=2))
