"""Search-side lexical evidence and deterministic fusion of validated candidates."""
import re
from unicodedata import normalize

SEMANTIC_MIN = .5
LEXICAL_COVERAGE = 2 / 3
LEXICAL_MIN_SHARED = 2
LEXICAL_COVERAGE_WEIGHT = .9
SEMANTIC_WEIGHT = .55
LIMIT = 8
TOKEN = re.compile(r"[^\W_]+")
SENTENCE = re.compile(r"[^.!?;\n]+[.!?;]?")
FUNCTION_WORDS = frozenset(
    "a an and are as at be been being by for from how i in is it me my of on or our "
    "that the their them there these they this to was we were what when where which "
    "who will with would you your".split()
)
# Small search-only equivalence groups. Keep negation and domain nouns as tokens.
WORD_GROUPS = (
    ("digital", "electronic"),
    ("invoice", "receipt", "bill"),
    ("trim", "prune"),
    ("hedge", "shrub", "bush"),
)
ALIASES = {word: group[0] for group in WORD_GROUPS for word in group}


def singular(word):
    if len(word) > 4 and word.endswith("ies"):
        return word[:-3] + "y"
    if len(word) > 4 and word.endswith(("shes", "ches", "sses", "xes")):
        return word[:-2]
    if len(word) > 3 and word.endswith("s") and not word.endswith(("ss", "us", "is")):
        return word[:-1]
    return word


def lexical_terms(text, *, normalize_words):
    text = normalize("NFKC", text).casefold() if normalize_words else text.lower()
    terms = []
    for token in TOKEN.findall(text):
        if token == "synthetic" or token in FUNCTION_WORDS:
            continue
        word = singular(token) if normalize_words else token
        if normalize_words:
            if len(word) > 5 and word.endswith("ly"):
                word = word[:-2]
            # Recognize common inflections of the curated verbs (pruned, trimming).
            if word.endswith(("ed", "ing")):
                base = word[:-2] if word.endswith("ed") else word[:-3]
                word = next((form for form in (base, base + "e", base[:-1])
                             if form in ALIASES), word)
            word = ALIASES.get(word, word)
        terms.append(word)
    return set(terms)


def lexical_match(query, text, *, normalize_words, reject_weak=True, prepared=None):
    """Return the strongest passage with coverage evidence for a multiword query."""
    best = None
    passages = prepared if prepared is not None else [(match.group().strip(), lexical_terms(match.group().strip(), normalize_words=normalize_words)) for match in SENTENCE.finditer(text)]
    for passage, cached_terms in passages:
        terms = set(cached_terms)
        shared = len(query & terms)
        coverage = shared / len(query)
        if not shared or (reject_weak and (shared < LEXICAL_MIN_SHARED or coverage < LEXICAL_COVERAGE)):
            continue
        # A closer passage breaks coverage ties without requiring phrase order.
        score = (coverage, shared / len(terms))
        if best is None or score > best[0]:
            quote = passage[:300]
            if len(passage) > 300:
                first = next((token.start() for token in TOKEN.finditer(passage)
                              if lexical_terms(token.group(), normalize_words=normalize_words) & query), 0)
                quote = passage[max(0, first - 80):max(0, first - 80) + 300]
            best = score, quote
    return best


def merge_hits(semantic_hits, lexical_hits, limit=LIMIT):
    """Merge by record ID. Semantic methods retain genuine cosine values."""
    candidates = {}
    for hit in semantic_hits:
        key = hit["record_id"]
        if key not in candidates or hit["similarity"] > candidates[key]["similarity"]:
            candidates[key] = hit
    ranked = []
    for key in candidates.keys() | lexical_hits.keys():
        semantic = candidates.get(key)
        lexical = lexical_hits.get(key)
        if lexical:
            (coverage, density), quote = lexical
            score = coverage * LEXICAL_COVERAGE_WEIGHT + density * (1 - LEXICAL_COVERAGE_WEIGHT)
            if semantic:
                score += SEMANTIC_WEIGHT * semantic["similarity"]
                hit = {**semantic, "quote": quote}
            else:
                hit = {"record_id": key, "quote": quote, "method": "lexical"}
        else:
            score = SEMANTIC_WEIGHT * semantic["similarity"]
            hit = semantic
        ranked.append((score, key, hit))
    return [hit for _, _, hit in sorted(ranked, key=lambda row: (-row[0], row[1]))[:limit]]
