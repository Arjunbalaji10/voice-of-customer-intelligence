"""Bounded candidates from the existing validated snapshot and hybrid ranking."""
import re
from time import perf_counter
from engine.classification.local_model import LocalModel
from engine.discovery.questions import answer_question, TOPIC_WORDS
from engine.discovery.search import rank_snapshot
from engine.discovery.customer_research import repeat_state, QUESTIONS


def retrieve(envelope, question, previous_question="", *, validated_model=None, search_index=None):
    start = perf_counter()
    # Route these conversational phrasings to existing extractive research answers.
    # The original question is retained for the response and subsequent retrieval.
    research_key = "repeat_reasons" if re.search(r"why they did or did not book.*again", question, re.I) else "alternatives" if re.search(r"alternatives.*outside Urban Company", question, re.I) else None
    followup_topic = "What are customers saying about refunds?" if previous_question and re.fullmatch(r"what about refunds\??", question.strip(), re.I) else None
    local = answer_question(envelope, QUESTIONS[research_key] if research_key else followup_topic or question,
                            **({"validated_model":validated_model,"search_index":search_index} if validated_model else {}))  # Includes existing complete snapshot validation.
    local["question"] = question
    local_ms = (perf_counter()-start)*1000
    rank_start = perf_counter()
    followup = re.search(r"^(?:what|how) about\b|^(?:and|also)\b|\b(?:they|those|these|that|them|same)\b|^tell me more\b", question, re.I)
    query = (question + (" " + previous_question[:200] if followup else ""))[:500]
    unsupported = bool(re.search(r"churn rate|repeat.booking rate|causal|population|\b(city|cities|household|demographic|income|percent|proportion|how many)\b", question, re.I)) and local["status"] != "answered"
    domain = re.search(r"service|customer|review|feedback|refund|booking|experience|clean|repair|salon|plumb|technician|support|price|pricing|quality|cancel|again|return|delay|complaint|expect|need|alternative|improv|\bac\b", query, re.I)
    report = envelope["report"]
    model = validated_model or LocalModel()
    cache_args = {"search_index":search_index} if search_index is not None else {}
    retrieval_query = query
    hits = [] if unsupported or not domain else rank_snapshot(report, model, retrieval_query, False, limit=60, **cache_args)
    if not hits and not unsupported and domain:
        # Reuse the local QA topic vocabulary for conversational wording that
        # the small local embedding model cannot directly match.
        anchors = {"refund":"refund pending", "scheduling":"late appointment", "pricing":"hidden charges",
                   "conduct":"rude behaviour", "support":"support unanswered", "quality":"poor quality", "booking":"booking app"}
        retrieval_query = " ".join(anchors[key] for key, pattern in TOPIC_WORDS.items() if re.search(pattern, query, re.I))
        if retrieval_query: hits = rank_snapshot(report, model, retrieval_query, False, limit=60, **cache_args)
    contrasts = []
    if hits:
        for sentiment in ("positive", "negative"):
            subset = {**report, "analysis":{**report["analysis"], "records":[r for r in report["analysis"]["records"] if r["sentiment"]["sentiment"] == sentiment]}}
            contrasts.extend(rank_snapshot(subset, model, retrieval_query, False, limit=4, **cache_args))
    ranking_ms = (perf_counter()-rank_start)*1000
    assembly_start = perf_counter()
    # Exact research-question evidence remains available even for sparse semantic matches.
    seeds = [{"record_id": e["record_id"], "quote":e["quote"]} for e in local["evidence"]]
    seen = set(); candidates = []
    records = {r["record_id"]:r for r in report["analysis"]["records"]}
    origins = {}
    for item in envelope["import"]["provenance"]:
        origins.setdefault(item.get("engine_record_id"), []).append({k:item[k] for k in ("source","file","sha256","origin_sha256") if k in item})
    for hit in [*seeds, *contrasts, *hits]:
        identity = hit["record_id"]
        if identity in seen or identity not in records: continue
        seen.add(identity); record = records[identity]
        state = repeat_state(record["model_input"])
        kinds = ["reported_experience"]
        if state["reported_return"] or state["reported_non_return"]: kinds.append("reported_behaviour")
        if state["future_intention"]: kinds.append("stated_intention")
        if record["complaints"]["aspects"]: kinds.append("complaint")
        candidates.append({"record_id":identity,"quote":hit["quote"][:300],"sentiment":record["sentiment"]["sentiment"],
                           "kinds":kinds,"origins":origins.get(identity,[])})
        if len(candidates) == 60: break
    return {"local":local,"candidates":candidates,"retrieval_ms":(perf_counter()-start)*1000,"profile":{"local_answer_ms":local_ms,"ranking_ms":ranking_ms,"assembly_ms":(perf_counter()-assembly_start)*1000}}
