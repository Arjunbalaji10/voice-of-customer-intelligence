"""Bounded upload adapter. No disk writes, inference, or authorization inference.

Call normalize_files with explicitly authorized InputFile objects. Legacy callers
retain strict timestamp validation; browser imports opt into preserved date metadata.
"""
import csv
from dataclasses import dataclass, field
from datetime import datetime, timezone, timedelta
from hashlib import sha256
from io import BytesIO, StringIO
from itertools import islice
import re
from typing import BinaryIO

from engine.etl.feedback import COLUMNS, InvalidFeedback, normalize_text, redact_model_input, validate_feedback
from engine.ingestion.csv_import import MAX_BYTES, MAX_ROWS, InvalidCSV, _bounded_read, _rows, ingest_csv
from engine.ingestion.review_metadata import preserved_date, personal_column, role_value

MAX_FILES = 10
# Conservative combined engine input bounds; no capacity claim beyond contract.
MAX_TOTAL_BYTES = MAX_BYTES
MAX_TOTAL_ROWS = MAX_ROWS
ALIASES = {
    "original_text": {"original_text", "review_comment", "review", "feedback", "comment", "content", "text"},
    "rating_value": {"rating_value", "ratings", "rating", "score"},
    "source_created_at": {"source_created_at", "date", "review_date", "at"},
}


@dataclass
class InputFile:
    stream: BinaryIO = field(repr=False)
    source: str
    authorized: bool = False
    encoding: str = "utf-8-sig"
    mapping: dict[str, str | None] = field(default_factory=dict)
    rating_scale: tuple[str, str] | None = None
    date_format: str | None = None
    timezone_offset: str | None = None
    preserve_partial_dates: bool = False
    language_guard: bool = False
    customer_role: str = "unknown"
    role_column: str | None = None
    role_evidence: str | None = None


@dataclass(repr=False)
class NormalizedBatch:
    engine_csv: bytes
    outcomes: list[dict]
    provenance: list[dict]
    deduplication_keys: dict[str, str] = field(default_factory=dict)

    def counts(self):
        return {"uploaded": len(self.outcomes), **{
            status: sum(o["status"] == status for o in self.outcomes)
            for status in ("accepted", "duplicate", "rejected")}}


def resolve_mapping(header, explicit):
    if len(header) != len(set(header)) or len({h.strip().casefold() for h in header}) != len(header):
        raise InvalidCSV("CSV_HEADER")
    if not set(explicit) <= COLUMNS:
        raise InvalidCSV("MAPPING_FIELD_INVALID")
    result = {}
    for target in COLUMNS:
        if target in explicit:
            selected = explicit[target]
            if selected is not None and selected not in header:
                raise InvalidCSV("MAPPING_COLUMN_MISSING")
        else:
            candidates = [h for h in header if h.strip().casefold() in ALIASES.get(target, {target})]
            if len(candidates) > 1:
                raise InvalidCSV("MAPPING_AMBIGUOUS:" + target)
            selected = candidates[0] if candidates else None
        if selected is not None:
            if personal_column(selected): raise InvalidCSV("MAPPING_PERSONAL_COLUMN")
            result[target] = selected
    if "original_text" not in result:
        raise InvalidCSV("MAPPING_TEXT_REQUIRED")
    if len(set(result.values())) != len(result):
        raise InvalidCSV("MAPPING_COLUMN_REUSED")
    return result


def timestamp(value, spec):
    if not value:
        return "", "unknown"
    if not spec.date_format:
        # Only complete, timezone-bearing ISO timestamps are self-describing.
        # Bound fractions to Python/contract precision; never silently round.
        if re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]{1,6})?(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])", value):
            try:
                if value.endswith("-00:00"):
                    raise InvalidFeedback("TIMEZONE_UNKNOWN")
                instant = datetime.fromisoformat(value)
                return instant.isoformat(), "fractional_second" if "." in value else "second"
            except InvalidFeedback:
                raise
            except ValueError:
                raise InvalidFeedback("INVALID_SOURCE_DATE") from None
        if re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", value):
            raise InvalidFeedback("DATE_PRECISION_UNREPRESENTABLE")
        raise InvalidFeedback("DATE_FORMAT_REQUIRED")
    # strptime defaults missing components; forbid those defaults explicitly.
    if not all(token in spec.date_format for token in ("%Y", "%m", "%d")):
        raise InvalidFeedback("DATE_COMPONENTS_REQUIRED")
    if not all(token in spec.date_format for token in ("%H", "%M", "%S")):
        raise InvalidFeedback("DATE_PRECISION_UNREPRESENTABLE")
    try:
        instant = datetime.strptime(value, spec.date_format)
        if instant.tzinfo is None:
            offset = spec.timezone_offset or ""
            if not re.fullmatch(r"[+-](?:[01][0-9]|2[0-3]):[0-5][0-9]", offset) or offset == "-00:00":
                raise InvalidFeedback("TIMEZONE_REQUIRED")
            minutes = int(offset[1:3]) * 60 + int(offset[4:])
            instant = instant.replace(tzinfo=timezone(timedelta(minutes=minutes if offset[0] == "+" else -minutes)))
        elif value.endswith("-00:00"):
            raise InvalidFeedback("TIMEZONE_UNKNOWN")
        return instant.isoformat(), "fractional_second" if "%f" in spec.date_format else "second"
    except InvalidFeedback:
        raise
    except (ValueError, OverflowError):
        raise InvalidFeedback("INVALID_SOURCE_DATE") from None


def normalize_files(files):
    """Return canonical redacted CSV plus text-free row diagnostics/provenance.

    Whole-file/configuration/limit failures raise InvalidCSV and publish no
    partial batch. Invalid individual records produce rejected outcomes.
    Explicit None mapping means deliberately ignore that input column.
    """
    files = list(islice(files, MAX_FILES + 1))
    if not 1 <= len(files) <= MAX_FILES:
        raise InvalidCSV("FILE_COUNT_LIMIT")
    output = StringIO(newline="")
    columns = sorted(COLUMNS)
    writer = csv.DictWriter(output, fieldnames=columns, lineterminator="\n")
    writer.writeheader()
    outcomes, provenance, seen = [], [], {}
    total_bytes = total_rows = 0
    for file_number, spec in enumerate(files, 1):
        if spec.authorized is not True:
            raise InvalidCSV("IMPORT_NOT_AUTHORIZED")
        if not spec.source or spec.source.strip() != spec.source or len(spec.source) > 200:
            raise InvalidCSV("SOURCE_INVALID")
        if spec.encoding not in ("utf-8", "utf-8-sig", "cp1252", "windows-1252"):
            raise InvalidCSV("CSV_ENCODING")
        data = _bounded_read(spec.stream)
        total_bytes += len(data)
        if total_bytes > MAX_TOTAL_BYTES:
            raise InvalidCSV("AGGREGATE_BYTES_LIMIT")
        try:
            text = data.decode(spec.encoding).removeprefix("\ufeff")
        except UnicodeDecodeError:
            raise InvalidCSV("CSV_ENCODING") from None
        if re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f-\x9f]", text):
            raise InvalidCSV("CSV_BINARY")
        rows = _rows(text)
        header = next(rows, [])
        mapping = resolve_mapping(header, spec.mapping)
        role_columns = [h for h in header if h.strip().casefold() in ("customer_role", "reviewer_role")]
        if len(role_columns) > 1 and not spec.role_column: raise InvalidCSV("ROLE_COLUMN_AMBIGUOUS")
        role_column = spec.role_column or (role_columns[0] if role_columns else None)
        if role_column and (role_column not in header or personal_column(role_column)): raise InvalidCSV("ROLE_COLUMN_INVALID")
        fingerprint = sha256(data).hexdigest()
        file_rows = 0
        for ordinal, values in enumerate(rows, 1):
            file_rows += 1
            total_rows += 1
            if ordinal > MAX_ROWS:
                raise InvalidCSV("CSV_TOO_MANY_ROWS")
            if total_rows > MAX_TOTAL_ROWS:
                raise InvalidCSV("AGGREGATE_ROWS_LIMIT")
            if len(values) != len(header):
                raise InvalidCSV("CSV_COLUMN_COUNT")
            raw = dict(zip(header, values))
            row = {target: raw[column].strip() for target, column in mapping.items()}
            info = {"file": file_number, "source": spec.source, "sha256": fingerprint, "row": ordinal}
            try:
                # Same NFC/whitespace cleaning and redaction as the collector.
                cleaned = " ".join(normalize_text(row["original_text"]).split())
                row["original_text"] = redact_model_input(cleaned)
                if spec.language_guard:
                    from dataclasses import asdict
                    from engine.ingestion.language import prepare
                    language = prepare(row["original_text"], row.get("language_code", ""))
                    if language.translation_status == "unsupported_requires_translation":
                        outcomes.append(dict(info, status="rejected", reason="UNSUPPORTED_LANGUAGE_TRANSLATION_REQUIRED", language=asdict(language)))
                        continue
                    info["language"] = asdict(language)
                if row.get("rating_value") and spec.rating_scale:
                    row["rating_scale_min"], row["rating_scale_max"] = spec.rating_scale
                if row.get("rating_value") and not (row.get("rating_scale_min") and row.get("rating_scale_max")):
                    raise InvalidFeedback("RATING_SCALE_REQUIRED")
                original_date = row.get("source_created_at", "")
                if spec.preserve_partial_dates:
                    row["source_created_at"], date_metadata = preserved_date(original_date, spec, timestamp)
                    precision = date_metadata["precision"]
                else:
                    row["source_created_at"], precision = timestamp(original_date, spec)
                    date_metadata = None
                customer_role = role_value(raw.get(role_column, "") if role_column else spec.customer_role)
                if customer_role != "unknown" and not (spec.role_evidence and spec.role_evidence.strip()): raise InvalidFeedback("ROLE_EVIDENCE_REQUIRED")
                # Source identifiers and language remain unmodified; no inferred metadata.
                validate_feedback(row)
            except InvalidFeedback as error:
                outcomes.append(dict(info, status="rejected", reason=str(error)))
                continue
            key = sha256(cleaned.encode()).hexdigest()
            metadata = {"date_precision": precision}
            if spec.preserve_partial_dates: metadata.update(review_date=date_metadata, customer_role=customer_role, role_evidence=spec.role_evidence)
            if key in seen:
                outcomes.append(dict(info, status="duplicate", duplicate_of=seen[key]))
                provenance.append(dict(info, record_id=seen[key], **metadata))
                continue
            record_id = sha256(f"{fingerprint}:{ordinal}:{spec.source}".encode()).hexdigest()
            # Stable adapter identity; original IDs are not exported as potential PII.
            row["external_record_id"] = record_id
            # URL is optional and potentially identifying; validate above, omit export.
            row["source_url"] = ""
            writer.writerow(row)
            seen[key] = record_id
            outcomes.append(dict(info, status="accepted", record_id=record_id))
            provenance.append(dict(info, record_id=record_id, **metadata))
        if not file_rows:
            raise InvalidCSV("CSV_EMPTY")
    encoded = output.getvalue().encode("utf-8")
    if len(encoded) > MAX_BYTES:
        raise InvalidCSV("NORMALIZED_BYTES_LIMIT")
    if seen:
        checked = ingest_csv(BytesIO(encoded), source_id="normalized-upload")
        if checked.counts() != {"inserted": len(seen), "duplicate": 0, "rejected": 0}:
            raise InvalidCSV("NORMALIZED_CONTRACT_FAILED")
    return NormalizedBatch(encoded, outcomes, provenance, {record_id: key for key, record_id in seen.items()})
