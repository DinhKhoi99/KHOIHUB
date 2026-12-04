from __future__ import annotations

import os
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

from app.core.config import get_config
from app.database.session import init_db, reset_engine
from app.main import create_app


@pytest.fixture()
def isolated_env(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    """Provide an isolated storage directory and SQLite database per test."""
    storage_dir = tmp_path / "storage"
    downloads_dir = storage_dir / "downloads"
    downloads_dir.mkdir(parents=True, exist_ok=True)

    monkeypatch.setenv("KHOIHUB_STORAGE_DIR", str(storage_dir))
    monkeypatch.setenv("KHOIHUB_DOWNLOADS_DIR", str(downloads_dir))
    monkeypatch.setenv("KHOIHUB_DATABASE_URL", f"sqlite:///{(storage_dir / 'database' / 'test.db').as_posix()}")
    monkeypatch.setenv("KHOIHUB_LAN_ACCESS", "false")
    monkeypatch.setenv("KHOIHUB_ACCESS_TOKEN", "")

    get_config.cache_clear()
    reset_engine()
    cfg = get_config()
    cfg.ensure_directories()
    init_db()

    yield {
        "tmp_path": tmp_path,
        "storage_dir": storage_dir,
        "downloads_dir": downloads_dir,
    }

    reset_engine()
    get_config.cache_clear()


@pytest.fixture()
def client(isolated_env):
    app = create_app()
    with TestClient(app) as tc:
        yield tc
