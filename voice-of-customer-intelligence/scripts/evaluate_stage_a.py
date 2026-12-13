"""Score Stage A sentiment, complaints, spans, and retrieval with the existing engine."""
import argparse
from collections import Counter
import csv
from datetime import datetime, timezone
from hashlib import sha256
from io import BytesIO, StringIO
from itertools import combinations
import json
from pathlib import Path
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
if __name__ == "__main__":
    sys.path.insert(0, str(ROOT))

from engine.classification.contracts import ModelInput
from engine.classification.local_model import TOPICS
from engine.discovery.pipeline import run_pipeline
from engine.discovery.search import search_snapshot
from engine.etl.feedback import digest
from engine.evaluation.dataset import CLASSES, require, valid_span
from engine.evaluation.metrics import mean, multilabel, ratio, retrieval_case, sentiment, span_metrics
from engine.ingestion.csv_import import ingest_csv
from scripts.screen_golden_draft import csv_rows, grams, normalized, refs

PACKET = ROOT / "fixtures/evaluation/stage_a"
FROZEN = ROOT / "fixtures/evaluation/golden_set"
AS_OF = datetime(2026, 12, 8, tzinfo=timezone.utc)
K = 5
FILES = {"development": "development.json", "holdout": "holdout-inputs.json"}
METRICS = ("precision", "recall", "reciprocal_rank", "correct_empty", "attainable_ceiling")
SOURCE_FILES = (
    "engine/classification/contracts.py", "engine/classification/local_model.py",
    "engine/discovery/pipeline.py", "engine/discovery/search.py", "engine/discovery/root_cause.py",
    "engine/etl/feedback.py", "engine/ingestion/csv_import.py", "engine/evaluation/metrics.py",
    "engine/evaluation/dataset.py", "scripts/evaluate_stage_a.py", "scripts/screen_golden_draft.py",
)


def load(path):
    raw = path.read_bytes()
    return json.loads(raw), sha256(raw).hexdigest()


def entries(packet):
    for field, text_key in (("records", "text"), ("queries", "query")):
        for entry in packet[field]:
            yield f"{packet['split']}:{field}:{entry['id']}", entry[text_key]


def screen(proposed, reference):
    def prepare(items):
        for key, text in items:
            value = normalized(text)
            yield key, value, re.sub(r"\d+", "0", value), grams(value)

    def compare(left, right):
        key, value, template, shingles = left
        other, candidate, other_template, other_grams = right
        score = len(shingles & other_grams) / max(1, len(shingles | other_grams))
        if value == candidate or template == other_template or score >= .55:
            flags.append({"left": key, "right": other,
                          "kind": "exact" if value == candidate else
                          "digit_template" if template == other_template else "near",
                          "jaccard": round(score, 4)})

    new = list(prepare(proposed))
    old = list(prepare(reference))
    flags = []
    for left, right in combinations(new, 2):
        compare(left, right)
    for left in new:
        for right in old:
            compare(left, right)
    return {"screened": len(new), "references": len(old), "flags": flags}


def screen_packets(packets):
    reference = list(refs())
    reference.extend(("frozen:record:" + row["external_record_id"], row["original_text"])
                     for row in csv_rows(FROZEN / "feedback.csv"))
    reference.extend(("frozen:query:" + row["query_id"], row["query"])
                     for row in load(FROZEN / "queries.json")[0])
    return screen([entry for packet in packets.values() for entry in entries(packet)], reference)


def indexed(rows):
    data = {row["id"]: row for row in rows}
    require(len(data) == len(rows) and all(isinstance(key, str) and key.strip() for key in data),
            "INVALID_OR_DUPLICATE_ID")
    return data


def prepare(packet, split):
    require(packet["split"] == split, "SPLIT_MISMATCH")
    records, queries = indexed(packet["records"]), indexed(packet["queries"])
    require(bool(records and queries), "EMPTY_PACKET")
    source = f"stage-a-v1-{split}"
    stream = StringIO(newline="")
    writer = csv.writer(stream, lineterminator="\n")
    writer.writerow(["external_record_id", "original_text", "source_created_at"])
    for key, row in records.items():
        require(row["text"].startswith("[SYNTHETIC] "), "SYNTHETIC_MARKER_REQUIRED")
        writer.writerow([key, row["text"], "2026-12-01T00:00:00Z"])
    for query in queries.values():
        require(set(query) == {"id", "query", "complaints_only"} and
                type(query["complaints_only"]) is bool and 0 < len(query["query"].strip()) <= 500,
                "INVALID_QUERY")
    raw = stream.getvalue().encode()
    ingested = ingest_csv(BytesIO(raw), source_id=source)
    require(ingested.counts() == {"inserted": len(records), "duplicate": 0, "rejected": 0},
            "INVALID_STAGE_A_CSV")
    ids = {key: digest(f"{source}:external:{key}") for key in records}
    texts = {row.feedback.external_record_id: ModelInput.from_normalized(
        ids[row.feedback.external_record_id], row.normalized_text).text for row in ingested.accepted}
    return source, raw, ids, texts, queries


def validate_references(references, texts, queries):
    labels, relevance = references["labels"], references["relevance"]
    require(set(labels) == set(texts) and set(relevance) == set(queries), "REFERENCE_IDS_MISMATCH")
    for key, label in labels.items():
        topics = label["complaints"]
        spans = label["pain_points"]
        require(label["sentiment"] in CLASSES and len(set(topics)) == len(topics) and
                set(topics) <= TOPICS.keys(), "INVALID_LABEL")
        require({span["label"] for span in spans} == set(topics) and
                all(valid_span(span, texts[key]) for span in spans) and
                len({(s["label"], s["start"], s["end"]) for s in spans}) == len(spans), "INVALID_SPAN")
    require({label["sentiment"] for label in labels.values()} == set(CLASSES) and
            {topic for label in labels.values() for topic in label["complaints"]} == set(TOPICS) and
            any(len(label["complaints"]) > 1 for label in labels.values()), "INSUFFICIENT_LABEL_COVERAGE")
    for key, ids in relevance.items():
        require(isinstance(ids, list) and len(ids) == len(set(ids)) and set(ids) <= texts.keys() and
                (not queries[key]["complaints_only"] or all(labels[r]["complaints"] for r in ids)),
                "INVALID_RELEVANCE")
    require({(queries[key]["complaints_only"], bool(ids)) for key, ids in relevance.items()} ==
            {(mode, nonempty) for mode in (True, False) for nonempty in (True, False)},
            "INSUFFICIENT_QUERY_COVERAGE")


def predict(prepared):
    source, raw, ids, texts, queries = prepared
    report = run_pipeline(BytesIO(raw), source=source, as_of=AS_OF)
    external = {value: key for key, value in ids.items()}
    records = {}
    checks = []
    for row in report["analysis"]["records"]:
        key = external[row["record_id"]]
        records[key] = {"sentiment": row["sentiment"]["sentiment"],
                        "complaints": [topic for topic in row["complaints"]["topic_ids"] if topic in TOPICS],
                        "pain_points": row["pain_points"]}
        checks.extend(valid_span(span, texts[key]) for span in row["pain_points"])
    results = {}
    for key, query in queries.items():
        try:
            hits = search_snapshot({"report": report, "query": query["query"],
                                    "complaints_only": query["complaints_only"]})["hits"]
        except (ValueError, KeyError, TypeError):
            results[key] = {"hits": [], "error": True}
            continue
        for hit in hits:
            hit["external_id"] = external.get(hit["record_id"])
            checks.append(hit["external_id"] in texts and bool(hit["quote"]) and
                          hit["quote"] in texts[hit["external_id"]])
        results[key] = {"hits": hits, "error": False}
    return {"records": records, "queries": results, "model": report["analysis"]["model"],
            "record_failures": len(report["analysis"]["errors"]), "integrity": ratio(sum(checks), len(checks))}


def score(predictions, references, queries):
    labels, relevance = references["labels"], references["relevance"]
    records = predictions["records"]

    def field(rows, name):
        return {key: row[name] for key, row in rows.items()}

    cases = {}
    for key, result in predictions["queries"].items():
        cases[key] = retrieval_case({"relevant_ids": relevance[key]}, result["hits"], K, result["error"])
    groups = {"all": list(queries),
              "complaints_only": [key for key in queries if queries[key]["complaints_only"]],
              "all_feedback": [key for key in queries if not queries[key]["complaints_only"]]}
    return {
        "sentiment": sentiment(field(labels, "sentiment"), field(records, "sentiment"), CLASSES),
        "complaints": multilabel(field(labels, "complaints"), field(records, "complaints"), TOPICS),
        "complaint_false_positive_controls": sum(not label["complaints"] and bool(records.get(key, {}).get("pain_points"))
                                                 for key, label in labels.items()),
        "spans": {name: span_metrics(field(labels, "pain_points"), field(records, "pain_points"), cutoff)[0]
                  for name, cutoff in (("iou_0_5", .5), ("exact", 1))},
        "retrieval": {name: {metric: mean([cases[key][metric] for key in keys]) for metric in METRICS}
                      for name, keys in groups.items()},
        "retrieval_failures": sum(result["error"] for result in predictions["queries"].values()),
        "cases": cases,
    }


def evaluate(args, packets, hashes):
    split = args.command
    source_hashes = {name: sha256((ROOT / name).read_bytes()).hexdigest() for name in SOURCE_FILES}
    source_lock = sha256(json.dumps(source_hashes, sort_keys=True).encode()).hexdigest()
    if split == "holdout":
        require(args.review_reference.strip() and args.candidate_lock.lower() == source_lock,
                "HOLDOUT_REVIEW_AND_CANDIDATE_LOCK_REQUIRED")
        reference_path = args.references.resolve()
        require(reference_path.is_relative_to(ROOT / "artifacts/stage_a/private"),
                "HOLDOUT_REFERENCES_REQUIRE_PRIVATE_DIRECTORY")
    else:
        reference_path = PACKET / "development-references.json"
    prepared = prepare(packets[split], split)
    references, reference_hash = load(reference_path)
    if split == "holdout":
        require(reference_hash == args.reference_hash.lower() and
                references.get("input_sha256") == hashes[split], "HOLDOUT_REFERENCE_HASH_MISMATCH")
    else:
        require(reference_hash == load(PACKET / "manifest.json")[0]["hashes"][reference_path.name],
                "STAGE_A_INPUT_HASH_MISMATCH")
    validate_references(references, prepared[3], prepared[4])
    predictions = predict(prepared)
    metrics = score(predictions, references, prepared[4])
    if split == "holdout":
        del metrics["cases"]
    report = {
        "schema": "stage-a-v1", "split": split, "input_sha256": hashes[split],
        "reference_sha256": reference_hash, "source": prepared[0], "as_of": AS_OF.isoformat(),
        "k": K, "span_iou": .5, "python": sys.version.split()[0],
        "source_hashes": source_hashes, "source_lock": source_lock,
        "model": predictions["model"], "metrics": metrics,
        "record_failures": predictions["record_failures"], "evidence_integrity": predictions["integrity"],
        "support": {"records": len(references["labels"]), "queries": len(references["relevance"]),
                    "sentiment": Counter(label["sentiment"] for label in references["labels"].values()),
                    "complaints": Counter(topic for label in references["labels"].values()
                                          for topic in label["complaints"])},
    }
    if split == "holdout":
        report.update(review_reference=args.review_reference, candidate_lock=args.candidate_lock.lower())
    return report


def compare(baseline, candidate, scope):
    for key in ("schema", "split", "input_sha256", "reference_sha256", "source", "as_of", "k",
                "span_iou", "python"):
        require(baseline[key] == candidate[key], "INCOMPARABLE_STAGE_A_REPORTS")
    require(baseline["schema"] == "stage-a-v1", "INCOMPARABLE_STAGE_A_REPORTS")
    for key in ("scripts/evaluate_stage_a.py", "engine/evaluation/metrics.py",
                "engine/evaluation/dataset.py", "scripts/screen_golden_draft.py"):
        require(baseline["source_hashes"][key] == candidate["source_hashes"][key],
                "INCOMPARABLE_SCORER")

    before, after = (report["metrics"] for report in (baseline, candidate))
    old, new = (metrics["retrieval"]["all"] for metrics in (before, after))
    deltas = {key: new[key]["value"] - old[key]["value"] for key in METRICS}
    gates = {
        "zero_execution_failures": candidate["record_failures"] == after["retrieval_failures"] == 0,
        "all_empty_queries_correct": new["correct_empty"]["value"] == 1,
        "evidence_integrity": candidate["evidence_integrity"]["value"] == 1,
        "zero_complaint_control_false_positives": after["complaint_false_positive_controls"] == 0,
    }
    if scope in ("retrieval-only", "combined"):
        gates.update(precision_improves=deltas["precision"] > 0,
                     recall_improves=deltas["recall"] > 0, mrr_maintained=deltas["reciprocal_rank"] >= 0)
    if scope in ("classification-only", "combined"):
        def improves(path, strictly=True):
            left, right = before, after
            for key in path:
                left, right = left[key], right[key]
            return right["value"] is not None and (
                left["value"] is None or right["value"] > left["value"] or
                (not strictly and right["value"] == left["value"]))

        gates.update(
            sentiment_accuracy_improves=improves(("sentiment", "accuracy")),
            mixed_recall_improves=improves(("sentiment", "per_class", "mixed", "recall")),
            complaint_macro_f1_improves=improves(("complaints", "macro", "f1")),
            complaint_recall_improves=improves(("complaints", "micro", "recall")),
            complaint_precision_maintained=improves(("complaints", "micro", "precision"), strictly=False),
            span_recall_maintained=improves(("spans", "iou_0_5", "recall"), strictly=False),
        )
    if scope == "classification-only":
        gates["retrieval_maintained"] = all(deltas[key] >= 0 for key in METRICS[:3])
    if scope == "retrieval-only":
        gates["classification_scores_identical"] = all(before[key] == after[key]
                                                        for key in ("sentiment", "complaints", "spans"))
    return {"split": baseline["split"], "scope": scope, "retrieval_deltas": deltas,
            "gates": gates, "passed": all(gates.values())}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("screen")
    comparison = commands.add_parser("compare")
    comparison.add_argument("baseline", type=Path)
    comparison.add_argument("candidate", type=Path)
    comparison.add_argument("--scope", choices=("retrieval-only", "classification-only", "combined"),
                            required=True)
    for split in FILES:
        command = commands.add_parser(split)
        command.add_argument("--output", type=Path, required=True)
        if split == "holdout":
            command.add_argument("--references", type=Path, required=True)
            command.add_argument("--reference-hash", required=True)
            command.add_argument("--review-reference", required=True)
            command.add_argument("--candidate-lock", required=True)
    args = parser.parse_args()
    try:
        if args.command == "compare":
            result = compare(load(args.baseline)[0], load(args.candidate)[0], args.scope)
            print(json.dumps(result, indent=2))
            return int(not result["passed"])
        packets, hashes = {}, {}
        manifest = load(PACKET / "manifest.json")[0]
        for split, filename in FILES.items():
            packets[split], hashes[split] = load(PACKET / filename)
            require(hashes[split] == manifest["hashes"][filename], "STAGE_A_INPUT_HASH_MISMATCH")
        screening = screen_packets(packets)
        if args.command == "screen":
            print(json.dumps(screening, indent=2))
            return int(bool(screening["flags"]))
        require(not screening["flags"], "LEAKAGE_SCREEN_FAILED")
        output = args.output.resolve()
        require(output.is_relative_to(ROOT / "artifacts/stage_a") and
                (args.command != "holdout" or output.is_relative_to(ROOT / "artifacts/stage_a/private")),
                "INVALID_STAGE_A_OUTPUT_DIRECTORY")
        report = evaluate(args, packets, hashes)
        report["screening"] = screening
        output.parent.mkdir(parents=True, exist_ok=True)
        with output.open("x", encoding="utf-8") as stream:
            json.dump(report, stream, indent=2, allow_nan=False)
            stream.write("\n")
        print(output)
    except (OSError, ValueError, KeyError, TypeError, AttributeError) as exc:
        print(str(exc) if isinstance(exc, ValueError) and str(exc).isupper() else "STAGE_A_INPUT_OR_OUTPUT_INVALID",
              file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
