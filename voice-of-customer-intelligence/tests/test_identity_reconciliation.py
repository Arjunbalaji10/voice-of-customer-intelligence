import unittest
import csv
import json
from pathlib import Path
import tempfile
from engine.ingestion.local_discovery import source_identity, reconcile
from engine.ingestion.local_discovery import process


class IdentityTests(unittest.TestCase):
    def test_conflicting_group_is_quarantined_while_other_feedback_is_analyzed(self):
        with tempfile.TemporaryDirectory() as name:
            root = Path(name)
            with (root / "input.csv").open("w",newline="",encoding="utf-8") as stream:
                writer=csv.writer(stream)
                writer.writerow(["source","external_record_id","original_text"])
                writer.writerows([("youtube","one","My AC repair was late"),
                    ("youtube","one","My plumbing repair was excellent"),
                    ("youtube","two","My cleaning was excellent")])
            result=process(root,root)
            self.assertEqual(result["report"]["analysis"]["record_count"],1)
            self.assertEqual(result["report"]["processing_statistics"]["quarantined"],2)
            audit=json.loads((root / "reconciliation.json").read_text())
            self.assertEqual(audit["quarantine"][0]["reason"],"CONFLICTING_FEEDBACK_TEXT")
            self.assertEqual([r["row"] for r in audit["quarantine"][0]["records"]],[1,2])

    def test_export_ids_are_file_scoped_but_platform_ids_share_source_namespace(self):
        row = {"source":"youtube", "external_record_id":"youtube:1", "origin_filename":"export.xlsx", "origin_sha256":"a"*64}
        self.assertNotEqual(source_identity(row,"x",1), source_identity({**row,"origin_sha256":"b"*64},"y",1))
        platform={**row,"external_record_id":"youtube:UgcFixture"}
        self.assertEqual(source_identity(platform,"x",1),source_identity({**platform,"origin_sha256":"b"*64},"y",2))
        self.assertNotEqual(source_identity({"source":"reddit","external_record_id":"1"},"x",1),source_identity({"source":"quora","external_record_id":"1"},"x",1))

    def test_compatible_metadata_fills_missing_values_and_equivalent_offsets(self):
        row={"source":"youtube","original_text":"Unit test text","source_created_at":"2020-01-01T12:00:00+0530"}
        merged,reason,fields=reconcile([(row,{}),({**row,"source_created_at":"2020-01-01T06:30:00Z","language_code":"en"},{})])
        self.assertIsNone(reason)
        self.assertEqual(merged["language_code"],"en")
        self.assertEqual(fields,[])

    def test_text_and_incompatible_rating_conflicts_quarantine_all_versions(self):
        row={"source":"youtube","original_text":"Version one"}
        merged,reason,fields=reconcile([(row,{}),({**row,"original_text":"Version two"},{})])
        self.assertIsNone(merged)
        self.assertEqual(reason,"CONFLICTING_FEEDBACK_TEXT")
        self.assertIn("original_text",fields)
        self.assertEqual(reconcile([(row,{}),({**row,"rating_value":"2"},{}),({**row,"rating_value":"5"},{})])[1],"CONFLICTING_METADATA")

    def test_creator_response_cannot_be_promoted_to_customer(self):
        row={"source":"youtube","original_text":"Unit test text"}
        merged,reason,_=reconcile([(row,{}),({**row,"record_type":"creator_response"},{})])
        self.assertIsNone(reason)
        self.assertEqual(merged["record_type"],"creator_response")
