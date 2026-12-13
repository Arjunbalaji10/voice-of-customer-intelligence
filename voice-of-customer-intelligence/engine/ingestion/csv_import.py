"""Bounded local CSV preflight, validation and source-scoped deduplication."""

from dataclasses import dataclass
from hashlib import sha256
from io import StringIO
import re
from typing import BinaryIO

from engine.etl.feedback import COLUMNS, Feedback, InvalidFeedback, digest, normalize_text, validate_feedback

from engine.ingestion.limits import MAX_BYTES, MAX_ROWS, LOCAL_FILE_BYTES
# A quoted field may contain physical line breaks and doubled quotes.
FIELD = re.compile(r'"(?:[^"]++|(?:"")++)*+"|[^",\r\n]*+')


class InvalidCSV(ValueError):
    """Whole-file rejection with a safe code and no file contents."""


@dataclass(frozen=True, slots=True)
class Identity:
    source_id: str
    kind: str
    key: str


@dataclass(frozen=True, slots=True, repr=False)
class AcceptedRow:
    ordinal: int
    identity: Identity
    feedback: Feedback
    normalized_text: str
    normalized_hash: str


@dataclass(frozen=True, slots=True)
class RowOutcome:
    ordinal: int
    status: str
    code: str | None = None


@dataclass(frozen=True, slots=True)
class ImportResult:
    file_hash: str
    accepted: tuple[AcceptedRow, ...]
    outcomes: tuple[RowOutcome, ...]

    def counts(self) -> dict[str, int]:
        return {name: sum(row.status == name for row in self.outcomes)
                for name in ("inserted", "duplicate", "rejected")}

    @property
    def status(self) -> str:
        rejected = self.counts()["rejected"]
        if rejected == len(self.outcomes):
            return "failed"
        return "partially_succeeded" if rejected else "succeeded"


def _bounded_read(stream: BinaryIO, byte_limit=None) -> bytes:
    limit = MAX_BYTES if byte_limit is None else byte_limit
    if type(limit) is not int or not 1 <= limit <= LOCAL_FILE_BYTES:
        raise InvalidCSV("CSV_BYTE_LIMIT_INVALID")
    data = bytearray()
    while len(data) <= limit:
        chunk = stream.read(min(65536, limit + 1 - len(data)))
        if not chunk:
            return bytes(data)
        data.extend(chunk)
    raise InvalidCSV("CSV_TOO_LARGE")


def _rows(text: str):
    # Validate framing while decoding. Python's CSV reader accepts quotes in
    # unquoted fields and uses a process-wide field limit.
    position = start = 0
    row = []
    while position < len(text):
        end = FIELD.match(text, position).end()
        if end < len(text) and text[end] not in ",\n" and not text.startswith("\r\n", end):
            raise InvalidCSV("CSV_MALFORMED")
        if len(row) == 20:
            raise InvalidCSV("CSV_COLUMN_COUNT")
        field = text[position:end]
        row.append(field[1:-1].replace('""', '"') if field.startswith('"') else field)
        if end < len(text) and text[end] == ",":
            position = end + 1
            if position == len(text):
                if len(row) == 20:
                    raise InvalidCSV("CSV_COLUMN_COUNT")
                yield [*row, ""]
            continue
        if end != start or row != [""]:
            yield row
        position = end + (2 if text.startswith("\r\n", end) else 1)
        start = position
        row = []


def ingest_csv(stream: BinaryIO, *, source_id: str, known: dict[Identity, str] | None = None, byte_limit=None) -> ImportResult:
    """Apply one file to an optional local index of original-text digests.

    Publish the index delta only after full file validation. The index belongs
    to a single caller; database uniqueness will arbitrate concurrent writes.
    """
    if not source_id or source_id != source_id.strip():
        raise ValueError("A stable source identity is required.")
    data = _bounded_read(stream, byte_limit)
    try:
        text = data.decode("utf-8-sig")
    except UnicodeDecodeError:
        raise InvalidCSV("CSV_ENCODING") from None
    if re.search(r"[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]", text):
        raise InvalidCSV("CSV_BINARY")
    rows = _rows(text)
    header = next(rows, [])
    if "original_text" not in header or len(set(header)) != len(header) or not set(header) <= COLUMNS:
        raise InvalidCSV("CSV_HEADER")
    file_hash = sha256(data).hexdigest()
    accepted = []
    outcomes = []
    pending = {}
    for ordinal, values in enumerate(rows, 1):
        if ordinal > MAX_ROWS:
            raise InvalidCSV("CSV_TOO_MANY_ROWS")
        if len(values) != len(header):
            raise InvalidCSV("CSV_COLUMN_COUNT")
        try:
            feedback = validate_feedback(dict(zip(header, values, strict=True)))
        except InvalidFeedback as error:
            outcomes.append(RowOutcome(ordinal, "rejected", str(error)))
            continue
        external_id = feedback.external_record_id
        identity = Identity(source_id, "external", external_id) if external_id else Identity(
            source_id, "fallback", digest(f"csv:v1:{file_hash}:{ordinal}"))
        original_hash = digest(feedback.original_text)
        previous = pending.get(identity)
        if previous is None and known is not None:
            previous = known.get(identity)
        if previous is not None:
            code = "SOURCE_REVISION_IGNORED" if external_id and previous != original_hash else None
            outcomes.append(RowOutcome(ordinal, "duplicate", code))
            continue
        cleaned = normalize_text(feedback.original_text)
        pending[identity] = original_hash
        accepted.append(AcceptedRow(ordinal, identity, feedback, cleaned, digest(cleaned)))
        outcomes.append(RowOutcome(ordinal, "inserted"))
    if not outcomes:
        raise InvalidCSV("CSV_EMPTY")
    if known is not None:
        known.update(pending)
    return ImportResult(file_hash, tuple(accepted), tuple(outcomes))
