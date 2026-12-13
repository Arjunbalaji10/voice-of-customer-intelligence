"""Functional adapter checks. No model training, new labels or network calls."""
import gzip
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from engine.discovery.research_assistant import make_preloaded, inspect_existing, main

ROOT = Path(__file__).resolve().parents[1]


def saved_parts():
    header, payload = (ROOT / ".cache/discovery/analysis.bin").read_bytes().split(b"\n", 1)
    sizes = json.loads(header)["sizes"]
    return payload[:sizes[0]], payload[sizes[0]:sizes[0] + sizes[1]]


class SavedResearchTests(unittest.TestCase):
    def test_original_recipes_and_full_examples_without_model_construction(self):
        normalized, archive = saved_parts()
        full = json.loads(gzip.decompress(archive))
        with patch("engine.classification.local_model.LocalModel.__init__", side_effect=AssertionError("Training must not run")):
            rows = make_preloaded(full, normalized)
            for question in full["report"]["customer_research"]["questions"]:
                response = inspect_existing(rows, {"research_key": question["key"], "limit": 20}, full)
                self.assertEqual(response["aggregate"]["supporting_records"], question["supporting_records"])
                self.assertEqual([r["id"] for r in response["reviews"]], [r["record_id"] for r in question["evidence"]])
                self.assertTrue(all(r["score"] is None for r in response["reviews"]))

    def test_existing_complaint_scope_excludes_noncomplaints_before_unchanged_ranking(self):
        normalized, archive = saved_parts()
        full = json.loads(gzip.decompress(archive))
        complaints = {r["record_id"] for r in full["report"]["analysis"]["records"] if r["complaints"]["aspects"]}
        with tempfile.TemporaryDirectory() as directory:
            d = Path(directory)
            (d / "details.gz").write_bytes(archive)
            (d / "normalized.csv").write_bytes(normalized)
            (d / "input.json").write_text(json.dumps({"query":"appointment", "scope":"preloaded", "mode":"hybrid", "limit":5, "filters":{}, "complaints_only":True}))
            with patch("engine.classification.local_model.LocalModel.__init__", side_effect=AssertionError("Training must not run")), patch("sys.argv", ["research_assistant", directory]):
                main()
            result = json.loads((d / "output.json").read_text(encoding="utf-8"))
            self.assertEqual(result["eligible"], len(complaints))
            self.assertTrue(result["reviews"])
            self.assertTrue(all(r["id"] in complaints for r in result["reviews"]))

    def test_unknown_segment_attributes_remain_insufficient(self):
        normalized, archive = saved_parts()
        full = json.loads(gzip.decompress(archive))
        response = inspect_existing(make_preloaded(full, normalized), {"research_key":"segments", "limit":5}, full)
        self.assertEqual(response["aggregate"]["status"], "insufficient_evidence")
        self.assertEqual(response["reviews"], [])


if __name__ == "__main__":
    unittest.main()
