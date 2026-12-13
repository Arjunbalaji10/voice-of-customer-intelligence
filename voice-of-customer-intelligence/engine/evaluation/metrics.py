"""Scoring primitives with explicit denominators and one-to-one matching."""
from collections import Counter
import math


def ratio(numerator, denominator, support=None):
    return {"value": numerator / denominator if denominator else None, "numerator": numerator,
            "denominator": denominator, "support": denominator if support is None else support,
            "reason": None if denominator else "no_applicable_observations"}


def mean(metrics):
    values = [metric["value"] for metric in metrics if metric["value"] is not None]
    return ratio(math.fsum(values), len(values))


def prf(tp, fp, fn):
    return {"precision": ratio(tp, tp + fp, tp + fn), "recall": ratio(tp, tp + fn),
            "f1": ratio(2 * tp, 2 * tp + fp + fn, tp + fn)}


def multilabel(expected, predicted, categories):
    totals = [0, 0, 0]
    scores = {}
    for category in categories:
        tp = sum(category in expected[k] and category in predicted.get(k, ()) for k in expected)
        fp = sum(category not in expected[k] and category in predicted.get(k, ()) for k in expected)
        fn = sum(category in expected[k] and category not in predicted.get(k, ()) for k in expected)
        totals = [a + b for a, b in zip(totals, (tp, fp, fn))]
        scores[category] = prf(tp, fp, fn)
    return {"micro": prf(*totals), "per_category": scores,
            "macro": {key: mean([v[key] for v in scores.values()]) for key in ("precision", "recall", "f1")},
            "exact_set_match": ratio(sum(k in predicted and set(expected[k]) == set(predicted[k])
                                         for k in expected), len(expected))}


def sentiment(expected, predicted, classes):
    matrix = {label: Counter() for label in classes}
    for key, label in expected.items():
        matrix[label][predicted.get(key, "missing")] += 1
    counts = multilabel({k: [v] for k, v in expected.items()},
                        {k: [v] for k, v in predicted.items()}, classes)
    return {"accuracy": counts["exact_set_match"], "macro_f1": counts["macro"]["f1"],
            "per_class": counts["per_category"], "confusion_matrix": matrix,
            "unknown": sum(row["unknown"] for row in matrix.values()),
            "missing": sum(row["missing"] for row in matrix.values())}


def match_spans(expected, predicted, threshold):
    def compatible(a, b):
        if a["label"] != b["label"]:
            return False
        overlap = max(0, min(a["end"], b["end"]) - max(a["start"], b["start"]))
        union = max(a["end"], b["end"]) - min(a["start"], b["start"])
        return bool(union and overlap / union >= threshold)

    edges = [[j for j, b in enumerate(predicted) if compatible(a, b)] for a in expected]
    owners = {}

    def augment(i, seen):
        for j in edges[i]:
            if j in seen:
                continue
            seen.add(j)
            if j not in owners or augment(owners[j], seen):
                owners[j] = i
                return True
        return False

    for i in range(len(expected)):
        augment(i, set())
    return sorted((i, j) for j, i in owners.items())


def span_metrics(expected, predicted, threshold=.5):
    pairs = {key: match_spans(spans, predicted.get(key, []), threshold) for key, spans in expected.items()}
    tp = sum(map(len, pairs.values()))
    return prf(tp, sum(map(len, predicted.values())) - tp, sum(map(len, expected.values())) - tp), pairs


def retrieval_case(query, hits, k, error=False):
    relevant = set(query["relevant_ids"])
    ranks = []
    seen = set()
    for position, hit in enumerate(hits, 1):
        key = hit["external_id"]
        if key in relevant and key not in seen and not error:
            ranks.append(position)
        seen.add(key)
    found = sum(rank <= k for rank in ranks)
    return {
        "precision": ratio(found, k if relevant else 0, len(relevant)),
        "recall": ratio(found, len(relevant)),
        "reciprocal_rank": ratio(1 / ranks[0] if ranks else 0, int(bool(relevant))),
        "correct_empty": ratio(int(not error and not hits and not relevant), int(not relevant)),
        "attainable_ceiling": ratio(min(k, len(relevant)), k if relevant else 0),
        "methods": dict(Counter(hit["method"] for hit in hits)),
    }
