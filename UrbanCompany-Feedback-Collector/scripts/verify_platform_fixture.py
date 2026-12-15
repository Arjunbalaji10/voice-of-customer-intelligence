"""Prepare existing authorized synthetic fixture for offline-to-website checks."""
from hashlib import sha256
import json
from pathlib import Path
import subprocess
import sys

ROOT = Path(__file__).resolve().parents[1]


def main():
    source = ROOT.parent / "voice-of-customer-intelligence/fixtures/synthetic/synthetic_uc_250.csv"
    manifest = {"synthetic": True, "strict_contract": True, "datasets": [{
        "source": "google_play", "permission": "authorized", "dataset_type": "synthetic", "path": str(source), "sha256": sha256(source.read_bytes()).hexdigest(), "encoding": "utf-8-sig", "adapter": "mapped",
        "columns": {"record_id": "external_record_id", "feedback_text": "original_text", "original_date": "source_created_at", "language": "language_code"},
        "approval": {"reference": "existing-synthetic-fixture-only", "user_approval_reference": "Task7B-synthetic-regression", "scope": "internal_customer_feedback_analysis", "license": "Existing fictional project test fixture", "source_identity": "com.urbanclap.urbanclap", "collection_method": "manual_export", "retention_policy": "Synthetic regression output; never count as real customer data"}}]}
    target = ROOT / "tests/platform_synthetic_manifest.json"
    if target.exists(): raise FileExistsError("Fixture manifest already prepared")
    target.write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    subprocess.run([sys.executable, str(ROOT / "scripts/feedback_collector.py"), "run", str(target), "--output", str(ROOT / "runs/task7b_platform_synthetic")], check=True)


if __name__ == "__main__": main()
