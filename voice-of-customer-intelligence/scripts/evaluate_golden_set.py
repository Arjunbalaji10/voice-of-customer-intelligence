"""Evaluate a frozen, human-reviewed synthetic golden set offline."""
import argparse
from datetime import datetime, timezone
import json
from pathlib import Path
import sys
from uuid import uuid4

ROOT = Path(__file__).resolve().parents[1]
if __name__ == "__main__":
    sys.path.insert(0, str(ROOT))

from engine.evaluation.runner import evaluate


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--dataset", type=Path, default=ROOT / "fixtures/evaluation/golden_set")
    parser.add_argument("--as-of", required=True)
    parser.add_argument("--k", type=int, choices=range(1, 9), default=5)
    args = parser.parse_args()
    try:
        cutoff = datetime.fromisoformat(args.as_of)
        if cutoff.tzinfo is None:
            raise ValueError("AS_OF_REQUIRES_TIMEZONE")
        report = evaluate(args.dataset, "synthetic-golden", cutoff, args.k)
        directory = ROOT / "artifacts/evaluation"
        directory.mkdir(parents=True, exist_ok=True)
        name = datetime.now(timezone.utc).strftime("%Y%m%dT%H%M%SZ") + "-" + uuid4().hex[:12]
        output = directory / f"{name}.json"
        with output.open("x", encoding="utf-8") as stream:
            json.dump(report, stream, indent=2, allow_nan=False)
        print(output)
    except (OSError, ValueError, TypeError, KeyError, AttributeError) as error:
        code = str(error)
        print(code if code.isascii() and code.replace("_", "").isalnum() and code.isupper()
              else "EVALUATION_INPUT_OR_OUTPUT_INVALID", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
