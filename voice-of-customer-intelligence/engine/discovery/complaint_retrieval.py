"""Complaint-specific query concepts and bounded passage fusion for local search."""
from dataclasses import dataclass
from hashlib import sha256
import json
import re

from engine.classification.context import cue_text, negated
from engine.classification.contracts import ModelInput
from engine.classification.pain_points import extract_pain_points
from engine.discovery.retrieval import LIMIT, lexical_terms

# Issue concepts describe adverse events. Entity concepts keep an event attached
# to what it affected. Neither a category label nor an entity alone admits a hit.
ISSUES = {
    "scheduling": {
        "delay": r"\b(?:late|delay\w*|waited|overdue)\b",
        "nonarrival": r"\b(?:no[- ]show|never (?:arrived|came)|did not (?:arrive|show up)|nobody showed up)\b",
        "premature_close": r"\b(?:clos\w*|complet\w*|finish\w*)\b.{0,65}\bbefore\b.{0,60}\b(?:arriv\w*|reach\w*|showed up|got there|began|start\w*)\b",
    },
    "quality": {
        "noise": r"\b(?:nois\w*|rattl\w*|vibrat\w*|buzz\w*|grind\w*)\b",
        "leak": r"\b(?:leak\w*|dripp\w*|seep\w*|(?:water|fluid|liquid) escap\w*)\b",
        "unfinished": r"\b(?:unfinished|incomplete|halfway|midway|abandoned|partially done)\b",
        "overheat": r"\b(?:overheat\w*|too hot)\b",
    },
    "pricing": {
        "undisclosed": r"\b(?:unexpected|hidden|undisclosed|unquoted|unauthori[sz]ed|nobody (?:mentioned|disclosed)|not (?:mentioned|disclosed|quoted)|appeared only|without notice)\b",
        "duplicate_charge": r"\b(?:duplicate (?:\w+ ){0,3}(?:fee|charge|payment)|billed twice|charged twice|double[- ]charged)\b",
    },
    "refund": {
        "inactive_destination": r"\b(?:inactive|closed|expired|invalid)\b",
        "unpaid": r"\b(?:pending|overdue|not (?:been )?(?:returned|received|credited)|never received)\b",
    },
    "support": {
        "repeat_case": r"\b(?:reopen\w*|resubmit\w*|start (?:a new|over)|open a new|repeat the request)\b",
        "unanswered": r"\b(?:ignored|unanswered|no response|never replied)\b",
    },
    "conduct": {
        "ridicule": r"\b(?:ridicul\w*|mock\w*|laughed at|made fun of|imitated)\b",
        "disrespect": r"\b(?:rude|disrespectful|unprofessional|insult\w*)\b",
    },
    "booking": {
        "blocked_workflow": r"\b(?:block\w*|cannot|could not|unable to|crash\w*|freez\w*|froze|hung|hangs|dropped|timed out|timeout|fail\w*)\b",
        "freeze": r"\b(?:freez\w*|froze|hung|hangs)\b",
        "data_loss": r"\b(?:dropped|lost|wiped|reset)\b",
        "timeout": r"\b(?:timed out|timeout|server timeout)\b",
        "login_failure": r"\b(?:log[- ]?in|sign[- ]?in|authenticat\w*)\b.{0,36}\b(?:fail\w*|error|reject\w*)\b",
    },
}
ENTITIES = {
    "visit": r"\b(?:appointment|visit|job|arrival|arrived|slot|scheduled|worker)\b",
    "worker": r"\b(?:employee|worker|customer|professional|technician|therapist|installer|fitter|agent)\b",
    "billing": r"\b(?:invoice|receipt|bill|billed|fee|surcharge|premium|extra\w*|charge\w*|payment)\b",
    "refund": r"\b(?:repayment|refund|reimbursement|deposit|returned|credited)\b",
    "support": r"\b(?:help|support|helpline|ticket|case|dispute)\b",
    "interface": r"\b(?:online|form|screen|site|website|app|upload|booking|checkout|page|log[- ]?in|sign[- ]?in)\b",
    "paint": r"\b(?:paint\w*|coat(?:ing|s)?)\b",
    "dryer": r"\b(?:dryer|tumble dryer)\b",
    "washer": r"\b(?:washer|washing machine)\b",
    "fridge": r"\b(?:fridge|refrigerator)\b",
    "installation": r"\b(?:install\w*|fitt(?:er|ing|ed))\b",
    "assembly": r"\b(?:assembl\w*|put together)\b",
    "printing": r"\b(?:print\w*|hard cop(?:y|ies))\b",
    "verification": r"\b(?:(?:verification|security|access) code|otp)\b",
}
SPECIFIC = frozenset({"paint", "dryer", "washer", "fridge", "installation", "assembly", "printing", "verification"})
EXTRACTION_VERSION = "complaint-concepts-v1"
LEXICAL_WEIGHT = .15
BASE_RANK_WEIGHT = .2
PASSAGE_DENSITY_WEIGHT = .1
MIN_QUERY_TERMS = 2
CONFIGURATION = {
    "version": EXTRACTION_VERSION, "issues": ISSUES, "entities": ENTITIES,
    "required_specific_entities": sorted(SPECIFIC), "minimum_query_terms": MIN_QUERY_TERMS,
    "lexical_weight": LEXICAL_WEIGHT, "stage_d_rank_weight": BASE_RANK_WEIGHT,
    "passage_density_weight": PASSAGE_DENSITY_WEIGHT,
    "relevance": "same-category event agreement and entity overlap; require all explicit specific entities",
}
ISSUE_PATTERNS = {category: {key: re.compile(pattern) for key, pattern in concepts.items()}
                  for category, concepts in ISSUES.items()}
ENTITY_PATTERNS = {key: re.compile(pattern) for key, pattern in ENTITIES.items()}


@dataclass(frozen=True)
class QueryIntent:
    issues: dict
    entities: frozenset
    terms: frozenset


def configuration_hash():
    return sha256(json.dumps(CONFIGURATION, sort_keys=True).encode()).hexdigest()


def matched(text, patterns):
    return frozenset(key for key, pattern in patterns.items()
                     if any(not negated(text, match.start()) for match in pattern.finditer(text)))


def query_intent(query):
    text = cue_text(query)
    terms = frozenset(lexical_terms(text, normalize_words=True))
    if len(terms) < MIN_QUERY_TERMS:
        return None
    entities = matched(text, ENTITY_PATTERNS)
    issues = {category: hits for category, patterns in ISSUE_PATTERNS.items()
              if (hits := matched(text, patterns))}
    return QueryIntent(issues, entities, terms) if issues and entities else None


def passage_score(intent, aspect, *, strict):
    category = aspect["label"]
    expected = intent.issues.get(category)
    if not expected:
        return None
    text = cue_text(aspect["quote"])
    issues = matched(text, ISSUE_PATTERNS[category])
    entities = matched(text, ENTITY_PATTERNS)
    common = entities & intent.entities
    if not common or not expected <= issues:
        return None
    if strict and not (intent.entities & SPECIFIC) <= entities:
        return None
    passage_terms = lexical_terms(text, normalize_words=True)
    overlap = intent.terms & passage_terms
    density = len(overlap) / max(1, len(passage_terms))
    return (1 + len(common) / len(intent.entities) +
            LEXICAL_WEIGHT * len(overlap) / len(intent.terms) + PASSAGE_DENSITY_WEIGHT * density)


def refine_complaints(records, query, legacy_hits, *, narrow=True, fusion=True, strict=True):
    intent = query_intent(query)
    if intent is None:
        return legacy_hits
    matches = {}
    for record in records:
        aspects = [a for a in record["complaints"]["aspects"] if a["label"] in intent.issues]
        if not aspects:
            continue
        passages = aspects
        if narrow:
            # Derive narrower evidence from verified parent clauses. Imported
            # pain_points are display data, never candidate evidence.
            item = ModelInput.from_normalized(record["record_id"], record["model_input"])
            passages = [*aspects, *extract_pain_points(item, aspects)]
        best = max(((score, aspect["quote"]) for aspect in passages
                    if (score := passage_score(intent, aspect, strict=strict)) is not None),
                   default=None, key=lambda entry: entry[0])
        if best is not None:
            matches[record["record_id"]] = best

    if not fusion:
        selected = {hit["record_id"] for hit in legacy_hits}
        additions = [{"record_id": key, "quote": quote, "method": "lexical"}
                     for key, (_, quote) in sorted(matches.items(), key=lambda entry: (-entry[1][0], entry[0]))
                     if key not in selected]
        return [*legacy_hits, *additions][:LIMIT]

    ranked = []
    legacy = {hit["record_id"]: (rank, hit) for rank, hit in enumerate(legacy_hits, 1)}
    candidates = matches.keys() if strict else (matches.keys() | legacy.keys())
    for key in candidates:
        if key in legacy:
            rank, hit = legacy[key]
            score, _ = matches.get(key, (0, ""))
            ranked.append((score + BASE_RANK_WEIGHT / rank, key, hit))
        else:
            score, quote = matches[key]
            ranked.append((score, key, {"record_id": key, "quote": quote, "method": "lexical"}))
    return [hit for _, _, hit in sorted(ranked, key=lambda row: (-row[0], row[1]))[:LIMIT]]
