"""Reproduce Stage D and compare complaint-search ablations on development inputs."""
from argparse import ArgumentParser
from io import BytesIO
import json
from pathlib import Path
from statistics import median
import sys
from time import perf_counter
import tracemalloc
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
if __name__ == "__main__":
    sys.path.insert(0, str(ROOT))

from engine.classification.local_model import LocalModel
from engine.classification.pain_points import evidence_fingerprint
from engine.discovery.complaint_retrieval import configuration_hash, query_intent, refine_complaints
from engine.discovery.pipeline import cosine, run_pipeline
from engine.discovery.retrieval import LEXICAL_COVERAGE, LEXICAL_MIN_SHARED, SEMANTIC_MIN, lexical_terms
from engine.discovery.search import NO_SHOW_QUERY, rank_snapshot, search_snapshot, validate_snapshot
from engine.evaluation.dataset import require
from engine.evaluation.metrics import mean, retrieval_case
from scripts.evaluate_stage_a import AS_OF, K, METRICS, PACKET, load, prepare, screen_packets, validate_references
from scripts.evaluate_stage_b import evaluate_search
from scripts.evaluate_stage_c import evaluate, hash_json, source_hash
from scripts.evaluate_stage_d import evaluate_profile, verify_classifier

BASELINE = ROOT / "artifacts/stage_d/development-validated.json"
BASELINE_HASH = "750e5c96fcf21f79ec9c5782ffe286b092338432b451bb398ebfa776b2fe9660"
SUPPLEMENT = ROOT / "fixtures/evaluation/stage_e/supplementary.json"
SUPPLEMENT_HASH = "85f6c94321c6997adb37ef4a4033d4ef1bca8d30fec091d07cb554863dc8c828"
EVIDENCE_CODE = "118dbc8fbe0c5113b04af31f7cb8329a3bb27a1624eb9d510bf52da5c883cf1c"
EVIDENCE_CONFIG = "2b75aaca8553b6bebee8e5dc1ac7442fb9869a56c189012d6f07d2b94d91c03a"
PROFILES = {
    "stage_d": None,
    "query_concepts": {"narrow": False, "fusion": False, "strict": False},
    "passage_views": {"narrow": True, "fusion": False, "strict": False},
    "fusion": {"narrow": True, "fusion": True, "strict": False},
    "rejection": {"narrow": False, "fusion": True, "strict": True},
    "combined": {"narrow": True, "fusion": True, "strict": True},
}


def bridge(profile):
    if profile == "combined":
        return search_snapshot

    def search(payload):
        report = payload["report"]
        model = validate_snapshot(report)
        query, complaints_only = payload["query"], payload["complaints_only"]
        hits = rank_snapshot(report, model, query, complaints_only)
        options = PROFILES[profile]
        if options is not None and complaints_only and not NO_SHOW_QUERY.fullmatch(query.strip()):
            hits = refine_complaints(report["analysis"]["records"], query, hits, **options)
        return {"hits": hits}

    return search


def make_snapshot(prepared):
    return run_pipeline(BytesIO(prepared[1]), source=prepared[0], as_of=AS_OF)


def search_batch(snapshot, prepared, profile):
    with patch("scripts.evaluate_stage_b.search_snapshot", side_effect=bridge(profile)):
        return evaluate_search(snapshot, prepared[4], prepared[2], "hybrid_full")


def summarize(searches, queries, relevance):
    cases = {}
    for key, result in searches.items():
        hits = [hit["external_id"] for hit in result["hits"]]
        cases[key] = {
            "hits": hits,
            "relevant": relevance[key],
            "off_reference_hits": [item for item in hits if item not in relevance[key]],
            "error": result["error"],
            "metrics": retrieval_case({"relevant_ids": relevance[key]}, result["hits"], K, result["error"]),
        }
    groups = {
        "all": list(queries),
        "complaints_only": [key for key, item in queries.items() if item["complaints_only"]],
        "all_feedback": [key for key, item in queries.items() if not item["complaints_only"]],
    }
    return {"cases": cases, "errors": sum(case["error"] for case in cases.values()),
            "metrics": {group: {name: mean([cases[key]["metrics"][name] for key in keys]) for name in METRICS}
                        for group, keys in groups.items()}}


def diagnostics(snapshot, prepared, relevance, scores):
    model = LocalModel()
    rows = {row["record_id"]: row for row in snapshot["analysis"]["records"]}
    traces = []
    for key, query in prepared[4].items():
        if not query["complaints_only"]:
            continue
        text = query["query"]
        terms = lexical_terms(text, normalize_words=True)
        semantic_text = "no-show late arrival" if NO_SHOW_QUERY.fullmatch(text) else text
        vector = model.embed(semantic_text)
        intent = query_intent(text)
        for record in relevance[key]:
            row = rows[prepared[2][record]]
            overlaps = [terms & lexical_terms(a["quote"], normalize_words=True)
                        for a in row["complaints"]["aspects"]]
            narrow = [terms & lexical_terms(a["quote"], normalize_words=True) for a in row["pain_points"]]
            best = max(overlaps, key=lambda hits: (len(hits), sorted(hits)), default=set())
            cosine_value = cosine(vector, row["embedding"])
            hits = scores["cases"][key]["hits"]
            traces.append({
                "query": key, "record": record, "eligible": bool(row["complaints"]["aspects"]),
                "normalized_terms": sorted(terms),
                "topic_vocabulary": sorted(set(model.topics.tokenize(semantic_text)) & model.topics.vocab),
                "query_has_topic_component": any(vector[:7]), "record_has_topic_component": any(row["embedding"][:7]),
                "full_clause_overlap": sorted(best),
                "narrow_overlap": sorted(max(narrow, key=lambda hits: (len(hits), sorted(hits)), default=set())),
                "lexical_coverage": len(best) / len(terms) if terms else 0,
                "lexical_pass": len(best) >= LEXICAL_MIN_SHARED and len(best) / len(terms) >= LEXICAL_COVERAGE,
                "cosine": cosine_value, "semantic_pass": cosine_value >= SEMANTIC_MIN,
                "stage_d_rank": hits.index(record) + 1 if record in hits else None,
                "stage_e_query_issues": {category: sorted(concepts) for category, concepts in intent.issues.items()}
                if intent else {},
                "stage_e_query_entities": sorted(intent.entities) if intent else [],
            })
    return traces


def benchmark(snapshot, prepared, profile):
    search = bridge(profile)
    queries = [{"report": snapshot, "query": row["query"], "complaints_only": row["complaints_only"]}
               for row in prepared[4].values()]
    for query in queries:
        search(query)
    samples, query_samples = [], []
    for _ in range(3):
        start = perf_counter()
        for query in queries:
            query_start = perf_counter()
            search(query)
            query_samples.append(perf_counter() - query_start)
        samples.append(perf_counter() - start)
    tracemalloc.start()
    try:
        for query in queries:
            search(query)
        peak = tracemalloc.get_traced_memory()[1]
    finally:
        tracemalloc.stop()
    return {"batch_seconds": samples, "median_batch_seconds": median(samples),
            "median_query_seconds": median(query_samples),
            "query_count": len(queries), "peak_traced_bytes": peak}


def run():
    baseline, baseline_hash = load(BASELINE)
    require(baseline_hash == BASELINE_HASH, "STAGE_D_BASELINE_CHANGED")
    saved = baseline["profiles"]["production"]
    model = LocalModel()
    classifier = verify_classifier(model)
    evidence_files = {key: source_hash(key) for key in baseline["evidence_sources"]}
    require((hash_json(evidence_files), evidence_fingerprint()) == (EVIDENCE_CODE, EVIDENCE_CONFIG),
            "STAGE_D_EVIDENCE_CHANGED")
    original, input_hash = load(PACKET / "development.json")
    references, reference_hash = load(PACKET / "development-references.json")
    require((input_hash, reference_hash) == (baseline["input_sha256"], baseline["reference_sha256"]),
            "DEVELOPMENT_INPUT_CHANGED")
    supplement, supplement_hash = load(SUPPLEMENT)
    require(supplement_hash == SUPPLEMENT_HASH, "SUPPLEMENT_CHANGED")
    screening = screen_packets({"development": original, "supplementary-development": supplement})
    require(not screening["flags"], "SUPPLEMENT_LEAKAGE_SCREEN_FAILED")

    split_packets = {"original": (original, references["relevance"]),
                     "supplementary": ({"split": supplement["split"], "records": supplement["records"], "queries": [
                         {k: v for k, v in query.items() if k != "relevant_ids"} for query in supplement["queries"]]},
                         {q["id"]: q["relevant_ids"] for q in supplement["queries"]})}
    experiments, timing = {}, {}
    for split, (packet, relevance) in split_packets.items():
        prepared = prepare(packet, packet["split"])
        snapshot = make_snapshot(prepared)
        if split == "original":
            validate_references(references, prepared[3], prepared[4])
            original_prepared = prepared
            original_snapshot = snapshot
        else:
            rows = {record["record_id"]: record for record in snapshot["analysis"]["records"]}
            for key, ids in relevance.items():
                require(len(ids) == len(set(ids)) and all(rid in prepared[2] and
                        (not prepared[4][key]["complaints_only"] or
                         rows[prepared[2][rid]]["complaints"]["aspects"]) for rid in ids),
                        "INVALID_SUPPLEMENTARY_REFERENCE")
        experiments[split] = {profile: summarize(search_batch(snapshot, prepared, profile), prepared[4], relevance)
                              for profile in PROFILES}
        timing[split] = {profile: benchmark(snapshot, prepared, profile) for profile in ("stage_d", "combined")}

    before, candidate = (experiments["original"][key] for key in ("stage_d", "combined"))
    require(before["metrics"] == saved["metrics"]["retrieval"] and all(
        result["hits"] == saved["per_query"][key]["hits"] for key, result in before["cases"].items()),
        "STAGE_D_REPLAY_MISMATCH")
    final = evaluate_profile(original_prepared, references, model, "production")
    expected = candidate["metrics"]["all"]
    require(final["metrics"]["retrieval"] == candidate["metrics"], "PRODUCTION_MISMATCH")
    gates = {
        "strict_precision_at_least_8_slots": sum(case["metrics"]["precision"]["numerator"] for case in
                                                 candidate["cases"].values()) >= 8,
        "complaints_top_five_at_least_6": sum(case["metrics"]["precision"]["numerator"] for key, case in
            candidate["cases"].items() if original_prepared[4][key]["complaints_only"]) >= 6,
        "macro_recall_at_least_70_percent": expected["recall"]["value"] >= .7,
        "mrr_at_least_0_60": expected["reciprocal_rank"]["value"] >= .6,
        "preserve_all_feedback_rank_one": all(candidate["cases"][key]["hits"][:1] == case["hits"][:1]
            for key, case in before["cases"].items() if not original_prepared[4][key]["complaints_only"]),
        "correct_empty_4_of_4": expected["correct_empty"]["value"] == 1 and expected["correct_empty"]["denominator"] == 4,
        "zero_execution_failures": candidate["errors"] == final["record_failures"] == 0,
        "preserve_16_sentiment_decisions": final["sentiment_predictions"] == saved["sentiment_predictions"],
        "preserve_11_complaints_and_6_controls": final["parent_complaints"] == saved["parent_complaints"]
            and final["metrics"]["complaints"] == saved["metrics"]["complaints"]
            and final["metrics"]["complaint_false_positive_controls"] == 0,
        "preserve_12_eligible_pairs": final["ceilings"] == saved["ceilings"],
        "preserve_pain_points": final["pain_points"] == saved["pain_points"] and
            final["metrics"]["spans"] == saved["metrics"]["spans"],
        "mechanical_integrity": final["evidence"]["mechanical"]["value"] == 1,
        "preserve_factor_inference": not final["evidence"]["unadjudicated_factor_citations"]
            and not final["evidence"]["unadjudicated_hypotheses"],
    }
    code = {name: source_hash(name) for name in ("engine/discovery/search.py", "engine/discovery/retrieval.py",
                                                "engine/discovery/complaint_retrieval.py")}
    return {"baseline_sha256": baseline_hash, "development_input_sha256": input_hash,
            "development_reference_sha256": reference_hash, "supplement_sha256": supplement_hash,
            "supplement_screen": screening, "baseline_diagnostics": diagnostics(
                original_snapshot, original_prepared, references["relevance"], before),
            "experiments": experiments, "timing": timing, "production": final, "gates": gates,
            "classifier": classifier, "evidence_code_sha256": EVIDENCE_CODE,
            "evidence_configuration_sha256": EVIDENCE_CONFIG,
            "candidate_sources": code, "candidate_code_sha256": hash_json(code),
            "candidate_configuration_sha256": configuration_hash()}


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--output", required=True, type=Path)
    args = parser.parse_args()
    output = args.output.resolve()
    require(output.is_relative_to(ROOT / "artifacts/stage_e"), "INVALID_STAGE_E_OUTPUT_DIRECTORY")
    report = run()
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x", encoding="utf-8") as stream:
        json.dump(report, stream, indent=2, allow_nan=False)
        stream.write("\n")
    print(output)


if __name__ == "__main__":
    raise SystemExit(main())
