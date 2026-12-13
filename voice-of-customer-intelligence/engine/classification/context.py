"""Conservative English clause cues for service feedback."""
from hashlib import sha256
import json
import re
from unicodedata import normalize

from engine.classification.contracts import ModelInput

CLAUSE = re.compile(r"(?:(?!\bbut\b|\bhowever\b)[^.!?;\n])+[.!?;]?")
WORDS = re.compile(r"[a-z]+")
NEGATION = re.compile(r"\b(?:not|no|never|without)\b(?!\s+only\b)")
CONTRAST = re.compile(r"\b(?:and|or|yet|before|after|because|although|then|instead)\b|[,;:]")
CAUSE = re.compile(r"\b(?:not\s+)?(?:because|due to)\b")
QUESTION = re.compile(r"^(?:can|could|would|do|does|did|is|are|was|were|how|where|when|what|which)\b")
FACTUAL = re.compile(
    r"\b(?:account|profile|summary|receipt|statement|invoice|confirmation|portal)\b"
    r".*\b(?:lists?|shows?|reads?|displays?|contains?|found|received|visible|under)\b"
    r"|\b(?:found|received|viewed|checked)\b.*\b(?:receipt|invoice|statement|confirmation)\b"
)
POSITIVE = (
    r"\b(?:excellent|great|wonderful|amazing|perfect|helpful|spotless|pleasant|sturdy|beautiful|courteous|impressive)\b",
    r"\b(?:looks?|tastes?|smells?|feels?|works?|turns?|runs?)\s+(?:much\s+)?(?:better|fresh|smooth(?:ly)?|well|new|clean)\b",
    r"\b(?:neatly|carefully|seamlessly|effortlessly|on time|as promised|good job|good|satisfied|delighted)\b",
    r"\b(?:would|will)\s+(?:(?:gladly|happily|definitely)\s+)?(?:use|hire|order|book|recommend)\b",
    r"\b(?:calm|patient|friendly|attentive|respectful)\b",
)
NEGATIVE = (
    r"\b(?:awful|terrible|horrible|unacceptable|disappointed|frustrated|furious|unhappy|frustrating|poor)\b",
)
# Alternatives combine service context with an adverse action or observable outcome.
# Rule order is the stable tie-break in the single-category ablation.
GAP = r"(?:\W+\w+){0,8}\W+"
PRICE = r"(?:fee|surcharge|premium|charge|cost|amount|price)s?"
SUPPORT = r"(?:help(?:\s+(?:team|desk|line))?|support|helpline|agent|ticket|case)"
BOOKING = r"(?:app|application|website|form|checkout|upload|reservation|booking|payment\s+screen)"
REFUND = r"(?:refund|deposit|reimbursement|repayment|credit|money)"
VISIT = r"(?:appointment|visit|slot|booking|reservation|service\s+call)"
COMPLAINT_RULES = {
    "scheduling": (
        rf"\b{VISIT}\b{GAP}\b(?P<event>late|delayed|cancelled|canceled|missed|rescheduled|overbooked)\b",
        r"\b(?:arrived late|late arrival|no[- ]show|nobody (?:arrived|came|showed up)|never (?:arrived|came|showed up)|did not (?:arrive|show up)|waited all day)\b",
        r"\b(?:marked|closed|logged|recorded)\s+(?:as\s+)?(?:complete(?:d)?|finished)\b.{0,85}\bbefore\b.{0,60}\b(?:arriv\w+|reach\w+|start\w+|began)\b",
        rf"\b(?:missed|cancelled|canceled|delayed)\b{GAP}\b{VISIT}\b",
    ),
    "quality": (
        r"\b(?:rattl(?:e|es|ed|ing)|leak(?:s|ed|ing)|gouge[ds]?|scratches|scratched|stains|stained|defective|unfinished|faulty|damaged)\b",
        r"\b(?:still|remained|left)\s+(?:\w+\s+){0,2}(?:dirty|broken|grimy|uneven|loose|wet)\b",
        r"\b(?:stopp?ed|quit|abandoned|left)\s+(?:\w+\s+){0,2}(?:halfway|midway|mid-job|before finishing)\b",
        r"\b(?:incomplete|poor|substandard)\s+(?:\w+\s+){0,2}(?:cleaning|repair|installation|workmanship|work|job)\b",
    ),
    "pricing": (
        rf"\b(?:unquoted|undisclosed|hidden|unexpected|unauthori[sz]ed|extra)\s+{PRICE}\b",
        rf"\b{PRICE}\b.{{0,70}}\b(?:nobody\s+(?:said|mentioned|disclosed)|(?:was|were)\s+not\s+(?:disclosed|mentioned|quoted)|appeared\s+only|(?:higher|more)\s+than|without\s+(?:notice|warning|consent))\b",
        r"\b(?:overcharged|billed twice|double[- ]charged)\b",
    ),
    "refund": (
        rf"\b{REFUND}\b{GAP}\b(?P<event>still pending|pending|overdue|never arrived|not received|not processed|never credited|denied)\b",
        rf"\b{REFUND}\b.{{0,65}}\b(?:returned|credited|sent)\b.{{0,55}}\b(?:closed|expired|wrong|inactive)\b",
    ),
    "support": (
        rf"\b{SUPPORT}\b{GAP}\b(?P<event>ignored|unanswered|no response|never replied|hung up|disconnected)\b",
        rf"\b{SUPPORT}\b.{{0,65}}\b(?:kept|repeatedly|again)\b.{{0,55}}\b(?:resubmit|start over|start a new|open a new|repeat|transfer\w*)\b",
        r"\b(?:no one|nobody)\s+(?:answered|replied|responded)\b",
    ),
    "conduct": (
        r"\b(?:rude|insulting|disrespectful|unprofessional|abusive|dismissive|threatening)\b",
        r"\b(?:mock\w*|ridicul\w*|laughed at|made fun of|imitated)\s+(?:\w+\s+){0,3}(?:accent|disability|appearance|question|me|us)\b",
        r"\b(?:insulted|harassed|threatened|yelled at|shouted at)\b",
    ),
    "booking": (
        rf"\b{BOOKING}\b{GAP}\b(?P<event>crash\w*|froze|freezes|failed|timed out|stuck|blocked|dropped|lost|reset|error)\b",
        rf"\b(?:cannot|could not|unable to)\s+(?:\w+\s+){{0,4}}{BOOKING}\b",
    ),
}
UNMAPPED_ADVERSE = (
    r"\b(?:allergic reaction|fragrance allergy|safety hazard|contamination)\b",
)


def cue_text(text):
    value = normalize("NFKC", text).casefold().replace("’", "'")
    value = re.sub(r"\bcan't\b", "cannot", value)
    value = re.sub(r"\bwon't\b", "will not", value)
    return re.sub(r"n't\b", " not", value).replace("[synthetic]", "").strip()


def negated(text, start):
    prefix = CONTRAST.split(text[:start])[-1]
    markers = list(NEGATION.finditer(prefix))
    return bool(markers and len(WORDS.findall(prefix[markers[-1].end():])) <= 3)


def present(text, patterns):
    return any(not negated(text, match.start()) and
               ("event" not in pattern.groupindex or not negated(text, match.start("event")))
               for pattern in patterns for match in pattern.finditer(text))


def compile_rules(rules):
    return tuple(re.compile(pattern) for pattern in rules)


COMPLAINT_PATTERNS = {category: compile_rules(patterns) for category, patterns in COMPLAINT_RULES.items()}
POSITIVE_PATTERNS = compile_rules(POSITIVE)
NEGATIVE_PATTERNS = compile_rules(NEGATIVE)
UNMAPPED_PATTERNS = compile_rules(UNMAPPED_ADVERSE)
ADVERSE_PATTERNS = (*NEGATIVE_PATTERNS, *UNMAPPED_PATTERNS,
                    *(pattern for group in COMPLAINT_PATTERNS.values() for pattern in group))
REASSURANCE = re.compile(r"\b(?:no delay|no problem|not bad)\b")
CONTEXT_CONFIGURATION = {
    "version": "context-cues-v1", "clause": CLAUSE.pattern, "words": WORDS.pattern,
    "negation": NEGATION.pattern, "contrast": CONTRAST.pattern, "cause": CAUSE.pattern,
    "question": QUESTION.pattern,
    "factual": FACTUAL.pattern, "positive": POSITIVE, "negative": NEGATIVE,
    "complaints": list(COMPLAINT_RULES.items()), "unmapped": UNMAPPED_ADVERSE,
    "reassurance": REASSURANCE.pattern,
    "negation_scope_words": 3, "max_evidence_code_points": 300, "max_aspects": 20,
}


def context_fingerprint():
    return sha256(json.dumps(CONTEXT_CONFIGURATION, sort_keys=True).encode()).hexdigest()


def complaint_cues(text):
    if QUESTION.match(text) and text.endswith("?"):
        return ()
    outcome = CAUSE.split(text, maxsplit=1)[0]
    # If the outcome itself names a complaint, a causal explanation supplies
    # context for that complaint. Keep the full original clause as evidence.
    for segment in (outcome, text) if outcome != text else (text,):
        topics = tuple(category for category, patterns in COMPLAINT_PATTERNS.items()
                       if present(segment, patterns))
        if topics:
            return topics
        if present(segment, UNMAPPED_PATTERNS):
            return ("unknown",)
    return ()


def contextual_sentiment(item, fallback):
    labels = set()
    for clause in CLAUSE.finditer(item.text):
        text = cue_text(clause.group())
        if QUESTION.match(text) and text.endswith("?"):
            labels.add("neutral")
            continue
        praise = [match for pattern in POSITIVE_PATTERNS for match in pattern.finditer(text)]
        adverse = bool(complaint_cues(text)) or present(text, NEGATIVE_PATTERNS)
        reassurance = REASSURANCE.search(text)
        if adverse or any(negated(text, match.start()) for match in praise):
            labels.add("negative")
        if reassurance or any(not negated(text, match.start()) for match in praise):
            labels.add("positive")
        # Weak legacy vocabulary votes are used only when this clause has no explicit cue.
        if not (adverse or praise or reassurance):
            if FACTUAL.search(text):
                labels.add("neutral")
            elif not any(pattern.search(text) for pattern in ADVERSE_PATTERNS):
                # A negated adverse cue is weak evidence of polarity by itself.
                labels.add(fallback(ModelInput.from_normalized(item.record_id, clause.group()))["sentiment"])
    label = "mixed" if {"positive", "negative"} <= labels else (
        "negative" if "negative" in labels else "positive" if "positive" in labels else
        "neutral" if "neutral" in labels else "unknown")
    return {"sentiment": label, "confidence": None}


def contextual_complaints(item, *, multiple=True):
    aspects = []
    for match in CLAUSE.finditer(item.text):
        quote = match.group()
        if len(quote) > 300:
            continue
        topics = complaint_cues(cue_text(quote))
        for topic in topics if multiple else topics[:1]:
            aspects.append({"label": topic, "sentiment": "negative", "start": match.start(),
                            "end": match.end(), "quote": quote})
            if len(aspects) == 20:
                break
        if len(aspects) == 20:
            break
    return {"aspects": aspects, "topic_ids": list(dict.fromkeys(
        aspect["label"] for aspect in aspects if aspect["label"] != "unknown")) or ["unknown"]}
