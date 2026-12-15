"""Produce a truthful metadata-only readiness report; never open raw datasets."""
import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def main():
    parser = argparse.ArgumentParser(); parser.add_argument("--output", type=Path, required=True); args = parser.parse_args()
    registry = json.loads((ROOT / "config/source_availability.json").read_text(encoding="utf-8"))
    if args.output.exists(): raise FileExistsError("Choose a fresh audit directory")
    summary = {"synthetic": False, "status": "blocked_no_authorized_exports", "target_unique": 5000, "authorized_real_unique": 0,
        "processed_original_records": 0, "counts": {"accepted": 0, "duplicate": 0, "rejected": 0}, "missing_fields": {}, "rating_distributions": {}, "date_range": None, "dataset_hashes": [],
        "engine_csv": None, "by_source": {s["source"]: {"permission": s["permission"], "authorized_collected": 0, "available_or_eligible_count": None} for s in registry["sources"]},
        "limitations": ["No pending raw file was opened or processed.", "No nonempty authorized real dataset is available; no real-review CSV was fabricated.", "Public counts, historical dataset sizes and planning targets are not accepted review counts.", "Previously reported Kaggle metadata is not freshly verified; Pune/catalogue schema and licensing remain unresolved."]}
    args.output.mkdir(parents=True)
    (args.output / "collection_manifest.json").write_text(json.dumps(registry, indent=2), encoding="utf-8")
    (args.output / "data_quality.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
    print(json.dumps({"authorized_real_unique": 0, "engine_csv": None, "status": summary["status"]}))


if __name__ == "__main__": main()
