"""Synthetic labeling is bound to exact source bytes, not directory naming."""
from pathlib import Path
import shutil
import tempfile
import unittest

from engine.ingestion.local_discovery import process

ROOT = Path(__file__).resolve().parents[1]


class StandaloneTests(unittest.TestCase):
    def test_shipped_fixture_is_synthetic_and_mixed_bytes_are_rejected(self):
        with tempfile.TemporaryDirectory() as temporary:
            root = Path(temporary)
            sources = root / "sources"
            shutil.copytree(ROOT / "fixtures/synthetic/discovery", sources)
            work = root / "work"
            work.mkdir()
            result = process(sources, work)
            self.assertEqual(result["report"]["dataset"]["type"], "synthetic")
            self.assertGreater(result["report"]["analysis"]["record_count"], 0)
            first = next(sources.glob("*.csv"))
            first.write_bytes(first.read_bytes() + b"\n")
            with self.assertRaisesRegex(ValueError, "changed or mixed"):
                process(sources, work)
