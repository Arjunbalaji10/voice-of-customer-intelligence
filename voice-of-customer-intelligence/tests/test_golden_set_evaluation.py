from copy import deepcopy
import csv
from datetime import datetime, timezone
import hashlib
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from engine.evaluation.dataset import CLASSES, load_dataset, valid_span
from engine.evaluation.metrics import match_spans, multilabel, prf, ratio, retrieval_case, sentiment
from engine.discovery.root_cause import issue_findings
from engine.evaluation.root_metrics import check_issue, controlled_issue, group_case, priority_checks, summarize_groups
from engine.evaluation.runner import evaluate


def reviewed_test_input(directory, complaint_examples=()):
    """Independent, generated test input for exercising the manifest and runner."""
    rows = [{"external_record_id": f"test-{i:02}",
             "original_text": f"[SYNTHETIC] I booked a service and received a confirmation. Test case {i}.",
             "source_created_at": "2026-12-04T00:00:00Z"} for i in range(50)]
    for row, text in zip(rows, complaint_examples):
        row["original_text"] = "[SYNTHETIC] " + text
    with (directory / "feedback.csv").open("w", encoding="utf-8", newline="") as stream:
        writer = csv.DictWriter(stream, fieldnames=list(rows[0]))
        writer.writeheader()
        writer.writerows(rows)
    labels = {r["external_record_id"]: {"status": "human_reviewed", "sentiment": "neutral",
               "complaints": [], "pain_points": [], "factors": [], "abstain": True} for r in rows}
    # Test-only relevance values exercise scoring. They are not research annotations.
    queries = [{"status": "human_reviewed", "query_id": f"test-query-{i}", "query": "xylophone",
                "complaints_only": False, "relevant_ids": ["test-00"] if i < 18 else []} for i in range(24)]
    groups = [{"status": "human_reviewed", "group_id": "test-group", "members": ["test-00", "test-01", "test-02"],
               "expected_factors": [], "contested": False, "duplicate_template": False, "expect_linked_action": False}]
    for name, data in (("labels.json", labels), ("queries.json", queries), ("groups.json", groups)):
        (directory / name).write_text(json.dumps(data), encoding="utf-8")
    files = ("feedback.csv", "labels.json", "queries.json", "groups.json")
    manifest = {"dataset_version": "known-answer-test", "dataset_type": "synthetic", "record_count": 50,
                "review_status": "human_reviewed", "review_reference": "simulated-test-metadata",
                "freeze_status": "frozen", "frozen_at": "2026-12-08T00:00:00Z",
                "hashes": {name: hashlib.sha256((directory / name).read_bytes()).hexdigest() for name in files}}
    write_manifest(directory, manifest)
    return manifest


def write_manifest(directory, manifest):
    (directory / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")


class EvaluationTests(unittest.TestCase):
    def test_known_ratios_and_missing_predictions(self):
        self.assertIsNone(ratio(0, 0)["value"])
        self.assertEqual(prf(2, 1, 2)["f1"]["value"], 4 / 7)
        metrics = sentiment({"a": "positive", "b": "neutral", "c": "mixed"},
                            {"a": "positive", "b": "unknown"}, CLASSES)
        self.assertEqual(metrics["accuracy"]["value"], 1 / 3)
        self.assertEqual((metrics["unknown"], metrics["missing"]), (1, 1))
        self.assertEqual(metrics["confusion_matrix"]["mixed"]["missing"], 1)
        scores = multilabel({"a": ["refund"], "b": []}, {"a": ["refund", "booking"]}, ("refund", "booking"))
        self.assertEqual(scores["micro"]["precision"]["value"], .5)
        self.assertEqual(scores["exact_set_match"]["value"], 0)

    def test_unicode_and_one_to_one_span_matching(self):
        text = "\U0001f642 delayed"
        span = {"label": "scheduling", "start": 2, "end": 9, "quote": "delayed"}
        self.assertTrue(valid_span(span, text))
        self.assertFalse(valid_span({**span, "start": 3}, text))
        self.assertEqual(len(match_spans([span], [span, span], 1)), 1)
        self.assertEqual(len(match_spans([span], [{**span, "start": 4}], .5)), 1)

    def test_search_metrics_strict_slots_and_duplicate_hits(self):
        hits = [{"external_id": "distractor", "method": "semantic"},
                {"external_id": "a", "method": "exact_word"}, {"external_id": "a", "method": "exact_word"}]
        scores = retrieval_case({"relevant_ids": ["a"]}, hits, 5)
        self.assertEqual(scores["precision"]["value"], .2)
        self.assertEqual(scores["attainable_ceiling"]["value"], .2)
        self.assertEqual(scores["reciprocal_rank"]["value"], .5)
        self.assertEqual(retrieval_case({"relevant_ids": []}, [], 5)["correct_empty"]["value"], 1)
        self.assertEqual(retrieval_case({"relevant_ids": []}, [], 5, True)["correct_empty"]["value"], 0)

    def test_gates_precede_inference_and_reject_tampering_and_duplicate_ids(self):
        with TemporaryDirectory() as scratch, patch("engine.evaluation.runner.run_pipeline") as engine:
            path = Path(scratch)
            manifest = reviewed_test_input(path)
            for override, code in [({"review_status": "machine_draft"}, "HUMAN_REVIEW_REQUIRED"),
                                   ({"freeze_status": "unfrozen"}, "FROZEN_DATASET_REQUIRED"),
                                   ({"hashes": {}}, "DATASET_HASH_MISMATCH")]:
                write_manifest(path, {**manifest, **override})
                with self.assertRaisesRegex(ValueError, code):
                    evaluate(path, "test", datetime.now(timezone.utc))
            data = (path / "feedback.csv").read_bytes().replace(b"test-01,", b"test-00,")
            (path / "feedback.csv").write_bytes(data)
            manifest["hashes"]["feedback.csv"] = hashlib.sha256(data).hexdigest()
            write_manifest(path, manifest)
            with self.assertRaisesRegex(ValueError, "GOLD_CSV_INVALID"):
                load_dataset(path, "test")
            engine.assert_not_called()

    def test_controlled_conflict_duplicates_and_invalid_hypothesis_link(self):
        texts = {"a": "The appointment was late because the technician was unavailable.",
                 "b": "The afternoon appointment was delayed because no technician was available.",
                 "c": "My visit was missed because the assigned technician was unavailable."}
        labels = {}
        for key, text in texts.items():
            span = {"start": 0, "end": len(text), "quote": text}
            labels[key] = {"pain_points": [span], "factors": [{**span, "label": "technician_unavailability",
                                                              "affirmative_support": True}]}
        group = {"group_id": "known", "members": list(texts)}
        issue, failures = controlled_issue("known", list(texts), predicted_records(texts))
        self.assertFalse(failures)
        external = {key: key for key in texts}
        self.assertEqual(check_issue(issue, labels, texts, external, set(texts)), ([], 1, 1, 1))
        limited = predicted_records(texts)
        limited["c"]["complaints"] = {"aspects": [], "topic_ids": ["unknown"]}
        finding, failures = controlled_issue("known", list(texts), limited)
        self.assertFalse(failures)
        self.assertEqual(finding["factors"][0]["support_count"], 2)
        self.assertEqual(finding["status"], "insufficient_evidence")
        self.assertEqual(finding["hypotheses"], [])
        issue["hypotheses"][0]["factor_ids"] = ["broken"]
        self.assertEqual(len(check_issue(issue, labels, texts, external, set(texts))[0]), 1)
        for value, status in [(texts["a"], "insufficient_evidence"),
                              ("My visit was late not because the technician was unavailable.", "contested")]:
            test_texts = {**texts, "c": value}
            if status == "insufficient_evidence":
                test_texts["b"] = value
            finding, failures = controlled_issue("known", list(test_texts), predicted_records(test_texts))
            self.assertFalse(failures)
            self.assertEqual(finding["status"], status)
            self.assertEqual(finding["hypotheses"], [])

    def test_priority_missing_and_tie_break(self):
        windows = dict(prior_start="2026-11-03T00:00:00Z", recent_start="2026-12-01T00:00:00Z",
                       end_exclusive="2026-12-08T00:00:00Z")
        ids = list("abcdef")
        records = [{"record_id": key, "source_created_at": None,
                    "complaints": {"aspects": [{}], "topic_ids": ["refund"]}} for key in ids]
        priority = {"score": 100.0, "components": dict(frequency=1., growth=None, recurrence=None, severity=None),
                    "available_weights": {"frequency": 55}, "missing_signals": ["growth", "severity", "recurrence"],
                    "provisional": True}
        clusters = [{"cluster_id": key, "record_ids": group, "topic_id": "refund"}
                    for key, group in (("a", ids[:3]), ("b", ids[3:]))]
        issues = [{"issue_id": key, "priority": priority, "affected_feedback_count": 3} for key in ("a", "b")]
        report = {"analysis": {"records": records}, "discovery": {"windows": windows, "clusters": clusters,
                  "root_cause": {"issues": issues}}}
        self.assertTrue(all(priority_checks(report)[0]["checks"].values()))
        issues.reverse()
        self.assertFalse(priority_checks(report)[0]["checks"]["ordering_and_ties"])

    def test_priority_measured_zero_differs_from_missing(self):
        records = []
        for month, day in ((11, 25), (12, 4)):
            for i in range(20):
                records.append({"record_id": f"{month}-{i}", "source_created_at": f"2026-{month:02}-{day:02}T00:00:00Z",
                                "complaints": {"aspects": [{}], "topic_ids": ["refund"]}})
        members = ["11-0", "11-1", "12-0", "12-1"]
        cluster = {"cluster_id": "issue", "topic_id": "refund", "record_ids": members}
        priority = {"components": {"frequency": 1, "growth": 0, "severity": None, "recurrence": 1},
                    "available_weights": {"frequency": 55, "growth": 20, "recurrence": 10},
                    "missing_signals": ["severity"], "score": 76.4706, "provisional": True}
        issue = {"issue_id": "issue", "affected_feedback_count": 4, "priority": priority}
        report = {"analysis": {"records": records}, "discovery": {
            "windows": {"prior_start": "2026-11-03T00:00:00Z", "recent_start": "2026-12-01T00:00:00Z",
                        "end_exclusive": "2026-12-08T00:00:00Z"},
            "clusters": [cluster], "root_cause": {"issues": [issue]}}}
        self.assertTrue(priority_checks(report)[0]["checks"]["formula_and_missing"])
        priority["components"]["growth"] = None
        self.assertFalse(priority_checks(report)[0]["checks"]["formula_and_missing"])

    def test_known_answer_runner_deterministic_except_clock(self):
        with TemporaryDirectory() as scratch:
            path = Path(scratch)
            reviewed_test_input(path)
            cutoff = datetime(2026, 12, 8, tzinfo=timezone.utc)
            a, b = (evaluate(path, "test", cutoff) for _ in range(2))
            for report in (a, b):
                report.pop("evaluation_timestamp")
            self.assertEqual(a, b)
            self.assertEqual(a["metrics"]["retrieval"]["all"]["precision"]["value"], 0)
            self.assertEqual(a["metrics"]["retrieval"]["all"]["correct_empty"]["value"], 1)
            self.assertIsNone(a["end_to_end"]["supported_hypothesis_rate"]["value"])


def single_human_test_manifest(manifest):
    """Synthetic test-only attestations, never used in the active packet."""
    return {**manifest, "review_method": "single_human_ai_assisted", "review_attestations": {
        "human_reviewer_count": 1, "ai_assisted": True, "independent_double_review": False,
        "reviewed_at": "2026-12-07T00:00:00Z", "protocol_approval_reference": "test:protocol",
        "annotation_approval_reference": "test:annotations", "reference_validation_reference": "test:validation",
        "leakage_adjudication_reference": "test:leakage", "freeze_approval_reference": "test:separate-freeze",
    }}


class ReviewPathwayTests(unittest.TestCase):
    def test_gate_accepts_legacy_explicit_independent_and_complete_single_human(self):
        with TemporaryDirectory() as scratch:
            path = Path(scratch)
            legacy = reviewed_test_input(path)
            for manifest in (legacy, {**legacy, "review_method": "independent_human_review"},
                             single_human_test_manifest(legacy)):
                write_manifest(path, manifest)
                self.assertEqual(load_dataset(path, "test")[0], manifest)

    def test_review_method_and_attestation_failures_never_reach_inference(self):
        with TemporaryDirectory() as scratch, patch("engine.evaluation.runner.run_pipeline") as inference:
            path = Path(scratch)
            base = reviewed_test_input(path)
            single = single_human_test_manifest(base)
            attestations = single["review_attestations"]
            cases = [
                ([], "INVALID_EVALUATION_MANIFEST"),
                ({**base, "review_reference": ""}, "HUMAN_REVIEW_REQUIRED"),
                ({**base, "freeze_status": "unfrozen"}, "FROZEN_DATASET_REQUIRED"),
                ({**single, "review_status": "machine_draft"}, "HUMAN_REVIEW_REQUIRED"),
                ({**single, "freeze_status": "unfrozen"}, "FROZEN_DATASET_REQUIRED"),
                ({**single, "dataset_type": "real"}, "SYNTHETIC_REQUIRED"),
                ({**single, "frozen_at": None}, "FROZEN_DATASET_REQUIRED"),
                ({**single, "frozen_at": "2026-02-31T00:00:00Z"}, "INVALID_FREEZE_TIMESTAMP"),
                ({**single, "review_reference": 123}, "HUMAN_REVIEW_REQUIRED"),
                ({**single, "review_method": None}, "UNSUPPORTED_REVIEW_METHOD"),
                ({**single, "review_method": "unexpected"}, "UNSUPPORTED_REVIEW_METHOD"),
                ({**single, "review_method": "independent_human_review"}, "CONTRADICTORY_REVIEW_ATTESTATIONS"),
                ({k: v for k, v in single.items() if k != "review_method"}, "REVIEW_METHOD_REQUIRED"),
                ({k: v for k, v in single.items() if k != "review_attestations"}, "SINGLE_HUMAN_ATTESTATIONS_REQUIRED"),
                ({k: v for k, v in single.items() if k != "hashes"}, "DATASET_HASH_MISMATCH"),
                ({**single, "hashes": {**single["hashes"], "feedback.csv": "0" * 64}}, "DATASET_HASH_MISMATCH"),
            ]
            for key, code in (
                ("protocol_approval_reference", "PROTOCOL_APPROVAL_REQUIRED"),
                ("annotation_approval_reference", "ANNOTATION_APPROVAL_REQUIRED"),
                ("reference_validation_reference", "REFERENCE_VALIDATION_REQUIRED"),
                ("leakage_adjudication_reference", "LEAKAGE_ADJUDICATION_REQUIRED"),
                ("freeze_approval_reference", "FREEZE_APPROVAL_REQUIRED"),
                ("reviewed_at", "INVALID_REVIEW_TIMESTAMP"),
            ):
                cases.append(({**single, "review_attestations": {k: v for k, v in attestations.items() if k != key}}, code))
            for updates, code in (
                ({"human_reviewer_count": 2}, "CONTRADICTORY_REVIEW_ATTESTATIONS"),
                ({"human_reviewer_count": True}, "CONTRADICTORY_REVIEW_ATTESTATIONS"),
                ({"ai_assisted": False}, "CONTRADICTORY_REVIEW_ATTESTATIONS"),
                ({"independent_double_review": True}, "CONTRADICTORY_REVIEW_ATTESTATIONS"),
                ({"freeze_approval_reference": attestations["protocol_approval_reference"]}, "DISTINCT_FREEZE_APPROVAL_REQUIRED"),
                ({"reviewed_at": "2026-12-07T00:00:00"}, "INVALID_REVIEW_TIMESTAMP"),
                ({"reviewed_at": "2026-12-09T00:00:00Z"}, "REVIEW_AFTER_FREEZE"),
            ):
                cases.append(({**single, "review_attestations": {**attestations, **updates}}, code))
            for manifest, code in cases:
                with self.subTest(code=code):
                    write_manifest(path, manifest)
                    with self.assertRaisesRegex(ValueError, f"^{code}$"):
                        evaluate(path, "test", datetime(2026, 12, 8, tzinfo=timezone.utc))
            inference.assert_not_called()

    def test_reports_disclose_only_single_human_review(self):
        with TemporaryDirectory() as scratch:
            path = Path(scratch)
            legacy = reviewed_test_input(path)
            cutoff = datetime(2026, 12, 8, tzinfo=timezone.utc)
            independent = evaluate(path, "test", cutoff)
            self.assertEqual(independent["review"], {"method": "independent_human_review",
                                                    "reduced_independence": False, "disclosure": None})
            write_manifest(path, single_human_test_manifest(legacy))
            single = evaluate(path, "test", cutoff)
            self.assertEqual(single["review"]["method"], "single_human_ai_assisted")
            self.assertIs(single["review"]["reduced_independence"], True)
            disclosure = single["review"]["disclosure"]
            self.assertEqual(disclosure, (
                "This evaluation uses a 50-record synthetic golden set reviewed by one human reviewer with "
                "AI-assisted annotation and adjudication. A second independent human review was not conducted.\n\n"
                "The results measure performance against this curated synthetic reference dataset and do not "
                "establish real-world customer feedback accuracy, independent annotation agreement or production readiness.\n\n"
                "Known similarity flags and intentional challenge cases are documented. Dataset independence "
                "cannot be fully guaranteed."
            ))
            self.assertNotIn(disclosure, independent["limitations"])
            self.assertIn(disclosure, single["limitations"])
            self.assertEqual(single["metrics"], independent["metrics"])


def predicted_records(texts):
    """Known-answer complaint predictions, separate from any scoring labels."""
    return {key: {"model_input": value, "complaints": {"topic_ids": ["scheduling"],
                  "aspects": [{"start": 0, "end": len(value), "quote": value,
                               "label": "scheduling", "sentiment": "negative"}]}}
            for key, value in texts.items()}


class ControlledEvidenceTests(unittest.TestCase):
    def test_only_predicted_spans_reach_discovery_and_empty_aspects_stay_empty(self):
        texts = {"a": "Late appointment because the technician was unavailable.", "b": "Visit delayed.",
                 "c": "No issue."}
        records = predicted_records(texts)
        records["c"]["complaints"] = {"aspects": [], "topic_ids": ["unknown"]}
        original = deepcopy(records)
        with patch("engine.evaluation.root_metrics.issue_findings", wraps=issue_findings) as discover:
            issue, failures = controlled_issue("fixture", tuple(texts), records)
        self.assertFalse(failures)
        self.assertEqual(records, original)
        _, cohort = discover.call_args.args
        self.assertEqual([r["record_id"] for r in cohort], list(texts))
        self.assertEqual([[(a["start"], a["end"], a["quote"], a["sentiment"])
                           for a in r["complaints"]["aspects"]] for r in cohort],
                         [[(0, len(texts[key]), texts[key], "negative")] if key != "c" else [] for key in texts])
        self.assertEqual(issue["status"], "insufficient_evidence")
        self.assertEqual(issue["hypotheses"], [])

    def test_missing_and_invalid_members_make_group_unavailable_not_correct_abstention(self):
        records = predicted_records({"a": "The appointment was late.", "b": "Delayed.", "c": "Late visit."})
        del records["b"]
        records["c"]["complaints"]["aspects"][0]["quote"] = "wrong"
        group = {"group_id": "fixture", "members": ["a", "b", "c"], "expected_factors": [],
                 "contested": False, "duplicate_template": False, "expect_linked_action": False}
        with patch("engine.evaluation.root_metrics.issue_findings", wraps=issue_findings) as discover:
            issue, failures = controlled_issue("fixture", group["members"], records)
        discover.assert_not_called()
        self.assertIsNone(issue)
        self.assertEqual(failures, {"b": "missing_or_failed_prediction", "c": "invalid_predicted_evidence"})
        result = summarize_groups([group_case(group, issue)])
        self.assertEqual(result["abstention_correct"]["numerator"], 0)
        self.assertEqual(result["abstention_correct"]["denominator"], 1)

    def test_symptoms_only_is_genuine_abstention(self):
        texts = {"a": "Our appointment was late.", "b": "Checkout failed.", "c": "Refund delayed."}
        issue, failures = controlled_issue("fixture", list(texts), predicted_records(texts))
        self.assertFalse(failures)
        self.assertEqual(issue["status"], "insufficient_evidence")
        self.assertEqual(issue["factors"], [])
        self.assertEqual(issue["hypotheses"], [])

    def test_real_pipeline_predictions_are_invariant_to_independent_reference_mutations(self):
        samples = ("My delayed appointment was late and I waited because the technician was unavailable.",
                   "The late appointment was delayed again because no technician was available.",
                   "I waited for the delayed appointment because the assigned technician was unavailable.")
        with TemporaryDirectory() as scratch:
            path = Path(scratch)
            manifest = reviewed_test_input(path, samples)
            cutoff = datetime(2026, 12, 8, tzinfo=timezone.utc)
            labels_path, groups_path = path / "labels.json", path / "groups.json"
            labels, groups = (json.loads(p.read_bytes()) for p in (labels_path, groups_path))
            text = "[SYNTHETIC] " + samples[0]
            quote = "My delayed appointment"
            short = {"label": "scheduling", "start": text.index(quote),
                     "end": text.index(quote) + len(quote), "quote": quote}
            labels["test-00"]["complaints"] = ["scheduling", "booking"]
            labels["test-00"]["pain_points"] = [short]
            labels["test-00"]["factors"] = [{**short, "label": "technician_unavailability",
                                          "attribution": "customer", "assertion": "affirmed", "affirmative_support": True}]
            labels["test-00"]["abstain"] = False
            # Valid reference evidence exists for a member whose prediction has no aspects.
            neutral = "[SYNTHETIC] I booked a service and received a confirmation. Test case 3."
            labels["test-03"]["complaints"] = ["booking"]
            labels["test-03"]["pain_points"] = [{"label": "booking", "start": 12, "end": len(neutral),
                                                 "quote": neutral[12:]}]
            groups[0]["members"].append("test-03")

            def run(gold_labels, gold_groups):
                for f, data in [(labels_path, gold_labels), (groups_path, gold_groups)]:
                    f.write_text(json.dumps(data), encoding="utf-8")
                    manifest["hashes"][f.name] = hashlib.sha256(f.read_bytes()).hexdigest()
                write_manifest(path, manifest)
                return evaluate(path, "test", cutoff)

            with patch("engine.evaluation.root_metrics.issue_findings", wraps=issue_findings) as discovery:
                baseline = run(labels, groups)
            original = baseline["controlled"]["groups"][0]["finding"]
            self.assertTrue(original["factors"])
            self.assertEqual(baseline["controlled"]["methodology"], "controlled_predicted_evidence")
            _, cohort = discovery.call_args.args
            self.assertEqual(cohort[-1]["record_id"], "test-03")
            self.assertEqual(cohort[-1]["complaints"]["aspects"], [])
            self.assertNotIn(short["quote"], [a["quote"] for a in cohort[0]["complaints"]["aspects"]])

            for field in ("pain_points", "complaints", "factors", "group_expectations"):
                with self.subTest(field=field):
                    revised_labels, revised_groups = deepcopy(labels), deepcopy(groups)
                    item = revised_labels["test-00"]
                    if field == "pain_points":
                        item[field] = [{**short, "end": len(text), "quote": text[short["start"]:]}]
                    elif field == "complaints":
                        item[field] = ["scheduling"]
                    elif field == "factors":
                        item[field][0].update(label="scheduling_conflict", attribution="another_party",
                                             affirmative_support=False)
                        item["abstain"] = True
                    else:
                        revised_groups[0].update(expected_factors=["technician_unavailability"],
                                                 duplicate_template=True, expect_linked_action=True)
                    report = run(revised_labels, revised_groups)
                    self.assertEqual(report["controlled"]["groups"][0]["finding"], original)
                    self.assertEqual(report["end_to_end"]["issues"], baseline["end_to_end"]["issues"])
                    self.assertEqual({k: v["predicted"] for k, v in report["cases"]["records"].items()},
                                     {k: v["predicted"] for k, v in baseline["cases"]["records"].items()})
                    if field == "group_expectations":
                        self.assertNotEqual(report["controlled"]["decisions"]["threshold_correct"],
                                            baseline["controlled"]["decisions"]["threshold_correct"])

            contested = deepcopy(groups)
            contested[0]["contested"] = True
            report = run(labels, contested)
            self.assertEqual(report["controlled"]["groups"][0]["finding"], original)
            self.assertEqual(report["cases"]["records"]["test-00"]["expected"], labels["test-00"])
