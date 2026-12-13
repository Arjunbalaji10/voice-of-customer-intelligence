import json
from copy import deepcopy
from datetime import datetime
from pathlib import Path
import unittest

from engine.discovery.pipeline import run_pipeline
from engine.discovery.root_cause import CAP, PATTERNS, extract, issue_findings, priority, template_key
from engine.etl.feedback import digest

FIXTURES = Path("fixtures/synthetic/root_cause")
AS_OF = datetime.fromisoformat("2026-12-08T00:00:00+00:00")
SOURCE = "synthetic-root-cause"


def run_fixture():
    with (FIXTURES / "development.csv").open("rb") as stream:
        return run_pipeline(stream, source=SOURCE, as_of=AS_OF)


def record(index, quote):
    return {"record_id": str(index), "model_input": quote,
            "complaints": {"aspects": [{"label": "scheduling", "start": 0, "end": len(quote), "quote": quote}]}}


class RootCauseTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.report = run_fixture()

    def test_labeled_cases_and_code_point_spans(self):
        cases = json.loads((FIXTURES / "expected.json").read_text(encoding="utf-8"))["cases"]
        records = {r["record_id"]: r for r in self.report["analysis"]["records"]}
        non_bmp = False
        for case in cases:
            with self.subTest(case=case["record"]):
                r = records[digest(f"{SOURCE}:external:{case['record']}")]
                hits = [hit for topic in r["complaints"]["topic_ids"] for hit in extract(r, topic)]
                self.assertCountEqual([category for category, _ in hits], case["factors"])
                for _, e in hits:
                    self.assertEqual({k: e[k] for k in case["evidence"]}, case["evidence"])
                    self.assertEqual(e["attribution"], case["attribution"])
                    self.assertEqual(e["assertion"], case["assertion"])
                    non_bmp |= any(ord(ch) > 0xffff for ch in r["model_input"][:e["start"]])
        self.assertTrue(non_bmp)

    def test_full_pipeline_evidence_priority_and_actions(self):
        root = self.report["discovery"]["root_cause"]
        self.assertEqual(root, run_fixture()["discovery"]["root_cause"])
        self.assertEqual(self.report["collection"]["counts"], {"inserted": 33, "duplicate": 1, "rejected": 0})
        findings, contested, sparse = root["issues"]
        self.assertEqual([i["status"] for i in root["issues"]],
                         ["findings_available", "contested", "insufficient_evidence"])
        self.assertEqual({f["category"] for f in findings["factors"]}, set(PATTERNS))
        self.assertEqual(findings["priority"]["score"], 100)
        self.assertEqual(findings["priority"]["available_weights"], {"frequency": 55})
        self.assertEqual(contested["priority"]["score"], 25)
        self.assertIsNone(findings["priority"]["components"]["severity"])
        h, = findings["hypotheses"]
        a, = findings["verification_actions"]
        self.assertEqual(h["hypothesis_id"], a["hypothesis_id"])
        self.assertEqual(h["supporting_record_ids"], a["supporting_record_ids"])
        self.assertEqual(len(set(h["supporting_record_ids"])), 4)
        self.assertFalse(contested["hypotheses"])
        self.assertFalse(sparse["hypotheses"])
        self.assertLess(len(json.dumps(self.report).encode()), 5 * 1024 * 1024)

    def test_invalid_evidence_and_unrelated_aspect(self):
        r = record(1, "The appointment was delayed because the technician was unavailable.")
        self.assertEqual(list(extract(r, "pricing")), [])
        r["complaints"]["aspects"][0]["start"] = 1
        with self.assertRaisesRegex(ValueError, "ROOT_CAUSE_INVALID_SPAN"):
            list(extract(r, "scheduling"))

    def test_caps_and_duplicate_templates(self):
        cluster = {"cluster_id": "issue", "topic_id": "scheduling"}
        rows = [record(i, f"[SYNTHETIC] The appointment {i} was late because the technician was unavailable.")
                for i in range(12)]
        result = issue_findings(cluster, rows)
        factor, = result["factors"]
        self.assertEqual(factor["support_count"], 1)
        self.assertEqual(factor["cited_count"], CAP)
        self.assertTrue(factor["evidence_capped"])
        self.assertFalse(result["hypotheses"])
        self.assertEqual(template_key(rows[1]["model_input"]), template_key(rows[2]["model_input"]))
        duplicate_span = deepcopy(rows[0]["complaints"]["aspects"][0])
        rows[0]["complaints"]["aspects"].append(duplicate_span)
        self.assertEqual(issue_findings(cluster, rows), result)

    def test_growth_zero_and_recurrence_are_measured(self):
        cluster = {"trend": {"recent_denominator": 20, "prior_denominator": 20,
                             "recent_rate": .1, "prior_rate": .2}}
        result = priority(cluster, [{"bucket": 0}] * 3, 6, {0, 1}, lambda r: r["bucket"])
        self.assertEqual(result["components"], {"frequency": .5, "growth": 0, "severity": None, "recurrence": .5})
        self.assertAlmostEqual(result["score"], 100 * 32.5 / 85, places=4)
