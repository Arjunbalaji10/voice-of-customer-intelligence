"""Stage F offline integration checks and candidate byte lock."""
import argparse
from hashlib import sha256
import json
from pathlib import Path
import platform
from statistics import median
import subprocess
import sys
from time import perf_counter

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))
from engine.classification.local_model import LocalModel
from engine.classification.pain_points import evidence_fingerprint
from engine.discovery.complaint_retrieval import configuration_hash
from engine.discovery.search import search_snapshot
from scripts.evaluate_stage_d import verify_classifier
from scripts.evaluate_stage_e import EVIDENCE_CODE, EVIDENCE_CONFIG, hash_json, source_hash

WORK = ROOT / "artifacts/stage_f"
LOCK = ROOT / "candidate-lock-stage-f.json"
FRONTEND = ROOT / "frontend"


def read(path):
    return json.loads(path.read_bytes())


def fingerprints():
    classifier = verify_classifier(LocalModel())
    evidence = hash_json({p: source_hash(p) for p in
                         ("engine/classification/pain_points.py", "engine/discovery/pipeline.py")})
    retrieval = hash_json({p: source_hash(p) for p in
                          ("engine/discovery/search.py", "engine/discovery/retrieval.py",
                           "engine/discovery/complaint_retrieval.py")})
    config = configuration_hash()
    if (evidence, evidence_fingerprint(), retrieval, config) != (
            EVIDENCE_CODE, EVIDENCE_CONFIG,
            "49c4a07db7710018312d29bd947ae1b488b128f722b128ca22e67ca9dd40832a",
            "859ed4c748d07abfab4709a5d12a58480b1b81285758f5857fa72e2d7f6d3dc8"):
        raise ValueError("Candidate fingerprint mismatch")
    return {"classifier": classifier, "evidence_code": evidence, "evidence_config": EVIDENCE_CONFIG,
            "retrieval_code": retrieval, "retrieval_config": config}


def integration():
    saved = read(ROOT / "artifacts/stage_e/development-validated.json")
    replay = read(ROOT / "artifacts/stage_e/stage-f-reproduction.json")
    for report in (saved, replay):
        del report["timing"]
    if saved != replay or not all(replay["gates"].values()):
        raise ValueError("Stage E reproduction differed")
    report = read(WORK / "current-candidate-demo.json")
    factors = read(WORK / "current-candidate-factors.json")
    records = {r["record_id"]: r for r in report["analysis"]["records"]}
    if report["collection"]["counts"] != {"inserted": 250, "duplicate": 0, "rejected": 0} or report["analysis"]["errors"]:
        raise ValueError("Synthetic workload failed")
    searches = {}
    for name, query, only in (("complaints", "unexpected surcharge", True),
                              ("all_feedback", "excellent spotless cleaning", False)):
        payload = {"report": report, "query": query, "complaints_only": only}
        hits = search_snapshot(payload)["hits"]
        if not hits or any(hit["quote"] not in records[hit["record_id"]]["model_input"] or
                           (only and not records[hit["record_id"]]["complaints"]["aspects"]) for hit in hits):
            raise ValueError("Search evidence mismatch")
        times = []
        for _ in range(5):
            start = perf_counter()
            if search_snapshot(payload)["hits"] != hits:
                raise ValueError("Search is nondeterministic")
            times.append(perf_counter() - start)
        searches[name] = {"query": query, "hits": len(hits), "methods": sorted({hit["method"] for hit in hits}),
                          "median_ms": median(times) * 1000, "samples_ms": [t * 1000 for t in times]}
    issues = factors["discovery"]["root_cause"]["issues"]
    return {"development_reproduced_excluding_timing": True, "performance": report["performance"],
            "snapshot_bytes": (WORK / "current-candidate-demo.json").stat().st_size,
            "collection": report["collection"]["counts"], "errors": len(report["analysis"]["errors"]),
            "sentiment": report["analysis"]["sentiment_counts"], "clusters": len(report["discovery"]["clusters"]),
            "recurring": sum(c["complaint_count"] >= 3 for c in report["discovery"]["clusters"]),
            "emerging": sum(c["trend"]["emerging_candidate"] for c in report["discovery"]["clusters"]),
            "proposals": sum(bool(c["recommendation"]) for c in report["discovery"]["clusters"]),
            "factor_statuses": [issue["status"] for issue in issues],
            "hypotheses": sum(len(issue["hypotheses"]) for issue in issues), "searches": searches}


def inventory():
    paths = set()
    for folder, pattern in (("engine", "*.py"), ("frontend/src", "*.ts*"),
                            ("frontend/src", "*.css"), ("fixtures/evaluation/golden_set", "*")):
        paths.update(p for p in (ROOT / folder).rglob(pattern) if p.is_file())
    for pattern in ("artifacts/evaluation/*", "artifacts/stage_a/*baseline*v1.json",
                    "artifacts/stage_b/development-validated.json", "artifacts/stage_c/development-final.json",
                    "artifacts/stage_d/development-validated.json", "artifacts/stage_e/development-validated.json",
                    "artifacts/stage_f/*.json", "scripts/evaluate_stage_*.py", "fixtures/evaluation/stage_a/development*.json"):
        paths.update(p for p in ROOT.glob(pattern) if p.is_file())
    paths.update(ROOT / p for p in ("pyproject.toml", "frontend/package.json", "frontend/package-lock.json",
                  "frontend/next.config.ts", "frontend/tsconfig.json", "fixtures/synthetic/synthetic_uc_250.csv",
                  "fixtures/synthetic/root_cause/development.csv", "fixtures/reports/synthetic_dashboard.json",
                  "fixtures/evaluation/stage_e/supplementary.json", "scripts/screen_golden_draft.py",
                  "scripts/stabilize_stage_f.py", "docs/STAGE_F_HANDOFF.md",
                  "frontend/tests/enhancements.test.ts"))
    return {p.relative_to(ROOT).as_posix(): sha256(p.read_bytes()).hexdigest() for p in sorted(paths)}


def runtime():
    return {"python": platform.python_version(), "node": subprocess.check_output(
        ["node", "--version"], text=True).strip(), "platform": platform.system()}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("operation", choices=("integration", "lock", "verify"))
    args = parser.parse_args()
    pins = fingerprints()
    if args.operation == "verify":
        saved = read(LOCK)
        if saved["fingerprints"] != pins or saved["runtime"] != runtime() or saved["files"] != inventory():
            raise ValueError("Stage F lock mismatch. Assign a new candidate version for changes.")
        print("Stage F candidate lock verified")
    else:
        if args.operation == "integration":
            output, data = WORK / "integration.json", integration()
        else:
            output, data = LOCK, {"candidate": "stage-f-v1", "fingerprints": pins, "runtime": runtime(),
                "files": inventory(), "evaluation": {"k": 5, "as_of": "2026-12-08T00:00:00+00:00"},
                "limitations": ["Open conduct-span miss", "Curated vocabulary and small synthetic development sets",
                                "Blind holdout, browser and production scalability unverified"],
                "verify": ".venv/Scripts/python.exe -B scripts/stabilize_stage_f.py verify",
                "runbook": "docs/STAGE_F_HANDOFF.md"}
        with output.open("x", encoding="utf-8") as stream:
            json.dump(data, stream, indent=2, sort_keys=True)
            stream.write("\n")
        print(output)


if __name__ == "__main__":
    main()
