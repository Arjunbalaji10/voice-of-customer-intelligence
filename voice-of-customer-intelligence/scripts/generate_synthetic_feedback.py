"""Reproducible synthetic fixture, never scraped or presented as customer data."""
import csv
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path

CASES = [
    ("scheduling", "negative", "The professional arrived late and I waited for hours"),
    ("quality", "negative", "The cleaning was poor and stains remained on the floor"),
    ("pricing", "negative", "The final bill had hidden charges and an expensive extra fee"),
    ("refund", "negative", "My refund is pending and the money has not been returned"),
    ("support", "negative", "The support agent ignored my complaint and the ticket is unanswered"),
    ("conduct", "negative", "The technician was rude and unprofessional during the visit"),
    ("booking", "negative", "The app crashed during booking and checkout failed"),
    ("quality", "positive", "Excellent cleaning, the rooms are spotless and I am happy"),
    ("scheduling", "positive", "The appointment was on time and the professional was punctual"),
    ("conduct", "positive", "The professional was polite and helpful, excellent service"),
]

def generate(destination=Path("fixtures/synthetic")):
    destination.mkdir(parents=True, exist_ok=True)
    labels = []
    services = ["AC service", "bathroom cleaning", "salon service", "plumbing visit", "appliance repair"]
    with (destination / "synthetic_uc_250.csv").open("w", newline="", encoding="utf-8") as stream:
        writer = csv.DictWriter(stream, fieldnames=["external_record_id", "original_text", "source_created_at", "language_code"])
        writer.writeheader()
        for i in range(250):
            # Scheduling spike in the recent window; explicit dates, no inferred dates.
            recent = i >= 180
            case = CASES[0] if recent and i % 2 == 0 else CASES[i % len(CASES)]
            topic, sentiment, text = case
            day = (i % 7) if recent else 7 + (i % 28)
            date = datetime(2026, 12, 8, tzinfo=timezone.utc) - timedelta(days=day, hours=12)
            record_id = f"SYNTHETIC-UC-{i+1:04d}"
            writer.writerow({"external_record_id": record_id,
                "original_text": f"[SYNTHETIC] {text}. This was my {services[(i // 10) % 5]} in demo area {i % 11 + 1}.",
                "source_created_at": date.isoformat(), "language_code": "en"})
            labels.append({"external_record_id": record_id, "expected_sentiment": sentiment, "expected_topic": topic})
    (destination / "synthetic_uc_250.labels.json").write_text(json.dumps({"synthetic": True, "not_independent_evaluation": "Templated smoke fixture; do not report as real-world accuracy.", "records": labels}, indent=2), encoding="utf-8")

if __name__ == "__main__":
    generate()
