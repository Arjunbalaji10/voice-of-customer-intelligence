from hashlib import sha256
from io import BytesIO
import unittest

from engine.ingestion.csv_import import MAX_BYTES, MAX_ROWS, InvalidCSV, ingest_csv


class CSVIngestionTests(unittest.TestCase):
    def ingest(self, data, **options):
        return ingest_csv(BytesIO(data), source_id=options.pop("source_id", "workspace/source"), **options)

    def test_raw_text_and_logical_ordinals_survive_bom_and_multiline_quoting(self):
        data = '\ufefforiginal_text,external_record_id\r\n\r\n" Cafe\u0301, ""hello""\r\nAgain ",\r\n" ",\r\n"Next",\r\n'.encode()
        result = self.ingest(data)
        self.assertEqual(result.file_hash, sha256(data).hexdigest())
        first, last = result.accepted
        self.assertEqual((first.ordinal, last.ordinal), (1, 3))
        self.assertEqual(first.feedback.original_text, ' Cafe\u0301, "hello"\r\nAgain ')
        self.assertEqual(first.normalized_text, 'Café, "hello"\nAgain')
        self.assertEqual(first.identity.key, sha256(f"csv:v1:{result.file_hash}:1".encode()).hexdigest())
        self.assertEqual(result.counts(), {"inserted": 2, "duplicate": 0, "rejected": 1})
        self.assertEqual(result.status, "partially_succeeded")

    def test_only_source_and_identity_determine_duplicates(self):
        known = {}
        first = b"original_text,external_record_id\nsame,ID\nsame,\nsame,\n"
        self.assertEqual(self.ingest(first, known=known).counts()["inserted"], 3)
        self.assertEqual(self.ingest(first, known=known).counts()["duplicate"], 3)
        self.assertEqual(self.ingest(first, known=known, source_id="other").counts()["inserted"], 3)
        changed = self.ingest(b"original_text,external_record_id\nchanged,ID\nsame,id\n", known=known)
        self.assertEqual(changed.outcomes[0].code, "SOURCE_REVISION_IGNORED")
        self.assertEqual(changed.counts()["inserted"], 1)
        self.assertIsNone(self.ingest(first, known=known).outcomes[0].code)

    def test_structural_errors_leave_index_unchanged(self):
        for payload, code in (
            (b"original_text\nvalid\nbad,row\n", "CSV_COLUMN_COUNT"),
            (b'original_text\nvalid\nun"quoted\n', "CSV_MALFORMED"),
            (b'original_text\n"not closed\n', "CSV_MALFORMED"),
            (b'original_text\n"closed" trailing\n', "CSV_MALFORMED"),
            (b"original_text,original_text\nx,y\n", "CSV_HEADER"),
            (b"original_text\n\n", "CSV_EMPTY"),
            (b"original_text\n\xff", "CSV_ENCODING"),
            (b"original_text\na\x00b", "CSV_BINARY"),
            (b"original_text\n" + b"x\n" * (MAX_ROWS + 1), "CSV_TOO_MANY_ROWS"),
        ):
            with self.subTest(code=code):
                known = {}
                with self.assertRaisesRegex(InvalidCSV, f"^{code}$"):
                    self.ingest(payload, known=known)
                self.assertEqual(known, {})

    def test_file_limits_and_oversize_row_rejection(self):
        header = b"original_text\n"
        payload = header + b"x" * (MAX_BYTES - len(header))
        self.assertEqual(self.ingest(payload).counts()["rejected"], 1)
        with self.assertRaisesRegex(InvalidCSV, "CSV_TOO_LARGE"):
            self.ingest(payload + b"x")
        result = self.ingest(header + b"x\n" * 10_000)
        self.assertEqual(result.counts()["inserted"], 10_000)

    def test_optional_values_and_utc_rating_validation(self):
        data = (
            "original_text,source_url,source_created_at,language_code,rating_value,rating_scale_min,rating_scale_max\n"
            "valid,https://feedback.example.com/path,2026-12-07T22:00:00-05:00,en-IN,4.125,1,5\n"
            "invalid,https://127.0.0.1/path,,,,,\n"
            "invalid,https://feedback.example.com/path?token=secret,,,,,\n"
            "invalid,,2026-12-07T22:00:00,,,,\n"
            "invalid,,, ,,,\n"
            "invalid,,,,4.1259,1,5\n"
            "invalid,,,,NaN,1,5\n"
        )
        result = self.ingest(data.encode())
        self.assertEqual(result.accepted[0].feedback.source_created_at.isoformat(), "2026-12-08T03:00:00+00:00")
        self.assertEqual(str(result.accepted[0].feedback.rating_value), "4.125")
        self.assertEqual([row.code for row in result.outcomes], [
            None, "INVALID_SOURCE_URL", "INVALID_SOURCE_URL", "INVALID_SOURCE_DATE",
            "INVALID_LANGUAGE", "INVALID_RATING", "INVALID_RATING",
        ])
