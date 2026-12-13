
"""Explicit developer preparation of suitable exports; never discovers raw collections.

Example: python -m scripts.prepare_preloaded_source export.json preloaded/play.csv
  --adapter google_play_flat --permission-basis "Documented basis" --provenance "Source URL"
The inventory is documentary only, and is not read by the discovery runtime.
"""

import argparse
import csv
from datetime import datetime
import hashlib
import io
import json
from pathlib import Path
import sys
import re
from zipfile import ZipFile
import xml.etree.ElementTree as ET

from engine.etl import feedback as F
from engine.ingestion import normalize as N
from engine.ingestion.limits import LOCAL_FILE_BYTES

sys.path.insert(
    0,
    str(
        Path(__file__).resolve().parents[2]
        / "UrbanCompany-Feedback-Collector/scripts"
    ),
)

from service_normalization import ADAPTERS, adapt
from xlsx_support import worksheet


EXTRA = [
    "source",
    "record_type",
    "origin_sha256",
    "origin_filename",
    "relative_publication_label",
    "source_reference",
    "origin_row",
    "origin_worksheet_row",
    "source_date_original",
    "source_date_reason",
]


def prepare(
    input_path,
    output,
    adapter,
    permission_basis,
    provenance,
    restrictions="",
    date_format=None,
):
    if output.exists():
        raise ValueError(
            "Destination already exists; preserve it or explicitly remove it first."
        )

    if input_path.stat().st_size > LOCAL_FILE_BYTES:
        raise ValueError("Preparation input exceeds 32 MiB.")

    data = input_path.read_bytes()
    fingerprint = hashlib.sha256(data).hexdigest()

    # Read Kaggle CSV with UTF-8 or Windows-1252 encoding.
    if adapter == "kaggle_csv":
        try:
            decoded = data.decode("utf-8-sig")
        except UnicodeDecodeError:
            decoded = data.decode("cp1252")

        rows = list(
            csv.DictReader(io.StringIO(decoded, newline=""))
        )

    else:
        rows = (
            worksheet(data)
            if adapter == "youtube_excel"
            else json.loads(data.decode("utf-8-sig"))
        )

    if not isinstance(rows, list) or len(rows) > 15000:
        raise ValueError(
            "Expected an array of at most 15000 source records."
        )

    output.parent.mkdir(parents=True, exist_ok=True)

    inventory_path = output.parent / "source-inventory.json"

    inventory = (
        json.loads(inventory_path.read_text(encoding="utf-8"))
        if inventory_path.exists()
        else {"sources": []}
    )

    # Record indices refer to the original export, never the filtered output.
    worksheet_rows = []
    if adapter == "youtube_excel":
        # worksheet() above already enforces ZIP expansion and single-sheet bounds.
        with ZipFile(io.BytesIO(data)) as archive:
            sheet = next(n for n in archive.namelist() if n.startswith("xl/worksheets/sheet") and n.endswith(".xml"))
            namespace = {"m": "http://schemas.openxmlformats.org/spreadsheetml/2006/main"}
            sheet_rows = [r for r in ET.fromstring(archive.read(sheet)).findall(".//m:sheetData/m:row", namespace) if r.findall("m:c", namespace)]
            worksheet_rows = [r.get("r") for r in sheet_rows[1:]]
    prepared = []
    rejected = []
    date_warnings = []

    for index, row in enumerate(rows, 1):

        try:
            if adapter == "kaggle_csv":

                text = "\n".join(
                    str(row.get(k) or "")
                    for k in ("Review_title", "Review_comment")
                ).strip()

                rating = str(row.get("Ratings") or "")

                item = {key: "" for key in F.COLUMNS}

                item.update(
                    original_text=F.redact_model_input(
                        F.normalize_text(text)
                    ),
                    external_record_id=f"kaggle:{fingerprint}:{index}",
                    rating_value=rating,
                    rating_scale_min="1" if rating else "",
                    rating_scale_max="5" if rating else "",
                )

                date = str(row.get("Date") or "")
                normalized_date = date

                if date:

                    if date_format:
                        parsed = datetime.strptime(date, date_format)

                        normalized_date = (
                            parsed.isoformat()
                            if "%H" in date_format
                            else parsed.date().isoformat()
                        )

                    item["source_created_at"], _ = N.preserved_date(
                        normalized_date,
                        N.InputFile(None, "kaggle"),
                        N.timestamp,
                    )

                F.validate_feedback(item)

                item["source_created_at"] = normalized_date

                source = "kaggle"

                metadata = {
                    "record_type": "review",
                    "relative_publication_label": date,
                }

            else:

                result = adapt(
                    row,
                    adapter,
                    F,
                    N,
                    F.digest(f"{fingerprint}:{index}"),
                    preserve_unknown_dates=True,
                )

                item = result["canonical"]
                metadata = result["metadata"]

                original = row.get(ADAPTERS[adapter][2]) or ""

                if adapter == "reddit_flat":
                    original = "\n".join(
                        part
                        for part in (
                            row.get("title") or "",
                            original,
                        )
                        if part
                    )

                item["original_text"] = F.redact_model_input(
                    F.normalize_text(original)
                )

                F.validate_feedback(
                    {"original_text": item["original_text"]}
                )

                source = ADAPTERS[adapter][0]

                if result["reason"] == "CONFIRMED_CREATOR_RESPONSE":
                    metadata["record_type"] = "creator_response"

                # Preserve the original date label.
                # The runtime retains partial-date metadata.
                if metadata.get("review_date"):
                    item["source_created_at"] = (
                        (metadata["review_date"].get("original") or "")
                        if not metadata["review_date"].get("reason") else ""
                    )

        except ValueError as error:
            # Do not copy error payloads or feedback into the rejection audit.
            reason = str(error)
            if not re.fullmatch(r"[A-Z][A-Z0-9_]*", reason):
                raise
            rejection = {"record_index": index, "reason": reason}
            if worksheet_rows:
                rejection["worksheet_row"] = worksheet_rows[index - 1]
            rejected.append(rejection)
            continue
        date_metadata = metadata.get("review_date") or {}
        if date_metadata.get("reason"):
            date_warnings.append({"record_index": index, "reason": date_metadata["reason"]})

        prepared.append(
            {
                **item,
                "source": source,
                "record_type": metadata["record_type"],
                "origin_sha256": fingerprint,
                "origin_filename": input_path.name,
                "origin_row": index,
                "origin_worksheet_row": worksheet_rows[index - 1] if worksheet_rows else "",
                "source_date_original": date_metadata.get("original") or "",
                "source_date_reason": date_metadata.get("reason") or "",
                "relative_publication_label": (
                    metadata.get("relative_publication_label") or ""
                ),
                "source_reference": metadata.get("source_url") or "",
            }
        )

    # Write standardized UTF-8 CSV.
    with output.open("x", encoding="utf-8", newline="") as stream:

        writer = csv.DictWriter(
            stream,
            fieldnames=sorted(F.COLUMNS) + EXTRA,
        )

        writer.writeheader()
        writer.writerows(prepared)

    # Update documentary source inventory.
    inventory["sources"].append(
        {
            "file": output.name,
            "source": source if prepared else adapter,
            "original_filename": input_path.name,
            "original_sha256": fingerprint,
            "prepared_sha256": hashlib.sha256(
                output.read_bytes()
            ).hexdigest(),
            "provenance": provenance,
            "permission_basis": permission_basis,
            "usage_restrictions": restrictions,
            "records": len(prepared),
            "raw_records": len(rows),
            "prepared_records": len(prepared),
            "rejected_records": len(rejected),
            "rejections": rejected,
            "date_warnings": date_warnings,
            "row_reference_basis": "1-based original record index, excluding header; worksheet_row is the original Excel row when available",
        }
    )
    inventory["preparation_counts"] = {
        "raw_records": sum(entry.get("raw_records", entry["records"]) for entry in inventory["sources"]),
        "prepared_records": sum(entry.get("prepared_records", entry["records"]) for entry in inventory["sources"]),
        "rejected_records": sum(entry.get("rejected_records", 0) for entry in inventory["sources"]),
    }

    inventory_path.write_text(
        json.dumps(
            inventory,
            ensure_ascii=False,
            indent=2,
        ),
        encoding="utf-8",
    )

    return len(prepared)


if __name__ == "__main__":

    parser = argparse.ArgumentParser(description=__doc__)

    parser.add_argument("input", type=Path)

    parser.add_argument("output", type=Path)

    parser.add_argument(
        "--adapter",
        choices=[*ADAPTERS, "kaggle_csv"],
        required=True,
    )

    parser.add_argument(
        "--permission-basis",
        required=True,
        help="Established basis; supplying text does not establish permission",
    )

    parser.add_argument(
        "--provenance",
        required=True,
    )

    parser.add_argument(
        "--restrictions",
        default="",
    )

    parser.add_argument(
        "--date-format",
        help=(
            "Explicit Kaggle date format when the source uses "
            "non-ISO dates; no timezone is assumed"
        ),
    )

    args = parser.parse_args()

    print(
        json.dumps(
            {
                "prepared": prepare(
                    args.input,
                    args.output,
                    args.adapter,
                    args.permission_basis,
                    args.provenance,
                    args.restrictions,
                    args.date_format,
                )
            }
        )
    )

