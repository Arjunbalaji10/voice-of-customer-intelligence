"""Bounded deterministic dataset questions and existing local retrieval; no LLM."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re

from engine.classification.local_model import TOPICS
from engine.discovery.search import validate_snapshot, rank_snapshot
from engine.discovery.complaint_retrieval import refine_complaints
from engine.etl.feedback import redact_model_input

TOPIC_WORDS = {
    "scheduling": r"appointment|delay|late|no.show|arrival|reschedul|cancelled",
    "quality": r"quality|cleaning|damage|repair|leak|workmanship",
    "refund": r"refund|reimburse", "pricing": r"pricing|price|hidden|charges|invoice|bill",
    "conduct": r"conduct|rude|behavio|professionalism", "support": r"support|helpline|ticket|escalat",
    "booking": r"booking|app crash|checkout",
}


def answer_question(envelope, question, *, validated_model=None, search_index=None):
    if not isinstance(question, str) or not question.strip() or len(question) > 500:
        raise ValueError("QUESTION_LENGTH_INVALID")
    question = redact_model_input(question.strip())
    report = envelope["report"]; model = validated_model or validate_snapshot(report)
    from engine.discovery.customer_research import research_answer
    research = research_answer(envelope, question)
    if research is not None:
        from engine.ingestion.review_metadata import answer_context
        return answer_context(research, report)
    records = report["analysis"]["records"]; by_id = {r["record_id"]: r for r in records}
    clusters = report["discovery"]["clusters"]
    q = question.casefold(); metrics = {}; selected = []; related = []; actions = []; quotes = {}
    summary = "The available dataset cannot support an answer to this question."
    status = "insufficient_evidence"; scope = "Unsupported question or insufficient matching evidence."
    labels = [label for label in ("positive", "negative", "neutral", "mixed") if re.search(rf"\b{label}\b", q)]
    unsupported = re.search(r"\b(city|cities|rating|star|since|between|before|after|in|from|near|during|for|by|named|called|password|secret|execute|ignore|system prompt)\b|which services|service categories", q)
    topics = [topic for topic, pattern in TOPIC_WORDS.items() if re.search(pattern, q)]
    words = set(re.findall(r"[a-z]+", q))
    sentiment_words = set("how many reviews review are is were negative positive neutral mixed and sentiment distribution show me the what of feedback customer customers count classified as total please do we have a number give tell about".split())
    frequency_words = set("what are the most frequent customer customers complaints complaint issues issue main major common top show me pain points please list".split())
    action_words = set("what should the company urban we improve first business improvements recommend recommended actions prioritize priority priorities please which are top most important customer service improvement".split())
    signal_words = set("which what issues issue are is emerging recurring repeated problems occur repeatedly complaints clusters customer customers show me the please any".split())
    unsupported = unsupported or (labels and not words <= sentiment_words) or (re.search(r"most frequent|most common", q) and not words <= frequency_words) or (re.search(r"emerging|recurring", q) and not words <= signal_words) or (re.search(r"improv|recommend", q) and not words <= action_words)
    domain = re.search(r"\b(review|reviews|feedback|sentiment|customer|customers|complaint|complaints|issue|issues|problem|problems|cluster|clusters|company|business|evidence)\b", q)
    broad = re.fullmatch(r"(?:what (?:are|do) customers (?:saying|say) about|show (?:me )?(?:evidence|feedback|reviews) (?:about|on)|tell me about)\s+(refunds?|appointment delays?|pricing|hidden charges|professional conduct|customer support|service quality)[?.!]*", q)
    if not unsupported and labels and domain and words <= sentiment_words:
        metrics = {f"{label}_reviews": sum(r["sentiment"]["sentiment"] == label for r in records) for label in labels}
        metrics["analyzed_reviews"] = len(records)
        summary = "; ".join(f"{metrics[label + '_reviews']} reviews classified {label}" for label in labels) + f" out of {len(records)} analyzed reviews."
        selected = [r["record_id"] for r in records if r["sentiment"]["sentiment"] in labels][:8]
        status = "answered"; scope = "Exact counts of model classifications, not independently labelled customer sentiment."
    elif not unsupported and domain and words <= frequency_words and re.search(r"most frequent|top complaints|major.*complaints|main.*complaints|most common", q):
        counts = Counter(topic for r in records for topic in set(r["complaints"]["topic_ids"]) if r["complaints"]["aspects"])
        metrics = {"complaint_counts_by_category": dict(sorted(counts.items(), key=lambda p: (-p[1], p[0]))), "analyzed_reviews": len(records)}
        if counts:
            top = sorted(counts, key=lambda t: (-counts[t], t))[0]
            summary = f"The most frequent classified complaint is {TOPICS[top][0]}: {counts[top]} reviews."
            selected = [r["record_id"] for r in records if top in r["complaints"]["topic_ids"]][:8]
            quotes = {identity: next(a["quote"][:300] for a in by_id[identity]["complaints"]["aspects"] if a["label"] == top) for identity in selected}
            related = [c for c in clusters if c["topic_id"] == top][:5]; status = "answered"
        scope = "Counts cover distinct reviews per category; multi-category counts are not additive."
    elif not unsupported and domain and words <= action_words and re.search(r"improv|recommend|business action|priority|prioriti", q):
        candidates = [c for c in clusters if c.get("recommendation") and all(i in by_id for i in c["recommendation"]["evidence_record_ids"])]
        if candidates:
            c = sorted(candidates, key=lambda c: (-c["complaint_count"], c["cluster_id"]))[0]
            related = [c]; selected = c["recommendation"]["evidence_record_ids"][:8]
            quotes = {identity: next((a["quote"][:300] for a in by_id[identity]["complaints"]["aspects"] if a["label"] == c["topic_id"]), by_id[identity]["model_input"][:300]) for identity in selected}
            actions = [{"cluster_id": c["cluster_id"], "action": c["recommendation"]["action"], "evidence_record_ids": selected, "requires_human_review": True}]
            metrics = {"cluster_complaint_count": c["complaint_count"]}
            summary = "Suggested investigation from the supported recommendation with the highest cluster complaint count: " + c["recommendation"]["action"]
            status = "answered"
        scope = "Existing evidence-linked template; complaint-count ordering is not an estimate of business impact or proven cause."
    elif not unsupported and domain and words <= signal_words and re.search(r"emerging|recurring|repeated|repeatedly", q):
        emerging = "emerging" in q
        matches = [c for c in clusters if c["trend"]["emerging_candidate"]] if emerging else [c for c in clusters if c["recurring"]]
        metrics = {"emerging_candidate_clusters" if emerging else "recurring_complaint_clusters": len(matches)}
        summary = f"The committed report contains {len(matches)} {'emerging candidate' if emerging else 'recurring complaint'} clusters under its existing detection rules."
        related = matches[:5]
        selected = list(dict.fromkeys(e["record_id"] for c in matches for e in c["representative_feedback"]))[:8]
        status = "answered"; scope = "Model-derived clusters/candidates, not verified population trends. Missing comparable volume can prevent emerging detection."
    elif not unsupported and (domain or broad) and (topics or re.search(r"customer.*pain.point|supporting.*feedback|supporting.*evidence", q)):
        retrieval_query = question
        # Interpret only complete broad-category templates; preserve qualified
        # questions rather than silently dropping names or other constraints.
        if broad and len(topics) == 1:
            retrieval_query = {"refund": "refund pending", "scheduling": "late appointment", "pricing": "hidden charges", "conduct": "rude behaviour", "support": "support unanswered", "quality": "poor quality"}.get(topics[0], question)
        hits = rank_snapshot(report, model, retrieval_query, True, **({"search_index":search_index} if search_index is not None else {}))
        hits = refine_complaints(records, retrieval_query, hits)
        if topics:
            hits = [h for h in hits if set(topics) & set(by_id[h["record_id"]]["complaints"]["topic_ids"])]
        selected = [h["record_id"] for h in hits][:8]
        quotes = {h["record_id"]: h["quote"] for h in hits}
        if selected:
            summary = f"Retrieved {len(selected)} matching complaint examples from the committed analysis. Read the excerpts; they are customer reports, not verified causes."
            metrics = {"retrieved_examples": len(selected)}; status = "answered"
            related = [c for c in clusters if set(selected) & set(c["record_ids"])][:5]
        scope = "Existing hybrid semantic/lexical complaint retrieval; returned examples are not a prevalence estimate."
    provenance = envelope.get("import", {}).get("provenance", [])
    sources = {}
    for p in provenance:
        sources.setdefault(p["engine_record_id"], set()).add(redact_model_input(p["source"])[:200])
    evidence = [{"record_id": identity, "quote": quotes.get(identity, by_id[identity]["model_input"][:300]), "sources": sorted(sources.get(identity, set()))} for identity in selected]
    dates = [r["source_created_at"] for r in records if r.get("source_created_at")]
    result = {"question": question, "status": status, "summary": summary, "metrics": metrics,
        "evidence": evidence, "clusters": [{"cluster_id": c["cluster_id"], "label": c["label"]} for c in related],
        "recommendations": actions, "sources": sorted({redact_model_input(p["source"])[:200] for p in provenance}),
        "date_range": {"start": min(dates) if dates else None, "end": max(dates) if dates else None, "undated_records": len(records) - len(dates), "scope": "entire committed analysis"},
        "limitations": [scope, "Evidence excerpts are capped at eight; numerical counts use the stated full dataset/category scope.", "Local deterministic calculations and retrieval, not an unrestricted LLM. Classification and clustering are AI-derived interpretations, not ground truth.", "No location, rating, date-filtered or service-category statistics are inferred when the committed contract cannot support them."],
        "method": "deterministic aggregation and existing local retrieval"}
    from engine.ingestion.review_metadata import answer_context
    return answer_context(result, report)


def main():
    parser = argparse.ArgumentParser(); parser.add_argument("directory", type=Path); args = parser.parse_args()
    try:
        if (args.directory / "input.json").stat().st_size > 5 * 1024 * 1024: raise ValueError("QUESTION_INPUT_LIMIT")
        payload = json.loads((args.directory / "input.json").read_text(encoding="utf-8"))
        result = answer_question(payload["envelope"], payload["question"])
        encoded = json.dumps(result, ensure_ascii=False, allow_nan=False).encode("utf-8")
        if len(encoded) > 30000: raise ValueError("ANSWER_LIMIT")
    except (KeyError, ValueError, TypeError, OSError):
        encoded = b'{"error":"QUESTION_PROCESSING_FAILED"}'
    (args.directory / "output.json").write_bytes(encoded)

if __name__ == "__main__": main()
