"""Small auditable supervised baseline; no network or pretrained downloads.

Multinomial Naive Bayes learns from the bundled seed examples. Semantic vectors
combine normalized topic posteriors and signed lexical hashes (coarse
supervised semantics, not transformer embeddings). Confidence is deliberately null: scores are not calibrated.
"""
from collections import Counter
from dataclasses import asdict
from math import exp, log, sqrt
import re

from engine.classification.contracts import ModelInput, ModelRevision
from engine.classification.context import context_fingerprint, contextual_complaints, contextual_sentiment
from engine.etl.feedback import digest

TOPICS = {
    "scheduling": ("Appointment reliability", "late delay delayed appointment cancelled cancellation reschedule waiting no-show arrival slot", "Audit missed slots and confirm technician availability before booking."),
    "quality": ("Service quality and repeat work", "dirty cleaning stains repair broken faulty leakage unfinished damage damaged poor workmanship", "Review repeat-work evidence and pilot a post-service quality checklist."),
    "pricing": ("Price transparency", "price expensive charge charged hidden bill fee cost invoice extra overpriced", "Compare quoted and final invoices and disclose additional charges before work."),
    "refund": ("Refund resolution", "refund reimbursement payment money pending reversed credit return wallet", "Audit unresolved refund cases and publish a resolution timeline."),
    "support": ("Customer support responsiveness", "support agent helpline response unanswered ticket complaint escalation chat ignored", "Review unanswered tickets and assign an accountable escalation owner."),
    "conduct": ("Professional conduct", "rude behaviour behavior impolite disrespectful unsafe unprofessional polite courteous respectful professional", "Review cited conduct reports and reinforce professional conduct coaching."),
    "booking": ("Booking experience", "app booking crash crashed login error checkout website address location otp unavailable", "Reproduce cited booking failures and prioritize the affected journey."),
}
SENTIMENT_SEEDS = {
    "positive": ["excellent great wonderful happy satisfied helpful amazing perfect recommend reliable", "clean spotless thorough skilled efficient friendly successful fixed resolved", "on time punctual prompt smooth easy affordable transparent courteous", "not bad not delay not problem not issues", "not bad no problem no delay no issues", "The technician did an excellent job and I am happy", "The service was good and the staff were helpful"],
    "negative": ["terrible awful disappointed unhappy dissatisfied worst bad frustrating unacceptable", "late cancelled delayed rude broken dirty hidden expensive ignored pending poor", "crashed failed unanswered unresolved extra overpriced careless leakage stains waiting", "failed failure unresolved damaged careless horrible never arrived", "not good not happy not satisfied not clean", "The technician did a poor job and I am disappointed", "I waited all day and nobody arrived"],
    "neutral": ["The appointment is scheduled for tomorrow", "I booked a service and received a confirmation", "The technician visited my home today", "Please tell me the service hours", "I have a question about the booking", "The invoice lists the service date"],
}
STOP = set("the a an and or is was were are be been being i my me we our it this that for of to in on at from with as during did do does have has had am so very really technician professional service visit home today booked received please tell hours urban company synthetic demo area ac bathroom salon plumbing appliance repair cleaning appointment booking support agent final after before all day nobody".split())
TOKEN = re.compile(r"[a-z]+(?:'[a-z]+)?")

def tokens(text):
    raw = TOKEN.findall(text.lower())
    words = []
    negate = False
    for word in raw:
        if word in {"not", "no", "never"}:
            negate = True
            continue
        if word in {"but", "however"}:
            negate = False
            continue
        if word in STOP:
            continue
        words.append(("not_" if negate else "") + word)
        negate = False
    return words


class Bayes:
    def __init__(self, examples, *, topic=False):
        self.tokenize = (lambda text: [w for w in TOKEN.findall(text.lower()) if w not in (STOP - set("repair cleaning appointment booking support agent".split()))]) if topic else tokens
        self.counts = {label: Counter(t for text in texts for t in self.tokenize(text)) for label, texts in examples.items()}
        self.vocab = set().union(*(set(c) for c in self.counts.values()))
        self.total = {k: sum(v.values()) for k, v in self.counts.items()}

    def probabilities(self, text):
        counts = Counter(t for t in self.tokenize(text) if t in self.vocab)
        if not counts:
            return None
        scores = {k: sum(n * log((self.counts[k][t] + 0.5) / (self.total[k] + 0.5 * len(self.vocab))) for t, n in counts.items()) for k in self.counts}
        high = max(scores.values())
        weights = {k: exp(v - high) for k, v in scores.items()}
        return {k: v / sum(weights.values()) for k, v in weights.items()}

class StageBLocalModel:
    taxonomy_version = "uc-journey-v1"
    def __init__(self):
        self.sentiment = Bayes(SENTIMENT_SEEDS)
        self.topics = Bayes({k: [v[1]] for k, v in TOPICS.items()}, topic=True)
        config = digest(repr((TOPICS, SENTIMENT_SEEDS, sorted(STOP), "nb-alpha-.5-negation-clause-v2-thresholds-.48-.28-hybrid71-v1")))
        self.revision = ModelRevision("uc-local-naive-bayes", config, "clause-v1", "1", config)

    def analyze_sentiment(self, item):
        if not re.search(r"[a-zA-Z]", item.text):
            return {"sentiment": "unknown", "confidence": None}
        labels = []
        for clause in re.split(r"[.!?;\n]|\bbut\b|\bhowever\b", item.text.lower()):
            probs = self.sentiment.probabilities(clause)
            if probs and max(probs.values()) >= 0.48:
                labels.append(max(probs, key=probs.get))
        label = "mixed" if {"positive", "negative"} <= set(labels) else (
            "negative" if "negative" in labels else "positive" if "positive" in labels else "neutral" if labels else "unknown")
        return {"sentiment": label, "confidence": None}

    def classify_complaints(self, item):
        aspects = []
        for match in re.finditer(r"(?:(?!\bbut\b|\bhowever\b)[^.!?;\n])+[.!?;]?", item.text):
            clause = match.group()
            if self.analyze_sentiment(ModelInput.from_normalized(item.record_id, clause))["sentiment"] not in {"negative", "mixed"}:
                continue
            probs = self.topics.probabilities(clause)
            topic = max(probs, key=probs.get) if probs and max(probs.values()) >= 0.28 else "unknown"
            # No truncation or fabricated quote; long evidence is explicitly skipped.
            if len(clause) <= 300:
                aspects.append({"label": topic, "sentiment": "negative", "start": match.start(), "end": match.end(), "quote": clause})
            if len(aspects) == 20:
                break
        return {"aspects": aspects, "topic_ids": list(dict.fromkeys(a["label"] for a in aspects if a["label"] != "unknown"))[:10] or ["unknown"]}

    def embed(self, text):
        probabilities = self.topics.probabilities(text)
        vector = [probabilities[k] for k in TOPICS] if probabilities else [0.0] * len(TOPICS)
        norm = sqrt(sum(v*v for v in vector))
        topic = [v / norm for v in vector] if norm else vector
        # Stable signed feature hashing retains previously unseen issue terms.
        # Topic posteriors provide coarse semantics; hashed lexical features
        # permit repeated issues outside the supervised taxonomy to cluster.
        lexical = [0.0] * 64
        for term, n in Counter(self.topics.tokenize(text)).items():
            hashed = int(digest(term)[:16], 16)
            lexical[hashed % 64] += (1 if (hashed // 64) % 2 else -1) * (1 + log(n))
        norm = sqrt(sum(v*v for v in lexical))
        lexical = [v/norm for v in lexical] if norm else lexical
        vector = [.96*v for v in topic] + [.28*v for v in lexical]
        norm = sqrt(sum(v*v for v in vector))
        return [v/norm for v in vector] if norm else vector

    def metadata(self):
        return {**asdict(self.revision), "taxonomy_version": self.taxonomy_version,
                "embedding": "topic-posterior-signed-hash-v1", "dimension": len(TOPICS) + 64,
                "limitations": "Small English seed corpus; uncalibrated; coarse supervised semantics plus hashed lexical features; hash collisions possible; not a pretrained language model."}


class LocalModel(StageBLocalModel):
    """Contextual classification with the Stage B embedding model."""

    def __init__(self):
        super().__init__()
        config = digest(f"{self.revision.configuration_hash}:{context_fingerprint()}")
        self.revision = ModelRevision("uc-local-contextual", config, "context-cues-v1", "1", config)

    def analyze_sentiment(self, item):
        return contextual_sentiment(item, super().analyze_sentiment)

    def classify_complaints(self, item):
        return contextual_complaints(item)

    def metadata(self):
        return {**super().metadata(), "limitations": (
            "English contextual rules and small sentiment seed corpus; uncalibrated. "
            "Topic and lexical-hash embeddings retain Stage B limitations.")}
