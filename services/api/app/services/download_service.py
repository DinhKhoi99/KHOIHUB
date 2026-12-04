from __future__ import annotations

import os
import subprocess
import uuid
from pathlib import Path
from typing import Optional
from sqlalchemy import or_
from sqlalchemy.orm import Session

from app.core.security import SecurityError, validate_media_url
from app.models.entities import DownloadJob
from app.schemas.api import CreateDownloadRequest, DownloadJobResponse, DownloadListResponse
from app.services.analyzer_service import analyze_url, get_cached_analysis
from app.services.quality_engine import build_all_recommendations, resolve_manual_selection
from app.services.settings_service import get_settings
from app.services.storage_service import cleanup_job_temp_dir, resolve_verified_download_file
from app.workers.download_worker import ACTIVE_STATUSES, worker_manager


def to_job_response(job: DownloadJob) -> DownloadJobResponse:
    file_exists = bool(job.output_path and Path(job.output_path).is_file())
    return DownloadJobResponse(
        id=job.id,
        video_id=job.video_id,
        url=job.url,
        platform=job.platform,
        title=job.title,
        channel=job.channel,
        thumbnail_url=job.thumbnail_url,
        quality_mode=job.quality_mode,
        video_format_id=job.video_format_id,
        audio_format_id=job.audio_format_id,
        format_expression=job.format_expression,
        requested_container=job.requested_container,
        resolved_container=job.resolved_container,
        preserve_original_streams=job.preserve_original_streams,
        selection_explanation=job.selection_explanation,
        status=job.status,
        stage=job.stage,
        progress_percent=round(job.progress_percent or 0.0, 2),
        speed_bytes_per_sec=job.speed_bytes_per_sec,
        downloaded_bytes=job.downloaded_bytes or 0,
        total_bytes=job.total_bytes,
        eta_seconds=job.eta_seconds,
        merge_status=job.merge_status,
        verification_status=job.verification_status,
        output_filename=job.output_filename,
        output_path=job.output_path,
        file_size_bytes=job.file_size_bytes,
        resolution=job.resolution,
        width=job.width,
        height=job.height,
        fps=job.fps,
        video_codec=job.video_codec,
        audio_codec=job.audio_codec,
        dynamic_range=job.dynamic_range,
        bitrate_kbps=job.bitrate_kbps,
        duration_seconds=job.duration_seconds,
        stream_copied=job.stream_copied,
        error_stage=job.error_stage,
        error_message=job.error_message,
        file_exists=file_exists,
        created_at=job.created_at,
        updated_at=job.updated_at,
        completed_at=job.completed_at,
    )


def create_download_job(
    db: Session,
    payload: CreateDownloadRequest,
    enqueue: bool = True,
    resolve_dns: bool = True,
) -> DownloadJobResponse:
    clean_url, platform = validate_media_url(payload.url, resolve_dns=resolve_dns)
    settings = get_settings(db)

    cached = get_cached_analysis(db, payload.video_id) if payload.video_id else None
    if cached is None:
        # Analyze on the fly so format selection uses real extracted streams
        analysis = analyze_url(db, clean_url, resolve_dns=resolve_dns)
        cached = get_cached_analysis(db, analysis.video_id)

    assert cached is not None
    video_rec, formats, _ = cached

    if payload.quality_mode == "MANUAL":
        selected = resolve_manual_selection(
            formats,
            video_format_id=payload.video_format_id,
            audio_format_id=payload.audio_format_id,
            requested_container=payload.container,
            preserve_original_streams=payload.preserve_original_streams,
        )
    else:
        recs = build_all_recommendations(
            formats,
            default_container=payload.container if payload.container != "auto" else settings.default_container,
            preserve_original_streams=payload.preserve_original_streams,
        )
        selected = recs.get(payload.quality_mode) or recs["MAX_QUALITY"]

    explanation_parts = [p for p in (selected.tradeoff_note, selected.compatibility_note) if p]
    job_id = uuid.uuid4().hex[:16]
    job = DownloadJob(
        id=job_id,
        video_id=video_rec.id,
        url=clean_url,
        platform=platform,
        title=video_rec.title,
        channel=video_rec.channel,
        thumbnail_url=video_rec.thumbnail_url,
        quality_mode=payload.quality_mode,
        video_format_id=selected.video_format_id,
        audio_format_id=selected.audio_format_id,
        format_expression=selected.format_expression,
        requested_container=payload.container,
        resolved_container=selected.container,
        preserve_original_streams=payload.preserve_original_streams,
        selection_explanation=" ".join(explanation_parts) if explanation_parts else None,
        status="queued",
        stage="queued",
        progress_percent=0.0,
        resolution=selected.resolution,
        width=selected.width,
        height=selected.height,
        fps=selected.fps,
        video_codec=selected.video_codec,
        audio_codec=selected.audio_codec,
        dynamic_range=selected.dynamic_range,
        bitrate_kbps=selected.bitrate_kbps,
        total_bytes=selected.estimated_size_bytes,
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    if enqueue:
        worker_manager.enqueue(job.id)

    return to_job_response(job)


def list_downloads(
    db: Session,
    status: Optional[str] = None,
    platform: Optional[str] = None,
    search: Optional[str] = None,
    limit: int = 100,
    offset: int = 0,
) -> DownloadListResponse:
    query = db.query(DownloadJob)
    if status and status != "all":
        query = query.filter(DownloadJob.status == status)
    if platform and platform != "all":
        query = query.filter(DownloadJob.platform == platform)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                DownloadJob.title.ilike(pattern),
                DownloadJob.url.ilike(pattern),
                DownloadJob.channel.ilike(pattern),
            )
        )

    total = query.count()
    items = (
        query.order_by(DownloadJob.created_at.desc())
        .offset(max(0, offset))
        .limit(min(200, max(1, limit)))
        .all()
    )
    active_count = db.query(DownloadJob).filter(DownloadJob.status.in_(ACTIVE_STATUSES)).count()
    return DownloadListResponse(
        items=[to_job_response(j) for j in items],
        total=total,
        active_count=active_count,
    )


def get_download_job(db: Session, job_id: str) -> Optional[DownloadJobResponse]:
    job = db.get(DownloadJob, job_id)
    if not job:
        return None
    return to_job_response(job)


def retry_download_job(db: Session, job_id: str, enqueue: bool = True) -> Optional[DownloadJobResponse]:
    job = db.get(DownloadJob, job_id)
    if not job:
        return None
    if job.status in {"analyzing", "downloading", "merging", "verifying"}:
        raise ValueError("Job is currently active and cannot be retried until cancelled or finished.")

    job.status = "queued"
    job.stage = "queued"
    job.progress_percent = 0.0
    job.downloaded_bytes = 0
    job.speed_bytes_per_sec = None
    job.eta_seconds = None
    job.merge_status = None
    job.verification_status = None
    job.error_stage = None
    job.error_message = None
    job.completed_at = None
    db.commit()
    db.refresh(job)

    if enqueue:
        worker_manager.enqueue(job.id)
    return to_job_response(job)


def delete_download_job(db: Session, job_id: str, delete_file: bool = False) -> bool:
    job = db.get(DownloadJob, job_id)
    if not job:
        return False

    if job.status in ACTIVE_STATUSES:
        worker_manager.cancel(job_id)

    if delete_file and job.output_path:
        try:
            verified = resolve_verified_download_file(db, job.output_path)
            verified.unlink(missing_ok=True)
        except SecurityError:
            pass

    cleanup_job_temp_dir(job_id)
    db.delete(job)
    db.commit()
    return True


def clear_history(db: Session, delete_files: bool = False) -> int:
    """Clear finished (completed/failed/cancelled) download history entries without touching active jobs."""
    finished = (
        db.query(DownloadJob)
        .filter(DownloadJob.status.in_({"completed", "failed", "cancelled"}))
        .all()
    )
    count = 0
    for job in finished:
        if delete_files and job.output_path:
            try:
                verified = resolve_verified_download_file(db, job.output_path)
                verified.unlink(missing_ok=True)
            except SecurityError:
                pass
        db.delete(job)
        count += 1
    db.commit()
    return count


def open_job_in_explorer(db: Session, job_id: str) -> str:
    """Open the downloaded file's location in Windows Explorer (local PC requests only)."""
    job = db.get(DownloadJob, job_id)
    if not job or not job.output_path:
        raise FileNotFoundError("Downloaded file record not found.")

    verified = resolve_verified_download_file(db, job.output_path)
    if os.name == "nt":
        subprocess.Popen(["explorer.exe", f"/select,{verified}"])
    return str(verified)
