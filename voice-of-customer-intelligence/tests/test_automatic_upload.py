from io import BytesIO
import unittest
from engine.ingestion.normalize import InputFile, normalize_files


class AutomaticUploadTests(unittest.TestCase):
    def batch(self, date, **options):
        return normalize_files([InputFile(BytesIO(f"text,date\nSynthetic review,{date}\n".encode()), source="synthetic", authorized=True, **options)])

    def test_complete_iso_with_offset_and_precision(self):
        for value in ("2026-11-30T12:00:00+00:00", "2026-11-30T12:00:00Z", "2026-11-30T12:00:00.123456+05:30"):
            with self.subTest(value=value):
                self.assertEqual(self.batch(value).counts()["accepted"], 1)
        self.assertEqual(self.batch("2026-11-30T12:00:00.1234567+00:00").counts()["rejected"], 1)

    def test_missing_unknown_and_ambiguous_components_are_not_invented(self):
        for value in ("2026-11-30", "2026-11-30T12:00:00", "30/11/2026", "2026-11-30T12:00:00-00:00", "2026-02-30T12:00:00Z"):
            self.assertEqual(self.batch(value).counts()["rejected"], 1)
        self.assertEqual(self.batch("").counts()["accepted"], 1)

    def test_explicit_override_is_preserved(self):
        self.assertEqual(self.batch("30/11/2026 12:00:00", date_format="%d/%m/%Y %H:%M:%S", timezone_offset="+05:30").counts()["accepted"], 1)
        self.assertEqual(self.batch("2026-11-30T12:00:00Z", date_format="%d/%m/%Y %H:%M:%S").counts()["rejected"], 1)
