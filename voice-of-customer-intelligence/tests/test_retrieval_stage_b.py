from datetime import datetime, timezone
from io import BytesIO, StringIO
import csv
from unittest import TestCase

from engine.discovery.pipeline import run_pipeline
from engine.discovery.retrieval import merge_hits
from engine.discovery.search import rank_snapshot, search_snapshot, validate_snapshot


def snapshot(*texts):
    stream = StringIO(newline="")
    writer = csv.writer(stream)
    writer.writerow(("external_record_id", "original_text"))
    writer.writerows((f"sample-{index}", text) for index, text in enumerate(texts))
    return run_pipeline(BytesIO(stream.getvalue().encode()), source="stage-b-regression",
                        as_of=datetime(2026, 12, 8, tzinfo=timezone.utc))


def search(report, query, complaints_only=False):
    return search_snapshot({"report": report, "query": query, "complaints_only": complaints_only})["hits"]


class RetrievalStageBTests(TestCase):
    def test_phrase_normalizes_unicode_handles_plurals_and_matches_paraphrase(self):
        report = snapshot("The digital bill shows the total.", "I have a wicker lampshade.")
        hits = search(report, "ＥＬＥＣＴＲＯＮＩＣ invoices")
        self.assertEqual([hit["quote"] for hit in hits], ["The digital bill shows the total."])
        self.assertEqual(hits[0]["method"], "lexical")

    def test_full_feedback_keeps_noncomplaint_passage_of_mixed_record(self):
        report = snapshot("The wicker basket hangs beside the window. The app crashed during checkout.")
        record = report["analysis"]["records"][0]
        self.assertTrue(record["complaints"]["aspects"])
        self.assertEqual(search(report, "wicker baskets")[0]["quote"],
                         "The wicker basket hangs beside the window.")
        model = validate_snapshot(report)
        self.assertEqual(rank_snapshot(report, model, "wicker baskets", False, full_feedback=False), [])
        self.assertEqual(search(report, "wicker baskets", True), [])
        self.assertEqual(search(report, "app crashed", True)[0]["record_id"], record["record_id"])

    def test_near_match_rejects_one_shared_term(self):
        report = snapshot("The wicker basket hangs beside the window. The app crashed during checkout.")
        self.assertEqual(search(report, "wicker lantern"), [])
        model = validate_snapshot(report)
        hits = rank_snapshot(report, model, "wicker lantern", False, reject_weak=False)
        self.assertEqual(len(hits), 1)

    def test_hybrid_merges_candidates_preserves_cosine_and_breaks_ties_by_id(self):
        semantic = [
            {"record_id": "overlap", "quote": "weak", "similarity": .6, "method": "semantic"},
            {"record_id": "overlap", "quote": "strong", "similarity": .8, "method": "semantic"},
            {"record_id": "semantic", "quote": "semantic only", "similarity": .9, "method": "semantic"},
        ]
        lexical = {
            "overlap": ((1, .5), "better evidence"),
            "b": ((1, .5), "second"),
            "a": ((1, .5), "first"),
        }
        hits = merge_hits(semantic, lexical)
        self.assertEqual([hit["record_id"] for hit in hits], ["overlap", "a", "b", "semantic"])
        self.assertEqual(hits[0], {**semantic[1], "quote": "better evidence"})
        self.assertEqual(hits, merge_hits(list(reversed(semantic)), dict(reversed(list(lexical.items())))))

    def test_complaint_eligibility_is_required_even_for_exact_phrase(self):
        report = snapshot("The wicker basket hangs beside the window.", "The app crashed during checkout.")
        matching = search(report, "wicker basket")
        self.assertEqual(len(matching), 1)
        self.assertFalse(next(row for row in report["analysis"]["records"]
                              if row["record_id"] == matching[0]["record_id"])["complaints"]["aspects"])
        self.assertEqual(search(report, "wicker basket", True), [])
