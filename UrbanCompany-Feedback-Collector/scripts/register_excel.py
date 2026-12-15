"""Register manual YouTube workbooks without normalizing feedback."""
import hashlib
import json
from pathlib import Path
from xlsx_support import worksheet

def register(root):
    path = root / "config/kaggle_manifest.json"
    registry = json.loads(path.read_text(encoding="utf-8"))
    registered = []
    for workbook in sorted((root / "raw/yt").glob("*.xlsx")):
        data = workbook.read_bytes()
        stats = worksheet(data, headers_only=True)
        relative = "../raw/yt/" + workbook.name
        entry = {"source": "youtube", "permission": "pending", "path": relative, "adapter": "youtube_excel",
            "metadata": {"input_filename": workbook.name, "input_sha256": hashlib.sha256(data).hexdigest(),
                "lifecycle_status": "pending_review", "permitted_usage_scopes": [],
                "collection_method": "User-provided workbook; acquisition and usage permissions unverified",
                "export_timestamp_label": workbook.stem.removeprefix("yt-comments-"), "timezone": None,
                "structural_validation": stats, "source_origin": "https://www.youtube.com"}}
        existing = next((item for item in registry["datasets"] if item.get("path") == relative), None)
        if existing:
            if existing["metadata"]["input_sha256"] != entry["metadata"]["input_sha256"]:
                raise ValueError("REGISTERED_WORKBOOK_CHANGED")
        else:
            registry["datasets"].append(entry)
        registered.append({"filename": workbook.name, "sha256": entry["metadata"]["input_sha256"], "record_count": stats["record_count"]})
    registry["manual_youtube_registration"] = {"datasets": len(registered), "raw_records": sum(item["record_count"] for item in registered)}
    path.write_text(json.dumps(registry, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    return registered

if __name__ == "__main__":
    print(json.dumps(register(Path(__file__).resolve().parents[1]), indent=2))
