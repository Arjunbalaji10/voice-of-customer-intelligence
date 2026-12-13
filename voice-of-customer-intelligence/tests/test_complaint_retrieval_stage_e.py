from copy import deepcopy
import csv
from datetime import datetime, timezone
from io import BytesIO, StringIO
import unittest

from engine.discovery.pipeline import run_pipeline
from engine.discovery.search import rank_snapshot, search_snapshot, validate_snapshot


def snapshot(*texts):
    stream = StringIO(newline="")
    writer = csv.writer(stream)
    writer.writerow(("external_record_id", "original_text"))
    writer.writerows((str(index), text) for index, text in enumerate(texts))
    return run_pipeline(BytesIO(stream.getvalue().encode()), source="stage-e-regression",
                        as_of=datetime(2026, 12, 8, tzinfo=timezone.utc))


def search(report, query, *, complaints_only=True):
    return search_snapshot({"report": report, "query": query, "complaints_only": complaints_only})["hits"]


class ComplaintRetrievalTests(unittest.TestCase):
    def test_paraphrased_event_discriminates_same_category_and_entity(self):
        report = snapshot("The washing machine rattles when the spin starts.",
                          "The washing machine leaks from below the drum.",
                          "The refrigerator rattles at night.")
        self.assertTrue(all(row["complaints"]["topic_ids"] == ["quality"]
                            for row in report["analysis"]["records"]))
        hits = search(report, "washer vibration")
        self.assertEqual([hit["record_id"] for hit in hits], [report["analysis"]["records"][0]["record_id"]])
        self.assertIn("rattles", hits[0]["quote"])

    def test_specific_entity_rejects_near_match_even_with_same_event(self):
        report = snapshot("The refrigerator keeps leaking beneath the door.",
                          "The washing machine keeps rattling under load.")
        self.assertEqual(search(report, "washer liquid escaping"), [])
        self.assertEqual(search(report, "dryer vibration"), [])

    def test_implicit_pricing_paraphrase_and_source_evidence(self):
        report = snapshot("The fitter added a hidden surcharge for installation.",
                          "I was billed twice for an assembly job.")
        hits = search(report, "undisclosed installation extra charge")
        self.assertEqual(len(hits), 1)
        self.assertEqual(hits[0]["record_id"], report["analysis"]["records"][0]["record_id"])
        self.assertIn(hits[0]["quote"], report["analysis"]["records"][0]["model_input"])
        self.assertIn(hits[0]["method"], {"lexical", "semantic"})

    def test_mode_isolation_and_complaint_free_record(self):
        report = snapshot("The refrigerator makes a humming sound that I like.",
                          "The washer hums quietly. The installation surcharge was not disclosed.")
        model = validate_snapshot(report)
        for query in ("quiet washer", "undisclosed installation charge"):
            self.assertEqual(search(report, query, complaints_only=False),
                             rank_snapshot(report, model, query, False))
        self.assertEqual(search(report, "refrigerator vibration"), [])

    def test_deduplication_and_stable_order_with_multiple_passages(self):
        text = "The washing machine rattles on rinse. The washer still rattles on spin."
        report = snapshot(text, text)
        self.assertTrue(all(len(row["complaints"]["aspects"]) == 2 for row in report["analysis"]["records"]))
        hits = search(report, "washer vibration")
        ids = [hit["record_id"] for hit in hits]
        self.assertEqual(len(ids), 2)
        self.assertEqual(len(set(ids)), 2)
        report["analysis"]["records"].reverse()
        self.assertEqual(search(report, "washer vibration"), hits)

    def test_imported_narrow_evidence_does_not_steer_search(self):
        report = snapshot("The washer leaks into the tray. The refrigerator rattles.")
        old = deepcopy(report)
        del old["analysis"]["pain_point_evidence_policy"]
        for row in old["analysis"]["records"]:
            row["pain_points"] = deepcopy(row["complaints"]["aspects"])
        self.assertEqual(search(report, "washer fluid leak"), search(old, "washer fluid leak"))

        forged = deepcopy(report)
        forged["analysis"]["records"][0]["pain_points"][0]["quote"] = "The dryer leaks into the tray."
        self.assertEqual(search(forged, "dryer fluid leak"), search(report, "dryer fluid leak"))
        self.assertEqual(search(forged, "washer fluid leak"), search(report, "washer fluid leak"))
        forged["analysis"]["records"][0]["complaints"]["aspects"][0]["quote"] = "forged complaint"
        with self.assertRaises(ValueError):
            search(forged, "washer fluid leak")

    def test_search_leaves_factor_and_classification_payloads_intact(self):
        report = snapshot("The appointment was delayed because the technician was unavailable.")
        before = deepcopy(report)
        self.assertTrue(search(report, "late appointment"))
        self.assertEqual(report, before)
