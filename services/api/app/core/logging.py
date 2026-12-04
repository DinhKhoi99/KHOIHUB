from __future__ import annotations

import logging
import re
from logging.handlers import RotatingFileHandler
from pathlib import Path

from app.core.config import get_config


SECRET_PATTERNS = [
    re.compile(r"(?i)(authorization\s*[:=]\s*bearer\s+)([^\s,;\"']+)"),
    re.compile(r"(?i)(x-khoihub-token\s*[:=]\s*)([^\s,;\"']+)"),
    re.compile(r"(?i)(token|ticket|password|passwd|secret|cookie)\s*[:=]\s*([^\s&,;\"']+)"),
]


class SecretRedactionFilter(logging.Filter):
    """Ensure credentials, tokens, and cookies are never written to log files."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            redacted = record.msg
            for pattern in SECRET_PATTERNS:
                redacted = pattern.sub(r"\1[REDACTED]", redacted)
            record.msg = redacted
        return True


def setup_logging(log_file: Path | None = None) -> logging.Logger:
    cfg = get_config()
    target = log_file or (cfg.logs_dir / "backend.log")
    target.parent.mkdir(parents=True, exist_ok=True)

    logger = logging.getLogger("khoihub")
    if logger.handlers:
        return logger

    logger.setLevel(logging.INFO)
    formatter = logging.Formatter(
        "%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
        datefmt="%Y-%m-%d %H:%M:%S",
    )

    redactor = SecretRedactionFilter()

    file_handler = RotatingFileHandler(
        target, maxBytes=5 * 1024 * 1024, backupCount=3, encoding="utf-8"
    )
    file_handler.setFormatter(formatter)
    file_handler.addFilter(redactor)

    stream_handler = logging.StreamHandler()
    stream_handler.setFormatter(formatter)
    stream_handler.addFilter(redactor)

    logger.addHandler(file_handler)
    logger.addHandler(stream_handler)
    logger.propagate = False
    return logger


def get_logger(name: str) -> logging.Logger:
    setup_logging()
    return logging.getLogger(f"khoihub.{name}")
