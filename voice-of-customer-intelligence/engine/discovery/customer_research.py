"""Conservative extractive research coding over committed model evidence."""
from collections import Counter
import re

QUESTIONS = {
    "expectations": "What do customers expect once a booking is complete?",
    "triggers": "How do customers decide that a home service is needed, and when?",
    "destinations": "Who or what do customers turn to when they need the same kind of service again, or a different one?",
    "repeat_reasons": "How do customers describe why they did or did not book again, in their own words?",
    "alternatives": "What do customers do outside the app, including local providers, neighbours, family and WhatsApp groups?",
    "cohorts": "What separates customers who explicitly report returning from those who explicitly report not returning?",
    "segments": "How do these patterns differ by service category, city, household type and acquisition channel?",
    "needs": "What unmet needs emerge consistently across conversations?",
}
PATTERNS = {
    "expectations": r"expect|should|wish|after.{0,30}service|follow.up|warranty",
    "triggers": r"broke|broken|stopped working|leak|before.{0,25}(guests|festival)|noticed|needed.{0,20}(clean|repair)",
    "destinations": r"booked again|rebooked|second time|local provider|local plumber|whatsapp|neighbou?r|family|friend",
    "repeat_reasons": r"book.{0,12}again|rebook|return|stopped booking",
    "alternatives": r"outside.{0,12}app|local (provider|plumber|electrician)|whatsapp|neighbou?r|family|friend.{0,20}recommend",
    "needs": r"wish|missing|no way|cannot.{0,25}(contact|schedule)|could not.{0,25}(contact|book)|want.{0,25}(reminder|warranty)|need.{0,25}(option|feature|support)",
}
SERVICES = {
    "AC": r"\bac\b|air condition", "beauty": r"salon|beauty",
    "cleaning": r"clean(?:ing|er)|bathroom|sofa", "plumbing": r"plumb",
    "electrical": r"electric", "carpentry": r"carpent", "appliance repair": r"appliance|washing machine|fridge",
    "pest control": r"pest", "painting": r"paint", "massage": r"massage",
}
LIMITATIONS = [
    "Public feedback is a self-selected sample. Negative experiences and platform audiences may be overrepresented.",
    "Silent churn and non-posting customers are unobserved. Reviews cannot establish actual repeat-booking or churn rates.",
    "Customer identity, household context and acquisition channels are unverified. Missing attributes remain unknown.",
    "Language and service coverage, duplicates, geography and recency limit comparisons. Keyword coding can miss negation, sarcasm and context.",
    "Interviews or surveys are needed to investigate motivations and non-posting customers. Authorized transactional booking data is needed for actual retention rates.",
]
OPPORTUNITIES = {
    "expectations": "Investigate post-service follow-up expectations in customer interviews.",
    "triggers": "Test whether service reminders fit customers' explicitly described triggers.",
    "destinations": "Investigate how customers choose providers for their next service.",
    "repeat_reasons": "Interview customers about the cited reasons for returning or stopping.",
    "alternatives": "Explore the convenience and trust needs behind outside-app alternatives.",
    "needs": "Validate the repeatedly expressed unmet needs before proposing a product experiment.",
}

def repeat_state(text):
    q = text.casefold()
    stopped = bool(re.search(r"did not (book again|return|rebook)|never (booked|returned)|haven.t booked again|stopped (booking|using)", q))
    returned = bool(re.search(r"\b(rebooked|booked again|booked twice|booked a second time|have returned)\b", q)) and not bool(re.search(r"(never|not|haven.t|didn.t).{0,12}booked again", q))
    intention = bool(re.search(r"\b(will|would|plan to|intend to|might).{0,25}(book|return|rebook)", q))
    return {"reported_return": returned, "reported_non_return": stopped, "future_intention": intention,
        "dissatisfaction": bool(re.search(r"poor|late|rude|refund|damag|terrible|bad", q)),
        "unknown_outcome": not (returned or stopped)}

def build_research(report, provenance, selected_count=None, excluded_languages=0):
    records = report["analysis"]["records"]
    sources = {}
    for item in provenance:
        identity = item.get("engine_record_id")
        if identity:
            sources.setdefault(identity, set()).add(item["source"])
    language_counts = Counter()
    provenance_by_id = {}
    for item in provenance:
        provenance_by_id.setdefault(item.get("engine_record_id"), []).append(item)
    for record in records:
        language = next((item.get("language") for item in provenance_by_id.get(record["record_id"], []) if item.get("language")), None)
        if language:
            record["original_feedback"] = language["original_text"]
            record["language_info"] = language
        language_counts[(language or record.get("language_info", {})).get("detected_language", "unknown")] += 1
    denominators = Counter()
    categories = {}
    states = {}
    for record in records:
        identity = record["record_id"]
        for source in sources.get(identity, {"Unknown"}):
            denominators[source] += 1
        categories[identity] = [name for name, pattern in SERVICES.items() if re.search(pattern, record["model_input"], re.I)] or ["Unknown"]
        states[identity] = repeat_state(record["model_input"])
    presented_sources = sorted(denominators)[:20]
    cohort_counts = {key: sum(state[key] for state in states.values()) for key in ("reported_return", "reported_non_return", "future_intention", "dissatisfaction", "unknown_outcome")}
    def excerpt(record):
        identity = record["record_id"]
        original = record.get("original_feedback", record["model_input"])
        return {"record_id": identity, "quote": record["model_input"][:300], "original_quote": original[:300],
            "sources": sorted(sources.get(identity, {"Unknown"})), "service_categories": categories[identity]}
    answers = []
    for key, question in QUESTIONS.items():
        if key == "cohorts":
            matched = [r for r in records if states[r["record_id"]]["reported_return"] or states[r["record_id"]]["reported_non_return"]]
        elif key == "segments":
            matched = []
        else:
            matched = [r for r in records if re.search(PATTERNS[key], r["model_input"], re.I)]
        contrasting = [r for r in records if states[r["record_id"]]["reported_non_return"]][:2]
        evidence = matched[:6]
        if key == "cohorts":
            evidence = [r for r in matched if states[r["record_id"]]["reported_return"]][:4]
        if key in ("cohorts", "repeat_reasons", "destinations"):
            evidence = list({r["record_id"]: r for r in [*evidence, *contrasting]}.values())[:8]
        source_matches = Counter()
        for record in matched:
            for source in sources.get(record["record_id"], {"Unknown"}):
                source_matches[source] += 1
        available = bool(matched)
        if key == "cohorts":
            available = bool(cohort_counts["reported_return"] and cohort_counts["reported_non_return"])
        summary = f"{len(matched)} records contain explicit text matching this research question. Review the excerpts and coverage before interpreting motivations."
        if key == "segments":
            summary = "The committed contract lacks verified city, household and acquisition-channel attributes. Segment comparisons require additional evidence; service mentions alone do not establish customer segments."
        elif not available:
            summary = "Insufficient explicit evidence in this dataset to answer this research question."
        answers.append({"key": key, "question": question, "status": "answered" if available else "insufficient_evidence",
            "summary": summary, "supporting_records": len(matched), "evidence": [excerpt(r) for r in evidence],
            "source_coverage": [{"source": source, "matched": source_matches[source], "denominator": count} for source, count in ((source, denominators[source]) for source in presented_sources)],
            "service_categories": dict(Counter(category for r in matched for category in categories[r["record_id"]])),
            "contrasting_record_ids": [r["record_id"] for r in contrasting] if key in ("cohorts", "repeat_reasons") else [],
            "opportunity": OPPORTUNITIES.get(key) if len(matched) >= 2 else None})
    dates = [r.get("source_created_at") for r in records if r.get("source_created_at")]
    return {"schema_version": "customer-research-v1", "method": "Explicit phrase coding and extractive evidence; hypotheses require human review",
        "analyzed_records": len(records), "selected_records": selected_count if selected_count is not None else len(records),
        "unsupported_language_records": excluded_languages, "language_coverage": dict(language_counts),
        "potential_repeated_content_records": len(records) - len({r["model_input"] for r in records}), "repeat_evidence": cohort_counts, "source_denominators": dict(denominators),
        "service_mentions": dict(Counter(category for values in categories.values() for category in values)),
        "geography": "Unknown unless explicitly evidenced; no geographic representativeness established",
        "recency": {"start": min(dates) if dates else None, "end": max(dates) if dates else None, "unknown_exact_dates": len(records) - len(dates)},
        "questions": answers, "limitations": LIMITATIONS}

def research_answer(envelope, question):
    normalized = question.casefold().strip().rstrip("?.")
    key = next((key for key, value in QUESTIONS.items() if value.casefold().rstrip("?.") == normalized), None)
    if key is None:
        return None
    report = envelope["report"]
    research = report.get("customer_research") or build_research(report, envelope.get("import", {}).get("provenance", []))
    answer = next(item for item in research["questions"] if item["key"] == key)
    return {"question": question, "status": answer["status"], "summary": answer["summary"],
        "metrics": {"supporting_records": answer["supporting_records"], "analyzed_records": research["analyzed_records"],
            "source_matches": {row["source"]: row["matched"] for row in answer["source_coverage"]},
            "source_denominators": {row["source"]: row["denominator"] for row in answer["source_coverage"]},
            "service_mentions": answer["service_categories"], **research["repeat_evidence"]},
        "evidence": answer["evidence"], "clusters": [], "recommendations": [], "sources": sorted(research["source_denominators"])[:20],
        "date_range": {**research["recency"], "undated_records": research["recency"]["unknown_exact_dates"], "scope": "Recorded source dates in the analyzed feedback"},
        "limitations": [*research["limitations"], *([answer["opportunity"]] if answer["opportunity"] else []), "Source-specific denominators and research hypotheses are available in the Customer Journey Intelligence panel."],
        "method": research["method"]}
