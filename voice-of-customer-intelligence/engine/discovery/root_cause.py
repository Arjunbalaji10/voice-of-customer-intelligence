"""Versioned extractive investigation findings over existing complaint cohorts."""
from collections import Counter
from datetime import datetime
import re
from unicodedata import normalize

from engine.etl.feedback import digest

VERSION = "root-cause-v1"
CAP = 8
WEIGHTS = {"frequency": 55, "growth": 20, "severity": 15, "recurrence": 10}
PATTERNS = {
    "technician_unavailability": r"(?:the (?:assigned )?(?:technician|professional) was unavailable|no technician was available)",
    "scheduling_conflict": r"(?:the slots overlapped|there was a scheduling conflict)",
    "communication_failure": r"(?:the confirmation was not sent|the notification failed)",
    "refund_processing_delay": r"(?:the refund processing was delayed|the refund approval was pending)",
    "pricing_discrepancy": r"(?:the invoice did not match the quote|the quoted price differed)",
    "service_quality_problem": r"(?:the cleaning was incomplete|the repair was defective)",
    "booking_app_failure": r"(?:the app crashed|the booking app failed)",
    "support_escalation_failure": r"(?:support did not escalate the ticket|the escalation failed)",
}
ACTIONS = {
    "technician_unavailability": ("Scheduling Operations", "Check assignment history at appointment time.", "Share of cited visits without an available assignee.", "If confirmed, pilot an assignment coverage check."),
    "scheduling_conflict": ("Scheduling Operations", "Compare appointment and assignment timestamps.", "Number of overlapping assignments among cited visits.", "If confirmed, pilot overlap prevention."),
    "communication_failure": ("Service Operations", "Review confirmation dispatch logs.", "Share of cited confirmations without a successful dispatch.", "If confirmed, retry failed confirmations."),
    "refund_processing_delay": ("Finance and Refund Operations", "Inspect refund approval and settlement timestamps.", "Time between approval and settlement for cited refunds.", "If confirmed, review the delayed queue."),
    "pricing_discrepancy": ("Finance and Refund Operations", "Compare quotes, approved changes and invoices.", "Number of cited invoices with unexplained differences.", "If confirmed, reconcile quote and invoice rules."),
    "service_quality_problem": ("Quality Assurance", "Review service checklists and rework records.", "Share of cited jobs with incomplete checklist items.", "If confirmed, pilot a completion check."),
    "booking_app_failure": ("Product and Engineering", "Review booking events and error logs.", "Number of cited bookings with a matching error event.", "If confirmed, reproduce and fix the failing flow."),
    "support_escalation_failure": ("Customer Support", "Trace ticket routing and escalation events.", "Share of cited eligible tickets with no escalation.", "If confirmed, review escalation routing rules."),
}
OUTCOME = re.compile(r"\b(?:late|cancelled|missed|failed|pending|hidden|poor|unanswered|ignored|broken|delayed|extra)\b", re.I)
RELATION = re.compile(
    r"(?P<outcome>.+?)\s+"
    r"(?:(?P<attributed>because (?:support|the technician|the professional) (?:said|told me)(?: that)?\s+)|"
    r"(?P<negated>not because\s+)|(?P<direct>because\s+|due to\s+))(?P<factors>.+)",
    re.I,
)
FACTOR = re.compile(
    r"(?P<qualifier>maybe |possibly |apparently |it was not true that )?(?:"
    + "|".join(f"(?P<{key}>{pattern})" for key, pattern in PATTERNS.items()) + ")",
    re.I,
)

CONFIGURATION = digest(repr((VERSION, CAP, WEIGHTS, PATTERNS, ACTIONS, OUTCOME.pattern,
                             RELATION.pattern, FACTOR.pattern)))


def extract(record, topic):
    """Accept a bounded complaint clause with an exactly parsed causal tail."""
    text = record["model_input"]
    for aspect in record["complaints"]["aspects"]:
        if aspect["label"] != topic:
            continue
        start, end = aspect["start"], aspect["end"]
        quote = aspect["quote"]
        if (type(start) is not int or type(end) is not int or not 0 <= start < end <= len(text)
                or text[start:end] != quote or len(quote) > 300):
            raise ValueError("ROOT_CAUSE_INVALID_SPAN")
        relation = RELATION.fullmatch(quote.strip().rstrip(".!"))
        if not relation or not OUTCOME.search(relation["outcome"]):
            continue
        if re.search(r"\b(?:not|never|maybe|possibly)\b|\?", relation["outcome"], re.I):
            continue
        factors = [FACTOR.fullmatch(part.strip()) for part in re.split(r"\s+and\s+", relation["factors"], flags=re.I)]
        if not all(factors):
            continue
        for match in factors:
            qualifier = (match["qualifier"] or "").lower()
            assertion = ("negated" if relation["negated"] or qualifier == "it was not true that "
                         else "speculative" if qualifier else "affirmed")
            category = next(key for key in PATTERNS if match[key])
            attribution = "another_party" if relation["attributed"] else "customer"
            yield category, {"record_id": record["record_id"], "start": start, "end": end,
                             "quote": quote, "attribution": attribution, "assertion": assertion}


def template_key(text):
    """Ignore explicit development markers, demo suffixes and numeric variants."""
    text = normalize("NFC", text).lower()
    text = re.sub(r"^\[synthetic\]\s*", "", text)
    text = re.sub(r"\s+this was my .+ in demo area \d+\.?$", "", text)
    return re.sub(r"[^\w]+", " ", re.sub(r"\d+", "0", text)).strip()


def priority(cluster, cohort, largest, buckets, bucket):
    trend = cluster["trend"]
    growth = None
    if trend["recent_denominator"] >= 20 and trend["prior_denominator"] >= 20:
        growth = min(1, max(0, (trend["recent_rate"] - trend["prior_rate"]) / .20))
    occupied = {bucket(record) for record in cohort} & buckets
    values = {"frequency": len(cohort) / largest, "growth": growth, "severity": None,
              "recurrence": len(occupied) / len(buckets) if len(buckets) >= 2 else None}
    available = {key: weight for key, weight in WEIGHTS.items() if values[key] is not None}
    return {"score": round(100 * sum(values[key] * weight for key, weight in available.items())
                           / sum(available.values()), 4),
            "components": values, "available_weights": available,
            "missing_signals": [key for key in WEIGHTS if key not in available],
            "provisional": len(available) != len(WEIGHTS)}


def issue_findings(cluster, cohort):
    issue = cluster["cluster_id"]
    candidates = {key: {} for key in PATTERNS}
    for record in cohort:
        for category, evidence in extract(record, cluster["topic_id"]):
            evidence["issue_id"] = issue
            key = (evidence["record_id"], evidence["start"], evidence["end"], evidence["assertion"])
            candidates[category][key] = evidence

    factors = []
    covered = set()
    for category, by_key in candidates.items():
        if not by_key:
            continue
        evidence = sorted(by_key.values(), key=lambda item: (
            item["assertion"] != "negated", item["attribution"] != "customer",
            item["assertion"] != "affirmed", item["record_id"], item["start"]))
        direct = [item for item in evidence if item["attribution"] == "customer"
                  and item["assertion"] == "affirmed"]
        contested = bool(any(item["assertion"] == "affirmed" for item in evidence)
                         and any(item["assertion"] == "negated" for item in evidence))
        # Put distinct direct examples ahead of duplicate templates so these
        # cannot crowd independent reports out of the bounded citations.
        independent = {}
        for item in direct:
            independent.setdefault(template_key(item["quote"]), item)
        distinct = {}
        for item in independent.values():
            distinct.setdefault(item["record_id"], item)
        preferred = list(distinct.values())
        if contested:
            preferred = [
                next(item for item in evidence if item["assertion"] == "negated"),
                next(item for item in evidence if item["assertion"] == "affirmed"),
                *preferred,
            ]
            preferred = list({(item["record_id"], item["start"], item["end"]): item
                              for item in preferred}.values())
        cited = preferred[:CAP]
        if len(cited) < CAP:
            cited += [item for item in evidence if item not in cited][:CAP - len(cited)]
        supporting = [item for item in cited if distinct.get(item["record_id"]) == item]
        support_ids = sorted({item["record_id"] for item in supporting})
        covered.update(item["record_id"] for item in evidence if item["assertion"] == "affirmed")
        strength = ("contested" if contested else "repeated_reported_factor" if len(support_ids) >= 3
                    else "limited_reported_evidence" if support_ids else "insufficient_evidence")
        factors.append({"factor_id": f"{issue}:{category}", "category": category, "evidence": cited,
                        "supporting_record_ids": support_ids, "support_count": len(support_ids),
                        "cited_count": len(cited), "evidence_capped": len(evidence) > CAP,
                        "evidence_strength": strength})

    contested = any(factor["evidence_strength"] == "contested" for factor in factors)
    hypotheses, actions = [], []
    for factor in factors:
        if contested or factor["evidence_strength"] != "repeated_reported_factor":
            continue
        category = factor["category"]
        factor_id = factor["factor_id"]
        hypothesis_id = f"{factor_id}:hypothesis-v1"
        link = {"factor_ids": [factor_id], "supporting_record_ids": factor["supporting_record_ids"],
                "requires_human_review": True}
        hypotheses.append({**link, "hypothesis_id": hypothesis_id,
                           "explanation": f"Reported {category.replace('_', ' ')} may contribute to this issue.",
                           "evidence_strength": factor["evidence_strength"],
                           "alternatives": ["An unrelated incident or an inaccurate status update may explain the report."],
                           "limitations": "Customer reports require independent operational verification."})
        owner, step, indicator, correction = ACTIONS[category]
        actions.append({**link, "hypothesis_id": hypothesis_id, "business_function": owner,
                        "investigation_step": step, "verification_indicator": indicator,
                        "conditional_corrective_action": correction})

    status = "contested" if contested else "findings_available" if hypotheses else "insufficient_evidence"
    if not actions:
        actions.append({"hypothesis_id": None, "factor_ids": [], "supporting_record_ids": [],
                        "business_function": "Service Operations", "requires_human_review": True,
                        "investigation_step": "Review the complaint cohort and seek independent records.",
                        "verification_indicator": "Number of cited incidents with corroborating operational evidence.",
                        "conditional_corrective_action": None})
    return {"issue_id": issue, "affected_feedback_count": len(cohort), "status": status,
            "factors": factors, "hypotheses": hypotheses, "verification_actions": actions,
            "factor_coverage": {"records": len(covered), "share": len(covered) / len(cohort)}}


def discover_root_causes(records, discovery):
    by_id = {record["record_id"]: record for record in records}
    cohorts = []
    for cluster in discovery["clusters"]:
        cohort = [by_id[key] for key in sorted(set(cluster["record_ids"]))
                  if cluster["topic_id"] in by_id[key]["complaints"]["topic_ids"]
                  and by_id[key]["complaints"]["aspects"]]
        if len(cohort) >= 3:
            cohorts.append((cluster, cohort))
    largest = max((len(cohort) for _, cohort in cohorts), default=1)
    start = datetime.fromisoformat(discovery["windows"]["prior_start"])
    end = datetime.fromisoformat(discovery["windows"]["end_exclusive"])

    def bucket(record):
        value = record["source_created_at"]
        instant = datetime.fromisoformat(value) if value else None
        return (instant - start).days // 7 if instant and start <= instant < end else None

    buckets = {number for record in records if (number := bucket(record)) is not None}
    issues = []
    for cluster, cohort in cohorts:
        finding = issue_findings(cluster, cohort)
        finding["priority"] = priority(cluster, cohort, largest, buckets, bucket)
        issues.append(finding)
    issues.sort(key=lambda item: (-item["priority"]["score"], -item["affected_feedback_count"], item["issue_id"]))
    return {"schema_version": VERSION, "configuration_id": CONFIGURATION,
            "snapshot_id": discovery["snapshot_id"], "evidence_cap_per_factor": CAP,
            "methodology": "Explicit causal clauses only. Recurrence covers populated seven-day buckets in the 35-day window.",
            "limitations": "Synthetic single-source snapshot. Reported explanations require verification. Near-duplicate templates may remain.",
            "issues": issues}
