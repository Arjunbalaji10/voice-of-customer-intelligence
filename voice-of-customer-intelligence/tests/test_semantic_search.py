import unittest
import copy
from datetime import datetime
from pathlib import Path

from engine.discovery.search import search_snapshot
from engine.discovery.pipeline import run_pipeline, semantic_search


class SemanticSearchTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        with Path("fixtures/synthetic/synthetic_uc_250.csv").open("rb") as stream:
            cls.report = run_pipeline(stream, source="synthetic-uc-demo",
                                      as_of=datetime.fromisoformat("2026-12-08T00:00:00+00:00"))

    def payload(self, query='late arrival', complaints_only=True):
        return {'report': copy.deepcopy(self.report), 'query': query, 'complaints_only': complaints_only}

    def test_complaint_queries_never_return_positive_controls(self):
        records = {r['record_id']: r for r in self.report['analysis']['records']}
        self.assertTrue(any(r['sentiment']['sentiment'] == 'positive' for r in records.values()))
        for query in ['late arrival', 'refund money not received', 'app crashed at checkout', 'technician rude']:
            with self.subTest(query=query):
                hits = search_snapshot(self.payload(query))['hits']
                self.assertTrue(hits, query)
                for hit in hits:
                    record = records[hit['record_id']]
                    self.assertTrue(record['complaints']['aspects'])
                    self.assertNotEqual(record['sentiment']['sentiment'], 'positive')
                    self.assertIn(hit['quote'], record['model_input'])
                    self.assertGreaterEqual(hit['similarity'], .5)
                self.assertEqual(hits, sorted(hits, key=lambda h: (-h['similarity'], h['record_id'])))
                self.assertLessEqual(len(hits), 8)

    def test_paraphrase_without_keyword_match_and_all_feedback_mode(self):
        hits = search_snapshot(self.payload('late arrival'))['hits']
        self.assertTrue(any('waited' in h['quote'] or 'delayed' in h['quote'] or 'late' in h['quote'] for h in hits))
        self.assertTrue(any('late arrival' not in h['quote'].lower() for h in hits))
        hits = search_snapshot(self.payload('excellent spotless cleaning', False))['hits']
        records = {r['record_id']: r for r in self.report['analysis']['records']}
        self.assertTrue(any(records[h['record_id']]['sentiment']['sentiment'] == 'positive' for h in hits))

    def test_hybrid_queries_in_both_modes(self):
        records = {r['record_id']: r for r in self.report['analysis']['records']}
        for only in (True, False):
            for query in ('refund', 'appointment', 'late arrival', 'TECHNICIAN',
                          'Technician did not arrive', 'Nobody showed up',
                          'Professional never came', 'Missed scheduled visit', 'zzzzzzzz'):
                with self.subTest(query=query, complaints_only=only):
                    hits = search_snapshot(self.payload(query, only))['hits']
                    if query == 'zzzzzzzz':
                        self.assertEqual(hits, [])
                        continue
                    self.assertTrue(1 <= len(hits) <= 8)
                    for hit in hits:
                        record = records[hit['record_id']]
                        self.assertIn(hit['quote'], record['model_input'])
                        if only:
                            self.assertTrue(record['complaints']['aspects'])
                        if query == 'TECHNICIAN':
                            self.assertEqual(hit['method'], 'exact_word')
                            self.assertRegex(hit['quote'].lower(), r'\btechnician\b')
                            self.assertNotIn('similarity', hit)
                        else:
                            self.assertEqual(hit['method'], 'semantic')
                            self.assertGreaterEqual(hit['similarity'], .5)
                    if query in ('Technician did not arrive', 'Nobody showed up',
                                 'Professional never came', 'Missed scheduled visit'):
                        top = records[hits[0]['record_id']]
                        self.assertIn('scheduling', top['complaints']['topic_ids'])

    def test_forged_vectors_evidence_complaints_or_model_rejected(self):
        for field in ['embedding', 'model_input', 'complaints', 'model']:
            payload = self.payload()
            record = payload['report']['analysis']['records'][0]
            if field == 'embedding': record[field] = [1] + [0] * 70
            elif field == 'model_input': record[field] = 'forged feedback'
            elif field == 'complaints': record[field] = {'aspects': [], 'topic_ids': []}
            else: payload['report']['analysis']['model']['revision'] = 'foreign'
            with self.subTest(field=field), self.assertRaises((ValueError, KeyError)):
                search_snapshot(payload)

    def test_query_validation_empty_corpus_and_invalid_vectors(self):
        for query in ['', '   ', 'x' * 501]:
            with self.assertRaises(ValueError): semantic_search(self.report, query, complaints_only=True)
        empty = copy.deepcopy(self.report); empty['analysis']['records'] = []
        self.assertEqual(semantic_search(empty, 'late arrival', complaints_only=True), [])
        invalid = copy.deepcopy(self.report); invalid['analysis']['records'][0]['embedding'] = [float('nan')] * 71
        with self.assertRaisesRegex(ValueError, 'EMBEDDING_INVALID'): semantic_search(invalid, 'late arrival')


if __name__ == '__main__':
    unittest.main()
