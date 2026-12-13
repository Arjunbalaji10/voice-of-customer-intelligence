import csv
from io import BytesIO, StringIO
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from engine.ingestion.csv_import import ingest_csv
from scripts.prepare_feedback_batch import SOURCES, prepare, publish

FIXTURES = Path("fixtures/synthetic/source_feasibility")


class PreparationTests(unittest.TestCase):
    def setUp(self):
        self.batch = json.loads((FIXTURES / "google_play.json").read_bytes())
        self.row = self.batch["records"][0]

    def run_batch(self):
        return prepare(json.dumps(self.batch).encode())[1]

    def test_sources_ingest_with_traceability_and_redaction(self):
        identifiers = set()
        for source in SOURCES:
            raw = (FIXTURES / f"{source}.json").read_bytes()
            _, files = prepare(raw)
            self.assertEqual(prepare(raw)[1], files)
            manifest = json.loads(files["manifest.json"])
            summary = json.loads(files["summary.json"])
            self.assertEqual(sum(summary[k] for k in ("accepted", "rejected", "duplicate", "review_required")),
                             summary["total_input_records"])
            rows = ingest_csv(BytesIO(files["engine.csv"]), source_id=source).accepted
            self.assertEqual(len(rows), summary["accepted"])
            self.assertEqual(rows[0].identity.key, manifest["records"][0]["processed_record_identifier"])
            identifiers.add(rows[0].identity.key)
            self.assertIn("[email]", rows[0].feedback.original_text)
            self.assertIn("[phone]", rows[0].feedback.original_text)
            self.assertNotIn(b"demo@example.com", b"".join(files.values()))
            self.assertNotIn(b"arrived late", files["manifest.json"])
        self.assertEqual(len(identifiers), len(SOURCES))

    def test_batch_authorization_and_real_gate(self):
        for key in ("authorization_reference", "geography_evidence", "retention_requirements"):
            with self.subTest(key=key):
                original = self.batch["metadata"].pop(key)
                with self.assertRaises(ValueError):
                    self.run_batch()
                self.batch["metadata"][key] = original
        self.batch["metadata"]["dataset_type"] = "real"
        with self.assertRaisesRegex(ValueError, "SYNTHETIC_BATCH_REQUIRED"):
            self.run_batch()

    def test_eligibility_cases(self):
        cases = [
            ("source_created_at", "2025-12-08T00:00:00+05:30", "accepted"),
            ("source_created_at", "2025-12-07T23:59:59+05:30", "rejected"),
            ("source_created_at", "2026-12-08T23:59:59+05:30", "accepted"),
            ("source_created_at", "2026-12-09T00:00:00+05:30", "rejected"),
            ("source_created_at", "2026-01-05T11:00:00", "rejected"),
            ("source_created_at", "2026-02-30T11:00:00Z", "rejected"),
            ("geography", "indian_service_context", "rejected"),
            ("geography", "unknown", "rejected"),
            ("geography", None, "rejected"),
            ("language_screening", None, "review_required"),
            ("language_screening", "mixed_language", "review_required"),
            ("language_screening", "translated_only", "rejected"),
            ("relevance_screening", "non_firsthand", "rejected"),
            ("original_text", " ", "rejected"),
            ("privacy_review", "pending", "review_required"),
            ("source_record_locator", "", "review_required"),
            ("dataset_type", "real", "rejected"),
            ("source_url", "https://127.0.0.1/foo", "rejected"),
            ("source_url", "https://example.com/?secret=x", "rejected"),
            ("source_url", "https://example.com/feedback", "accepted"),
        ]
        for key, value, expected in cases:
            with self.subTest(key=key, value=value):
                self.batch["records"] = [dict(self.row, **{key: value})]
                files = self.run_batch()
                self.assertEqual(json.loads(files["summary.json"])[expected], 1)
                self.assertEqual("engine.csv" in files, expected == "accepted")

    def test_ratings_duplicates_and_conflicts(self):
        self.batch["records"] = [self.row, dict(self.row),
                                  dict(self.row, source_record_locator="other")]
        summary = json.loads(self.run_batch()["summary.json"])
        self.assertEqual((summary["accepted"], summary["duplicate"]), (2, 1))
        self.batch["records"][1]["original_text"] = "[SYNTHETIC] A changed complaint."
        summary = json.loads(self.run_batch()["summary.json"])
        self.assertEqual((summary["accepted"], summary["review_required"]), (1, 2))
        self.batch["records"] = [dict(self.row, rating_value="6", rating_scale_min="1", rating_scale_max="5")]
        self.assertEqual(json.loads(self.run_batch()["summary.json"])["rejected"], 1)

    def test_spreadsheet_output_does_not_change_engine_evidence(self):
        text = "  =Synthetic formula"
        self.row["original_text"] = text
        files = self.run_batch()
        for name, expected in (("engine.csv", text), ("spreadsheet.csv", "'" + text)):
            row = next(csv.DictReader(StringIO(files[name].decode())))
            self.assertEqual(row["original_text"], expected)

    def test_publish_refuses_overwrite_and_failed_bundle_is_absent(self):
        with tempfile.TemporaryDirectory() as temp, patch("scripts.prepare_feedback_batch.ROOT", Path(temp)):
            root = Path(temp) / "data" / "processed"
            root.mkdir(parents=True)
            publish("synthetic-test", {"summary.json": b"original"})
            with self.assertRaises(FileExistsError):
                publish("synthetic-test", {"summary.json": b"replacement"})
            self.assertEqual((root / "synthetic-test" / "summary.json").read_bytes(), b"original")
            with self.assertRaises(OSError):
                publish("synthetic-failure", {"summary.json": b"first", "missing/file": b"second"})
            self.assertFalse((root / "synthetic-failure").exists())
