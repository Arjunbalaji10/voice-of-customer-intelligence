"""Bounded local dashboard search bridge; no database or network access."""
import argparse
import json
import re
from pathlib import Path
from math import isclose, sqrt

from engine.classification.contracts import ModelInput, validate_complaints, validate_sentiment
from engine.classification.local_model import LocalModel, TOPICS
from engine.discovery.complaint_retrieval import refine_complaints
from engine.discovery.pipeline import cosine
from engine.discovery.retrieval import SEMANTIC_MIN, lexical_match, lexical_terms, merge_hits
from engine.etl.feedback import digest
from engine.ingestion.limits import MAX_ROWS


# Full-query matches prevent rewriting affirmative or qualified statements.
NO_SHOW_QUERY = re.compile(
    r"(?: (?:the\s+)?(?:technician|professional)\s+(?:did\s+not\s+arrive|never\s+came)"
    r"|nobody\s+showed\s+up|missed\s+(?:the\s+)?scheduled\s+visit )[.!?]?",
    re.IGNORECASE | re.VERBOSE,
)
EXACT_WORD = re.compile(r"[^\W\d_]+", re.UNICODE)


def exact_word_hits(records, query, complaints_only):
    if not EXACT_WORD.fullmatch(query) or len(query) < 3:
        return []
    pattern = re.compile(rf"\b{re.escape(query)}\b", re.IGNORECASE)
    hits = []
    for record in sorted(records, key=lambda record: record["record_id"]):
        aspects = record["complaints"]["aspects"]
        if complaints_only and not aspects:
            continue
        text = record["model_input"]
        match = pattern.search(text)
        if match:
            start = max(0, match.start() - 80)
            end = min(len(text), max(start + 300, match.end()))
            hits.append({"record_id": record["record_id"], "quote": text[start:end], "method": "exact_word"})
            if len(hits) == 8:
                break
    return hits


def validate_snapshot(report):
    model = LocalModel()
    if report['analysis']['model'] != model.metadata():
        raise ValueError('EMBEDDING_MODEL_MISMATCH')
    records = report['analysis']['records']
    if not isinstance(records, list) or len(records) > MAX_ROWS:
        raise ValueError('SEARCH_RECORD_LIMIT')
    ids = set()
    for record in records:
        record_id = record['record_id']
        if not isinstance(record_id, str) or record_id in ids:
            raise ValueError('SEARCH_EVIDENCE_INVALID')
        ids.add(record_id)
        text = record['model_input']
        if not isinstance(text, str) or len(text) > 20000:
            raise ValueError('SEARCH_EVIDENCE_INVALID')
        item = ModelInput.from_normalized(record_id, text)
        if item.text != text or record['input_hash'] != item.input_hash:
            raise ValueError('SEARCH_EVIDENCE_INVALID')
        complaints = validate_complaints(record['complaints'], item, frozenset(TOPICS))
        # Recheck locally supplied report provenance against the existing model.
        # This prevents forged vectors/complaint flags from steering retrieval.
        if complaints != validate_complaints(model.classify_complaints(item), item, frozenset(TOPICS)):
            raise ValueError('SEARCH_EVIDENCE_INVALID')
        if validate_sentiment(record['sentiment']) != validate_sentiment(model.analyze_sentiment(item)):
            raise ValueError('SEARCH_EVIDENCE_INVALID')
        embedding_input = ' '.join(a['quote'] for a in complaints['aspects']) or item.text
        if record['embedding_input_hash'] != digest(embedding_input):
            raise ValueError('SEARCH_EVIDENCE_INVALID')
        expected = model.embed(embedding_input)
        vector = record['embedding']
        if len(vector) != len(expected) or not all(type(v) in (int, float) and isclose(v, e, abs_tol=1e-10) for v, e in zip(vector, expected)):
            raise ValueError('EMBEDDING_INVALID')
        norm = sqrt(sum(value * value for value in vector))
        if norm and abs(norm - 1) > 1e-6:
            raise ValueError('EMBEDDING_INVALID')
    return model


def rank_snapshot(report, model, query, complaints_only, *, lexical=True,
                  normalize_words=True, full_feedback=True, semantic=True, reject_weak=True, limit=8, search_index=None):
    """Rank validated records. Keyword switches are for offline ablations only."""
    if not isinstance(query, str) or not query.strip() or len(query) > 500:
        raise ValueError("SEARCH_QUERY_INVALID")
    if type(complaints_only) is not bool:
        raise ValueError("SEARCH_FILTER_INVALID")
    if type(limit) is not int or not 1 <= limit <= 60: raise ValueError("SEARCH_LIMIT_INVALID")
    records = report["analysis"]["records"]
    if complaints_only:
        records = [row for row in records if row["complaints"]["aspects"]]
    query = query.strip()
    normalized = "no-show late arrival" if NO_SHOW_QUERY.fullmatch(query) else query
    semantic_hits = []
    if semantic:
        query_vector = model.embed(normalized)
        for row in records:
            vector = row["embedding"]
            if full_feedback and not complaints_only and row["complaints"]["aspects"]:
                vector = search_index["vectors"][row["record_id"]] if search_index is not None else model.embed(row["model_input"])
            similarity = cosine(query_vector, vector)
            if similarity >= SEMANTIC_MIN:
                semantic_hits.append({"record_id": row["record_id"], "quote": row["model_input"][:300],
                                      "similarity": similarity, "method": "semantic"})

    lexical_hits = {}
    terms = lexical_terms(query, normalize_words=normalize_words) if lexical else set()
    if len(terms) >= 2:
        for row in records:
            passages = [row["model_input"]]
            if row["complaints"]["aspects"] and (complaints_only or not full_feedback):
                passages = [aspect["quote"] for aspect in row["complaints"]["aspects"]]
            matches = [match for passage in passages
                       if (match := lexical_match(terms, passage, normalize_words=normalize_words,
                                                  reject_weak=reject_weak, prepared=(search_index["lexical"][row["record_id"]] if search_index is not None and full_feedback and not complaints_only and normalize_words else None)))]
            if matches:
                lexical_hits[row["record_id"]] = max(matches, key=lambda match: match[0])
    if semantic_hits or lexical_hits:
        return merge_hits(semantic_hits, lexical_hits, limit)
    return exact_word_hits(records, query, complaints_only)


def search_snapshot(payload):
    report = payload['report']
    model = validate_snapshot(report)
    query, complaints_only = payload['query'], payload['complaints_only']
    hits = rank_snapshot(report, model, query, complaints_only)
    if complaints_only and not NO_SHOW_QUERY.fullmatch(query.strip()):
        hits = refine_complaints(report["analysis"]["records"], query, hits)
    return {"hits": hits}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    try:
        if args.input.stat().st_size > 5 * 1024 * 1024:
            raise ValueError('SEARCH_INPUT_LIMIT')
        payload = json.loads(args.input.read_text(encoding='utf-8'))
        result = search_snapshot(payload)
        args.output.write_text(json.dumps(result, ensure_ascii=False, allow_nan=False), encoding='utf-8')
        return 0
    except (KeyError, TypeError, ValueError, OSError):
        print('SEARCH_INPUT_OR_MODEL_INVALID')
        return 1


if __name__ == '__main__':
    raise SystemExit(main())
