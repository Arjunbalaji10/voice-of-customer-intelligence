import json
import csv
from io import BytesIO, StringIO
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from engine.ingestion.browser import process
from engine.ingestion.csv_import import ingest_csv, InvalidCSV


class CombinedAnalysisTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(); self.addCleanup(self.temp.cleanup)
        self.directory = Path(self.temp.name)

    def upload(self, text, source="synthetic", mode="new", previous=None, options=None):
        directory = self.directory
        (directory / "config.json").write_text(json.dumps([dict(source=source, authorized=True, **(options or {}))]))
        (directory / "input-0.csv").write_text(text, encoding="utf-8")
        if previous:
            (directory / "previous.json").write_text(json.dumps(previous[0]["import"]), encoding="utf-8")
            (directory / "previous.csv").write_bytes(previous[1])
        result = process(directory, mode=mode)
        return result, (directory / "normalized.csv").read_bytes()

    def test_distinct_merge_reupload_and_counts(self):
        first = self.upload("text\nLate cleaner\nExcellent service\nLate cleaner\n")
        second = self.upload("text\nLate cleaner\nPoor cleaning\nPoor cleaning\n", "second", "combined", first)
        result, data = second
        self.assertEqual(result["import"]["counts"], dict(uploaded=3, accepted=1, duplicate=2, rejected=0))
        self.assertEqual(result["import"]["previous_accepted"], 2)
        self.assertEqual(len(result["report"]["analysis"]["records"]), 3)
        self.assertEqual(result["import"]["provenance"][:3], first[0]["import"]["provenance"])
        self.assertEqual(result["import"]["source_breakdown"], {"synthetic": 2, "second": 2})
        self.assertEqual(len(result["import"]["history"]), 2)
        repeated = self.upload("text\nLate cleaner\nExcellent service\nLate cleaner\n", mode="combined", previous=second)
        self.assertEqual(repeated[0]["import"]["counts"], dict(uploaded=3, accepted=0, duplicate=3, rejected=0))
        self.assertEqual(repeated[1], data)
        self.assertEqual(repeated[0]["import"]["previous_accepted"], 3)

    def test_redaction_does_not_change_deduplication_semantics(self):
        first = self.upload("text\nContact a@example.com about late service\n")
        second = self.upload("text\nContact b@example.com about late service\nContact a@example.com about late service\n", mode="combined", previous=first)
        self.assertEqual(second[0]["import"]["counts"], dict(uploaded=2, accepted=1, duplicate=1, rejected=0))
        rows = ingest_csv(BytesIO(second[1]), source_id="normalized-upload").accepted
        self.assertEqual(len(rows), 2)
        self.assertEqual(rows[0].normalized_text, rows[1].normalized_text)
        self.assertNotIn(b"@example.com", second[1])

    def test_new_replaces_history_and_canonical_data(self):
        self.upload("text\nOriginal\n")
        result, data = self.upload("text\nReplacement\n")
        self.assertEqual(result["import"]["previous_accepted"], 0)
        self.assertEqual(len(result["import"]["history"]), 1)
        self.assertNotIn(b"Original", data)

    def test_combined_limits_missing_metadata_and_failure_preserve_output(self):
        first = self.upload("text\nFirst\nSecond\n")
        with patch("engine.ingestion.combine.MAX_ROWS", 2):
            with self.assertRaisesRegex(InvalidCSV, "AGGREGATE_ROWS_LIMIT"):
                self.upload("text\nThird\n", mode="combined", previous=first)
        self.assertEqual((self.directory / "normalized.csv").read_bytes(), first[1])
        with patch("engine.ingestion.combine.MAX_BYTES", 1):
            with self.assertRaisesRegex(InvalidCSV, "NORMALIZED_BYTES_LIMIT"):
                self.upload("text\nThird\n", mode="combined", previous=first)
        with patch("engine.ingestion.browser.MAX_TOTAL_BYTES", 1):
            with self.assertRaisesRegex(InvalidCSV, "PREVIOUS_METADATA_TOO_LARGE"):
                self.upload("text\nThird\n", mode="combined", previous=first)
        legacy = (json.loads(json.dumps(first[0])), first[1]); legacy[0]["import"].pop("deduplication_keys")
        with self.assertRaisesRegex(InvalidCSV, "PREVIOUS_DEDUPLICATION_METADATA_REQUIRED"):
            self.upload("text\nThird\n", mode="combined", previous=legacy)

    def test_rejections_and_canonical_precision_are_preserved(self):
        first = self.upload("text\nFirst\n")
        second = self.upload('text\n" "\nSecond\n', mode="combined", previous=first)
        self.assertEqual(second[0]["import"]["counts"], dict(uploaded=2, accepted=1, duplicate=0, rejected=1))
        self.assertEqual(second[0]["import"]["provenance"][0], first[0]["import"]["provenance"][0])

    def test_existing_rating_timestamp_precision_and_identity_are_unchanged(self):
        first = self.upload("text,rating,date\nOriginal feedback,4.125,2026-12-10T12:34:56.123456+0530\n", options={
            "rating_scale": ["1", "5"], "date_format": "%Y-%m-%dT%H:%M:%S.%f%z"})
        second = self.upload("text\nDistinct feedback\n", mode="combined", previous=first)
        original = list(csv.DictReader(StringIO(first[1].decode())))[0]
        retained = list(csv.DictReader(StringIO(second[1].decode())))[0]
        self.assertEqual(retained, original)
        self.assertEqual(retained["rating_value"], "4.125")
        self.assertEqual(retained["source_created_at"], "2026-12-10T12:34:56.123456+05:30")
