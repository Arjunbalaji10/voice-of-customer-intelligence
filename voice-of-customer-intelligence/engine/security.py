"""Fail-closed configuration for a future restricted PostgreSQL worker.

URL validation cannot prove effective database privileges. No connections are
opened here, and there is deliberately no fallback to an administrative role.
"""

from dataclasses import dataclass, field
import os
from typing import Mapping
from urllib.parse import parse_qsl, unquote, urlsplit


class WorkerConfigurationError(ValueError):
    """A safe error that never includes an environment value."""


@dataclass(frozen=True)
class WorkerConfig:
    database_url: str = field(repr=False)
    log_level: str = "info"


def read_worker_config(env: Mapping[str, str] | None = None) -> WorkerConfig:
    values = os.environ if env is None else env
    url = values.get("VOC_WORKER_DATABASE_URL", "")
    try:
        parsed = urlsplit(url)
        role = unquote(parsed.username or "").split(".", 1)[0]
        pairs = parse_qsl(parsed.query, keep_blank_values=True, strict_parsing=True)
        params = dict(pairs)
        if (parsed.scheme not in {"postgres", "postgresql"} or not parsed.hostname
                or not parsed.path or parsed.path == "/" or parsed.fragment
                or not role.startswith("voc_worker_") or not parsed.password
                or (parsed.port is not None and not 1 <= parsed.port <= 65535)
                or len(pairs) != len(params)
                or params.get("sslmode") != "verify-full"
                or set(params) - {"sslmode", "sslrootcert", "connect_timeout"}
                or ("connect_timeout" in params and
                    (not params["connect_timeout"].isdigit() or
                     not 1 <= int(params["connect_timeout"]) <= 15))):
            raise ValueError
    except (ValueError, TypeError):
        raise WorkerConfigurationError("VOC_WORKER_DATABASE_URL is missing or invalid.") from None
    level = values.get("VOC_LOG_LEVEL", "info")
    if level not in {"error", "warn", "info"}:
        raise WorkerConfigurationError("VOC_LOG_LEVEL is invalid.")
    return WorkerConfig(database_url=url, log_level=level)
