from __future__ import annotations

from datetime import datetime, timedelta, timezone
import shutil
from pathlib import Path
from sqlalchemy.orm import Session

from app.core.config import get_config
from app.core.security import SecurityError, safe_resolve_under
from app.models.entities import DownloadJob
from app.schemas.api import StorageInfo
from app.services.settings_service import get_active_download_dir


def _dir_stats(directory: Path) -> tuple[int, int]:
    total_size = 0
    count = 0
    if not directory.exists():
        return 0, 0
    for item in directory.rglob("*"):
        if item.is_file():
            try:
                total_size += item.stat().st_size
                count += 1
            except OSError:
                pass
    return total_size, count


def get_storage_info(db: Session) -> StorageInfo:
    cfg = get_config()
    dl_dir = get_active_download_dir(db)
    dl_size, dl_count = _dir_stats(dl_dir)
    temp_size, _ = _dir_stats(cfg.temp_dir)
    disk = shutil.disk_usage(str(dl_dir))
    return StorageInfo(
        downloads_dir=str(dl_dir),
        downloads_size_bytes=dl_size,
        downloads_file_count=dl_count,
        temp_size_bytes=temp_size,
        disk_total_bytes=disk.total,
        disk_used_bytes=disk.used,
        disk_free_bytes=disk.free,
    )


def cleanup_job_temp_dir(job_id: str) -> None:
    cfg = get_config()
    try:
        target = safe_resolve_under(cfg.temp_dir, job_id)
    except SecurityError:
        return
    if target.exists() and target.is_dir():
        shutil.rmtree(target, ignore_errors=True)


def cleanup_orphan_temp_files(active_job_ids: set[str]) -> int:
    """Remove leftover temporary job directories not belonging to active jobs."""
    cfg = get_config()
    removed = 0
    if not cfg.temp_dir.exists():
        return 0
    for child in cfg.temp_dir.iterdir():
        if child.name == ".gitkeep":
            continue
        if child.name in active_job_ids:
            continue
        try:
            if child.is_dir():
                shutil.rmtree(child, ignore_errors=True)
            else:
                child.unlink(missing_ok=True)
            removed += 1
        except OSError:
            pass
    return removed


def resolve_verified_download_file(db: Session, stored_path: str) -> Path:
    """
    Strictly resolve a job's output file path ensuring it resides inside the configured
    downloads directory or default storage/downloads directory (no arbitrary file read!).
    """
    cfg = get_config()
    allowed_roots = [get_active_download_dir(db).resolve(), cfg.resolved_downloads_dir.resolve()]
    candidate = Path(stored_path)
    for root in allowed_roots:
        try:
            resolved = safe_resolve_under(root, candidate)
            if resolved.is_file():
                return resolved
        except SecurityError:
            continue
    raise SecurityError("Requested file is not accessible within the authorized downloads directory.")


def cleanup_expired_downloads(db: Session, ttl_minutes: int) -> int:
    """
    In Cloud Mode (ttl_minutes > 0), remove completed media files older than ttl_minutes
    to protect free-tier ephemeral storage while preserving history rows.
    Never removes anything when ttl_minutes <= 0 (local PC mode).
    """
    if ttl_minutes <= 0:
        return 0
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=ttl_minutes)
    expired = (
        db.query(DownloadJob)
        .filter(
            DownloadJob.status == "completed",
            DownloadJob.completed_at.is_not(None),
            DownloadJob.completed_at < cutoff,
            DownloadJob.output_path.is_not(None),
        )
        .all()
    )
    removed = 0
    for job in expired:
        if not job.output_path:
            continue
        try:
            verified = resolve_verified_download_file(db, job.output_path)
            if verified.is_file():
                verified.unlink(missing_ok=True)
                removed += 1
        except SecurityError:
            pass
    return removed
