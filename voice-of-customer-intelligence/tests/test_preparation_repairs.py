"""Focused conversion regression tests; no inference or real-data processing."""
import csv
import io
import json
from pathlib import Path
import tempfile
import unittest
from zipfile import ZipFile

from engine.etl import feedback as F
from engine.ingestion import normalize as N
from engine.ingestion.review_metadata import preserved_date
from scripts.prepare_preloaded_source import prepare, adapt


class PreparationRepairTests(unittest.TestCase):
    def test_explicit_compact_offsets_preserve_original_and_unknown_zone(self):
        for offset in ("+0000", "+0530", "-0430", "-0000"):
            original = "2020-03-14T08:09:10.123456" + offset
            canonical, metadata = preserved_date(original, N.InputFile(None, "reddit"), N.timestamp)
            self.assertEqual(metadata["original"], original)
            self.assertEqual(metadata["fraction_digits"], 6)
            self.assertEqual(metadata["trend_eligible"], offset != "-0000")
            if offset == "-0000":
                self.assertEqual(canonical, "")
                self.assertIsNone(metadata["timezone"])
            else:
                self.assertTrue(canonical.endswith(offset[:3] + ":" + offset[3:]))

    def test_unknown_dates_do_not_reject_feedback_or_invent_instants(self):
        row = {"id":"r1", "title":"", "body":"Fixture text", "createdAt":"not a recorded date"}
        with self.assertRaises(F.InvalidFeedback):
            adapt(row, "reddit_flat", F, N)
        result = adapt(row, "reddit_flat", F, N, preserve_unknown_dates=True)
        self.assertEqual(result["canonical"]["source_created_at"], "")
        self.assertEqual(result["metadata"]["review_date"]["reason"], "DATE_FORMAT_REQUIRED")
        self.assertIsNone(result["metadata"]["review_date"]["timezone"])

    def test_row_rejection_audit_and_original_indices_survive_excel_gaps(self):
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            input_path = root / "input.xlsx"
            xml = '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>'
            for number, values in ((1, ["id", "text"]), (2, ["", "First fixture"]), (4, ["empty", "  "]), (9, ["", "Last fixture"])):
                xml += '<row r="%s">'%number + ''.join(f'<c r="{chr(65+i)}{number}" t="inlineStr"><is><t>{value}</t></is></c>' for i,value in enumerate(values)) + '</row>'
            with ZipFile(input_path,"w") as archive:
                archive.writestr("xl/worksheets/sheet1.xml", xml + '</sheetData></worksheet>')
            output = root / "prepared/input.csv"
            self.assertEqual(prepare(input_path, output, "youtube_excel", "Test only", "Test only"), 2)
            records = list(csv.DictReader(io.StringIO(output.read_text(encoding="utf-8"))))
            entry = json.loads((output.parent / "source-inventory.json").read_text())["sources"][0]
            self.assertEqual((entry["raw_records"],entry["prepared_records"],entry["rejected_records"]),(3,2,1))
            self.assertEqual(entry["rejections"],[{"record_index":2,"reason":"EMPTY_TEXT","worksheet_row":"4"}])
            self.assertEqual([r["origin_row"] for r in records],["1","3"])
            self.assertEqual(records[1]["external_record_id"], "youtube:" + F.digest(f"{entry['original_sha256']}:3"))
            with self.assertRaisesRegex(ValueError,"Destination already exists"):
                prepare(input_path, output, "youtube_excel", "Test only", "Test only")

    def test_prepared_unknown_date_has_original_and_explicit_reason(self):
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            source = root / "input.json"
            source.write_text(json.dumps([{"id":"1", "body":"Fixture text", "createdAt":"undated label"}]))
            output = root / "prepared/reddit.csv"
            prepare(source, output, "reddit_flat", "Test only", "Test only")
            row = next(csv.DictReader(io.StringIO(output.read_text())))
            self.assertEqual(row["source_created_at"], "")
            self.assertEqual(row["source_date_original"], "undated label")
            self.assertEqual(row["source_date_reason"], "DATE_FORMAT_REQUIRED")

    def test_oversized_reddit_row_is_audited_without_losing_later_valid_rows(self):
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            source = root / "input.json"
            source.write_text(json.dumps([
                {"id":"long", "body":"x" * 20001},
                {"id":"valid", "body":"Fixture text", "createdAt":"2020-03-14T08:09:10.123456+0000"},
            ]))
            output = root / "prepared/reddit.csv"
            self.assertEqual(prepare(source, output, "reddit_flat", "Test only", "Test only"), 1)
            row = next(csv.DictReader(io.StringIO(output.read_text())))
            self.assertEqual(row["external_record_id"], "reddit:valid")
            self.assertEqual(row["origin_row"], "2")
            inventory = json.loads((output.parent / "source-inventory.json").read_text())
            self.assertEqual(inventory["sources"][0]["rejections"], [{"record_index":1,"reason":"INVALID_TEXT"}])
            self.assertEqual(inventory["preparation_counts"], {"raw_records":2,"prepared_records":1,"rejected_records":1})


if __name__ == "__main__":
    unittest.main()
