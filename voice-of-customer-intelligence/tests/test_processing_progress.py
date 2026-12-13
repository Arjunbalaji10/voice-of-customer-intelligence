from datetime import datetime, timezone
from io import BytesIO
import json
from pathlib import Path
import tempfile
import unittest
from engine.discovery.pipeline import run_pipeline
from engine.ingestion.browser import process


class ProcessingProgressTests(unittest.TestCase):
    def test_instrumentation_preserves_exact_pipeline_results_and_reports_completed_work(self):
        data = b"original_text\nThe cleaner was late.\nExcellent service.\nPoor cleaning.\n"
        options = dict(source="synthetic", as_of=datetime(2026, 12, 10, tzinfo=timezone.utc))
        baseline = run_pipeline(BytesIO(data), **options)
        events = []
        instrumented = run_pipeline(BytesIO(data), **options, progress=lambda *event: events.append(event))
        self.assertEqual(instrumented, baseline)
        completed = {stage: (processed, total) for stage, status, processed, total in events if status == "completed"}
        for stage in ("ingestion", "sentiment", "complaints", "embeddings", "clustering", "evidence"):
            self.assertEqual(completed[stage], (3, 3))
        self.assertLess(events.index(("embeddings", "completed", 3, 3)), events.index(("clustering", "processing", 0, 3)))
        self.assertTrue(all(len(event) == 4 for event in events))
        self.assertNotIn("cleaner", json.dumps(events))

    def test_adapter_stages_and_fixture_counts(self):
        with tempfile.TemporaryDirectory() as name:
            directory = Path(name)
            (directory / "config.json").write_text(json.dumps([{"source": "synthetic_uc_250", "authorized": True}]))
            (directory / "input-0.csv").write_bytes((Path(__file__).resolve().parents[1] / "fixtures/synthetic/synthetic_uc_250.csv").read_bytes())
            events = []
            result = process(directory, progress=lambda *event: events.append(event))
            self.assertEqual(result["import"]["counts"], {"uploaded": 250, "accepted": 239, "duplicate": 11, "rejected": 0})
            self.assertEqual(events[0][:2], ("normalization", "processing"))
            self.assertIn(("normalization", "completed", 250, 250), events)
            self.assertIn(("embeddings", "completed", 239, 239), events)
            self.assertEqual(len(result["report"]["discovery"]["clusters"]), 10)
