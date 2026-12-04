from __future__ import annotations

import subprocess
from pathlib import Path
import pytest

from app.core.binaries import find_ffmpeg
from app.database.session import get_session_factory
from app.models.entities import DownloadJob
from app.schemas.api import FormatItem
from app.workers.download_worker import worker_manager


def _mock_extract_metadata(_url: str):
    info = {
        "id": "fixture_4k_id",
        "title": "Fixture 4K60 HDR Test Video",
        "uploader": "KHOIHUB QA",
        "duration": 120.0,
        "thumbnail": "https://example.com/thumb.jpg",
    }
    formats = [
        FormatItem(
            format_id="401",
            stream_type="video_only",
            ext="mp4",
            resolution="3840x2160",
            width=3840,
            height=2160,
            fps=60.0,
            vcodec="av01.0.13M.08",
            vbr_kbps=19500.0,
            hdr=False,
            dynamic_range="SDR",
            bit_depth=8,
            filesize_bytes=120_000_000,
            protocol="https",
        ),
        FormatItem(
            format_id="251",
            stream_type="audio_only",
            ext="webm",
            acodec="opus",
            abr_kbps=160.0,
            sample_rate=48000,
            audio_channels=2,
            filesize_bytes=2_400_000,
            protocol="https",
        ),
    ]
    return info, formats


def test_health_system_and_settings_flow(client):
    r_health = client.get("/api/v1/health")
    assert r_health.status_code == 200
    h = r_health.json()
    assert h["status"] == "ok"
    assert h["database"] == "ok"
    assert h["ffmpeg_available"] is True
    assert h["ffprobe_available"] is True
    assert h["yt_dlp_available"] is True

    r_sys = client.get("/api/v1/system/info")
    assert r_sys.status_code == 200
    sys_data = r_sys.json()
    assert sys_data["khoihub_version"] == "1.0.0"
    assert sys_data["storage"]["disk_free_bytes"] > 0

    # Enabling LAN access auto-generates an access secret if none exists
    r_upd = client.put(
        "/api/v1/settings",
        json={"lan_access_enabled": True, "max_concurrent_downloads": 3},
    )
    assert r_upd.status_code == 200
    payload = r_upd.json()
    assert payload["settings"]["lan_access_enabled"] is True
    assert payload["settings"]["access_auth_enabled"] is True
    assert payload["settings"]["max_concurrent_downloads"] == 3
    assert payload["generated_access_secret"] is not None
    assert len(payload["generated_access_secret"]) >= 10


def test_analyze_formats_jobs_history_and_recovery(client, monkeypatch: pytest.MonkeyPatch):
    monkeypatch.setattr("app.services.analyzer_service.extract_video_metadata", _mock_extract_metadata)
    # Prevent worker from spawning live network download in unit test
    monkeypatch.setattr(worker_manager, "enqueue", lambda job_id: None)

    r_an = client.post("/api/v1/analyze", json={"url": "https://youtu.be/X5BWHRQcDkA"})
    assert r_an.status_code == 200
    an = r_an.json()
    assert an["platform"] == "youtube"
    assert an["max_resolution"] == "3840x2160"
    assert an["max_fps"] == 60.0
    video_id = an["video_id"]

    r_fmt = client.get(f"/api/v1/formats/{video_id}")
    assert r_fmt.status_code == 200
    assert r_fmt.json()["video_id"] == video_id

    # Create job
    r_dl = client.post(
        "/api/v1/downloads",
        json={
            "url": "https://youtu.be/X5BWHRQcDkA",
            "video_id": video_id,
            "quality_mode": "MAX_QUALITY",
            "container": "auto",
        },
    )
    assert r_dl.status_code == 201
    job = r_dl.json()
    job_id = job["id"]
    assert job["status"] == "queued"
    assert job["format_expression"] == "401+251"
    assert job["resolved_container"] == "mkv"

    # Engine update must be BLOCKED while an active job exists
    r_block = client.post("/api/v1/system/update-engine?check_only=true")
    assert r_block.status_code == 200
    assert r_block.json()["status"] == "blocked"

    # Simulate unexpected restart while downloading -> recover_interrupted_jobs marks failed cleanly
    SessionLocal = get_session_factory()
    with SessionLocal() as db:
        rec = db.get(DownloadJob, job_id)
        assert rec is not None
        rec.status = "downloading"
        rec.stage = "downloading"
        db.commit()

    worker_manager.recover_interrupted_jobs()
    r_get = client.get(f"/api/v1/downloads/{job_id}")
    assert r_get.status_code == 200
    assert r_get.json()["status"] == "failed"
    assert "restart" in (r_get.json()["error_message"] or "").lower()

    # Retry -> queued, then Cancel -> cancelled
    r_retry = client.post(f"/api/v1/downloads/{job_id}/retry")
    assert r_retry.status_code == 200
    assert r_retry.json()["status"] == "queued"

    r_cancel = client.post(f"/api/v1/downloads/{job_id}/cancel")
    assert r_cancel.status_code == 200
    assert r_cancel.json()["status"] == "cancelled"

    # History search & clear
    r_hist = client.get("/api/v1/history?search=Fixture&platform=youtube")
    assert r_hist.status_code == 200
    assert r_hist.json()["total"] == 1

    r_clear = client.delete("/api/v1/history")
    assert r_clear.status_code == 200
    assert r_clear.json()["cleared"] == 1


def test_range_streaming_file_download(client, isolated_env):
    ffmpeg = find_ffmpeg()
    assert ffmpeg is not None
    dl_dir: Path = isolated_env["downloads_dir"]
    sample_mp4 = dl_dir / "sample_verified.mp4"

    subprocess.run(
        [
            str(ffmpeg),
            "-y",
            "-f",
            "lavfi",
            "-i",
            "testsrc=size=320x180:rate=24:duration=1",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            str(sample_mp4),
        ],
        check=True,
        capture_output=True,
    )
    total_size = sample_mp4.stat().st_size

    SessionLocal = get_session_factory()
    with SessionLocal() as db:
        job = DownloadJob(
            id="stream_test_job",
            url="https://youtu.be/X5BWHRQcDkA",
            platform="youtube",
            title="Verified Range Sample",
            status="completed",
            stage="completed",
            progress_percent=100.0,
            output_filename=sample_mp4.name,
            output_path=str(sample_mp4),
            file_size_bytes=total_size,
        )
        db.add(job)
        db.commit()

    # Partial content (Range request)
    r_part = client.get(
        "/api/v1/downloads/stream_test_job/file", headers={"Range": "bytes=0-1023"}
    )
    assert r_part.status_code == 206
    assert len(r_part.content) == 1024
    assert r_part.headers["content-range"] == f"bytes 0-1023/{total_size}"

    # Full download
    r_full = client.get("/api/v1/downloads/stream_test_job/file")
    assert r_full.status_code == 200
    assert len(r_full.content) == total_size


def test_lan_security_blocks_public_and_requires_auth(client, monkeypatch: pytest.MonkeyPatch):
    # Public IP always denied (403)
    monkeypatch.setattr("app.api.v1.deps.extract_client_ip", lambda _req: "203.0.113.55")
    r_pub = client.get("/api/v1/settings")
    assert r_pub.status_code == 403

    # Private LAN IP denied (403) while lan_access_enabled=False
    monkeypatch.setattr("app.api.v1.deps.extract_client_ip", lambda _req: "192.168.1.99")
    r_lan_off = client.get("/api/v1/settings")
    assert r_lan_off.status_code == 403

    # Enable LAN as local host with explicit password
    monkeypatch.setattr("app.api.v1.deps.extract_client_ip", lambda _req: "127.0.0.1")
    r_enable = client.put(
        "/api/v1/settings",
        json={"lan_access_enabled": True, "new_access_secret": "KhoiHubLan2026"},
    )
    assert r_enable.status_code == 200

    # Private LAN client without auth -> 401
    monkeypatch.setattr("app.api.v1.deps.extract_client_ip", lambda _req: "192.168.1.99")
    r_unauth = client.get("/api/v1/settings")
    assert r_unauth.status_code == 401

    # Private LAN client with valid Bearer token -> 200
    r_token = client.get(
        "/api/v1/settings", headers={"Authorization": "Bearer KhoiHubLan2026"}
    )
    assert r_token.status_code == 200

    # Private LAN client login sets HttpOnly cookie -> 200 on subsequent calls
    r_login = client.post("/api/v1/auth/login", json={"secret": "KhoiHubLan2026"})
    assert r_login.status_code == 200
    r_cookie = client.get("/api/v1/settings")
    assert r_cookie.status_code == 200
