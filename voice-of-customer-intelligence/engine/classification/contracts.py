"""Provider-neutral classification interfaces. Callers must supply a model."""

from dataclasses import dataclass
from math import isfinite
from typing import Literal, Protocol

from engine.etl.feedback import NORMALIZATION_VERSION, REDACTION_VERSION, digest, redact_model_input

Sentiment = Literal["positive", "neutral", "negative", "mixed", "unknown"]
SENTIMENTS = {"positive", "neutral", "negative", "mixed", "unknown"}


class InvalidModelOutput(ValueError):
    """Safe provider output validation failure."""


@dataclass(frozen=True, slots=True, repr=False)
class ModelInput:
    record_id: str
    text: str
    input_hash: str
    normalization_version: str = NORMALIZATION_VERSION
    redaction_version: str = REDACTION_VERSION
    contract_version: str = "1"

    @classmethod
    def from_normalized(cls, record_id: str, text: str) -> "ModelInput":
        redacted = redact_model_input(text)
        return cls(record_id, redacted, digest(redacted))


@dataclass(frozen=True, slots=True)
class ModelRevision:
    model_id: str
    revision: str
    prompt_version: str
    schema_version: str
    configuration_hash: str


class SentimentAnalyzer(Protocol):
    revision: ModelRevision

    def analyze_sentiment(self, item: ModelInput) -> object: ...


class ComplaintClassifier(Protocol):
    revision: ModelRevision
    taxonomy_version: str

    def classify_complaints(self, item: ModelInput) -> object: ...


def _require(condition: bool) -> None:
    if not condition:
        raise InvalidModelOutput("MODEL_OUTPUT_INVALID")


def validate_sentiment(output: object) -> dict:
    _require(isinstance(output, dict) and output.keys() == {"sentiment", "confidence"})
    label, confidence = output["sentiment"], output["confidence"]
    _require(isinstance(label, str) and label in SENTIMENTS)
    _require(confidence is None or (
        type(confidence) in (int, float) and 0 <= confidence <= 1 and isfinite(confidence)))
    return {"sentiment": label, "confidence": confidence}


def validate_complaints(output: object, item: ModelInput, topic_ids: frozenset[str]) -> dict:
    _require(isinstance(output, dict) and output.keys() == {"aspects", "topic_ids"})
    aspects, topics = output["aspects"], output["topic_ids"]
    _require(isinstance(aspects, list) and len(aspects) <= 20)
    _require(isinstance(topics, list) and len(topics) <= 10)
    _require(all(isinstance(topic, str) and topic in topic_ids | {"unknown"} for topic in topics))
    _require(len(set(topics)) == len(topics) and ("unknown" not in topics or len(topics) == 1))
    checked = []
    for aspect in aspects:
        _require(isinstance(aspect, dict) and aspect.keys() == {"label", "sentiment", "start", "end", "quote"})
        label, sentiment = aspect["label"], aspect["sentiment"]
        start, end, quote = aspect["start"], aspect["end"], aspect["quote"]
        _require(isinstance(label, str) and bool(label.strip()) and len(label) <= 80)
        _require(isinstance(sentiment, str) and sentiment in SENTIMENTS)
        _require(type(start) is int and type(end) is int and 0 <= start < end <= len(item.text))
        _require(isinstance(quote, str) and 0 < len(quote) <= 300 and quote == item.text[start:end])
        checked.append(dict(aspect))
    return {"aspects": checked, "topic_ids": list(topics)}
