from datetime import datetime
from io import BytesIO
import csv
import io
from pathlib import Path
import unittest
from unittest.mock import patch

from engine.classification.contracts import InvalidModelOutput, ModelInput, validate_complaints
from engine.classification.local_model import LocalModel, TOPICS
from engine.classification.pain_points import POLICY, extract_pain_points, validate_pain_points
from engine.discovery.pipeline import run_pipeline
from engine.discovery.root_cause import extract
from engine.discovery.search import search_snapshot

AS_OF = datetime.fromisoformat("2026-12-08T00:00:00+00:00")


def evidence(text):
    item = ModelInput.from_normalized("evidence-test", text)
    aspects = validate_complaints(LocalModel().classify_complaints(item), item, frozenset(TOPICS))["aspects"]
    return item, aspects, extract_pain_points(item, aspects)


def csv_bytes(text):
    stream = io.StringIO(newline="")
    writer = csv.writer(stream)
    writer.writerow(("external_record_id", "original_text"))
    writer.writerow(("record", text))
    return stream.getvalue().encode()


class PainPointTests(unittest.TestCase):
    def test_category_specific_phrases_stay_within_shared_clause(self):
        text = "The radiator still leaks, and the bill includes an undisclosed charge."
        item, aspects, points = evidence(text)
        self.assertEqual([aspect["label"] for aspect in aspects], ["quality", "pricing"])
        self.assertEqual([aspect["quote"] for aspect in aspects], [text, text])
        self.assertEqual([point["quote"] for point in points],
                         ["radiator still leaks", "bill includes an undisclosed charge"])
        for point in points:
            self.assertEqual(point["quote"], item.text[point["start"]:point["end"]])

    def test_repeated_phrases_use_original_unicode_offsets(self):
        text = "🪣 Cafe\u0301. The pipe still leaks. 🧰 The pipe still leaks."
        item, _, points = evidence(text)
        phrase = "pipe still leaks"
        self.assertEqual([point["quote"] for point in points], [phrase, phrase])
        self.assertEqual([point["start"] for point in points],
                         [item.text.index(phrase), item.text.rindex(phrase)])
        self.assertTrue(all(point["end"] - point["start"] == len(phrase) for point in points))

    def test_negation_and_required_temporal_meaning(self):
        text = "The app did not crash, and the appointment was marked complete before the fitter arrived."
        _, aspects, points = evidence(text)
        self.assertEqual([aspect["label"] for aspect in aspects], ["scheduling"])
        self.assertEqual(points[0]["quote"], "appointment was marked complete before the fitter arrived")

    def test_multiple_supported_regions_and_detached_qualifiers_fall_back(self):
        for text in ("The inlet leaks and the casing still rattles.",
                     "Maybe, the inlet leaks."):
            with self.subTest(text=text):
                item, aspects, points = evidence(text)
                self.assertEqual(len(aspects), 1)
                self.assertEqual(points, aspects)
                self.assertNotEqual(extract_pain_points(item, aspects, conservative=False), aspects)

    def test_invalid_and_unsupported_spans_are_rejected(self):
        item, aspects, points = evidence("The pipe still leaks after a replacement.")
        point = points[0]
        unsupported = {"start": item.text.index("replacement"), "end": len(item.text) - 1, "quote": "replacement"}
        for changed in ({"start": -1}, {"quote": "invented"}, {"label": "booking"},
                        {"start": True}, unsupported):
            with self.subTest(changed=changed), self.assertRaises(InvalidModelOutput):
                validate_pain_points(item, aspects, [{**point, **changed}])
        with self.assertRaises(InvalidModelOutput):
            extract_pain_points(item, [{**aspects[0], "quote": "forged"}])

    def test_stage_c_snapshot_and_new_snapshot_share_retrieval_and_causal_context(self):
        text = "The appointment was delayed because the technician was unavailable."
        raw = csv_bytes(text)
        with patch("engine.discovery.pipeline.extract_pain_points", side_effect=lambda _, aspects: aspects):
            legacy = run_pipeline(BytesIO(raw), source="evidence-test", as_of=AS_OF)
        del legacy["analysis"]["pain_point_evidence_policy"]
        current = run_pipeline(BytesIO(raw), source="evidence-test", as_of=AS_OF)
        old_record, record = (report["analysis"]["records"][0] for report in (legacy, current))
        for key in ("complaints", "sentiment", "embedding", "embedding_input_hash", "embedding_input_policy"):
            self.assertEqual(old_record[key], record[key])
        self.assertEqual(current["analysis"]["pain_point_evidence_policy"], POLICY)
        self.assertEqual(record["pain_points"][0]["quote"], "appointment was delayed")
        self.assertEqual(record["complaints"]["aspects"][0]["quote"], text)
        self.assertEqual(list(extract(old_record, "scheduling")), list(extract(record, "scheduling")))
        self.assertEqual(len(list(extract(record, "scheduling"))), 1)
        for only in (False, True):
            query = {"query": "appointment delayed", "complaints_only": only}
            hits = search_snapshot({"report": current, **query})["hits"]
            self.assertTrue(hits)
            self.assertEqual(hits, search_snapshot({"report": legacy, **query})["hits"])

    def test_root_cause_fixture_retains_duplicate_and_conflict_behavior(self):
        raw = Path("fixtures/synthetic/root_cause/development.csv").read_bytes()
        with patch("engine.discovery.pipeline.extract_pain_points", side_effect=lambda _, aspects: aspects):
            legacy = run_pipeline(BytesIO(raw), source="stage-d-root-control", as_of=AS_OF)
        current = run_pipeline(BytesIO(raw), source="stage-d-root-control", as_of=AS_OF)
        self.assertEqual(current["collection"]["counts"]["duplicate"], 1)
        self.assertEqual(current["discovery"], legacy["discovery"])
        issues = current["discovery"]["root_cause"]["issues"]
        self.assertTrue(any(issue["status"] == "contested" and not issue["hypotheses"] for issue in issues))
        self.assertTrue(any(issue["hypotheses"] for issue in issues))
