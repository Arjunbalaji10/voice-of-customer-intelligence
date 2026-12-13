import json
from pathlib import Path
import tempfile
import unittest

from engine.ingestion.browser import process
from engine.ingestion.csv_import import InvalidCSV


class BrowserAdapterTests(unittest.TestCase):
    def test_normalize_pipeline_and_preview(self):
        with tempfile.TemporaryDirectory() as name:
            directory = Path(name)
            (directory / "config.json").write_text(json.dumps([dict(source="synthetic", authorized=True)]))
            (directory / "input-0.csv").write_bytes(b"review\nThe cleaner was late.\nExcellent service.\n")
            preview = process(directory, True)
            self.assertEqual(preview["previews"][0]["columns"], ["review"])
            self.assertFalse((directory / "normalized.csv").exists())
            result = process(directory)
            self.assertEqual(result["import"]["counts"]["accepted"], 2)
            self.assertEqual(result["report"]["analysis"]["status"], "succeeded")
            ids = {r["record_id"] for r in result["report"]["analysis"]["records"]}
            self.assertTrue(all(p["engine_record_id"] in ids for p in result["import"]["provenance"]))

    def test_pending_permission_and_all_rejected_do_not_publish_normalized_data(self):
        with tempfile.TemporaryDirectory() as name:
            directory = Path(name)
            (directory / "config.json").write_text(json.dumps([dict(source="synthetic", authorized=False)]))
            with self.assertRaisesRegex(InvalidCSV, "IMPORT_NOT_AUTHORIZED"):
                process(directory)
            (directory / "config.json").write_text(json.dumps([dict(source="synthetic", authorized=True, date_format="%Y-%m-%d")]))
            (directory / "input-0.csv").write_bytes(b"text,date\nA,2026-12-10\n")
            result = process(directory)
            self.assertEqual(result["error"], "NO_ELIGIBLE_RECORDS")
            self.assertEqual(result["import"]["outcomes"][0]["reason"], "DATE_PRECISION_UNREPRESENTABLE")
            self.assertFalse((directory / "normalized.csv").exists())
