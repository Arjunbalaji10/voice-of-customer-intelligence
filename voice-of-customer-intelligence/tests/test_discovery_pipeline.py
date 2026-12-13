import unittest
from datetime import datetime, timezone, timedelta
from io import BytesIO
import csv
import io
import json

from engine.classification.local_model import LocalModel
from engine.classification.contracts import ModelInput, validate_complaints, validate_sentiment
from engine.discovery.pipeline import run_pipeline, semantic_search, discover

AS_OF = datetime(2026, 12, 8, tzinfo=timezone.utc)

def fixture(texts):
    s = io.StringIO(); w = csv.writer(s)
    w.writerow(['external_record_id','original_text','source_created_at'])
    for i, text in enumerate(texts):
        w.writerow([f'id-{i}',text,(AS_OF-timedelta(days=1)).isoformat()])
    return BytesIO(s.getvalue().encode())

class ModelTests(unittest.TestCase):
    def setUp(self): self.model = LocalModel()

    def test_sentiment_behaviors(self):
        cases = [('The technician was excellent.', 'positive'), ('The technician was not good.', 'negative'),
                 ('Great cleaning but the technician was rude.', 'mixed'),
                 ('The appointment is scheduled for tomorrow.', 'neutral'),
                 ('No delay and no problem.', 'positive'), ('xyzzy quux', 'unknown'), ('बहुत खराब सेवा', 'unknown')]
        for text, expected in cases:
            with self.subTest(text=text):
                result = validate_sentiment(self.model.analyze_sentiment(ModelInput.from_normalized('x', text)))
                self.assertEqual(result['sentiment'], expected)
                self.assertIsNone(result['confidence'])

    def test_complaint_evidence_and_no_positive_complaints(self):
        item = ModelInput.from_normalized('x', '😀 The app crashed during checkout. Contact demo@example.test.')
        output = validate_complaints(self.model.classify_complaints(item), item, frozenset(self.model.topics.counts))
        self.assertEqual(output['topic_ids'], ['booking'])
        for aspect in output['aspects']:
            self.assertEqual(item.text[aspect['start']:aspect['end']], aspect['quote'])
        positive = ModelInput.from_normalized('x', 'Excellent cleaning, spotless and happy.')
        self.assertEqual(self.model.classify_complaints(positive)['aspects'], [])

    def test_semantic_paraphrase_and_revision_guard(self):
        report = run_pipeline(fixture(['The appointment was delayed.', 'The app crashed at checkout.']), source='one-project', as_of=AS_OF)
        hit = semantic_search(report, 'late arrival')[0]
        self.assertIn('appointment', hit['quote'])
        report['analysis']['model']['revision'] = 'foreign'
        with self.assertRaisesRegex(ValueError, 'MODEL_MISMATCH'): semantic_search(report, 'late arrival')

    def test_failure_is_visible_not_fabricated(self):
        class Broken(LocalModel):
            def analyze_sentiment(self, item): raise RuntimeError('secret provider body')
        report = run_pipeline(fixture(['Terrible service.']), source='x', as_of=AS_OF, model=Broken())
        self.assertEqual(report['analysis']['status'], 'failed')
        self.assertEqual(report['analysis']['records'], [])
        self.assertNotIn('secret', json.dumps(report))
        self.assertEqual(report['collection']['counts']['inserted'], 1)

    def test_forged_evidence_and_nonfinite_embedding_rejected(self):
        class Forged(LocalModel):
            def classify_complaints(self, item):
                return {'aspects':[{'label':'booking','sentiment':'negative','start':0,'end':2,'quote':'fabricated'}], 'topic_ids':['booking']}
        class Nonfinite(LocalModel):
            def embed(self, text): return [float('nan')]*7
        for model in [Forged(), Nonfinite()]:
            report = run_pipeline(fixture(['The app crashed.']),source='x',as_of=AS_OF,model=model)
            self.assertEqual(report['analysis']['status'],'failed')

    def test_minimum_support_determinism_replay_and_scope(self):
        texts = ['The appointment was delayed.']*3
        known = {}
        a = run_pipeline(fixture(texts),source='x',as_of=AS_OF,known=known)
        b = run_pipeline(fixture(texts),source='x',as_of=AS_OF)
        self.assertEqual(a['discovery'],b['discovery'])
        self.assertTrue(a['discovery']['clusters'][0]['recurring'])
        self.assertEqual(a['discovery']['clusters'][0]['trend']['status'],'insufficient_volume')
        self.assertIsNotNone(a['discovery']['clusters'][0]['recommendation'])
        replay = run_pipeline(fixture(texts),source='x',as_of=AS_OF,known=known)
        self.assertEqual(replay['collection']['counts']['duplicate'],3)
        self.assertEqual(replay['analysis']['records'],[])
        other = run_pipeline(fixture(texts),source='other',as_of=AS_OF)
        self.assertNotEqual(a['analysis']['records'][0]['record_id'],other['analysis']['records'][0]['record_id'])
        small = run_pipeline(fixture(texts[:2]),source='x',as_of=AS_OF)
        self.assertEqual(small['discovery']['clusters'],[])

    def test_unmapped_recurring_issue_gets_automatic_terms_and_evidence(self):
        report = run_pipeline(fixture(['Terrible fragrance allergy.'] * 3),source='x',as_of=AS_OF)
        cluster = report['discovery']['clusters'][0]
        self.assertEqual(cluster['topic_id'], 'unknown')
        self.assertIn('allergy', cluster['label'])
        self.assertEqual(len(cluster['recommendation']['evidence_record_ids']),3)

    def test_one_bad_record_preserves_successful_results(self):
        class SometimesBroken(LocalModel):
            def analyze_sentiment(self, item):
                if 'BREAK' in item.text: raise TimeoutError('private details')
                return super().analyze_sentiment(item)
        report = run_pipeline(fixture(['Excellent service.', 'BREAK']),source='x',as_of=AS_OF,model=SometimesBroken())
        self.assertEqual(report['analysis']['status'],'partially_succeeded')
        self.assertEqual(len(report['analysis']['records']),1)
        self.assertEqual(len(report['analysis']['errors']),1)

    def test_emergence_uses_denominators_and_missing_dates(self):
        base = run_pipeline(fixture(['The appointment was delayed.']),source='x',as_of=AS_OF)['analysis']['records'][0]
        records=[]
        for i in range(80):
            r = dict(base,record_id=str(i), source_created_at=(AS_OF-timedelta(days=1 if i<40 else 10)).isoformat())
            if i>=40 and i<76: r['complaints']={'aspects':[],'topic_ids':['unknown']}
            records.append(r)
        trend=discover(records,as_of=AS_OF)['clusters'][0]['trend']
        self.assertTrue(trend['emerging_candidate'])
        self.assertEqual(trend['prior_rate'],.1)
        for r in records: r['source_created_at']=None
        report=discover(records,as_of=AS_OF)
        self.assertEqual(report['undated_records'],80)
        self.assertFalse(report['clusters'][0]['trend']['emerging_candidate'])

if __name__ == '__main__': unittest.main()
