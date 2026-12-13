import unittest
from unittest.mock import patch
from engine.discovery.rag_retrieval import retrieve
from engine.discovery.customer_research import QUESTIONS


class RAGRetrievalTests(unittest.TestCase):
    @patch("engine.discovery.rag_retrieval.answer_question",return_value={"status":"answered","evidence":[{"record_id":"r1","quote":"I will book again after my AC repair."}]})
    def test_research_paraphrases_reuse_extracted_evidence(self,local):
        for question,key in (("How do customers describe why they did or did not book Urban Company again?","repeat_reasons"),
                             ("What alternatives do customers use outside Urban Company, including local providers, neighbours, family and WhatsApp groups?","alternatives")):
            with patch("engine.discovery.rag_retrieval.rank_snapshot",return_value=[]):
                result=retrieve(self.fixture(),question)
            self.assertEqual(local.call_args.args[1],QUESTIONS[key])
            self.assertEqual(result["local"]["question"],question)
            self.assertEqual(len(result["candidates"]),1)

    def fixture(self):
        return {"report":{"analysis":{"records":[{"record_id":"r1","model_input":"I will book again after my AC repair.","complaints":{"aspects":[]},"sentiment":{"sentiment":"positive"}}]}},
            "import":{"provenance":[{"engine_record_id":"r1","source":"youtube","file":"input.csv","sha256":"digest","author":"PRIVATE"}]}}

    @patch("engine.discovery.rag_retrieval.answer_question",return_value={"status":"insufficient_evidence","evidence":[]})
    def test_unsupported_question_has_no_candidates(self,_local):
        with patch("engine.discovery.rag_retrieval.rank_snapshot") as rank:
            result=retrieve(self.fixture(),"What is the capital of France?", "What do customers report about refunds?")
            self.assertEqual(result["candidates"],[])
            rank.assert_not_called()

    @patch("engine.discovery.rag_retrieval.answer_question",return_value={"status":"insufficient_evidence","evidence":[]})
    def test_conversational_refund_query_reuses_existing_topic_anchor(self,_local):
        def rank(_report,_model,query,*_args,**_kwargs):
            return [{"record_id":"r1","quote":"Unit fixture excerpt"}] if query == "refund pending" else []
        with patch("engine.discovery.rag_retrieval.rank_snapshot",side_effect=rank):
            self.assertEqual(len(retrieve(self.fixture(),"What do customers report about refunds?")["candidates"]),1)

    @patch("engine.discovery.rag_retrieval.answer_question",return_value={"status":"insufficient_evidence","evidence":[]})
    def test_followup_reuses_prior_topic_and_excludes_profile_metadata(self,_local):
        with patch("engine.discovery.rag_retrieval.rank_snapshot",return_value=[{"record_id":"r1","quote":"I will book again after my AC repair."}]) as rank:
            result=retrieve(self.fixture(),"What about positive experiences?","Tell me about AC repairs")
            self.assertIn("AC repairs",rank.call_args.args[2])
            self.assertEqual(len(result["candidates"]),1)
            candidate=result["candidates"][0]
            self.assertIn("stated_intention",candidate["kinds"])
            self.assertNotIn("reported_behaviour",candidate["kinds"])
            self.assertNotIn("author",candidate["origins"][0])
