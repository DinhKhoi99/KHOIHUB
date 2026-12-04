from __future__ import annotations

import json
from pathlib import Path
from typing import Any, Optional
from sqlalchemy.orm import Session

from app.core.config import get_config
from app.core.security import (
    SecurityError,
    generate_access_token,
    hash_secret,
    validate_download_directory,
    verify_secret,
)
from app.models.entities import AppSettingRecord
from app.schemas.api import SettingsPayload, SettingsUpdateRequest

SECRET_HASH_KEY = "access_secret_hash"


def _default_settings_dict() -> dict[str, Any]:
    cfg = get_config()
    return {
        "default_quality": "MAX_QUALITY",
        "default_fps_mode": "source",
        "default_resolution": "best",
        "default_container": "auto",
        "download_directory": str(cfg.resolved_downloads_dir),
        "max_concurrent_downloads": cfg.max_concurrent_downloads,
        "auto_cleanup": True,
        "theme": "system",
        "language": "vi",
        "show_advanced_metadata": True,
        "preserve_original_streams": cfg.preserve_original_streams,
        "lan_access_enabled": cfg.lan_access,
        "access_auth_enabled": True,
    }


def _load_raw_map(db: Session) -> dict[str, str]:
    rows = db.query(AppSettingRecord).all()
    return {r.key: r.value for r in rows}


def _upsert(db: Session, key: str, value: Any) -> None:
    encoded = json.dumps(value) if not isinstance(value, str) else value
    rec = db.get(AppSettingRecord, key)
    if rec:
        rec.value = encoded
    else:
        db.add(AppSettingRecord(key=key, value=encoded))


def _decode(raw: str, default: Any) -> Any:
    if isinstance(default, bool):
        return raw.lower() == "true"
    if isinstance(default, int):
        try:
            return int(raw)
        except ValueError:
            return default
    if raw.startswith('"') and raw.endswith('"'):
        try:
            return json.loads(raw)
        except Exception:
            return raw
    return raw


def get_stored_secret_hash(db: Session) -> Optional[str]:
    rec = db.get(AppSettingRecord, SECRET_HASH_KEY)
    if rec and rec.value:
        return rec.value
    cfg = get_config()
    if cfg.access_token:
        hashed = hash_secret(cfg.access_token)
        _upsert(db, SECRET_HASH_KEY, hashed)
        db.commit()
        return hashed
    return None


def verify_access_secret(db: Session, provided: str) -> bool:
    stored = get_stored_secret_hash(db)
    if not stored:
        return False
    return verify_secret(provided, stored)


def get_settings(db: Session) -> SettingsPayload:
    defaults = _default_settings_dict()
    stored = _load_raw_map(db)
    merged: dict[str, Any] = {}
    for k, default_val in defaults.items():
        if k in stored:
            merged[k] = _decode(stored[k], default_val)
        else:
            merged[k] = default_val
    merged["has_access_secret"] = bool(get_stored_secret_hash(db))
    return SettingsPayload(**merged)


def update_settings(db: Session, payload: SettingsUpdateRequest) -> tuple[SettingsPayload, Optional[str]]:
    """
    Update persisted settings. Returns (updated_settings, generated_token_if_created).
    Enforces security rule: enabling LAN Access requires an access secret/password to exist.
    """
    current = get_settings(db)
    generated_secret: Optional[str] = None
    updates = payload.model_dump(exclude_none=True)

    if "download_directory" in updates:
        validated = validate_download_directory(updates["download_directory"])
        validated.mkdir(parents=True, exist_ok=True)
        updates["download_directory"] = str(validated)

    new_secret = updates.pop("new_access_secret", None)
    if new_secret:
        _upsert(db, SECRET_HASH_KEY, hash_secret(new_secret))

    target_lan = updates.get("lan_access_enabled", current.lan_access_enabled)
    has_secret_now = bool(new_secret) or current.has_access_secret

    if target_lan:
        # Enforce auth whenever LAN access is enabled
        updates["access_auth_enabled"] = True
        if not has_secret_now:
            generated_secret = generate_access_token(12)
            _upsert(db, SECRET_HASH_KEY, hash_secret(generated_secret))

    for key, val in updates.items():
        if isinstance(val, bool):
            _upsert(db, key, "true" if val else "false")
        elif isinstance(val, int):
            _upsert(db, key, str(val))
        else:
            _upsert(db, key, str(val))

    db.commit()
    return get_settings(db), generated_secret


def get_active_download_dir(db: Session) -> Path:
    settings = get_settings(db)
    try:
        p = validate_download_directory(settings.download_directory)
    except SecurityError:
        p = get_config().resolved_downloads_dir
    p.mkdir(parents=True, exist_ok=True)
    return p
