import csv
import json
from pathlib import Path
import tempfile
import unittest

from engine.discovery.customer_research import QUESTIONS, repeat_state
from engine.discovery.questions import answer_question
from engine.ingestion.browser import process
from engine.ingestion.language import prepare
from engine.ingestion.storage import unpack

class ResearchTests(unittest.TestCase):
    def test_all_questions_and_language_guard(self):
        fixture = json.loads(Path("fixtures/synthetic/customer_behaviour.json").read_text(encoding="utf-8"))
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            with (root / "input-0.csv").open("w", newline="", encoding="utf-8") as stream:
                writer = csv.writer(stream)
                writer.writerow(["original_text", "language_code"])
                writer.writerows((row["text"], row["language"]) for row in fixture)
            (root / "config.json").write_text(json.dumps([{"source":"fictional","authorized":True,"language_guard":True,"dataset":{"type":"synthetic"}}]))
            result = process(root, compact=True)
            full = unpack((root / "details.gz").read_bytes())
        self.assertEqual(result["report"]["analysis"]["record_count"], 12)
        research = result["report"]["customer_research"]
        self.assertEqual(research["unsupported_language_records"], 2)
        for key, question in QUESTIONS.items():
            answer = answer_question(full, question)
            self.assertEqual(answer["status"], "insufficient_evidence" if key == "segments" else "answered", key)
            self.assertTrue(all(entry["quote"].startswith("[SYNTHETIC]") for entry in answer["evidence"]))
        self.assertEqual(research["repeat_evidence"]["reported_return"], 2)
        self.assertEqual(research["repeat_evidence"]["reported_non_return"], 2)

    def test_intention_and_translation(self):
        self.assertFalse(repeat_state("Excellent, I will book again.")["reported_return"])
        self.assertTrue(repeat_state("I did not book again.")["reported_non_return"])
        class FixtureTranslator:
            name = "fixture"
            revision = "1"
            def translate(self, text, language):
                return "Fictional translated feedback"
        result = prepare("Mera AC bahut late tha", translator=FixtureTranslator())
        self.assertEqual(result.translation_status, "translated")
        self.assertEqual(result.model_provenance, "fixture:1")
