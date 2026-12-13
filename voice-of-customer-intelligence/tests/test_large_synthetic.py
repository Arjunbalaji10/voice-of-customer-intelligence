from hashlib import sha256
from io import BytesIO
import json
from pathlib import Path
import tempfile
import unittest

from scripts.generate_large_synthetic import generate, rows, SIZES
from engine.ingestion.normalize import normalize_files, InputFile


class LargeSyntheticTests(unittest.TestCase):
    def test_original_fixture_through_instrumented_adapter(self):
        from scripts.benchmark_large_synthetic import worker
        result = worker(250)
        self.assertEqual(result["status"], "succeeded")
        self.assertEqual(result["counts"], {"uploaded": 250, "accepted": 239, "duplicate": 11, "rejected": 0})
        self.assertEqual(result["sentiment"], {"negative": 171, "positive": 68})
        self.assertEqual(result["clusters"], 10)
        self.assertEqual(result["recommendations"], 7)
        self.assertEqual(result["qa"]["status"], "answered")
        completed = [event["stage"] for event in result["events"] if event["status"] == "completed"]
        self.assertIn("normalization", completed)
        self.assertIn("embeddings", completed)
        self.assertIn("evidence", completed)
        self.assertLess(result["result_bytes"], 5 * 1024 * 1024)

    def test_seed_and_fixtures_match_actual_normalization(self):
        for size in SIZES:
            with self.subTest(size=size):
                self.assertEqual(rows(size), rows(size))
                target = Path(f"fixtures/synthetic/synthetic_uc_{size}.csv")
                batch = normalize_files([InputFile(BytesIO(target.read_bytes()), source=target.stem, authorized=True)])
                self.assertEqual(batch.counts(), {"uploaded": size, "accepted": size - size // 20, "duplicate": size // 20, "rejected": 0})
                self.assertLess(len(batch.engine_csv), 5 * 1024 * 1024)
                self.assertTrue(all("[SYNTHETIC FICTIONAL]" in row["original_text"] for row in rows(size)))
                self.assertGreater(len({row["original_text"] for row in rows(size)}), 250)

    def test_manifest_is_reproducible_and_original_fixture_untouched(self):
        original = Path("fixtures/synthetic/synthetic_uc_250.csv").read_bytes()
        with tempfile.TemporaryDirectory() as name:
            manifest = generate(Path(name))
            committed = json.loads(Path("fixtures/synthetic/large_synthetic_manifest.json").read_text())
            self.assertEqual(manifest, committed)
            for item in manifest["datasets"]:
                self.assertEqual(sha256((Path(name) / item["path"]).read_bytes()).hexdigest(), item["sha256"])
        self.assertEqual(original, Path("fixtures/synthetic/synthetic_uc_250.csv").read_bytes())
