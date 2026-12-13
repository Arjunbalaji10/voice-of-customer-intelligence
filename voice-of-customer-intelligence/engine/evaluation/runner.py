"""Assemble an offline report from frozen annotations and unchanged engine output."""
from collections import Counter
from datetime import datetime, timezone
from io import BytesIO
import platform

from engine.classification.local_model import TOPICS
from engine.discovery.pipeline import run_pipeline
from engine.discovery.root_cause import PATTERNS
from engine.discovery.search import search_snapshot
from engine.evaluation.dataset import CLASSES, SINGLE_HUMAN_REVIEW, load_dataset, review_method, valid_span
from engine.evaluation.metrics import mean, multilabel, ratio, retrieval_case, sentiment, span_metrics
from engine.evaluation.root_metrics import check_issue, controlled_issue, group_case, priority_checks, summarize_groups

VERSION = "evaluation-v1"


def review_metadata(manifest, record_count):
    method = review_method(manifest)
    single = method == SINGLE_HUMAN_REVIEW
    disclosure = None
    if single:
        disclosure = (
            f"This evaluation uses a {record_count}-record synthetic golden set reviewed by one human "
            "reviewer with AI-assisted annotation and adjudication. A second independent human review "
            "was not conducted.\n\n"
            "The results measure performance against this curated synthetic reference dataset and do not "
            "establish real-world customer feedback accuracy, independent annotation agreement or "
            "production readiness.\n\n"
            "Known similarity flags and intentional challenge cases are documented. Dataset independence "
            "cannot be fully guaranteed."
        )
    return {"method": method, "reduced_independence": single, "disclosure": disclosure}



def evaluate(directory, source, as_of, k=5):
    manifest, raw, texts, ids, labels, queries, groups = load_dataset(directory, source)
    report = run_pipeline(BytesIO(raw), source=source, as_of=as_of)
    external = {value: key for key, value in ids.items()}
    records = {external[r["record_id"]]: r for r in report["analysis"]["records"]}
    controlled_predictions = {
        group["group_id"]: controlled_issue(group["group_id"], group["members"], records)
        for group in groups
    }
    expected_sentiment = {key: value["sentiment"] for key, value in labels.items()}
    predicted_sentiment = {key: value["sentiment"]["sentiment"] for key, value in records.items()}
    expected_topics = {key: value["complaints"] for key, value in labels.items()}
    predicted_topics = {key: [t for t in value["complaints"]["topic_ids"] if t in TOPICS]
                        for key, value in records.items()}
    unmapped = [k for k, r in records.items() if r["complaints"]["aspects"] and
                r["complaints"]["topic_ids"] == ["unknown"]]
    predicted = {key: {"sentiment": predicted_sentiment.get(key), "complaints": predicted_topics.get(key),
                       "pain_points": records.get(key, {}).get("pain_points", []), "factors": []} for key in labels}
    priority, cohorts = priority_checks(report)
    issue_reports = report["discovery"]["root_cause"]["issues"]
    issues_by_id = {issue["issue_id"]: issue for issue in issue_reports}
    factor_spans = {}
    integrity = [valid_span(e, texts[key]) for key, r in records.items() for e in r["pain_points"]]
    gold_conflicts = [set(g["members"]) for g in groups if g["contested"]]
    unsupported = []
    hypotheses = valid_actions = actions = 0
    factor_integrity = []
    for issue in issue_reports:
        cohort = cohorts.get(issue["issue_id"], set())
        members = {external[r] for r in cohort}
        wrong, total, valid, linked = check_issue(issue, labels, texts, external, members)
        if any(conflict <= members for conflict in gold_conflicts):
            wrong = [hypothesis["hypothesis_id"] for hypothesis in issue["hypotheses"]]
            valid = 0
        unsupported.extend(wrong)
        hypotheses += total
        valid_actions += valid
        actions += linked
        for factor in issue["factors"]:
            for span in factor["evidence"]:
                key = external.get(span["record_id"])
                valid_evidence = (span["record_id"] in cohort and key in texts
                                  and span["issue_id"] == issue["issue_id"] and valid_span(span, texts[key]))
                factor_integrity.append(valid_evidence)
                integrity.append(valid_evidence)
                if key not in texts or not valid_span(span, texts[key]):
                    continue
                identity = key, factor["category"], span["start"], span["end"], span["attribution"], span["assertion"]
                factor_spans[identity] = {**span, "label": factor["category"],
                                         "affirmative_support": span["attribution"] == "customer" and span["assertion"] == "affirmed"}
    for identity, span in factor_spans.items():
        predicted[identity[0]]["factors"].append(span)

    def spans(field, threshold):
        return span_metrics({k: l[field] for k, l in labels.items()},
                            {k: r[field] for k, r in predicted.items()}, threshold)

    factor_scores, pairs = spans("factors", .5)
    factor_scores["per_category"] = {
        cat: span_metrics({k: [s for s in l["factors"] if s["label"] == cat] for k, l in labels.items()},
                          {k: [s for s in r["factors"] if s["label"] == cat] for k, r in predicted.items()})[0]
        for cat in PATTERNS
    }
    matched = [(labels[k]["factors"][i], predicted[k]["factors"][j]) for k, entries in pairs.items() for i, j in entries]
    for field in ("attribution", "assertion", "affirmative_support"):
        factor_scores[field + "_correctness"] = ratio(sum(a[field] == b[field] for a, b in matched), len(matched))
    factor_scores["exact_span"] = spans("factors", 1)[0]
    factor_scores["evidence_integrity"] = ratio(sum(factor_integrity), len(factor_integrity))
    query_cases = []
    for query in queries:
        error = None
        try:
            hits = search_snapshot({"report": report, "query": query["query"], "complaints_only": query["complaints_only"]})["hits"]
        except (ValueError, KeyError, TypeError):
            hits, error = [], "search_failed"
        for hit in hits:
            key = external.get(hit["record_id"])
            hit["external_id"] = key
            integrity.append(key in texts and bool(hit["quote"]) and hit["quote"] in texts[key])
        query_cases.append({"expected": query, "predicted": hits, "error": error,
                            "metrics": retrieval_case(query, hits, k, bool(error))})
    retrieval = {}
    for name, cases in (("all", query_cases),
                        ("complaints_only", [q for q in query_cases if q["expected"]["complaints_only"]]),
                        ("all_feedback", [q for q in query_cases if not q["expected"]["complaints_only"]])):
        retrieval[name] = {"queries": len(cases), "method_hit_counts": dict(Counter(hit["method"] for q in cases for hit in q["predicted"])), **{metric: mean([q["metrics"][metric] for q in cases])
                           for metric in ("precision", "recall", "reciprocal_rank", "correct_empty", "attainable_ceiling")},
                           "method_coverage": {method: ratio(sum(method in q["metrics"]["methods"] for q in cases), len(cases))
                                               for method in ("semantic", "exact_word")}}
    controlled, end_to_end = [], []
    controlled_unsupported = []
    controlled_counts = Counter()
    for group in groups:
        expected_members = {ids[key] for key in group["members"]}
        matches = [issues_by_id[key] for key, members in cohorts.items() if members == expected_members]
        end_to_end.append(group_case(group, matches[0] if len(matches) == 1 else None))
        controlled_result, failures = controlled_predictions[group["group_id"]]
        controlled.append({**group_case(group, controlled_result), "finding": controlled_result,
                           "prediction_failures": failures})
        if controlled_result is None:
            continue
        wrong, total, valid, linked = check_issue(controlled_result, labels, texts, {key: key for key in texts}, set(group["members"]))
        if group["contested"]:
            wrong = [h["hypothesis_id"] for h in controlled_result["hypotheses"]]
            valid = 0
        controlled_unsupported.extend(wrong)
        controlled_counts.update(hypotheses=total, valid_actions=valid, linked_actions=linked)
    _, exact_pain_pairs = spans("pain_points", 1)
    failed_records = []
    for key, label in labels.items():
        reasons = []
        if predicted_sentiment.get(key) != expected_sentiment[key]:
            reasons.append("sentiment")
        if predicted_topics.get(key) != expected_topics[key]:
            reasons.append("complaints")
        if not len(exact_pain_pairs[key]) == len(label["pain_points"]) == len(predicted[key]["pain_points"]):
            reasons.append("pain_points")
        if not len(pairs[key]) == len(label["factors"]) == len(predicted[key]["factors"]):
            reasons.append("factors")
        if any(labels[key]["factors"][i][field] != predicted[key]["factors"][j][field]
               for i, j in pairs[key] for field in ("attribution", "assertion", "affirmative_support")):
            reasons.append("factor_interpretation")
        if reasons:
            failed_records.append({"external_id": key, "reasons": reasons})
    review = review_metadata(manifest, len(texts))
    return {
        "schema_version": VERSION, "dataset": manifest, "review": review,
        "configuration": {"source": source, "as_of": as_of.isoformat(), "k": k, "span_iou": .5},
        "evaluation_timestamp": datetime.now(timezone.utc).isoformat(),
        "reproducibility": {"python": platform.python_version(), "model": report["analysis"]["model"],
                            "root_cause_version": report["discovery"]["root_cause"]["schema_version"],
                            "root_cause_configuration": report["discovery"]["root_cause"]["configuration_id"],
                            "snapshot_id": report["discovery"]["snapshot_id"]},
        "metric_definitions": {"protocol": "docs/EVALUATION_PROTOCOL.md", "precision_at_k": "relevant unique hits / k",
                               "exact_spans": "one-to-one IoU 1", "overlap_spans": "one-to-one IoU >= 0.5",
                               "unknown_or_missing": "distinct diagnostics; misses on labeled cases"},
        "metrics": {"sentiment": sentiment(expected_sentiment, predicted_sentiment, CLASSES),
                    "complaints": {**multilabel(expected_topics, predicted_topics, TOPICS), "unmapped": unmapped},
                    "pain_points": {"exact": spans("pain_points", 1)[0], "overlap": spans("pain_points", .5)[0]},
                    "retrieval": retrieval, "factors": factor_scores, "evidence_integrity": ratio(sum(integrity), len(integrity))},
        "end_to_end": {"groups": end_to_end, "decisions": summarize_groups(end_to_end), "priority": priority,
                       "issues": issue_reports, "unsupported_hypotheses": len(unsupported),
                       "supported_hypothesis_rate": ratio(hypotheses - len(unsupported), hypotheses),
                       "recommendation_traceability": ratio(valid_actions, actions)},
        "controlled": {"methodology": "controlled_predicted_evidence", "groups": controlled, "decisions": summarize_groups(controlled),
                       "unsupported_hypotheses": len(controlled_unsupported),
                       "supported_hypothesis_rate": ratio(controlled_counts["hypotheses"] - len(controlled_unsupported), controlled_counts["hypotheses"]),
                       "recommendation_traceability": ratio(controlled_counts["valid_actions"], controlled_counts["linked_actions"])},
        "cases": {"records": {key: {"expected": labels[key], "predicted": predicted[key]} for key in labels},
                  "queries": query_cases},
        "failed_cases": {"records": failed_records,
                         "queries": [q["expected"]["query_id"] for q in query_cases if q["error"] or
                                     (q["expected"]["relevant_ids"] and q["metrics"]["recall"]["value"] != 1) or
                                     q["metrics"]["correct_empty"]["value"] == 0],
                         "groups": [case["expected"]["group_id"] for case in end_to_end if not case["threshold_correct"]]},
        "unsupported_predictions": {"end_to_end": unsupported, "controlled": controlled_unsupported},
        "limitations": ["Synthetic challenge corpus; no production accuracy inference.",
                        "Factors are scored on emitted bounded citations; omitted spans count as missed.",
                        "End-to-end decisions require exact cohort matching; split cohorts are reported as misses.",
                        *([review["disclosure"]] if review["disclosure"] else [])],
    }
