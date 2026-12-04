from __future__ import annotations

import platform
import subprocess
import sys
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.core.binaries import (
    find_deno,
    find_ffmpeg,
    find_ffprobe,
    find_node,
    find_ytdlp_executable,
    get_ffmpeg_version,
    get_ffprobe_version,
    get_node_version,
    get_ytdlp_version,
)
from app.core.config import get_config
from app.models.entities import DownloadJob, EngineUpdateLog
from app.schemas.api import EngineUpdateResponse, HealthResponse, SystemInfoResponse
from app.services.settings_service import get_settings
from app.services.storage_service import get_storage_info
from app.utils.network import get_lan_ipv4_addresses
from app.workers.download_worker import ACTIVE_STATUSES, worker_manager

PWA_HTTPS_NOTICE = (
    "PWA Service Worker installation works on http://localhost:3000 on PC. "
    "On Android/iOS over LAN Wi-Fi, browsers require HTTPS for full PWA installability; "
    "you can still use KHOIHUB in mobile Chrome/Safari via HTTP LAN or enable local HTTPS "
    "(see docs/INSTALLATION.md for mkcert + local reverse proxy setup)."
)


def get_health(db: Session) -> HealthResponse:
    cfg = get_config()
    db_status = "ok"
    active_jobs = 0
    try:
        db.execute(text("SELECT 1"))
        active_jobs = db.query(DownloadJob).filter(DownloadJob.status.in_(ACTIVE_STATUSES)).count()
    except Exception:
        db_status = "error"

    ytdlp_ok = get_ytdlp_version() is not None
    ffmpeg_ok = find_ffmpeg() is not None
    ffprobe_ok = find_ffprobe() is not None
    overall = "ok" if (db_status == "ok" and ytdlp_ok and ffmpeg_ok and ffprobe_ok) else "degraded"

    return HealthResponse(
        status=overall,
        version=cfg.version,
        database=db_status,
        yt_dlp_available=ytdlp_ok,
        ffmpeg_available=ffmpeg_ok,
        ffprobe_available=ffprobe_ok,
        active_jobs=active_jobs,
    )


def get_system_info(db: Session) -> SystemInfoResponse:
    cfg = get_config()
    settings = get_settings(db)
    storage = get_storage_info(db)
    lan_ips = get_lan_ipv4_addresses()
    health = get_health(db)

    ffmpeg_path = find_ffmpeg()
    ffprobe_path = find_ffprobe()
    node_path = find_node()
    deno_path = find_deno()
    ytdlp_path = find_ytdlp_executable()

    return SystemInfoResponse(
        khoihub_version=cfg.version,
        frontend_status="reachable",
        backend_status="running",
        database_status=health.database,
        yt_dlp_version=get_ytdlp_version(),
        ffmpeg_version=get_ffmpeg_version(),
        ffprobe_version=get_ffprobe_version(),
        python_version=f"{sys.version_info.major}.{sys.version_info.minor}.{sys.version_info.micro}",
        node_version=get_node_version(),
        os_info=f"{platform.system()} {platform.release()} ({platform.machine()})",
        lan_ips=lan_ips,
        local_web_url=f"http://localhost:{cfg.web_port}",
        local_api_url=f"http://127.0.0.1:{cfg.api_port}",
        lan_web_urls=[f"http://{ip}:{cfg.web_port}" for ip in lan_ips],
        lan_access_enabled=settings.lan_access_enabled or cfg.cloud_mode,
        cloud_mode=cfg.cloud_mode,
        file_ttl_minutes=cfg.file_ttl_minutes,
        active_jobs=health.active_jobs,
        storage=storage,
        pwa_https_notice=PWA_HTTPS_NOTICE,
        binaries={
            "ffmpeg": str(ffmpeg_path) if ffmpeg_path else None,
            "ffprobe": str(ffprobe_path) if ffprobe_path else None,
            "node": str(node_path) if node_path else None,
            "deno": str(deno_path) if deno_path else None,
            "yt_dlp": str(ytdlp_path) if ytdlp_path else None,
        },
    )


def update_ytdlp_engine(db: Session, check_only: bool = False) -> EngineUpdateResponse:
    """
    Safely check or update yt-dlp inside the project's venv.
    Refuses to run updates while any download task is active.
    """
    current_ver = get_ytdlp_version()

    if worker_manager.has_active_jobs():
        msg = "Engine update blocked while download jobs are active. Wait for active jobs to finish or cancel them first."
        db.add(
            EngineUpdateLog(
                previous_version=current_ver,
                new_version=current_ver,
                status="blocked",
                message=msg,
            )
        )
        db.commit()
        return EngineUpdateResponse(
            status="blocked",
            previous_version=current_ver,
            new_version=current_ver,
            message=msg,
        )

    if check_only:
        import httpx

        try:
            resp = httpx.get("https://pypi.org/pypi/yt-dlp/json", timeout=10.0)
            resp.raise_for_status()
            latest = resp.json()["info"]["version"]
            if latest == current_ver:
                return EngineUpdateResponse(
                    status="up_to_date",
                    previous_version=current_ver,
                    new_version=latest,
                    message=f"yt-dlp is already up to date ({current_ver}).",
                )
            return EngineUpdateResponse(
                status="updated",
                previous_version=current_ver,
                new_version=latest,
                message=f"Newer yt-dlp version {latest} is available (installed: {current_ver}).",
                details={"update_available": True},
            )
        except Exception as exc:
            return EngineUpdateResponse(
                status="failed",
                previous_version=current_ver,
                new_version=current_ver,
                message=f"Could not check PyPI for yt-dlp updates: {exc}",
            )

    try:
        completed = subprocess.run(
            [sys.executable, "-m", "pip", "install", "--upgrade", "yt-dlp[default]"],
            capture_output=True,
            text=True,
            timeout=180,
            check=False,
        )
        if completed.returncode != 0:
            msg = completed.stderr.strip() or "pip upgrade failed."
            db.add(
                EngineUpdateLog(
                    previous_version=current_ver,
                    new_version=current_ver,
                    status="failed",
                    message=msg,
                )
            )
            db.commit()
            return EngineUpdateResponse(
                status="failed",
                previous_version=current_ver,
                new_version=current_ver,
                message=msg,
            )

        # Read version from a fresh Python subprocess so module cache doesn't return old version
        ver_proc = subprocess.run(
            [sys.executable, "-c", "import yt_dlp.version; print(yt_dlp.version.__version__)"],
            capture_output=True,
            text=True,
            timeout=10,
            check=False,
        )
        new_ver = ver_proc.stdout.strip() or current_ver
        status = "up_to_date" if new_ver == current_ver else "updated"
        msg = (
            f"yt-dlp is already on the latest version ({new_ver})."
            if status == "up_to_date"
            else f"Successfully updated yt-dlp from {current_ver} to {new_ver}."
        )
        db.add(
            EngineUpdateLog(
                previous_version=current_ver,
                new_version=new_ver,
                status=status,
                message=msg,
            )
        )
        db.commit()
        return EngineUpdateResponse(
            status=status,
            previous_version=current_ver,
            new_version=new_ver,
            message=msg,
        )
    except Exception as exc:
        return EngineUpdateResponse(
            status="failed",
            previous_version=current_ver,
            new_version=current_ver,
            message=f"Engine update error: {exc}",
        )
