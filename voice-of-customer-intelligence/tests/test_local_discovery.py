import csv
from io import BytesIO
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from zipfile import ZipFile

from engine.ingestion.local_discovery import process
from engine.ingestion.storage import unpack
from engine.ingestion.csv_import import _bounded_read, InvalidCSV
from engine.ingestion.limits import MAX_BYTES, LOCAL_FILE_BYTES
from scripts.benchmark_preloaded import fixture
from scripts.prepare_preloaded_source import prepare


class LocalDiscoveryTests(unittest.TestCase):
    def test_local_input_has_an_explicit_bound_separate_from_browser_uploads(self):
        payload = b"x" * (MAX_BYTES + 1)
        with self.assertRaisesRegex(InvalidCSV, "CSV_TOO_LARGE"):
            _bounded_read(BytesIO(payload))
        self.assertEqual(len(_bounded_read(BytesIO(payload), LOCAL_FILE_BYTES)), len(payload))
        with self.assertRaisesRegex(InvalidCSV, "CSV_BYTE_LIMIT_INVALID"):
            _bounded_read(BytesIO(payload), LOCAL_FILE_BYTES + 1)

    def test_sources_privacy_nullable_dates_and_cross_file_duplicates(self):
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            fixture(root, 105)
            # Preserve identical experiences with distinct IDs; exclude creator and untranslated feedback.
            fields = ["source", "external_record_id", "original_text", "record_type", "rating_value", "rating_scale_min", "rating_scale_max", "author"]
            rows = [dict(source="youtube", external_record_id="multi", original_text="\u092e\u0947\u0930\u0940 \u0938\u0947\u0935\u093e", record_type="comment"),
                    dict(source="youtube", external_record_id="creator", original_text="My AC repair was excellent", record_type="creator_response"),
                    dict(source="youtube", external_record_id="invalid", original_text="My AC repair was excellent", rating_value="8", rating_scale_min="1", rating_scale_max="5"),
                    dict(source="youtube", external_record_id="contact", original_text="My AC repair was late. Email fixture@example.com", author="PRIVATE NAME")]
            with (root / "additional.csv").open("w", encoding="utf-8", newline="") as stream:
                writer = csv.DictWriter(stream, fieldnames=fields); writer.writeheader(); writer.writerows(rows)
            result = process(root, root)
            full = unpack((root / "details.gz").read_bytes())
            self.assertEqual(result["import"]["counts"], dict(uploaded=109, accepted=101, duplicate=5, rejected=3))
            self.assertEqual(result["report"]["customer_research"]["questions"].__len__(), 8)
            self.assertNotIn("PRIVATE NAME", json.dumps(full))
            self.assertNotIn("fixture@example.com", json.dumps(full))
            self.assertEqual(full["import"]["language_holdout"][0]["original_text"], rows[0]["original_text"])
            self.assertNotIn("language_holdout", result["import"])
            self.assertEqual(full["import"]["filter_reasons"]["UNSUPPORTED_LANGUAGE"], 1)
            self.assertTrue(any(r["review_date"]["precision"] == "day" for r in full["report"]["analysis"]["records"]))
            self.assertEqual(set(full["import"]["source_breakdown"]), {"google_play", "reddit", "youtube", "quora", "kaggle"})
            self.assertTrue(all("sha256" in p for p in full["import"]["provenance"]))

    def test_validation_bounds_and_conflicting_identity(self):
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            with self.assertRaisesRegex(ValueError, "Place"):
                process(root, root)
            file = root / "bad.csv"
            file.write_text("wrong,header\na,b\n")
            with self.assertRaisesRegex(ValueError, "source and original_text"):
                process(root, root)
            file.write_text("source,original_text,external_record_id\nyoutube,My AC repair was late,one\nyoutube,My cleaning was poor,one\n")
            with self.assertRaisesRegex(ValueError, "No feedback"):
                process(root, root)
            audit = json.loads((root / "reconciliation.json").read_text())
            self.assertEqual(audit["reconciliation"]["quarantined"], 2)
            with patch("engine.ingestion.local_discovery.MAX_ROWS", 1):
                with self.assertRaisesRegex(ValueError, "ceiling"):
                    process(root, root)
            with patch("engine.ingestion.local_discovery.MAX_LOCAL_BYTES", 1):
                with self.assertRaisesRegex(ValueError, "batch"):
                    process(root, root)

    def test_offline_adapters_prepare_inventory_without_runtime_approvals(self):
        samples = {
            "google_play_flat": {"review_id":"p1","text":"My AC repair was late", "rating":2},
            "reddit_flat": {"id":"r1","title":"My cleaning was poor","body":"", "_type":"post"},
            "youtube_flat_1": {"cid":"y1","comment":"My cleaning was poor","publishedTimeText":"2 years ago"},
            "youtube_flat_2": {"id":"y1","text":"My cleaning was poor","publishedTime":"2 years ago"},
            "quora_flat": {"aid":"q1","content":"My plumbing repair was excellent"},
        }
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            for adapter, row in samples.items():
                source = root / f"{adapter}.json"
                source.write_text(json.dumps([{**row, "username":"PRIVATE NAME", "avatar":"PRIVATE PROFILE"}]), encoding="utf-8")
                out = root / "prepared" / f"{adapter}.csv"
                self.assertEqual(prepare(source, out, adapter, "Synthetic fixture only", "Synthetic test"), 1)
                self.assertNotIn("PRIVATE", out.read_text())
                self.assertIn("origin_sha256", out.read_text())
            inventory = json.loads((root / "prepared/source-inventory.json").read_text())
            self.assertEqual(len(inventory["sources"]), 5)
            self.assertTrue(all("original_sha256" in item for item in inventory["sources"]))
            y1 = next(csv.DictReader((root / "prepared/youtube_flat_1.csv").read_text().splitlines()))
            y2 = next(csv.DictReader((root / "prepared/youtube_flat_2.csv").read_text().splitlines()))
            self.assertEqual(y1["external_record_id"], y2["external_record_id"])
            self.assertEqual(y1["relative_publication_label"], "2 years ago")

    def test_excel_and_kaggle_preparation_preserves_nullable_fields_and_dates(self):
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            workbook = BytesIO()
            with ZipFile(workbook, "w") as archive:
                headers = ["youtube_comment_id", "text", "published_at", "is_creator"]
                values = ["synthetic-y1", "My AC repair was poor", "2 years ago", "true"]
                def row(number, items):
                    return '<row>' + ''.join(f'<c r="{chr(65+i)}{number}" t="inlineStr"><is><t>{value}</t></is></c>' for i, value in enumerate(items)) + '</row>'
                archive.writestr("xl/worksheets/sheet1.xml", '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>' + row(1, headers) + row(2, values) + '</sheetData></worksheet>')
            excel = root / "fixture.xlsx"
            excel.write_bytes(workbook.getvalue())
            target = root / "prepared/youtube.csv"
            prepare(excel, target, "youtube_excel", "Synthetic fixture", "Synthetic fixture")
            item = next(csv.DictReader(target.read_text().splitlines()))
            self.assertEqual(item["record_type"], "creator_response")
            self.assertEqual(item["relative_publication_label"], "2 years ago")
            self.assertEqual(item["source_created_at"], "")
            kaggle = root / "fixture.csv"
            kaggle.write_text("Date,Ratings,Review_title,Review_comment\n14/03/2020,,Synthetic,My AC repair was excellent\n")
            target = root / "prepared/kaggle.csv"
            prepare(kaggle, target, "kaggle_csv", "Synthetic fixture", "Synthetic fixture", date_format="%d/%m/%Y")
            item = next(csv.DictReader(target.read_text().splitlines()))
            self.assertEqual(item["rating_value"], "")
            self.assertTrue(item["source_created_at"].startswith("2020-03-14"))
            self.assertEqual(item["relative_publication_label"], "14/03/2020")


if __name__ == "__main__":
    unittest.main()
