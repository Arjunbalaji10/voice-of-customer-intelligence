"""Compare classification ablations on the pinned Stage A development split."""
from argparse import ArgumentParser
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import sys
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
if __name__ == "__main__":
    sys.path.insert(0, str(ROOT))

from engine.classification.context import context_fingerprint, contextual_complaints
from engine.classification.local_model import LocalModel, StageBLocalModel, TOPICS
from engine.discovery import retrieval
from engine.discovery.pipeline import run_pipeline
from engine.evaluation.dataset import require, valid_span
from engine.evaluation.metrics import ratio
from scripts.evaluate_stage_a import AS_OF, K, PACKET, load, prepare, score, validate_references
from scripts.evaluate_stage_b import PROFILES as RETRIEVAL_PROFILES, evaluate_search

BASELINE = ROOT / "artifacts/stage_b/development-validated.json"
BASELINE_HASH = "3f54bcbac81487f3688f93ce850b6e2858e559656d53159293b8592951533969"
RETRIEVAL_CODE = "60b5c3c1294d831b356401c612be8fc02e4439de3dbd951ace84b93797d3a542"
RETRIEVAL_CONFIG = "35afcce51b121b0fcea4652c2e9647c67d83c942f3ae3767740712a1923c10f9"


def hash_json(value):
    return sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()


def source_hash(name):
    return sha256((ROOT / name).read_bytes()).hexdigest()


def verify_retrieval():
    sources = {name: source_hash(name) for name in ("engine/discovery/search.py", "engine/discovery/retrieval.py")}
    config = {"revision": "retrieval-stage-b-v1", "semantic_minimum": retrieval.SEMANTIC_MIN,
              "lexical_coverage": retrieval.LEXICAL_COVERAGE, "lexical_minimum_shared": retrieval.LEXICAL_MIN_SHARED,
              "lexical_coverage_weight": retrieval.LEXICAL_COVERAGE_WEIGHT, "semantic_weight": retrieval.SEMANTIC_WEIGHT,
              "limit": retrieval.LIMIT, "word_groups": retrieval.WORD_GROUPS,
              "function_words": sorted(retrieval.FUNCTION_WORDS), "profiles": RETRIEVAL_PROFILES}
    code_hash, config_hash = hash_json(sources), hash_json(config)
    require((code_hash, config_hash) == (RETRIEVAL_CODE, RETRIEVAL_CONFIG), "STAGE_B_RETRIEVAL_CHANGED")
    return {"code_sha256": code_hash, "configuration_sha256": config_hash, "source_hashes": sources}


class SentimentOnly(LocalModel):
    def classify_complaints(self, item):
        # The legacy complaint gate must retain legacy sentiment in this ablation.
        return StageBLocalModel().classify_complaints(item)


class ComplaintOnly(StageBLocalModel):
    def classify_complaints(self, item):
        return contextual_complaints(item, multiple=False)


class MultiCategory(ComplaintOnly):
    def classify_complaints(self, item):
        return contextual_complaints(item)


EXPERIMENTS = {
    "stage_b": StageBLocalModel,
    "sentiment_only": SentimentOnly,
    "complaint_only": ComplaintOnly,
    "multi_category": MultiCategory,
    "combined": LocalModel,
}


def evidence_audit(report, records, searches, texts, labels, external):
    checks, unsupported = [], []
    for key, row in records.items():
        for i, span in enumerate(row["pain_points"]):
            valid = span["label"] in TOPICS.keys() | {"unknown"} and valid_span(span, texts[key])
            checks.append(valid)
            reference = labels[key]["pain_points"]
            if not valid or not any(span["label"] == expected["label"] and
                                    max(span["start"], expected["start"]) < min(span["end"], expected["end"])
                                    for expected in reference):
                unsupported.append({"record": key, "aspect": i, "category": span["label"]})
    for result in searches.values():
        checks.extend(hit["external_id"] in texts and bool(hit["quote"]) and
                      hit["quote"] in texts[hit["external_id"]] for hit in result["hits"])
    factors = []
    hypotheses = []
    for issue in report["discovery"]["root_cause"]["issues"]:
        for factor in issue["factors"]:
            for span in factor["evidence"]:
                key = external.get(span["record_id"])
                checks.append(key in texts and valid_span(span, texts[key]) and span["issue_id"] == issue["issue_id"])
                factors.append(factor["category"])
        hypotheses.extend(hypothesis["hypothesis_id"] for hypothesis in issue["hypotheses"])
    return {"mechanical": ratio(sum(checks), len(checks)), "unmatched_complaint_aspects": unsupported,
            "unadjudicated_factor_citations": factors, "unadjudicated_hypotheses": hypotheses}


def evaluate(prepared, references, model):
    source, raw, ids, texts, queries = prepared
    report = run_pipeline(BytesIO(raw), source=source, as_of=AS_OF, model=model)
    external = {value: key for key, value in ids.items()}
    rows = {external[row["record_id"]]: row for row in report["analysis"]["records"]}
    records = {key: {"sentiment": row["sentiment"]["sentiment"],
                     "complaints": [topic for topic in row["complaints"]["topic_ids"] if topic in TOPICS],
                     "pain_points": row["pain_points"]} for key, row in rows.items()}
    if type(model) is LocalModel:
        searches = evaluate_search(report, queries, ids, "hybrid_full")
    else:
        # Replace only the instantiated classifier in this isolated replay so
        # Stage B provenance validation still checks the matching model outputs.
        with patch("engine.discovery.search.LocalModel", return_value=model):
            searches = evaluate_search(report, queries, ids, "hybrid_full")
    relevance, labels = references["relevance"], references["labels"]
    metrics = score({"records": records, "queries": searches}, references, queries)
    per_query = {}
    for key, query in queries.items():
        relevant = relevance[key]
        eligible = [record for record in relevant if record in records and
                    (not query["complaints_only"] or records[record]["pain_points"])]
        per_query[key] = {"mode": "complaints_only" if query["complaints_only"] else "all_feedback",
                          "relevant": relevant, "eligible": eligible,
                          "hits": [hit["external_id"] for hit in searches[key]["hits"]],
                          "error": searches[key]["error"]}
    ceilings = {}
    for mode in ("all", "complaints_only", "all_feedback"):
        cases = [case for case in per_query.values() if mode == "all" or case["mode"] == mode]
        denominator = K * sum(bool(case["relevant"]) for case in cases)
        ceilings[mode] = {
            "relevant_pairs": sum(len(case["relevant"]) for case in cases),
            "eligible_pairs": sum(len(case["eligible"]) for case in cases),
            "reference": ratio(sum(min(K, len(case["relevant"])) for case in cases), denominator),
            "classifier": ratio(sum(min(K, len(case["eligible"])) for case in cases), denominator),
        }
    errors = {}
    for key, label in labels.items():
        found = set(records.get(key, {}).get("complaints", ()))
        expected = set(label["complaints"])
        if found != expected:
            errors[key] = {"missed": sorted(expected - found), "unexpected": sorted(found - expected)}
    return {"metrics": metrics, "model": model.metadata(), "per_query": per_query,
            "ceilings": ceilings, "complaint_errors": errors,
            "sentiment_predictions": {key: row["sentiment"] for key, row in records.items()},
            "evidence": evidence_audit(report, records, searches, texts, labels, external),
            "record_failures": len(report["analysis"]["errors"])}


def run():
    fingerprints = verify_retrieval()
    baseline, baseline_hash = load(BASELINE)
    require(baseline_hash == BASELINE_HASH, "STAGE_B_BASELINE_CHANGED")
    saved = baseline["candidate"]
    for name, expected in saved["source_hashes"].items():
        if name != "engine/classification/local_model.py":
            require(source_hash(name) == expected, "PROTECTED_STAGE_B_SOURCE_CHANGED")
    packet, input_hash = load(PACKET / "development.json")
    references, reference_hash = load(PACKET / "development-references.json")
    require((input_hash, reference_hash) == (saved["input_sha256"], saved["reference_sha256"]),
            "DEVELOPMENT_INPUT_CHANGED")
    prepared = prepare(packet, "development")
    require((prepared[0], AS_OF.isoformat(), K, sys.version.split()[0]) ==
            (saved["source"], saved["as_of"], saved["k"], saved["python"]), "DEVELOPMENT_CONFIG_CHANGED")
    validate_references(references, prepared[3], prepared[4])
    experiments = {name: evaluate(prepared, references, model()) for name, model in EXPERIMENTS.items()}
    before, candidate = experiments["stage_b"], experiments["combined"]
    require(before["metrics"] == saved["metrics"] and before["model"] == saved["model"],
            "STAGE_B_REPLAY_MISMATCH")
    require(all(case["hits"] == baseline["per_query_returned_ids"]["hybrid_full"][key]
                for key, case in before["per_query"].items()), "STAGE_B_RANKS_CHANGED")
    metrics = candidate["metrics"]
    evidence = candidate["evidence"]
    previous_first_hits = {key: case["hits"][0] for key, case in before["per_query"].items()
                           if case["hits"] and case["hits"][0] in case["relevant"]}
    gates = {
        "sentiment_accuracy": metrics["sentiment"]["accuracy"]["value"] >= .5,
        "complaint_macro_f1": metrics["complaints"]["macro"]["f1"]["value"] >= .6,
        "complaint_micro_recall": metrics["complaints"]["micro"]["recall"]["value"] >= 7 / 11,
        "mixed_recall": metrics["sentiment"]["per_class"]["mixed"]["recall"]["value"] >= 2 / 3,
        "eligible_pairs": candidate["ceilings"]["all"]["eligible_pairs"] >= 8,
        "previous_rank_one_preserved": all(candidate["per_query"][key]["hits"][:1] == [record]
                                          for key, record in previous_first_hits.items()),
        "expected_empty": metrics["retrieval"]["all"]["correct_empty"]["value"] == 1,
        "retrieval_execution": metrics["retrieval_failures"] == candidate["record_failures"] == 0,
        "complaint_free_controls": metrics["complaint_false_positive_controls"] == 0,
        "mechanical_evidence": evidence["mechanical"]["value"] == 1,
        "no_unsupported_evidence_or_hypotheses": not any(evidence[key] for key in
            ("unmatched_complaint_aspects", "unadjudicated_factor_citations", "unadjudicated_hypotheses")),
    }
    code = {name: source_hash(name) for name in
            ("engine/classification/context.py", "engine/classification/local_model.py")}
    return {"baseline_sha256": baseline_hash, "input_sha256": input_hash, "reference_sha256": reference_hash,
            "retrieval_fingerprints": fingerprints, "classifier_source_hashes": code,
            "classifier_code_sha256": hash_json(code), "context_configuration_sha256": context_fingerprint(),
            "classifier_configuration_sha256": candidate["model"]["configuration_hash"],
            "experiments": experiments, "gates": gates}


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    output = parser.parse_args().output.resolve()
    require(output.is_relative_to(ROOT / "artifacts/stage_c"), "INVALID_STAGE_C_OUTPUT_DIRECTORY")
    report = run()
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x", encoding="utf-8") as stream:
        json.dump(report, stream, indent=2, allow_nan=False)
        stream.write("\n")
    print(output)
    return int(not all(report["gates"].values()))


if __name__ == "__main__":
    raise SystemExit(main())
