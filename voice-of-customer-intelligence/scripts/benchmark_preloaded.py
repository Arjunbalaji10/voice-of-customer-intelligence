"""Synthetic fixtures only, never reads registered collections."""
import argparse
import csv
from pathlib import Path


def fixture(directory, count):
    directory.mkdir(parents=True, exist_ok=True)
    texts = [
        "My AC repair technician arrived late and charged an extra fee. I will not book again.",
        "I booked salon services again. The professional was excellent and the quality was good.",
        "My bathroom cleaning was poor. I contacted customer support and the refund was refused.",
        "Our plumbing repair was excellent. The technician was professional and arrived on time.",
        "My appliance repair was cancelled after payment. I needed a refund and customer support.",
    ]
    sources = ["google_play", "reddit", "youtube", "quora", "kaggle"]
    for part, source in enumerate(sources):
        with (directory / f"{source}.csv").open("w", encoding="utf-8", newline="") as stream:
            writer = csv.DictWriter(stream, fieldnames=["source", "external_record_id", "original_text", "record_type", "source_created_at", "rating_value", "rating_scale_min", "rating_scale_max", "language_code"])
            writer.writeheader()
            for index in range(part, count, 5):
                identity = index - 5 if index >= 5 and index % 100 == part else index
                rating = str(identity % 5 + 1) if identity % 9 else ""
                writer.writerow(dict(source=source, external_record_id=f"fixture-{identity}",
                    original_text=texts[part] + f" Fictional household case {identity}; synthetic source-shaped evidence for software testing only.",
                    record_type="review" if source in {"google_play", "kaggle"} else "comment",
                    source_created_at="2026-11-01" if identity % 7 else "", language_code="en",
                    rating_value=rating, rating_scale_min="1" if rating else "", rating_scale_max="5" if rating else ""))


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("directory", type=Path)
    parser.add_argument("--records", type=int, default=13000)
    args = parser.parse_args()
    fixture(args.directory, args.records)
