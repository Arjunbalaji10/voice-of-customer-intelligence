"""Sidecar metadata; does not relax the canonical recorded-instant contract."""
from datetime import date, datetime
import re
from engine.etl.feedback import InvalidFeedback, digest

PERSONAL_COLUMNS = {"username", "author", "authorname", "reviewer", "reviewername", "reviewernickname", "customername", "name"}


def personal_column(name):
    return re.sub(r"[\s_-]", "", name).casefold() in PERSONAL_COLUMNS


def preserved_date(value, spec, strict_timestamp):
    if spec.timezone_offset and (not re.fullmatch(r"[+-](?:[01][0-9]|2[0-3]):[0-5][0-9]", spec.timezone_offset) or spec.timezone_offset == "-00:00"): raise InvalidFeedback("TIMEZONE_REQUIRED")
    if not value: return "", {"original": None, "local": None, "precision": "unknown", "timezone": None, "trend_eligible": False}
    # Exported ISO timestamps may record the same explicit offset without a colon.
    normalized = value
    if re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,6})?[+-]\d{4}", value):
        normalized = value[:-2] + ":" + value[-2:]
    unknown_offset = bool(re.search(r"-00:?00$", value))
    try:
        if unknown_offset: raise InvalidFeedback("TIMEZONE_UNKNOWN")
        canonical, precision = strict_timestamp(normalized, spec)
        instant = datetime.fromisoformat(canonical)
        metadata = {"original": value, "local": instant.replace(tzinfo=None).isoformat(), "precision": precision, "timezone": instant.strftime("%z"), "trend_eligible": True}
        fraction = re.search(r":\d{2}[.,](\d+)", value)
        if precision == "fractional_second" and fraction: metadata["fraction_digits"] = len(fraction.group(1))
        return canonical, metadata
    except InvalidFeedback as error:
        if str(error) not in ("DATE_PRECISION_UNREPRESENTABLE", "TIMEZONE_REQUIRED", "TIMEZONE_UNKNOWN", "DATE_FORMAT_REQUIRED"):
            raise
    try:
        raw = re.sub(r"-00:?00$", "", normalized) if unknown_offset else normalized
        if spec.date_format:
            fmt = spec.date_format
            if not all(t in fmt for t in ("%Y", "%m", "%d")) or ("%H" in fmt) != ("%M" in fmt) or ("%S" in fmt and "%H" not in fmt) or ("%f" in fmt and "%S" not in fmt):
                raise InvalidFeedback("DATE_COMPONENTS_REQUIRED")
            instant = datetime.strptime(raw, fmt.replace("%z", "") if unknown_offset else fmt)
            precision = "fractional_second" if "%f" in fmt else "second" if "%S" in fmt else "minute" if "%H" in fmt else "day"
        elif re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw):
            calendar = date.fromisoformat(raw)
            return "", {"original": value, "local": calendar.isoformat(), "precision": "day", "timezone": None, "trend_eligible": False}
        elif re.fullmatch(r"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,6})?)?(?:Z|[+-]\d{2}:\d{2})?", raw):
            instant = datetime.fromisoformat(raw)
            clock = raw.split("T")[1]
            precision = "fractional_second" if "." in clock else "second" if len(clock.split("+")[0].split("-")[0].removesuffix("Z")) > 5 else "minute"
        else:
            raise InvalidFeedback("DATE_FORMAT_REQUIRED")
        local = instant.date().isoformat() if precision == "day" else instant.replace(tzinfo=None).isoformat(timespec="minutes" if precision == "minute" else "microseconds" if precision == "fractional_second" else "seconds")
        offset = None if unknown_offset or precision == "day" else instant.strftime("%z") or spec.timezone_offset or None
        metadata = {"original": value, "local": local, "precision": precision, "timezone": offset, "trend_eligible": False}
        fraction = re.search(r":\d{2}[.,](\d+)", value)
        if precision == "fractional_second" and fraction: metadata["fraction_digits"] = len(fraction.group(1))
        return "", metadata
    except InvalidFeedback:
        raise
    except (ValueError, OverflowError):
        raise InvalidFeedback("INVALID_SOURCE_DATE") from None


def role_value(value):
    key = value.strip().casefold().replace(" ", "_").replace("-", "_")
    roles = {"customer": "customer", "service_professional": "service_professional", "unknown": "unknown", "": "unknown"}
    if key not in roles: raise InvalidFeedback("CUSTOMER_ROLE_INVALID")
    return roles[key]


def annotate(report, provenance, declaration):
    by_id = {}
    for item in provenance: by_id.setdefault(digest(f"normalized-upload:external:{item['record_id']}"), []).append(item)
    coverage = {"customer": 0, "service_professional": 0, "unknown": 0}
    known_dates = []; precise = 0
    for record in report["analysis"]["records"]:
        rows = by_id.get(record["record_id"], [])
        original = rows[0] if rows else {}
        metadata = original.get("review_date", {"original": None, "local": None, "precision": "unknown", "timezone": None, "trend_eligible": bool(record["source_created_at"])})
        record["review_date"] = metadata
        roles = {p.get("customer_role", "unknown") for p in rows}
        role = next(iter(roles)) if len(roles) == 1 else "unknown"
        record["customer_role"] = role; coverage[role] += 1
        if metadata.get("local"): known_dates.append(metadata["local"][:10])
        precise += bool(record["source_created_at"])
    limitations = ["Dataset type and source/role declarations are user-provided, and do not establish authenticity or customer identity. Processing authorization is recorded separately by source when available.", "Date-only, minute-precision and unknown-timezone values are preserved but excluded from exact-instant UTC trends. Legacy undated counts mean no usable recorded instant.", "Analysis includes all declared roles; no role is inferred from review text. Conflicting duplicate role declarations remain unknown."]
    if declaration["type"] == "synthetic": limitations.append("Synthetic demonstration data. Results do not represent actual Urban Company customer findings.")
    report["dataset"] = {**declaration, "independently_verified": False, "role_coverage": coverage, "role_exclusions": 0,
        "date_coverage": {"start": min(known_dates) if known_dates else None, "end": max(known_dates) if known_dates else None, "scope": "Recorded source calendar dates; not UTC instant bounds", "known_source_dates": len(known_dates), "exact_instants": precise, "excluded_from_exact_trends": len(report["analysis"]["records"]) - precise}, "limitations": limitations}


def answer_context(answer, report):
    if "dataset" not in report: return answer
    metadata = report["dataset"]
    answer["dataset"] = {k: v for k, v in metadata.items() if k != "sources"}
    answer["limitations"] = [*answer["limitations"], *metadata["limitations"]]
    if metadata["date_coverage"]["excluded_from_exact_trends"]:
        answer["date_range"] = {**answer["date_range"], "start": metadata["date_coverage"]["start"], "end": metadata["date_coverage"]["end"], "scope": metadata["date_coverage"]["scope"]}
    return answer
