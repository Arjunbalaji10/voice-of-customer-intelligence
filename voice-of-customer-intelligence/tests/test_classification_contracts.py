import unittest

from engine.classification.contracts import ModelInput, InvalidModelOutput, validate_complaints, validate_sentiment


class ClassificationContractTests(unittest.TestCase):
    def test_redacted_input_uses_its_own_hash(self):
        item = ModelInput.from_normalized("fixture", "Ask demo@example.test or +1 (202) 555-0100")
        self.assertEqual(item.text, "Ask [email] or [phone]")
        self.assertEqual(item.input_hash, ModelInput.from_normalized("other", "Ask [email] or [phone]").input_hash)
        self.assertNotIn("Ask", repr(item))

    def test_strict_sentiment_output(self):
        fixture = {"sentiment": "unknown", "confidence": None}
        self.assertEqual(validate_sentiment(fixture), fixture)
        for output in ({"sentiment": "great", "confidence": 0.5}, {"sentiment": "neutral", "confidence": True},
                       {"sentiment": "mixed", "confidence": float("nan")}, {**fixture, "extra": 1}):
            with self.assertRaisesRegex(InvalidModelOutput, "^MODEL_OUTPUT_INVALID$"):
                validate_sentiment(output)

    def test_complaint_offsets_are_code_points_and_bound_to_evidence(self):
        item = ModelInput.from_normalized("fixture", "😀 late visit")
        evidence = {"label": "schedule", "sentiment": "negative", "start": 2, "end": 6, "quote": "late"}
        fixture = {"aspects": [evidence], "topic_ids": ["schedule"]}
        self.assertEqual(validate_complaints(fixture, item, frozenset({"schedule"})), fixture)
        for output in ({**fixture, "topic_ids": ["unapproved"]},
                       {**fixture, "aspects": [{**evidence, "start": 3}]},
                       {**fixture, "aspects": [{**evidence, "quote": "missed"}]},
                       {**fixture, "aspects": [evidence] * 21}):
            with self.assertRaises(InvalidModelOutput):
                validate_complaints(output, item, frozenset({"schedule"}))
