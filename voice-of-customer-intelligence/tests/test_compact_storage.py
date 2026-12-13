import gzip
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from engine.ingestion import storage
from engine.ingestion.browser import process
from engine.ingestion.csv_import import InvalidCSV
from engine.discovery.questions import answer_question


class CompactStorageTests(unittest.TestCase):
    def test_lossless_full_fixture_and_reference_summary(self):
        with tempfile.TemporaryDirectory() as name:
            directory = Path(name)
            (directory / "input-0.csv").write_bytes(Path("fixtures/synthetic/synthetic_uc_250.csv").read_bytes())
            (directory / "config.json").write_text(json.dumps([{"source": "synthetic", "authorized": True}]))
            captured = {}; pack = storage.pack
            def capture(value):
                captured.update(json.loads(storage.encoded(value)))
                return pack(value)
            with patch.object(storage, "pack", capture): summary = process(directory, compact=True)
            full = storage.unpack((directory / "details.gz").read_bytes())
            self.assertEqual(full, captured)
            self.assertEqual(summary["report"]["analysis"]["record_count"], 239)
            self.assertEqual(full["report"]["analysis"]["sentiment_counts"], {"negative": 171, "positive": 68})
            self.assertEqual(len(full["report"]["discovery"]["clusters"]), 10)
            self.assertEqual(sum(bool(c["recommendation"]) for c in full["report"]["discovery"]["clusters"]), 7)
            self.assertLess(len(summary["report"]["analysis"]["records"]), 239)
            self.assertEqual(answer_question(full, "How many reviews are negative?")["metrics"]["analyzed_reviews"], 239)

    def test_5000_records_and_repeated_combination_preserve_details(self):
        with tempfile.TemporaryDirectory() as name:
            directory = Path(name)
            (directory / "input-0.csv").write_bytes(Path("fixtures/synthetic/synthetic_uc_5000.csv").read_bytes())
            (directory / "config.json").write_text(json.dumps([{"source": "synthetic_uc_5000", "authorized": True}]))
            summary = process(directory, compact=True)
            original = storage.unpack((directory / "details.gz").read_bytes())
            self.assertEqual(summary["import"]["counts"], {"uploaded": 5000, "accepted": 4750, "duplicate": 250, "rejected": 0})
            self.assertEqual(len(original["report"]["analysis"]["records"]), 4750)
            self.assertEqual(len({r["record_id"] for r in original["report"]["analysis"]["records"]}), 4750)
            self.assertGreater(len(storage.encoded(original)), 5 * 1024 * 1024)
            # Reuse fixed private compressed metadata without re-normalizing it.
            (directory / "previous.csv").write_bytes((directory / "normalized.csv").read_bytes())
            (directory / "previous_details.gz").write_bytes((directory / "details.gz").read_bytes())
            combined = process(directory, mode="combined", compact=True)
            full = storage.unpack((directory / "details.gz").read_bytes())
            self.assertEqual(combined["import"]["counts"], {"uploaded": 5000, "accepted": 0, "duplicate": 5000, "rejected": 0})
            self.assertEqual(full["report"]["analysis"]["records"], original["report"]["analysis"]["records"])
            self.assertEqual(len(full["import"]["provenance"]), len(original["import"]["provenance"]) * 2)
            self.assertLess(len((directory / "details.gz").read_bytes()) + len(storage.encoded(combined)), 5 * 1024 * 1024)

    def test_archive_and_expansion_guards(self):
        with patch.object(storage, "MAX_EXPANDED_BYTES", 100):
            with self.assertRaisesRegex(InvalidCSV, "EXPANSION"):
                storage.unpack(gzip.compress(b"x" * 101))
        with patch.object(storage, "RESULT_BYTES", 3):
            with self.assertRaisesRegex(InvalidCSV, "ARCHIVE_BYTES"):
                storage.unpack(b"1234")
        with self.assertRaises((OSError, EOFError)):
            storage.unpack(b"not gzip")
