from io import BytesIO
import unittest
from unittest.mock import patch
from datetime import datetime, timezone

from engine.ingestion.normalize import InputFile, normalize_files
from engine.ingestion.csv_import import MAX_BYTES, MAX_ROWS, InvalidCSV, ingest_csv
from engine.discovery.pipeline import run_pipeline


class UploadNormalizationTests(unittest.TestCase):
    def spec(self, text, **options):
        data = text.encode(options.get("encoding", "utf-8-sig")) if isinstance(text, str) else text
        return InputFile(BytesIO(data), source="synthetic", authorized=True, **options)

    def test_single_and_engine_integration(self):
        result = normalize_files([self.spec("review,rating\nGreat service,4\n", rating_scale=("1", "5"))])
        self.assertEqual(result.counts(), dict(uploaded=1, accepted=1, duplicate=0, rejected=0))
        engine = ingest_csv(BytesIO(result.engine_csv), source_id="test")
        self.assertEqual(str(engine.accepted[0].feedback.rating_value), "4")
        self.assertEqual(engine.counts()["inserted"], 1)

    def test_combined_output_runs_unchanged_ai_pipeline(self):
        batch = normalize_files([self.spec("review\nThe cleaner was late.\n"), self.spec("feedback\nExcellent cleaning service.\n")])
        report = run_pipeline(BytesIO(batch.engine_csv), source="synthetic-upload", as_of=datetime(2026, 12, 10, tzinfo=timezone.utc))
        self.assertEqual(report["analysis"]["status"], "succeeded")
        self.assertEqual(len(report["analysis"]["records"]), 2)
        ids = {p["record_id"] for p in batch.provenance}
        engine = ingest_csv(BytesIO(batch.engine_csv), source_id="synthetic-upload")
        self.assertEqual({r.feedback.external_record_id for r in engine.accepted}, ids)

    def test_encoding_failure_and_file_count(self):
        with self.assertRaisesRegex(InvalidCSV, "CSV_ENCODING"):
            normalize_files([self.spec(b"text\n\xff\n", encoding="utf-8")])
        with self.assertRaisesRegex(InvalidCSV, "FILE_COUNT_LIMIT"):
            normalize_files(self.spec("text\na\n") for _ in range(11))

    def test_fractional_seconds_preserved(self):
        batch = normalize_files([self.spec("text,date\nA,2026-12-10T12:30:00.123456+0530\n", date_format="%Y-%m-%dT%H:%M:%S.%f%z")])
        row = ingest_csv(BytesIO(batch.engine_csv), source_id="test").accepted[0]
        self.assertEqual(row.feedback.source_created_at.microsecond, 123456)
        self.assertEqual(batch.provenance[0]["date_precision"], "fractional_second")

    def test_multiple_files_dedup_and_provenance(self):
        result = normalize_files([self.spec("text\n same   text \n"), self.spec("comment\nsame text\nOther text\n")])
        self.assertEqual(result.counts(), dict(uploaded=3, accepted=2, duplicate=1, rejected=0))
        self.assertEqual(len(result.provenance), 3)
        self.assertEqual(result.provenance[0]["record_id"], result.provenance[1]["record_id"])
        self.assertNotEqual(result.provenance[0]["sha256"], result.provenance[1]["sha256"])

    def test_encodings_and_redaction(self):
        for encoding in ("utf-8", "utf-8-sig", "windows-1252", "cp1252"):
            with self.subTest(encoding=encoding):
                result = normalize_files([self.spec("Review_comment\nCafé email person@example.com\n", encoding=encoding)])
                self.assertIn("Café email [email]", result.engine_csv.decode())
                self.assertNotIn(b"person@example.com", result.engine_csv)

    def test_ambiguous_mapping_and_explicit_ignore(self):
        text = "review,comment,rating\nFirst,Second,4\n"
        with self.assertRaisesRegex(InvalidCSV, "MAPPING_AMBIGUOUS"):
            normalize_files([self.spec(text)])
        result = normalize_files([self.spec(text, mapping={"original_text": "comment", "rating_value": None})])
        self.assertIn(b"Second", result.engine_csv)
        self.assertEqual(result.counts()["accepted"], 1)
        with self.assertRaisesRegex(InvalidCSV, "MAPPING_COLUMN_MISSING"):
            normalize_files([self.spec(text, mapping={"original_text": "missing"})])

    def test_rating_validation_and_missing_values(self):
        result = normalize_files([self.spec("text,score\nA,6\nB,NaN\nC,\nD,4\n", rating_scale=("1", "5"))])
        self.assertEqual(result.counts()["rejected"], 2)
        self.assertEqual(result.counts()["accepted"], 2)
        result = normalize_files([self.spec("review,rating\nA,4\n")])
        self.assertEqual(result.outcomes[0]["reason"], "RATING_SCALE_REQUIRED")

    def test_dates_timezone_and_precision(self):
        result = normalize_files([self.spec("text,Date\nA,2026-12-10 12:30:00\n", date_format="%Y-%m-%d %H:%M:%S", timezone_offset="+05:30")])
        engine = ingest_csv(BytesIO(result.engine_csv), source_id="test")
        self.assertEqual(engine.accepted[0].feedback.source_created_at.isoformat(), "2026-12-10T07:00:00+00:00")
        self.assertEqual(result.provenance[0]["date_precision"], "second")
        for value, options, reason in (
            ("2026-12-10", {"date_format": "%Y-%m-%d"}, "DATE_PRECISION_UNREPRESENTABLE"),
            ("2026-12-10 12:30:00", {"date_format": "%Y-%m-%d %H:%M:%S"}, "TIMEZONE_REQUIRED"),
            ("bad", {}, "DATE_FORMAT_REQUIRED"),
            ("bad", {"date_format": "%Y-%m-%d %H:%M:%S"}, "INVALID_SOURCE_DATE"),
        ):
            with self.subTest(reason=reason):
                batch = normalize_files([self.spec(f"text,date\nA,{value}\n", **options)])
                self.assertEqual(batch.outcomes[0]["reason"], reason)

    def test_aware_and_missing_dates(self):
        batch = normalize_files([self.spec("text,date\nA,2026-12-10T12:30:00+0530\nB,\n", date_format="%Y-%m-%dT%H:%M:%S%z")])
        self.assertEqual(batch.counts()["accepted"], 2)
        self.assertEqual(batch.provenance[1]["date_precision"], "unknown")

    def test_invalid_records_and_structure(self):
        batch = normalize_files([self.spec('text\n" "\n' + "x" * 20001 + "\n")])
        self.assertEqual(batch.counts()["rejected"], 2)
        for text in ('text\n"unclosed', "text\na,b\n", "text\na\x00\n"):
            with self.subTest(text=text), self.assertRaises(InvalidCSV):
                normalize_files([self.spec(text)])

    def test_limits_and_authorization(self):
        with self.assertRaisesRegex(InvalidCSV, "CSV_TOO_LARGE"):
            normalize_files([self.spec(b"x" * (MAX_BYTES + 1))])
        with self.assertRaisesRegex(InvalidCSV, "CSV_TOO_MANY_ROWS"):
            normalize_files([self.spec("text\n" + "a\n" * (MAX_ROWS + 1))])
        with patch("engine.ingestion.normalize.MAX_TOTAL_ROWS", 1):
            with self.assertRaisesRegex(InvalidCSV, "AGGREGATE_ROWS_LIMIT"):
                normalize_files([self.spec("text\na\n"), self.spec("text\nb\n")])
        with patch("engine.ingestion.normalize.MAX_TOTAL_BYTES", 10):
            with self.assertRaisesRegex(InvalidCSV, "AGGREGATE_BYTES_LIMIT"):
                normalize_files([self.spec("text\nlong text\n")])
        spec = self.spec("text\na\n")
        spec.authorized = False
        with self.assertRaisesRegex(InvalidCSV, "IMPORT_NOT_AUTHORIZED"):
            normalize_files([spec])


if __name__ == "__main__":
    unittest.main()
