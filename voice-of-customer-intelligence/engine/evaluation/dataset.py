"""Validate and bind reviewed inputs before the runner can invoke inference."""
from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path

from engine.classification.contracts import ModelInput
from engine.classification.local_model import TOPICS
from engine.discovery.root_cause import PATTERNS
from engine.etl.feedback import digest, validate_feedback
from engine.ingestion.csv_import import ingest_csv

FILES = ("feedback.csv", "labels.json", "queries.json", "groups.json")
CLASSES = ("positive", "negative", "neutral", "mixed")
INDEPENDENT_REVIEW = "independent_human_review"
SINGLE_HUMAN_REVIEW = "single_human_ai_assisted"
SINGLE_HUMAN_FIELDS = {
    "human_reviewer_count", "ai_assisted", "independent_double_review", "reviewed_at",
    "protocol_approval_reference", "annotation_approval_reference",
    "reference_validation_reference", "leakage_adjudication_reference",
    "freeze_approval_reference",
}


def require(condition, code):
    if not condition:
        raise ValueError(code)


def valid_span(span, text):
    start, end, quote = (span.get(k) for k in ("start", "end", "quote"))
    return (type(start) is int and type(end) is int and 0 <= start < end <= len(text)
            and isinstance(quote, str) and text[start:end] == quote)


def review_method(manifest):
    """Legacy manifests select the original pathway only."""
    return manifest.get("review_method", INDEPENDENT_REVIEW)


def nonblank(value):
    return isinstance(value, str) and bool(value.strip())


def utc_timestamp(value, code):
    require(isinstance(value, str) and value.endswith("Z"), code)
    try:
        return validate_feedback({"original_text": "timestamp", "source_created_at": value}).source_created_at
    except ValueError as exc:
        raise ValueError(code) from exc


def validate_review_gate(manifest):
    require(isinstance(manifest, dict), "INVALID_EVALUATION_MANIFEST")
    require(manifest.get("dataset_type") == "synthetic", "SYNTHETIC_REQUIRED")
    method = review_method(manifest)
    if "review_attestations" in manifest:
        require("review_method" in manifest, "REVIEW_METHOD_REQUIRED")
    require(method in (INDEPENDENT_REVIEW, SINGLE_HUMAN_REVIEW), "UNSUPPORTED_REVIEW_METHOD")
    require(manifest.get("review_status") == "human_reviewed" and
            nonblank(manifest.get("review_reference")), "HUMAN_REVIEW_REQUIRED")
    require(manifest.get("freeze_status") == "frozen", "FROZEN_DATASET_REQUIRED")
    # Keep the legacy error for an absent freeze timestamp.
    require(isinstance(manifest.get("frozen_at"), str) and manifest["frozen_at"].endswith("Z"),
            "FROZEN_DATASET_REQUIRED")
    frozen_at = utc_timestamp(manifest["frozen_at"], "INVALID_FREEZE_TIMESTAMP")

    if method == INDEPENDENT_REVIEW:
        require("review_attestations" not in manifest, "CONTRADICTORY_REVIEW_ATTESTATIONS")
        return

    attestations = manifest.get("review_attestations")
    require(isinstance(attestations, dict), "SINGLE_HUMAN_ATTESTATIONS_REQUIRED")
    require(attestations.keys() <= SINGLE_HUMAN_FIELDS, "INVALID_SINGLE_HUMAN_ATTESTATION_FIELDS")
    require(type(attestations.get("human_reviewer_count")) is int and
            attestations["human_reviewer_count"] == 1 and attestations.get("ai_assisted") is True and
            attestations.get("independent_double_review") is False, "CONTRADICTORY_REVIEW_ATTESTATIONS")
    for key, code in (
        ("protocol_approval_reference", "PROTOCOL_APPROVAL_REQUIRED"),
        ("annotation_approval_reference", "ANNOTATION_APPROVAL_REQUIRED"),
        ("reference_validation_reference", "REFERENCE_VALIDATION_REQUIRED"),
        ("leakage_adjudication_reference", "LEAKAGE_ADJUDICATION_REQUIRED"),
        ("freeze_approval_reference", "FREEZE_APPROVAL_REQUIRED"),
    ):
        require(nonblank(attestations.get(key)), code)
    freeze_ref = attestations["freeze_approval_reference"].strip()
    require(freeze_ref not in {manifest["review_reference"].strip(),
                              attestations["protocol_approval_reference"].strip(),
                              attestations["annotation_approval_reference"].strip()},
            "DISTINCT_FREEZE_APPROVAL_REQUIRED")
    reviewed_at = utc_timestamp(attestations.get("reviewed_at"), "INVALID_REVIEW_TIMESTAMP")
    require(reviewed_at <= frozen_at, "REVIEW_AFTER_FREEZE")


def load_dataset(directory: Path, source: str):
    manifest = json.loads((directory / "manifest.json").read_bytes())
    validate_review_gate(manifest)
    if review_method(manifest) == SINGLE_HUMAN_REVIEW:
        require(nonblank(manifest.get("dataset_version")) and
                type(manifest.get("record_count")) is int and manifest["record_count"] == 50,
                "INVALID_EVALUATION_MANIFEST")
    raw = {name: (directory / name).read_bytes() for name in FILES}
    require({name: sha256(data).hexdigest() for name, data in raw.items()} == manifest.get("hashes"),
            "DATASET_HASH_MISMATCH")
    ingest = ingest_csv(BytesIO(raw["feedback.csv"]), source_id=source)
    require(ingest.counts() == {"inserted": 50, "duplicate": 0, "rejected": 0}, "GOLD_CSV_INVALID")
    texts, record_ids = {}, {}
    for row in ingest.accepted:
        key = row.feedback.external_record_id
        require(bool(key) and row.feedback.original_text.startswith("[SYNTHETIC]"), "GOLD_ID_OR_MARKER_INVALID")
        record_ids[key] = digest(f"{source}:external:{key}")
        texts[key] = ModelInput.from_normalized(record_ids[key], row.normalized_text).text
    labels, queries, groups = (json.loads(raw[name]) for name in FILES[1:])
    require(manifest.get("record_count") == 50 and set(labels) == set(texts), "GOLD_LABEL_IDS_INVALID")
    for key, label in labels.items():
        require(label.get("status") == "human_reviewed" and label.get("sentiment") in CLASSES and
                type(label.get("abstain")) is bool, "GOLD_LABEL_INVALID")
        topics = label["complaints"]
        require(len(topics) == len(set(topics)) and set(topics) <= TOPICS.keys(), "GOLD_TOPICS_INVALID")
        for field, categories in (("pain_points", topics), ("factors", PATTERNS)):
            seen = set()
            for span in label[field]:
                require(span["label"] in categories and valid_span(span, texts[key]), "GOLD_SPAN_INVALID")
                identity = (span["label"], span["start"], span["end"])
                require(identity not in seen, "GOLD_SPAN_DUPLICATE")
                seen.add(identity)
                if field == "factors":
                    require(span["attribution"] in ("customer", "another_party") and
                            span["assertion"] in ("affirmed", "negated", "speculative") and
                            type(span["affirmative_support"]) is bool and
                            (not span["affirmative_support"] or
                             (span["attribution"], span["assertion"]) == ("customer", "affirmed")),
                            "GOLD_FACTOR_INVALID")
    for cases, id_field, refs in ((queries, "query_id", "relevant_ids"), (groups, "group_id", "members")):
        ids = set()
        for case in cases:
            identifier = case.get(id_field)
            members = case[refs]
            require(isinstance(identifier, str) and identifier and identifier not in ids and
                    case.get("status") == "human_reviewed" and len(members) == len(set(members)) and
                    set(members) <= texts.keys(), "GOLD_CASE_INVALID")
            ids.add(identifier)
    require(sum(bool(q["relevant_ids"]) for q in queries) >= 18 and
            sum(not q["relevant_ids"] for q in queries) >= 6, "GOLD_QUERY_COVERAGE_INVALID")
    for q in queries:
        require(type(q["complaints_only"]) is bool and isinstance(q["query"], str) and
                0 < len(q["query"].strip()) <= 500 and
                (not q["complaints_only"] or all(labels[key]["complaints"] for key in q["relevant_ids"])),
                "GOLD_QUERY_INVALID")
    require(bool(groups), "GOLD_GROUPS_REQUIRED")
    for group in groups:
        require(len(group["members"]) >= 3 and set(group["expected_factors"]) <= PATTERNS.keys() and
                all(type(group[k]) is bool for k in ("contested", "duplicate_template", "expect_linked_action")) and
                (not group["contested"] or not group["expected_factors"]), "GOLD_GROUP_INVALID")
    return manifest, raw["feedback.csv"], texts, record_ids, labels, queries, groups
