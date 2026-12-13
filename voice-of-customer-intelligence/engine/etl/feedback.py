"""Validation and derived text for the CSV v1 contract."""

from dataclasses import dataclass
from datetime import datetime, timezone
from decimal import Decimal
from hashlib import sha256
from ipaddress import ip_address
import re
from unicodedata import normalize
from urllib.parse import urlsplit

COLUMNS = frozenset({
    "original_text", "external_record_id", "source_url", "source_created_at",
    "language_code", "rating_value", "rating_scale_min", "rating_scale_max",
})
NORMALIZATION_VERSION = "nfc-lf-trim-v1"
REDACTION_VERSION = "email-phone-v1"
EMAIL = re.compile(r"[\w.+%-]+@[\w.-]+\.[a-zA-Z]{2,}")
PHONE = re.compile(r"(?<!\w)\+?\d(?:[ .()-]*\d){6,14}(?!\w)")
TIMESTAMP = re.compile(r"[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:\.[0-9]+)?(?:Z|[+-](?:[01][0-9]|2[0-3]):[0-5][0-9])")
DECIMAL = re.compile(r"[+-]?[0-9]+(?:\.[0-9]{1,3})?")


class InvalidFeedback(ValueError):
    """Contains only a safe validation code."""


@dataclass(frozen=True, slots=True, repr=False)
class Feedback:
    original_text: str
    external_record_id: str | None
    source_url: str | None
    source_created_at: datetime | None
    language_code: str | None
    rating_value: Decimal | None
    rating_scale_min: Decimal | None
    rating_scale_max: Decimal | None


def digest(text: str) -> str:
    return sha256(text.encode("utf-8")).hexdigest()


def normalize_text(text: str) -> str:
    return normalize("NFC", text.replace("\r\n", "\n").replace("\r", "\n")).strip()


def redact_model_input(text: str) -> str:
    return PHONE.sub("[phone]", EMAIL.sub("[email]", text))


def _reference(value: str) -> str:
    if len(value.encode("utf-8")) > 2048 or any(c.isspace() or ord(c) < 32 for c in value):
        raise InvalidFeedback("INVALID_SOURCE_URL")
    try:
        url = urlsplit(value)
        hostname = (url.hostname or "").rstrip(".").lower()
        if (url.scheme != "https" or url.username is not None or url.password is not None
                or "?" in value or "#" in value or "\\" in value
                or url.port == 0 or "%" in hostname):
            raise ValueError
        try:
            address = ip_address(hostname)
        except ValueError:
            if (not re.fullmatch(r"(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z](?:[a-z0-9-]*[a-z0-9])?", hostname)
                    or hostname.endswith((".localhost", ".local", ".internal", ".lan", ".home", ".onion", ".test", ".invalid", ".example", ".arpa"))):
                raise ValueError from None
        else:
            if not address.is_global or address.is_multicast:
                raise ValueError
    except ValueError:
        raise InvalidFeedback("INVALID_SOURCE_URL") from None
    return value


def validate_feedback(row: dict[str, str]) -> Feedback:
    text = row.get("original_text", "")
    if not text.strip() or len(text) > 20_000:
        raise InvalidFeedback("INVALID_TEXT")
    external_id = row.get("external_record_id") or None
    if external_id is not None and (external_id != external_id.strip() or len(external_id) > 512):
        raise InvalidFeedback("INVALID_EXTERNAL_ID")
    url = row.get("source_url") or None
    date = row.get("source_created_at") or None
    instant = None
    if date is not None:
        try:
            if not TIMESTAMP.fullmatch(date) or date.endswith("-00:00"):
                raise ValueError
            instant = datetime.fromisoformat(date).astimezone(timezone.utc)
        except (ValueError, OverflowError):
            raise InvalidFeedback("INVALID_SOURCE_DATE") from None
    language = row.get("language_code") or None
    if language is not None and not re.fullmatch(r"[A-Za-z]{2,8}(?:-[A-Za-z0-9]{1,8})*", language):
        raise InvalidFeedback("INVALID_LANGUAGE")
    ratings = [row.get(name, "") for name in ("rating_value", "rating_scale_min", "rating_scale_max")]
    if any(ratings):
        if not all(len(value) <= 32 and DECIMAL.fullmatch(value) for value in ratings):
            raise InvalidFeedback("INVALID_RATING")
        rating, low, high = map(Decimal, ratings)
        if not -100_000 < low <= rating <= high < 100_000 or low == high:
            raise InvalidFeedback("INVALID_RATING")
    else:
        rating = low = high = None
    return Feedback(text, external_id, _reference(url) if url is not None else None,
                    instant, language, rating, low, high)
