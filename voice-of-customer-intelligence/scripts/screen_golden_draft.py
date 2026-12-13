"""Screen synthetic draft wording against training and development sources without inference."""
import ast
import csv
from collections import Counter
import json
from itertools import combinations
from pathlib import Path
import re
from unicodedata import normalize

ROOT = Path(__file__).resolve().parents[1]
DRAFT = ROOT / "fixtures/evaluation/golden_set"


def normalized(value):
    value = normalize("NFKC", value).casefold()
    value = re.sub(r"\[synthetic\]|\s+this was my .+ in demo area \d+\.?$", "", value)
    return " ".join(re.findall(r"\w+", value))


def csv_rows(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def refs():
    for path in sorted((ROOT / "fixtures/synthetic").rglob("*.csv")):
        for i, row in enumerate(csv_rows(path), 1):
            if row.get("original_text"):
                yield f"{path.relative_to(ROOT)}:{i}", row["original_text"]
    for path in sorted((ROOT / "fixtures/synthetic/source_feasibility").glob("*.json")):
        for i, row in enumerate(json.loads(path.read_bytes())["records"], 1):
            yield f"{path.relative_to(ROOT)}:{i}", row["original_text"]
    for name in ("engine/classification/local_model.py", "engine/discovery/root_cause.py",
                 "scripts/generate_synthetic_feedback.py", "tests/test_discovery_pipeline.py",
                 "tests/test_semantic_search.py", "tests/test_root_cause.py", "tests/test_classification_contracts.py"):
        tree = ast.parse((ROOT / name).read_text(encoding="utf-8-sig"))
        for node in ast.walk(tree):
            if isinstance(node, ast.Constant) and isinstance(node.value, str) and len(node.value.split()) >= 3:
                yield f"{name}:{node.lineno}", node.value


def grams(value):
    return {value[i:i + 4] for i in range(max(0, len(value) - 3))}


def screen():
    reference = [(location, normalized(value)) for location, value in refs()]
    reference = [(location, value, grams(value)) for location, value in reference if value]
    draft = [(row["external_record_id"], normalized(row["original_text"])) for row in csv_rows(DRAFT / "feedback.csv")]
    exact = []
    near = []
    for key, value in draft:
        shingles = grams(value)
        for location, candidate, candidate_grams in reference:
            if candidate == value:
                exact.append([key, location])
                continue
            score = len(shingles & candidate_grams) / max(1, len(shingles | candidate_grams))
            if score >= .55:
                near.append(dict(record=key, reference=location, jaccard=round(score, 4)))
    internal = Counter(re.sub(r"\d+", "0", value) for _, value in draft)
    internal_near = []
    for (left, a), (right, b) in combinations(draft, 2):
        left_grams, right_grams = grams(a), grams(b)
        score = len(left_grams & right_grams) / max(1, len(left_grams | right_grams))
        if score >= .55:
            internal_near.append({"records": [left, right], "jaccard": round(score, 4)})
    return {"reference_count": len(reference), "exact": exact, "near_for_review": near,
            "within_set_near_for_review": internal_near,
            "within_set_exact_count": len(draft) - len({value for _, value in draft}),
            "within_set_digit_template_groups": [[key for key, value in draft if re.sub(r"\d+", "0", value) == pattern]
                                                 for pattern, count in internal.items() if count > 1],
            "method": "NFKC, casefold, remove synthetic marker and known demo suffix, collapse punctuation; char 4-gram Jaccard >= .55"}


if __name__ == "__main__":
    print(json.dumps(screen(), indent=2))
