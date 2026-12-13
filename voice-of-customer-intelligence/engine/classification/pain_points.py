"""Refine validated complaint clauses into verbatim pain-point evidence."""
from hashlib import sha256
import json
import re

from engine.classification.context import complaint_cues, cue_text
from engine.classification.contracts import InvalidModelOutput

POLICY = "category-phrase-v1"
BOUNDARY = re.compile(r",|\b(?:and|yet|so|(?:not\s+)?because|due to)\b", re.IGNORECASE)
INTRO = re.compile(r"^\s*(?:\[synthetic\]\s*)?\W*(?:there\s+(?:was|were|is|are)\s+)?(?:the|a|an)\s+",
                   re.IGNORECASE)
ADJUNCT = re.compile(r"\b(?:after|before|during)\b", re.IGNORECASE)
QUALIFIER = re.compile(r"\b(?:if|unless|maybe|possibly|might|supposedly|allegedly|whether)\b", re.IGNORECASE)
WORDS = re.compile(r"[^\W_]+")
EDGE = " \t\r\n,;:.!?"
MIN_WORDS = 2
CONFIGURATION = {
    "policy": POLICY, "boundary": BOUNDARY.pattern, "intro": INTRO.pattern,
    "adjunct": ADJUNCT.pattern, "qualifier": QUALIFIER.pattern,
    "words": WORDS.pattern, "min_words": MIN_WORDS, "edge": EDGE,
    "grammar_flags": "unicode-ignorecase",
    "fallback": "ambiguous, detached qualifier, or no supported narrower phrase",
}


def evidence_fingerprint():
    return sha256(json.dumps(CONFIGURATION, sort_keys=True).encode()).hexdigest()


def trim(text, start, end):
    part = text[start:end]
    left = len(part) - len(part.lstrip(EDGE))
    right = len(part.rstrip(EDGE))
    return start + left, start + right


def supports(text, category):
    return len(WORDS.findall(text)) >= MIN_WORDS and category in complaint_cues(cue_text(text))


def regions(text):
    start = 0
    for marker in BOUNDARY.finditer(text):
        yield trim(text, start, marker.start())
        start = marker.end()
    yield trim(text, start, len(text))


def narrow(quote, category, *, conservative):
    candidates = [(start, end) for start, end in regions(quote)
                  if supports(quote[start:end], category)]
    if not candidates:
        # Category cues can span a conjunction. Keep them together.
        candidates = [trim(quote, 0, len(quote))]
    if conservative and len(candidates) != 1:
        return None
    start, end = candidates[0]
    intro = INTRO.match(quote[start:end])
    if intro and supports(quote[start + intro.end():end], category):
        start += intro.end()
    for marker in ADJUNCT.finditer(quote, start, end):
        left, right = trim(quote, start, marker.start())
        if supports(quote[left:right], category):
            start, end = left, right
            break
    if conservative and any(match.start() < start or match.end() > end for match in QUALIFIER.finditer(quote)):
        return None
    return (start, end) if supports(quote[start:end], category) else None


def validate_pain_points(item, aspects, points):
    if len(points) != len(aspects):
        raise InvalidModelOutput("PAIN_POINT_EVIDENCE_INVALID")
    for aspect, point in zip(aspects, points):
        if not isinstance(point, dict) or point.keys() != aspect.keys():
            raise InvalidModelOutput("PAIN_POINT_EVIDENCE_INVALID")
        start, end = point["start"], point["end"]
        if (type(start) is not int or type(end) is not int or
                not 0 <= aspect["start"] <= start < end <= aspect["end"] <= len(item.text) or
                aspect["quote"] != item.text[aspect["start"]:aspect["end"]] or
                point["quote"] != item.text[start:end] or point["label"] != aspect["label"] or
                point["sentiment"] != aspect["sentiment"]):
            raise InvalidModelOutput("PAIN_POINT_EVIDENCE_INVALID")
        if (start, end) != (aspect["start"], aspect["end"]) and not supports(point["quote"], point["label"]):
            raise InvalidModelOutput("PAIN_POINT_EVIDENCE_INVALID")
    return points


def extract_pain_points(item, aspects, *, conservative=True):
    """Use clause-relative offsets so repeated or Unicode text stays source-bound."""
    validate_pain_points(item, aspects, aspects)
    points = []
    for aspect in aspects:
        span = narrow(aspect["quote"], aspect["label"], conservative=conservative)
        if span is None:
            points.append(dict(aspect))
            continue
        left, right = span
        start, end = aspect["start"] + left, aspect["start"] + right
        points.append({**aspect, "start": start, "end": end, "quote": item.text[start:end]})
    return validate_pain_points(item, aspects, points)
