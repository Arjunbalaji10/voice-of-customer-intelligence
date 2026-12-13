from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
from engine.discovery.retrieval_cache import load_index
from engine.discovery.search import rank_snapshot
from engine.discovery.retrieval import SENTENCE, lexical_terms
from engine.classification.local_model import LocalModel


class RetrievalCacheTests(unittest.TestCase):
    def test_cache_validates_once_and_rebuilds_on_archive_change_or_corruption(self):
        class Model:
            def metadata(self): return {"revision":"unit"}
        full={"report":{"analysis":{"model":Model().metadata(),"records":[]}}}
        with tempfile.TemporaryDirectory() as directory, patch("engine.discovery.retrieval_cache.LocalModel",Model), patch("engine.discovery.retrieval_cache.unpack",return_value=full) as decode, patch("engine.discovery.retrieval_cache.validate_snapshot",return_value=Model()) as validate:
            self.assertFalse(load_index(b"archive-a",directory)[3]["cache_hit"])
            self.assertTrue(load_index(b"archive-a",directory)[3]["cache_hit"])
            self.assertEqual(validate.call_count,1);self.assertEqual(decode.call_count,1)
            next(Path(directory).glob("*.index")).write_bytes(b"corrupt")
            self.assertFalse(load_index(b"archive-a",directory)[3]["cache_hit"])
            self.assertFalse(load_index(b"archive-b",directory)[3]["cache_hit"])
            self.assertEqual(validate.call_count,3)
            original_read=Path.read_bytes
            def changed_code(file):
                value=original_read(file)
                return value+b"\n# simulated revision" if file.name=="search.py" else value
            with patch.object(Path,"read_bytes",changed_code):
                self.assertFalse(load_index(b"archive-b",directory)[3]["cache_hit"])
            self.assertEqual(validate.call_count,4)

    def test_unwritable_optional_cache_keeps_validated_retrieval_available(self):
        class Model:
            def metadata(self): return {"revision":"unit"}
        full={"report":{"analysis":{"model":Model().metadata(),"records":[]}}}
        with tempfile.TemporaryDirectory() as directory, patch("engine.discovery.retrieval_cache.LocalModel",Model), patch("engine.discovery.retrieval_cache.unpack",return_value=full), patch("engine.discovery.retrieval_cache.validate_snapshot",return_value=Model()), patch("engine.discovery.retrieval_cache.tempfile.mkstemp",side_effect=OSError("unwritable")):
            self.assertEqual(load_index(b"archive",directory)[0],full)

    def test_cached_ranking_matches_full_and_complaint_only_passages(self):
        model=LocalModel()
        text="My AC repair was excellent. Refund pending."
        row={"record_id":"unit","model_input":text,"complaints":{"aspects":[{"quote":"Refund pending."}]},"embedding":model.embed("Refund pending.")}
        report={"analysis":{"records":[row]}}
        index={"vectors":{"unit":model.embed(text)},"lexical":{"unit":[[m.group().strip(),sorted(lexical_terms(m.group().strip(),normalize_words=True))] for m in SENTENCE.finditer(text)]}}
        for complaints_only in (True,False):
            for semantic in (True,False):
                expected=rank_snapshot(report,model,"excellent repair",complaints_only,semantic=semantic)
                cached=rank_snapshot(report,model,"excellent repair",complaints_only,semantic=semantic,search_index=index)
                self.assertEqual(cached,expected)
