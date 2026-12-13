import unittest
from engine.discovery.research_assistant import search,vector
from engine.discovery.research_assistant import prepare_upload
import json,tempfile
from pathlib import Path
from unittest.mock import patch

def row(rid,text,dataset="preloaded",**kwargs):
    return {"id":rid,"text":text,"dataset":dataset,"dataset_type":"real" if dataset=="preloaded" else "synthetic","sources":["test"],"services":["cleaning"],"themes":["scheduling"],"sentiment":"negative","rating":"1","rating_scale":["1","5"],"date":"2025-02-03","date_precision":"day","urls":[],"vector":vector(text),**kwargs}

class ResearchTests(unittest.TestCase):
    def test_prepare_upload_preserves_duplicate_links_without_training(self):
        with tempfile.TemporaryDirectory() as directory:
            d=Path(directory)
            (d/"input.csv").write_text("text,source_url\nMy appointment was cancelled.,\nMy appointment was cancelled.,https://example.com/review/2\n",encoding="utf-8")
            (d/"config.json").write_text(json.dumps({"source":"test","authorized":True,"dataset":{"type":"synthetic"},"encoding":"utf-8-sig","mapping":{},"preserve_partial_dates":True,"language_guard":True}))
            with patch("engine.classification.local_model.LocalModel.__init__",side_effect=AssertionError("Training must not run")):
                result=prepare_upload(d)
            self.assertEqual(result["counts"]["accepted"],1)
            self.assertEqual(result["counts"]["duplicate"],1)
            self.assertEqual(result["rows"][0]["urls"],["https://example.com/review/2"])
    def test_scopes_filters_dedup_and_missing_metadata(self):
        rows=[row("a","My appointment was cancelled."),row("b","My appointment was cancelled.","uploaded"),row("c","A refund was denied.","uploaded",rating=None,date=None,date_precision="unknown")]
        body={"query":"cancelled","mode":"keyword","scope":"both","limit":5}
        result=search(rows,body);self.assertEqual(result["matched"],1);self.assertEqual(result["duplicates_removed"],1)
        self.assertEqual(result["reviews"][0]["datasets"],["preloaded","uploaded"])
        self.assertEqual(result["reviews"][0]["dataset_types"],["real","synthetic"])
        self.assertEqual(search(rows,{**body,"scope":"uploaded"})["eligible"],2)
        self.assertEqual(search(rows,{**body,"filters":{"source":"foreign"}})["reviews"],[])
        self.assertEqual(search(rows,{**body,"query":"refund","filters":{"rating":"missing"}})["reviews"][0]["id"],"c")
        self.assertEqual(search(rows,{**body,"query":"refund","filters":{"start":"2025-01-01"}})["reviews"],[])
        for key,value in [("service","beauty"),("theme","support"),("sentiment","positive"),("rating","5")]:self.assertEqual(search(rows,{**body,"filters":{key:value}})["reviews"],[])
        self.assertEqual(len(search([row("d","My appointment was cancelled.",rating="1.0")],{**body,"filters":{"rating":"1"}})["reviews"]),1)
    def test_relevance_and_keyword(self):
        rows=[row("a","My appointment was cancelled and the technician never came."),row("b","The cleaner was rude."),row("c","The refund was denied.")]
        self.assertEqual(search(rows,{"query":"quantum rocket launch","scope":"both"})["reviews"],[])
        self.assertEqual(search(rows,{"query":"reimbursement","scope":"both"})["reviews"][0]["id"],"c")
        self.assertEqual(search(rows,{"query":"never came","scope":"both","mode":"keyword"})["reviews"][0]["id"],"a")
        self.assertEqual(search(rows,{"query":"reimbursement","scope":"both","mode":"keyword"})["reviews"],[])
        self.assertEqual(search([row("x","The carpentry job was done.")],{"query":"car","scope":"both","mode":"keyword"})["reviews"],[])
    def test_reviewed_precision_at_five(self):
        # Small developer-authored examples, reviewed for direct problem relevance. Not a holdout or benchmark replacement.
        rows=[row(str(i),f"My appointment was cancelled, incident {i}.") for i in range(5)]+[row("u","The billing invoice is available.")]
        hits=search(rows,{"query":"appointments cancelled","scope":"preloaded","limit":5})["reviews"]
        self.assertEqual(len(hits),5);self.assertEqual(sum(h["id"]!="u" for h in hits)/5,1)

if __name__=="__main__":unittest.main()
