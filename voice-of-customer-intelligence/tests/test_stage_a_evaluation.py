from copy import deepcopy
from unittest import TestCase
from unittest.mock import patch

from scripts.evaluate_stage_a import (
    FILES, PACKET, compare, load, predict, prepare, score, screen, screen_packets, validate_references,
)


class StageATests(TestCase):
    def test_screen_detects_exact_digit_template_and_near_matches(self):
        report = screen(
            [("a", "[SYNTHETIC] Crate 12 blocked the stair landing."),
             ("b", "crate 15 blocked the stair landing")],
            [("exact", "CRATE 12 blocked the stair landing!"),
             ("near", "crate 17 blocked the lower stair landing")],
        )
        self.assertEqual({flag["kind"] for flag in report["flags"]}, {"exact", "near", "digit_template"})
        self.assertIn(("a", "b"), {(f["left"], f["right"]) for f in report["flags"]})

    def test_packet_hashes_screen_and_holdout_input_shape(self):
        manifest = load(PACKET / "manifest.json")[0]
        packets = {}
        for split, filename in FILES.items():
            packets[split], actual = load(PACKET / filename)
            self.assertEqual(actual, manifest["hashes"][filename])
        holdout = packets["holdout"]
        self.assertEqual(set(holdout), {"split", "records", "queries"})
        self.assertTrue(all(set(row) == {"id", "text"} for row in holdout["records"]))
        prepare(holdout, "holdout")
        self.assertEqual(screen_packets(packets)["flags"], [])

    def test_references_require_coverage_valid_ids_and_source_bound_spans(self):
        packet = load(PACKET / FILES["development"])[0]
        references, actual = load(PACKET / "development-references.json")
        manifest = load(PACKET / "manifest.json")[0]
        self.assertEqual(actual, manifest["hashes"]["development-references.json"])
        *_, texts, queries = prepare(packet, "development")
        validate_references(references, texts, queries)
        broken = deepcopy(references)
        broken["labels"]["d05"]["pain_points"][0]["start"] += 1
        with self.assertRaisesRegex(ValueError, "INVALID_SPAN"):
            validate_references(broken, texts, queries)
        broken = deepcopy(references)
        broken["relevance"]["d-q01"] = ["d01"]
        with self.assertRaisesRegex(ValueError, "INVALID_RELEVANCE"):
            validate_references(broken, texts, queries)

    def test_development_baseline_is_deterministic_and_scores_strict_slots(self):
        prepared = prepare(load(PACKET / FILES["development"])[0], "development")
        references = load(PACKET / "development-references.json")[0]
        predictions = predict(prepared)
        self.assertEqual(predictions, predict(prepared))
        self.assertEqual(predictions["record_failures"], 0)
        results = score(predictions, references, prepared[-1])
        self.assertEqual(results["retrieval"]["all"]["precision"]["denominator"], 10)
        self.assertEqual(results["cases"]["d-q01"]["precision"]["denominator"], 5)
        self.assertEqual(results["retrieval"]["all"]["correct_empty"]["denominator"], 4)
        self.assertEqual(results["retrieval_failures"], 0)
        with patch("scripts.evaluate_stage_a.search_snapshot", side_effect=ValueError("FAILED")):
            failed = score(predict(prepared), references, prepared[-1])
        self.assertEqual(failed["retrieval_failures"], 14)
        self.assertEqual(failed["retrieval"]["all"]["correct_empty"]["value"], 0)

    def test_comparison_rejects_different_references_and_requires_improvement(self):
        prepared = prepare(load(PACKET / FILES["development"])[0], "development")
        references = load(PACKET / "development-references.json")[0]
        predictions = predict(prepared)
        baseline = dict.fromkeys(("split", "input_sha256", "reference_sha256", "source",
                                  "as_of", "k", "span_iou", "python"), "same")
        baseline.update(
            schema="stage-a-v1",
            source_hashes=dict.fromkeys(("scripts/evaluate_stage_a.py", "engine/evaluation/metrics.py",
                                        "engine/evaluation/dataset.py", "scripts/screen_golden_draft.py"), "same"),
            metrics=score(predictions, references, prepared[-1]),
            record_failures=0, evidence_integrity=predictions["integrity"],
        )
        candidate = deepcopy(baseline)
        self.assertFalse(compare(baseline, candidate, "retrieval-only")["passed"])
        candidate["reference_sha256"] = "changed"
        with self.assertRaisesRegex(ValueError, "INCOMPARABLE_STAGE_A_REPORTS"):
            compare(baseline, candidate, "retrieval-only")
