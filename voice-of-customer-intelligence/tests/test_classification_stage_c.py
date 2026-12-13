from datetime import datetime, timezone
from io import BytesIO
import unittest

from engine.classification.contracts import InvalidModelOutput, ModelInput, validate_complaints
from engine.classification.local_model import LocalModel, StageBLocalModel, TOPICS
from engine.discovery.pipeline import run_pipeline
from engine.discovery.search import search_snapshot


class ContextualClassificationTests(unittest.TestCase):
    def setUp(self):
        self.model = LocalModel()

    def test_sentiment_context_and_abstention(self):
        cases = {
            "The motor runs smoothly again.": "positive",
            "The dishwasher still leaks underneath.": "negative",
            "The portal displays the reference number.": "neutral",
            "Does the installation include adapters?": "neutral",
            "The technician was friendly, yet the motor still rattles.": "mixed",
            "The repaint did not look good.": "negative",
            "The cabinet did not leak.": "unknown",
            "Spline QZV morphology.": "unknown",
        }
        for text, expected in cases.items():
            with self.subTest(text=text):
                item = ModelInput.from_normalized("test", text)
                self.assertEqual(self.model.analyze_sentiment(item), {"sentiment": expected, "confidence": None})

    def test_separate_complaint_cues_and_multiple_categories_in_one_clause(self):
        item = ModelInput.from_normalized(
            "test", "🪛 The installer was friendly, yet the basin still leaks and the invoice has an undisclosed fee.")
        result = self.model.classify_complaints(item)
        self.assertEqual(result, self.model.classify_complaints(item))
        self.assertEqual(result["topic_ids"], ["quality", "pricing"])
        self.assertEqual(len(result["aspects"]), 2)
        self.assertTrue(all(aspect["quote"] == item.text for aspect in result["aspects"]))
        self.assertEqual(result, validate_complaints(result, item, frozenset(TOPICS)))
        with self.assertRaises(InvalidModelOutput):
            validate_complaints({**result, "topic_ids": ["made_up"]}, item, frozenset(TOPICS))
        with self.assertRaises(InvalidModelOutput):
            validate_complaints({**result, "aspects": [{**result["aspects"][0], "quote": "invented"}]},
                                item, frozenset(TOPICS))

    def test_no_complaint_for_ordinary_or_negated_mentions(self):
        for text in ("The app didn't crash during onboarding.", "The bill had no hidden charges.",
                     "Does a surcharge apply after five?", "The technician was polite and helpful.",
                     "The appointment was not cancelled.", "The refund is no longer pending."):
            with self.subTest(text=text):
                item = ModelInput.from_normalized("test", text)
                self.assertEqual(self.model.classify_complaints(item)["aspects"], [])

    def test_cause_keeps_full_quote_without_promoting_a_second_outcome(self):
        text = "The reservation was cancelled because the app crashed."
        result = self.model.classify_complaints(ModelInput.from_normalized("test", text))
        self.assertEqual(result["topic_ids"], ["scheduling"])
        self.assertEqual([a["quote"] for a in result["aspects"]], [text])

    def test_implicit_complaint_recovers_eligibility_with_same_embedding(self):
        text = "The basin still leaks underneath."
        raw = ("external_record_id,original_text\nexample," + text + "\n").encode()
        source = "stage-c-regression"
        cutoff = datetime(2026, 12, 8, tzinfo=timezone.utc)
        legacy = StageBLocalModel()
        old = run_pipeline(BytesIO(raw), source=source, as_of=cutoff, model=legacy)
        report = run_pipeline(BytesIO(raw), source=source, as_of=cutoff)
        self.assertFalse(old["analysis"]["records"][0]["complaints"]["aspects"])
        self.assertEqual(self.model.embed(text), legacy.embed(text))
        hits = search_snapshot({"report": report, "query": "basin leaks", "complaints_only": True})["hits"]
        self.assertEqual([hit["quote"] for hit in hits], [text])
        self.assertEqual(report, run_pipeline(BytesIO(raw), source=source, as_of=cutoff))
