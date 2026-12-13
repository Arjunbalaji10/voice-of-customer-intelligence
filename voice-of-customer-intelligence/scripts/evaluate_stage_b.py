"""Run Stage B ablations on Stage A development inputs only."""
from argparse import ArgumentParser
from collections import Counter
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
from statistics import median
import sys
from time import perf_counter
import tracemalloc

ROOT = Path(__file__).resolve().parents[1]
if __name__ == "__main__":
    sys.path.insert(0, str(ROOT))

from engine.discovery import retrieval
from engine.discovery.pipeline import cosine, run_pipeline, semantic_search
from engine.discovery.search import EXACT_WORD, NO_SHOW_QUERY, exact_word_hits, rank_snapshot, search_snapshot, validate_snapshot
from engine.evaluation.dataset import require, valid_span
from engine.evaluation.metrics import ratio
from scripts.evaluate_stage_a import AS_OF, K, PACKET, SOURCE_FILES, compare, load, prepare, score, validate_references

BASELINE = ROOT / "artifacts/stage_a/development-baseline-v1.json"
BASELINE_SHA = "5503ef3ad884f941ffb7dd3cfd2ae1dac2e6ad17e8e4d4e8c03a64f8cc187563"
PROFILES = {
    "legacy": None,
    "phrase_literal": {"semantic": False, "normalize_words": False, "full_feedback": False},
    "phrase_permissive": {"semantic": False, "full_feedback": False, "reject_weak": False},
    "phrase_normalized": {"semantic": False, "full_feedback": False},
    "hybrid_aspect": {"full_feedback": False},
    "hybrid_full": {},
}


def semantic_query(query):
    return "no-show late arrival" if NO_SHOW_QUERY.fullmatch(query) else query


def legacy_search(report, query, complaints_only):
    validate_snapshot(report)
    hits = semantic_search(report, semantic_query(query), complaints_only=complaints_only)
    return ([{**hit, "method": "semantic"} for hit in hits] or
            exact_word_hits(report["analysis"]["records"], query, complaints_only))


def evaluate_search(report, queries, ids, profile):
    external = {value: key for key, value in ids.items()}
    results = {}
    for key, query in queries.items():
        text, complaints_only = query["query"], query["complaints_only"]
        try:
            if profile == "legacy":
                hits = legacy_search(report, text, complaints_only)
            elif profile == "hybrid_full":
                hits = search_snapshot({"report": report, "query": text, "complaints_only": complaints_only})["hits"]
            else:
                model = validate_snapshot(report)
                hits = rank_snapshot(report, model, text, complaints_only, **PROFILES[profile])
            results[key] = {"hits": [{**hit, "external_id": external.get(hit["record_id"])} for hit in hits],
                            "error": False}
        except (ValueError, KeyError, TypeError):
            results[key] = {"hits": [], "error": True}
    return results


def legacy_losses(records, queries, relevance, result, model, ids):
    by_key = {key: records.get(value) for key, value in ids.items()}
    traces = {}
    for key, query in queries.items():
        relevant = relevance[key]
        eligible = {item for item in relevant if by_key[item] is not None and
                    (not query["complaints_only"] or by_key[item]["complaints"]["aspects"])}
        exact_query = query["query"].strip()
        vector = model.embed(semantic_query(exact_query))
        hits = result[key]["hits"]
        top = {hit["external_id"] for hit in hits[:K]}
        exact_active = (not any(hit["method"] == "semantic" for hit in hits) and
                        EXACT_WORD.fullmatch(exact_query) and len(exact_query) >= 3)
        losses = Counter()
        scores = {}
        for item in sorted(eligible):
            row = by_key[item]
            similarity = cosine(vector, row["embedding"])
            scores[item] = similarity
            literal_match = exact_active and any(
                hit["record_id"] == row["record_id"] for hit in exact_word_hits([row], exact_query, False))
            if item in top:
                losses["top_five_hits"] += 1
            elif literal_match or (any(vector) and any(row["embedding"]) and similarity >= retrieval.SEMANTIC_MIN):
                losses["rank_excluded"] += 1
            elif not any(vector) or not any(row["embedding"]):
                losses["candidate_generation_excluded"] += 1
            else:
                losses["threshold_rejected"] += 1
        traces[key] = {"reference_relevant": len(relevant), "eligible_relevant": len(eligible),
                       "eligibility_excluded": sum(by_key[item] is not None for item in relevant if item not in eligible),
                       "prediction_missing": sum(by_key[item] is None for item in relevant),
                       **{name: losses[name] for name in ("candidate_generation_excluded", "threshold_rejected",
                                                         "rank_excluded", "top_five_hits")},
                       "eligible_cosines": scores, "reference_ceiling_slots": min(K, len(relevant)),
                       "classifier_ceiling_slots": min(K, len(eligible)), "scored_slots": K if relevant else 0}
    return traces


def benchmark(report, queries, ids, profile):
    seconds = []
    for _ in range(3):
        start = perf_counter()
        evaluate_search(report, queries, ids, profile)
        seconds.append(perf_counter() - start)
    tracemalloc.start()
    try:
        evaluate_search(report, queries, ids, profile)
        peak = tracemalloc.get_traced_memory()[1]
    finally:
        tracemalloc.stop()
    return {"search_batch_seconds_median": median(seconds), "search_batch_seconds_samples": seconds,
            "search_peak_traced_bytes": peak}


def run():
    baseline, baseline_hash = load(BASELINE)
    require(baseline_hash == BASELINE_SHA, "DEVELOPMENT_BASELINE_HASH_MISMATCH")
    for name, expected in baseline["source_hashes"].items():
        if name == "engine/discovery/search.py":
            continue
        require(sha256((ROOT / name).read_bytes()).hexdigest() == expected, "BASELINE_SOURCE_HASH_MISMATCH")
    packet, input_hash = load(PACKET / "development.json")
    references, reference_hash = load(PACKET / "development-references.json")
    require((input_hash, reference_hash) == (baseline["input_sha256"], baseline["reference_sha256"]),
            "DEVELOPMENT_INPUT_HASH_MISMATCH")
    prepared = prepare(packet, "development")
    source, raw, ids, texts, queries = prepared
    require((source, AS_OF.isoformat(), K, sys.version.split()[0]) ==
            (baseline["source"], baseline["as_of"], baseline["k"], baseline["python"]),
            "DEVELOPMENT_CONFIG_MISMATCH")
    validate_references(references, texts, queries)
    start = perf_counter()
    report = run_pipeline(BytesIO(raw), source=source, as_of=AS_OF)
    pipeline_seconds = perf_counter() - start
    rows = {row["record_id"]: row for row in report["analysis"]["records"]}
    records = {key: {"sentiment": rows[rid]["sentiment"]["sentiment"],
                     "complaints": rows[rid]["complaints"]["topic_ids"] if
                     rows[rid]["complaints"]["topic_ids"] != ["unknown"] else [],
                     "pain_points": rows[rid]["pain_points"]} for key, rid in ids.items() if rid in rows}
    errors = len(report["analysis"]["errors"])
    require(report["analysis"]["model"] == baseline["model"], "BASELINE_MODEL_MISMATCH")

    config = {"revision": "retrieval-stage-b-v1", "semantic_minimum": retrieval.SEMANTIC_MIN,
              "lexical_coverage": retrieval.LEXICAL_COVERAGE, "lexical_minimum_shared": retrieval.LEXICAL_MIN_SHARED,
              "lexical_coverage_weight": retrieval.LEXICAL_COVERAGE_WEIGHT, "semantic_weight": retrieval.SEMANTIC_WEIGHT,
              "limit": retrieval.LIMIT, "word_groups": retrieval.WORD_GROUPS,
              "function_words": sorted(retrieval.FUNCTION_WORDS), "profiles": PROFILES}
    source_hashes = {path: sha256((ROOT / path).read_bytes()).hexdigest() for path in
                     (*SOURCE_FILES, "engine/discovery/retrieval.py", "scripts/evaluate_stage_b.py")}
    model = validate_snapshot(report)
    experiments = {}
    results = {}
    for profile in PROFILES:
        found = evaluate_search(report, queries, ids, profile)
        results[profile] = found
        checks = [valid_span(span, texts[key]) for key, row in records.items() for span in row["pain_points"]]
        checks.extend(hit["external_id"] in texts and bool(hit["quote"]) and
                      hit["quote"] in texts[hit["external_id"]] for result in found.values() for hit in result["hits"])
        experiments[profile] = {"metrics": score({"records": records, "queries": found}, references, queries),
                                "evidence_integrity": ratio(sum(checks), len(checks)),
                                "timing": benchmark(report, queries, ids, profile)}
    require(experiments["legacy"]["metrics"] == baseline["metrics"], "LEGACY_REPRODUCTION_MISMATCH")
    traces = legacy_losses(rows, queries, references["relevance"], results["legacy"], model, ids)
    groups = {"all": queries, "complaints_only": [k for k, q in queries.items() if q["complaints_only"]],
              "all_feedback": [k for k, q in queries.items() if not q["complaints_only"]]}
    totals = {mode: {field: sum(traces[k][field] for k in keys) for field in
                     ("reference_relevant", "eligible_relevant", "eligibility_excluded", "prediction_missing",
                      "candidate_generation_excluded", "threshold_rejected", "rank_excluded",
                      "top_five_hits", "reference_ceiling_slots", "classifier_ceiling_slots", "scored_slots")}
              for mode, keys in groups.items()}
    final = {**baseline, "metrics": experiments["hybrid_full"]["metrics"],
             "record_failures": errors, "evidence_integrity": experiments["hybrid_full"]["evidence_integrity"],
             "source_hashes": source_hashes}
    stage_a_sources = {name: source_hashes[name] for name in SOURCE_FILES}
    final["source_lock"] = sha256(json.dumps(stage_a_sources, sort_keys=True).encode()).hexdigest()
    code_hashes = {name: source_hashes[name] for name in ("engine/discovery/search.py", "engine/discovery/retrieval.py")}
    return {"baseline_sha256": baseline_hash, "candidate": final, "config": config,
            "candidate_retrieval_code_sha256": sha256(json.dumps(code_hashes, sort_keys=True).encode()).hexdigest(),
            "configuration_sha256": sha256(json.dumps(config, sort_keys=True).encode()).hexdigest(),
            "legacy_losses": totals, "legacy_per_query": traces, "experiments": experiments,
            "per_query_returned_ids": {profile: {key: [hit["external_id"] for hit in result["hits"]]
                                                  for key, result in rows.items()}
                                       for profile, rows in results.items()}, "pipeline_seconds": pipeline_seconds,
            "comparison": compare(baseline, final, "retrieval-only")}


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, required=True)
    args = parser.parse_args()
    output = args.output.resolve()
    require(output.is_relative_to(ROOT / "artifacts/stage_b"), "INVALID_STAGE_B_OUTPUT_DIRECTORY")
    report = run()
    output.parent.mkdir(parents=True, exist_ok=True)
    with output.open("x", encoding="utf-8") as stream:
        json.dump(report, stream, indent=2, allow_nan=False)
        stream.write("\n")
    print(output)
    return int(not report["comparison"]["passed"])


if __name__ == "__main__":
    raise SystemExit(main())
