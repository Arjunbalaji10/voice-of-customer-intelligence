"""Measure Stage D evidence extraction on the pinned development split only."""
from argparse import ArgumentParser
from collections import Counter
from hashlib import sha256
import json
from pathlib import Path
from statistics import mean
import sys
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
if __name__ == "__main__":
    sys.path.insert(0, str(ROOT))

from engine.classification.local_model import LocalModel, TOPICS
from engine.classification.pain_points import evidence_fingerprint, extract_pain_points
from engine.evaluation.dataset import require
from engine.evaluation.metrics import match_spans, span_metrics
from scripts.evaluate_stage_a import PACKET, load, prepare, validate_references
from scripts.evaluate_stage_c import evaluate, hash_json, source_hash, verify_retrieval

BASELINE = ROOT / "artifacts/stage_c/development-final.json"
BASELINE_HASH = "f3ce1ce2195356afbfe117c0e3f6dc2e44282cefad053b053466d0ed921a464f"
CLASSIFIER_CODE = "5f83b463867c9f1eee4ee347d4c74daf85904378fa0002cfb4bd92519a8dd9a1"
CLASSIFIER_CONFIG = "75dc140a6d1238d1e40101fd6dd31497ec27548cd89bc0c0e4dac90bc740ae2d"


def verify_classifier(model):
    hashes = {name: source_hash(name) for name in
              ("engine/classification/local_model.py", "engine/classification/context.py")}
    code = hash_json(hashes)
    config = model.metadata()["configuration_hash"]
    require((code, config) == (CLASSIFIER_CODE, CLASSIFIER_CONFIG), "STAGE_C_CLASSIFIER_CHANGED")
    return {"code_sha256": code, "configuration_sha256": config, "source_hashes": hashes}


def iou(left, right):
    intersection = max(0, min(left["end"], right["end"]) - max(left["start"], right["start"]))
    union = max(left["end"], right["end"]) - min(left["start"], right["start"])
    return intersection / union


def summarize_spans(expected, predicted, parents):
    scores = {}
    for category in ("all", *TOPICS):
        reference = {key: [span for span in rows if category == "all" or span["label"] == category]
                     for key, rows in expected.items()}
        found = {key: [span for span in rows if category == "all" or span["label"] == category]
                 for key, rows in predicted.items()}
        parent_list = [span for rows in parents.values() for span in rows
                       if category == "all" or span["label"] == category]
        predicted_list = [span for rows in found.values() for span in rows]
        exact = span_metrics(reference, found, 1)[0]
        overlap = span_metrics(reference, found, .5)[0]
        count = sum(len(rows) for rows in reference.values())
        ious = {key: {i: iou(rows[i], found[key][j]) for i, j in
                       match_spans(rows, found.get(key, []), 1e-12)} for key, rows in reference.items()}
        scores[category] = {
            "exact": exact, "iou_0_5": overlap,
            "mean_reference_iou": sum(sum(values.values()) for values in ious.values()) / count if count else None,
            "predicted_spans": len(predicted_list),
            "mean_evidence_code_points": mean(len(span["quote"]) for span in predicted_list)
            if predicted_list else None,
            "retained_full_clauses": sum(a == b for a, b in zip(parent_list, predicted_list, strict=True)),
        }
    return scores


def evaluate_profile(prepared, references, model, profile):
    external = {value: key for key, value in prepared[2].items()}
    points, parents = {}, {}

    def capture(item, aspects):
        supported = (aspects if profile == "stage_c" else
                     extract_pain_points(item, aspects, conservative=profile == "production"))
        key = external[item.record_id]
        parents[key], points[key] = aspects, supported
        return supported

    with patch("engine.discovery.pipeline.extract_pain_points", side_effect=capture):
        result = evaluate(prepared, references, model)
    expected = {key: label["pain_points"] for key, label in references["labels"].items()}
    result["span_diagnostics"] = summarize_spans(expected, points, parents)
    result["parent_complaints"] = parents
    result["pain_points"] = points
    return result


def run():
    model = LocalModel()
    classifier = verify_classifier(model)
    retrieval = verify_retrieval()
    baseline, baseline_hash = load(BASELINE)
    require(baseline_hash == BASELINE_HASH, "STAGE_C_BASELINE_CHANGED")
    packet, input_hash = load(PACKET / "development.json")
    references, reference_hash = load(PACKET / "development-references.json")
    require((input_hash, reference_hash) == (baseline["input_sha256"], baseline["reference_sha256"]),
            "DEVELOPMENT_INPUT_CHANGED")
    prepared = prepare(packet, "development")
    validate_references(references, prepared[3], prepared[4])
    profiles = {profile: evaluate_profile(prepared, references, model, profile)
                for profile in ("stage_c", "category_candidate", "production")}
    before, after = profiles["stage_c"], profiles["production"]
    saved = baseline["experiments"]["combined"]
    require(all(before[key] == saved[key] for key in ("model", "metrics", "per_query", "evidence")),
            "STAGE_C_REPLAY_MISMATCH")
    require(evaluate(prepared, references, model)["metrics"] == after["metrics"], "PRODUCTION_MISMATCH")
    exact = after["metrics"]["spans"]["exact"]["recall"]
    overlap = after["metrics"]["spans"]["iou_0_5"]["recall"]
    metrics, audit = after["metrics"], after["evidence"]
    pinned_ranks = {key: case["hits"][0] for key, case in before["per_query"].items()
                    if case["mode"] == "all_feedback" and case["hits"] and case["hits"][0] in case["relevant"]}
    gates = {
        "exact_at_least_3_of_11": exact["numerator"] >= 3 and exact["denominator"] == 11,
        "iou_at_least_8_of_11": overlap["numerator"] >= 8 and overlap["denominator"] == 11,
        "sentiment_preserved": before["sentiment_predictions"] == after["sentiment_predictions"] and
        metrics["sentiment"]["accuracy"]["numerator"] == 16,
        "complaints_preserved": before["parent_complaints"] == after["parent_complaints"] and
        metrics["complaints"]["micro"]["recall"]["numerator"] == 11 and not after["complaint_errors"],
        "zero_complaint_false_positives": metrics["complaint_false_positive_controls"] == 0,
        "eligible_pairs": after["ceilings"]["all"]["eligible_pairs"] == 12,
        "mechanical_evidence": audit["mechanical"]["value"] == 1,
        "all_feedback_rank_one": len(pinned_ranks) == 2 and all(
            after["per_query"][key]["hits"][:1] == [record] for key, record in pinned_ranks.items()),
        "correct_empty": metrics["retrieval"]["all"]["correct_empty"]["value"] == 1,
        "zero_execution_failures": metrics["retrieval_failures"] == after["record_failures"] == 0,
        "no_unsupported_evidence_or_hypotheses": not any(audit[key] for key in
            ("unmatched_complaint_aspects", "unadjudicated_factor_citations", "unadjudicated_hypotheses")),
    }
    hashes = {name: source_hash(name) for name in
              ("engine/classification/pain_points.py", "engine/discovery/pipeline.py")}
    return {"baseline_sha256": baseline_hash, "input_sha256": input_hash, "reference_sha256": reference_hash,
            "classifier_fingerprints": classifier, "retrieval_fingerprints": retrieval,
            "evidence_code_sha256": hash_json(hashes), "evidence_sources": hashes,
            "evidence_configuration_sha256": evidence_fingerprint(),
            "retrieval_cases_identical": before["per_query"] == after["per_query"],
            "profiles": profiles, "gates": gates}


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    output = args.output.resolve()
    require(output.is_relative_to(ROOT / "artifacts/stage_d"), "INVALID_STAGE_D_OUTPUT_DIRECTORY")
    report = run()
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x", encoding="utf-8") as stream:
        json.dump(report, stream, indent=2, allow_nan=False)
        stream.write("\n")
    print(output)
    return int(not all(report["gates"].values()))


if __name__ == "__main__":
    raise SystemExit(main())
