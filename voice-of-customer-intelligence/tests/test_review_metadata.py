import csv
from io import BytesIO, StringIO
import json
from pathlib import Path
import tempfile
import unittest

from engine.ingestion.normalize import InputFile, normalize_files
from engine.ingestion.browser import process
from engine.ingestion.storage import unpack
from engine.discovery.questions import answer_question


class HistoricalMetadataTests(unittest.TestCase):
    def batch(self, value, **options):
        stream = StringIO(newline=""); writer = csv.writer(stream)
        writer.writerow(["Unnamed: 0", "userName", "content", "at", "score", "thumbsUpCount"])
        writer.writerow(["0", "PRIVATE_REVIEWER_NAME", "[SYNTHETIC] Fictional cleaner arrived late", value, "", "11"])
        return normalize_files([InputFile(BytesIO(stream.getvalue().encode()), source="synthetic-compatibility", authorized=True, preserve_partial_dates=True, **options)])

    def test_historical_precision_without_inventing_instants(self):
        cases = [("2/25/2022 13:28", {"date_format": "%m/%d/%Y %H:%M"}, "minute", "2022-02-25T13:28"),
                 ("2022-02-25", {}, "day", "2022-02-25"),
                 ("2022-02-25T13:28:47", {}, "second", "2022-02-25T13:28:47"),
                 ("2022-02-25T13:28:47-00:00", {}, "second", "2022-02-25T13:28:47"),
                 ("2022-02-25T13:28:47-0000", {"date_format": "%Y-%m-%dT%H:%M:%S%z"}, "second", "2022-02-25T13:28:47")]
        for raw, options, precision, local in cases:
            with self.subTest(raw=raw):
                batch = self.batch(raw, **options); self.assertEqual(batch.counts()["accepted"], 1)
                row = next(csv.DictReader(StringIO(batch.engine_csv.decode())))
                self.assertEqual(row["source_created_at"], ""); self.assertEqual(row["rating_value"], "")
                metadata = batch.provenance[0]["review_date"]
                self.assertEqual(metadata["original"], raw); self.assertEqual(metadata["local"], local)
                self.assertEqual(metadata["precision"], precision); self.assertIsNone(metadata["timezone"])
                self.assertFalse(metadata["trend_eligible"])
                self.assertNotIn("PRIVATE_REVIEWER_NAME", batch.engine_csv.decode() + json.dumps(batch.provenance))

    def test_complete_iso_and_recorded_fraction_precision_still_work(self):
        batch = self.batch("2022-02-25T13:28:47.123+05:30")
        row = next(csv.DictReader(StringIO(batch.engine_csv.decode())))
        self.assertEqual(row["source_created_at"], "2022-02-25T13:28:47.123000+05:30")
        self.assertEqual(batch.provenance[0]["review_date"]["fraction_digits"], 3)
        self.assertTrue(batch.provenance[0]["review_date"]["trend_eligible"])
        self.assertEqual(self.batch("2022-02-30").counts()["rejected"], 1)
        self.assertEqual(self.batch("2022-02-25 123", date_format="%Y-%m-%d %f").outcomes[0]["reason"], "DATE_COMPONENTS_REQUIRED")

    def test_sidecars_survive_archive_combination_and_do_not_enter_utc_trends(self):
        with tempfile.TemporaryDirectory() as name:
            folder = Path(name)
            rows = ["userName,content,at,score,customer_role", 'PRIVATE_NAME,"[SYNTHETIC] Fictional cleaner was late",2/25/2022 13:28,,Unknown', 'PRIVATE_NAME,"[SYNTHETIC] Fictional refund is pending",2/26/2022 14:29,,Customer', 'PRIVATE_NAME,"[SYNTHETIC] Fictional app booking failed",2/27/2022 15:30,,Service professional']
            (folder / "input-0.csv").write_text("\n".join(rows), encoding="utf-8")
            config = [{"source": "synthetic-historical", "authorized": True, "preserve_partial_dates": True, "date_format": "%m/%d/%Y %H:%M", "role_evidence": "synthetic row-role fixture only", "dataset": {"type": "synthetic"}}]
            (folder / "config.json").write_text(json.dumps(config))
            preview = process(folder, preview=True)
            self.assertNotIn("PRIVATE_NAME", json.dumps(preview))
            summary = process(folder, compact=True); full = unpack((folder / "details.gz").read_bytes())
            self.assertEqual(full["report"]["dataset"]["role_coverage"], {"customer": 1, "service_professional": 1, "unknown": 1})
            self.assertEqual(full["report"]["dataset"]["date_coverage"]["exact_instants"], 0)
            self.assertTrue(all(r["source_created_at"] is None for r in full["report"]["analysis"]["records"]))
            self.assertTrue(all(c["trend"]["recent_denominator"] == c["trend"]["prior_denominator"] == 0 for c in full["report"]["discovery"]["clusters"]))
            answer = answer_question(full, "How many reviews are negative?")
            self.assertEqual(answer["dataset"]["type"], "synthetic"); self.assertEqual(answer["date_range"]["start"], "2022-02-25")
            (folder / "previous.csv").write_bytes((folder / "normalized.csv").read_bytes())
            (folder / "previous_details.gz").write_bytes((folder / "details.gz").read_bytes())
            combined = process(folder, mode="combined", compact=True)
            self.assertEqual(combined["import"]["counts"]["duplicate"], 3)
            again = unpack((folder / "details.gz").read_bytes())
            self.assertEqual(again["report"]["analysis"]["records"], full["report"]["analysis"]["records"])
            self.assertEqual(summary["report"]["dataset"]["type"], "synthetic")

    def test_roles_need_evidence_and_do_not_default_to_customer(self):
        self.assertEqual(self.batch("").provenance[0]["customer_role"], "unknown")
        self.assertEqual(self.batch("", customer_role="customer").outcomes[0]["reason"], "ROLE_EVIDENCE_REQUIRED")
        self.assertEqual(self.batch("", customer_role="customer", role_evidence="synthetic role assignment").provenance[0]["customer_role"], "customer")
