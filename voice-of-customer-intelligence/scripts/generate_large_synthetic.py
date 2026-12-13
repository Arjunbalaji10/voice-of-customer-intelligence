"""Seeded fictional workload fixtures; not a prediction-accuracy benchmark."""
import csv
from datetime import datetime, timedelta, timezone
from hashlib import sha256
import json
from pathlib import Path
import random

from scripts.generate_synthetic_feedback import CASES

SEED = 7142026
SIZES = (1000, 2500, 5000)
SERVICES = ("AC service", "bathroom cleaning", "salon service", "plumbing visit", "appliance repair")
EXTRA = (
    ("neutral", "The booking shows the scheduled service and the receipt lists the visit"),
    ("mixed", "The professional was polite but the cleaning was poor and stains remained"),
    ("negative", "My booking was cancelled without notice and support ignored the complaint"),
)


def rows(size, seed=SEED):
    rng = random.Random(seed + size)
    unique = size - size // 20
    result = []
    for index in range(unique):
        recent = index % 4 == 0
        case = CASES[0] if recent and index % 8 == 0 else rng.choice(CASES + [("extra", sentiment, text) for sentiment, text in EXTRA])
        service = rng.choice(SERVICES)
        # Workload variation remains in normalized text; no personal identifiers.
        context = f"Fictional visit {index + 1}, {rng.choice(('morning', 'afternoon', 'evening'))} slot, {rng.choice(('first', 'repeat', 'follow-up'))} appointment"
        date = datetime(2026, 12, 10, tzinfo=timezone.utc) - timedelta(days=rng.randint(1, 6) if recent else rng.randint(8, 34), seconds=rng.randrange(86400))
        result.append({"external_record_id": f"SYNTHETIC-LARGE-{size}-{index + 1}", "original_text": f"[SYNTHETIC FICTIONAL] {case[2]}. {context}. Service category: {service}.", "source_created_at": date.isoformat(), "language_code": "en"})
    result.extend(dict(result[index]) for index in rng.sample(range(unique), size - unique))
    rng.shuffle(result)
    return result


def generate(destination=Path("fixtures/synthetic")):
    destination.mkdir(parents=True, exist_ok=True)
    manifest = {"synthetic": True, "seed": SEED, "timestamp_scope": "Fictional recorded visit times, fixed reference 2026-12-10 UTC", "purpose": "Performance and integration only, not independent accuracy evaluation", "datasets": []}
    for size in SIZES:
        target = destination / f"synthetic_uc_{size}.csv"
        with target.open("w", newline="", encoding="utf-8") as stream:
            data = rows(size)
            writer = csv.DictWriter(stream, fieldnames=list(data[0])); writer.writeheader(); writer.writerows(data)
        manifest["datasets"].append({"path": target.name, "input": size, "expected_unique": size - size // 20, "expected_duplicates": size // 20, "expected_rejected": 0, "bytes": target.stat().st_size, "sha256": sha256(target.read_bytes()).hexdigest()})
    (destination / "large_synthetic_manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


if __name__ == "__main__":
    print(json.dumps(generate(), indent=2))
