"""Build the preloaded master from permitted collector entries, using existing normalization."""
import argparse
import hashlib
import json
from pathlib import Path
import sys
import tempfile

ROOT = Path(__file__).resolve().parents[1]
COLLECTOR = ROOT.parent / "UrbanCompany-Feedback-Collector"
sys.path.insert(0, str(COLLECTOR / "scripts"))
import feedback_collector as collector
from service_normalization import ADAPTERS, run
from import_support import pending_hashes

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", type=Path, default=ROOT / "artifacts/preloaded")
    args = parser.parse_args()
    manifest = COLLECTOR / "config/kaggle_manifest.json"
    entries = json.loads(manifest.read_text(encoding="utf-8"))["datasets"]
    blocked = pending_hashes()
    eligible = []
    for entry in entries:
        meta = entry.get("metadata", {})
        digest = meta.get("input_sha256")
        if entry.get("permission") != "authorized" or not digest or digest in blocked:
            continue
        if entry.get("adapter") not in ADAPTERS:
            raise ValueError("PERMITTED_SOURCE_NEEDS_SUPPORTED_ADAPTER")
        eligible.append({**entry, "dataset_type": "real", "sha256": digest,
            "path": str((manifest.parent / entry["path"]).resolve())})
    if not eligible:
        print("No permitted real sources. No master CSV produced.")
        return
    with tempfile.TemporaryDirectory() as name:
        temp = Path(name)
        config = temp / "manifest.json"
        config.write_text(json.dumps({"synthetic": False, "datasets": eligible}), encoding="utf-8")
        bundle = temp / "normalized"
        counts = run(config, bundle, collector.F, collector.N)
        if not counts.get("included"):
            print("No eligible feedback after filtering. No master CSV produced.")
            return
        data = (bundle / "canonical.csv").read_bytes()
        args.output.mkdir(parents=True, exist_ok=True)
        if any((args.output / name).exists() for name in ("master.csv", "master.sources.json", "master.normalization.json")):
            raise FileExistsError("Choose an empty output directory for a fresh master build.")
        with (args.output / "master.csv").open("xb") as stream:
            stream.write(data)
        with (args.output / "master.sources.json").open("x", encoding="utf-8") as stream:
            json.dump({"sha256": hashlib.sha256(data).hexdigest(), "sources": [
                {"sha256": row["sha256"], "source": row["source"], "approval_reference": row["approval"]["reference"]}
                for row in eligible]}, stream)
        (args.output / "master.normalization.json").write_bytes((bundle / "normalization.json").read_bytes())
        print(json.dumps(counts))

if __name__ == "__main__":
    main()
