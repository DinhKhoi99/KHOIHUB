from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path
import pytest
from fastapi.testclient import TestClient

from app.core.config import get_config
from app.database.session import get_session_factory, init_db, reset_engine
from app.main import create_app
from app.models.entities import DownloadJob
from app.services.storage_service import cleanup_expired_downloads


@pytest.fixture()
def cloud_client(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    storage_dir = tmp_path / "storage"
    downloads_dir = storage_dir / "downloads"
    downloads_dir.mkdir(parents=True, exist_ok=True)

    monkeypatch.setenv("KHOIHUB_STORAGE_DIR", str(storage_dir))
    monkeypatch.setenv("KHOIHUB_DOWNLOADS_DIR", str(downloads_dir))
    monkeypatch.setenv("KHOIHUB_DATABASE_URL", f"sqlite:///{(storage_dir / 'database' / 'cloud.db').as_posix()}")
    monkeypatch.setenv("KHOIHUB_CLOUD_MODE", "true")
    monkeypatch.setenv("KHOIHUB_ACCESS_TOKEN", "CloudFriends2026!")
    monkeypatch.setenv("KHOIHUB_FILE_TTL_MINUTES", "20")

    get_config.cache_clear()
    reset_engine()
    get_config().ensure_directories()
    init_db()

    app = create_app()
    with TestClient(app) as tc:
        yield tc, downloads_dir

    reset_engine()
    get_config.cache_clear()


def test_cloud_mode_requires_auth_and_issues_scoped_tickets(cloud_client):
    client, downloads_dir = cloud_client

    # Health stays public for Render health check
    assert client.get("/api/v1/health").status_code == 200

    # Auth status reports cloud_mode=True and unauthenticated initially
    st = client.get("/api/v1/auth/status")
    assert st.status_code == 200
    assert st.json()["cloud_mode"] is True
    assert st.json()["authenticated"] is False
    assert st.json()["is_local_client"] is False

    # Protected endpoint rejects without token
    assert client.get("/api/v1/settings").status_code == 401

    # Valid X-Khoihub-Token grants access
    headers = {"X-Khoihub-Token": "CloudFriends2026!"}
    assert client.get("/api/v1/settings", headers=headers).status_code == 200

    # Local-only endpoints remain blocked in Cloud Mode even when authenticated
    assert client.post("/api/v1/system/update-engine?check_only=true", headers=headers).status_code == 403

    # Create a completed job file to test scoped file ticket
    sample = downloads_dir / "cloud_clip.mp4"
    sample.write_bytes(b"0123456789" * 100)
    SessionLocal = get_session_factory()
    with SessionLocal() as db:
        db.add(
            DownloadJob(
                id="cloud_job_1",
                url="https://youtu.be/X5BWHRQcDkA",
                platform="youtube",
                title="Cloud Clip",
                status="completed",
                stage="completed",
                progress_percent=100.0,
                output_filename=sample.name,
                output_path=str(sample),
                file_size_bytes=sample.stat().st_size,
                completed_at=datetime.now(timezone.utc),
            )
        )
        db.commit()

    # Without auth/ticket, file download is denied
    assert client.get("/api/v1/downloads/cloud_job_1/file").status_code == 401

    # Issue scoped ticket for file:cloud_job_1
    r_ticket = client.post(
        "/api/v1/auth/ticket",
        json={"purpose": "file:cloud_job_1"},
        headers=headers,
    )
    assert r_ticket.status_code == 200
    ticket = r_ticket.json()["ticket"]
    assert ticket

    # Ticket works for matching file without headers/cookies (iPhone Safari cross-origin download)
    r_dl = client.get(f"/api/v1/downloads/cloud_job_1/file?ticket={ticket}")
    assert r_dl.status_code == 200
    assert len(r_dl.content) == 1000

    # Ticket for file:cloud_job_1 cannot be reused for SSE
    assert client.get(f"/api/v1/events?ticket={ticket}").status_code == 401


def test_cloud_ttl_cleanup_deletes_only_expired_files(cloud_client):
    _, downloads_dir = cloud_client
    old_file = downloads_dir / "old_video.mkv"
    fresh_file = downloads_dir / "fresh_video.mkv"
    old_file.write_bytes(b"old")
    fresh_file.write_bytes(b"fresh")

    SessionLocal = get_session_factory()
    now = datetime.now(timezone.utc)
    with SessionLocal() as db:
        db.add(
            DownloadJob(
                id="expired_job",
                url="https://youtu.be/X5BWHRQcDkA",
                platform="youtube",
                title="Old Video",
                status="completed",
                stage="completed",
                progress_percent=100.0,
                output_filename=old_file.name,
                output_path=str(old_file),
                file_size_bytes=3,
                completed_at=now - timedelta(minutes=35),
            )
        )
        db.add(
            DownloadJob(
                id="fresh_job",
                url="https://youtu.be/X5BWHRQcDkA",
                platform="youtube",
                title="Fresh Video",
                status="completed",
                stage="completed",
                progress_percent=100.0,
                output_filename=fresh_file.name,
                output_path=str(fresh_file),
                file_size_bytes=5,
                completed_at=now - timedelta(minutes=5),
            )
        )
        db.commit()

        removed = cleanup_expired_downloads(db, ttl_minutes=20)
        assert removed == 1

    assert not old_file.exists()
    assert fresh_file.exists()
