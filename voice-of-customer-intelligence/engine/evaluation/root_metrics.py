"""Score root cause decisions and independently check priority arithmetic."""
from collections import Counter
from datetime import datetime

from engine.classification.contracts import InvalidModelOutput, ModelInput, validate_complaints
from engine.classification.local_model import TOPICS
from engine.discovery.root_cause import issue_findings, template_key
from engine.evaluation.dataset import valid_span
from engine.evaluation.metrics import ratio


def supported_ids(factor, labels, texts, external):
    supported = set()
    templates = set()
    for span in factor["evidence"]:
        key = external.get(span["record_id"])
        if key is None or key in supported or not valid_span(span, texts[key]):
            continue
        if (span["attribution"], span["assertion"]) != ("customer", "affirmed"):
            continue
        for gold in labels[key]["factors"]:
            if (gold["label"] == factor["category"] and gold["affirmative_support"] and
                    span["start"] <= gold["start"] < gold["end"] <= span["end"]):
                template = template_key(gold["quote"])
                if template not in templates:
                    templates.add(template)
                    supported.add(key)
                break
    return supported


def check_issue(issue, labels, texts, external, cohort):
    factors = {factor["factor_id"]: factor for factor in issue["factors"]}
    unsupported = []
    for hypothesis in issue["hypotheses"]:
        keys = hypothesis["factor_ids"]
        references = hypothesis["supporting_record_ids"]
        good = (issue["status"] != "contested" and hypothesis["requires_human_review"] is True and
                len(keys) == 1 and keys[0] in factors and len(set(references)) == len(references) >= 3)
        if good:
            factor = factors[keys[0]]
            reference_keys = {external.get(record) for record in references}
            good = (reference_keys <= cohort and reference_keys <= supported_ids(factor, labels, texts, external)
                    and set(references) == set(factor["supporting_record_ids"]))
        if not good:
            unsupported.append(hypothesis["hypothesis_id"])
    hypotheses = {h["hypothesis_id"]: h for h in issue["hypotheses"]}
    linked = [a for a in issue["verification_actions"] if a["hypothesis_id"] is not None]
    valid = sum(a["hypothesis_id"] in hypotheses and a["hypothesis_id"] not in unsupported and
                a["requires_human_review"] is True and
                all(a[key] == hypotheses[a["hypothesis_id"]][key] for key in ("factor_ids", "supporting_record_ids"))
                for a in linked)
    return unsupported, len(hypotheses), valid, len(linked)


def controlled_issue(group_id, member_ids, predictions):
    """Use predicted evidence in the predefined cohort, with no reference inputs."""
    records = []
    failures = {}
    for key in member_ids:
        predicted = predictions.get(key)
        if predicted is None:
            failures[key] = "missing_or_failed_prediction"
            continue
        try:
            text = predicted["model_input"]
            item = ModelInput.from_normalized(key, text)
            if item.text != text:
                raise InvalidModelOutput("MODEL_OUTPUT_INVALID")
            complaints = validate_complaints(predicted["complaints"], item, frozenset(TOPICS))
        except (InvalidModelOutput, KeyError, TypeError, AttributeError):
            failures[key] = "invalid_predicted_evidence"
            continue
        # The fixed group replaces the topical cohort boundary. The engine
        # uses this internal label to select aspects, not as factor evidence.
        records.append({"record_id": key, "model_input": text, "complaints": {"aspects": [
            {**aspect, "label": "evaluation_cohort"} for aspect in complaints["aspects"]]}})
    if failures:
        # A partial group is not a successfully evaluated cohort or an abstention.
        return None, failures
    return issue_findings({"cluster_id": group_id, "topic_id": "evaluation_cohort"}, records), {}


def group_case(group, issue):
    predicted = set()
    if issue:
        category = {f["factor_id"]: f["category"] for f in issue["factors"]}
        predicted = {category[key] for h in issue["hypotheses"] for key in h["factor_ids"] if key in category}
    expected = set(group["expected_factors"])
    contested = bool(issue and issue["status"] == "contested")
    linked = bool(issue and any(a["hypothesis_id"] is not None for a in issue["verification_actions"]))
    counts = [f["support_count"] for f in issue["factors"]] if issue else []
    return {"expected": group, "predicted_factors": sorted(predicted), "matched_cohort": issue is not None,
            "threshold_correct": bool(issue) and expected == predicted,
            "abstention_correct": not predicted if not expected and issue else None,
            "conflict_suppressed": contested and not predicted if group["contested"] and issue else None,
            "duplicate_safeguard": max(counts, default=0) < 3 and not predicted if group["duplicate_template"] and issue else None,
            "linked_action_correct": bool(issue) and linked == group["expect_linked_action"]}


def summarize_groups(cases):
    totals = {}
    for metric, qualifier in (
        ("threshold_correct", lambda c: True),
        ("abstention_correct", lambda c: not c["expected"]["expected_factors"]),
        ("conflict_suppressed", lambda c: c["expected"]["contested"]),
        ("duplicate_safeguard", lambda c: c["expected"]["duplicate_template"]),
        ("linked_action_correct", lambda c: True),
    ):
        applicable = [c for c in cases if qualifier(c)]
        totals[metric] = ratio(sum(c[metric] is True for c in applicable), len(applicable))
    return totals


def priority_checks(report):
    discovery = report["discovery"]
    records = {r["record_id"]: r for r in report["analysis"]["records"]}
    cohorts = {}
    clusters = {c["cluster_id"]: c for c in discovery["clusters"]}
    for key, cluster in clusters.items():
        ids = {rid for rid in cluster["record_ids"] if records[rid]["complaints"]["aspects"] and
               cluster["topic_id"] in records[rid]["complaints"]["topic_ids"]}
        if len(ids) >= 3:
            cohorts[key] = ids
    windows = discovery["windows"]
    start, recent, end = (datetime.fromisoformat(windows[k])
                          for k in ("prior_start", "recent_start", "end_exclusive"))
    dates = {i: datetime.fromisoformat(r["source_created_at"]) for i, r in records.items()
             if r["source_created_at"]}
    buckets = {i: (d - start).days // 7 for i, d in dates.items() if start <= d < end}
    recent_ids = {i for i, d in dates.items() if recent <= d < end}
    prior_ids = set(buckets) - recent_ids
    populated = set(buckets.values())
    maximum = max(map(len, cohorts.values()), default=1)
    weights = {"frequency": 55, "growth": 20, "severity": 15, "recurrence": 10}
    expected = {}
    for key, ids in cohorts.items():
        growth = None
        if min(len(recent_ids), len(prior_ids)) >= 20:
            change = len(ids & recent_ids) / len(recent_ids) - len(ids & prior_ids) / len(prior_ids)
            growth = max(0, min(1, change / .2))
        recurrence = len({buckets[i] for i in ids if i in buckets}) / len(populated) if len(populated) >= 2 else None
        values = {"frequency": len(ids) / maximum, "growth": growth, "severity": None, "recurrence": recurrence}
        available = {k: weights[k] for k, v in values.items() if v is not None}
        score = round(100 * sum(values[k] * w for k, w in available.items()) / sum(available.values()), 4)
        expected[key] = {"components": values, "available_weights": available, "score": score,
                         "provisional": len(available) < 4, "missing_signals": [k for k in weights if k not in available]}
    issues = discovery["root_cause"]["issues"]
    order = sorted(cohorts, key=lambda key: (-expected[key]["score"], -len(cohorts[key]), key))
    actual_ids = [issue["issue_id"] for issue in issues]
    checks = {"eligible_cohorts": set(order) == set(actual_ids) and all(
                  i.get("affected_feedback_count") == len(cohorts.get(i["issue_id"], ())) for i in issues),
              "ordering_and_ties": order == actual_ids,
              "formula_and_missing": all(expected.get(i["issue_id"]) == i["priority"] for i in issues)}
    return {"checks": checks, "correct": ratio(sum(checks.values()), len(checks)), "expected": expected}, cohorts
