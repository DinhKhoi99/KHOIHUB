from __future__ import annotations

import json
import os
import queue
import shutil
import subprocess
import sys
import threading
import time
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from app.adapters.ffmpeg_adapter import (
    MediaProcessingError,
    check_container_compatibility,
    inspect_media_ffprobe,
    mux_streams_copy,
)
from app.adapters.ytdlp_adapter import build_ytdlp_cli_base_args
from app.core.config import get_config
from app.core.logging import get_logger
from app.core.security import sanitize_windows_filename
from app.database.session import get_session_factory
from app.models.entities import DownloadJob
from app.services.settings_service import get_active_download_dir, get_settings
from app.services.storage_service import (
    cleanup_expired_downloads,
    cleanup_job_temp_dir,
    cleanup_orphan_temp_files,
)
from app.workers.event_bus import event_bus

logger = get_logger("download_worker")

ACTIVE_STATUSES = {"queued", "analyzing", "downloading", "merging", "verifying"}
MEDIA_EXTENSIONS = {".mkv", ".mp4", ".webm", ".mov", ".m4a", ".opus", ".ogg", ".mp3", ".flac", ".ts"}


def _parse_int(val: str) -> Optional[int]:
    if not val or val in ("NA", "None", "null"):
        return None
    try:
        return int(float(val))
    except (ValueError, TypeError):
        return None


def _parse_float(val: str) -> Optional[float]:
    if not val or val in ("NA", "None", "null"):
        return None
    try:
        return float(val.strip().rstrip("%"))
    except (ValueError, TypeError):
        return None


def _terminate_process_tree(proc: subprocess.Popen) -> None:
    """Safely terminate a worker subprocess and its child processes (e.g. FFmpeg) on Windows."""
    if proc.poll() is not None:
        return
    try:
        if os.name == "nt":
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                capture_output=True,
                timeout=8,
                check=False,
            )
        else:
            proc.terminate()
            try:
                proc.wait(timeout=5)
            except subprocess.TimeoutExpired:
                proc.kill()
    except Exception as exc:
        logger.warning("Failed to kill subprocess PID %s cleanly: %s", proc.pid, exc)


def _serialize_job_event(job: DownloadJob) -> dict:
    file_exists = bool(job.output_path and Path(job.output_path).is_file())
    return {
        "id": job.id,
        "video_id": job.video_id,
        "url": job.url,
        "platform": job.platform,
        "title": job.title,
        "channel": job.channel,
        "thumbnail_url": job.thumbnail_url,
        "quality_mode": job.quality_mode,
        "video_format_id": job.video_format_id,
        "audio_format_id": job.audio_format_id,
        "format_expression": job.format_expression,
        "requested_container": job.requested_container,
        "resolved_container": job.resolved_container,
        "preserve_original_streams": job.preserve_original_streams,
        "selection_explanation": job.selection_explanation,
        "status": job.status,
        "stage": job.stage,
        "progress_percent": round(job.progress_percent or 0.0, 2),
        "speed_bytes_per_sec": job.speed_bytes_per_sec,
        "downloaded_bytes": job.downloaded_bytes or 0,
        "total_bytes": job.total_bytes,
        "eta_seconds": job.eta_seconds,
        "merge_status": job.merge_status,
        "verification_status": job.verification_status,
        "output_filename": job.output_filename,
        "output_path": job.output_path,
        "file_size_bytes": job.file_size_bytes,
        "resolution": job.resolution,
        "width": job.width,
        "height": job.height,
        "fps": job.fps,
        "video_codec": job.video_codec,
        "audio_codec": job.audio_codec,
        "dynamic_range": job.dynamic_range,
        "bitrate_kbps": job.bitrate_kbps,
        "duration_seconds": job.duration_seconds,
        "stream_copied": job.stream_copied,
        "error_stage": job.error_stage,
        "error_message": job.error_message,
        "file_exists": file_exists,
        "created_at": job.created_at.isoformat() if job.created_at else None,
        "updated_at": job.updated_at.isoformat() if job.updated_at else None,
        "completed_at": job.completed_at.isoformat() if job.completed_at else None,
    }


def _unique_output_path(directory: Path, stem: str, ext: str) -> Path:
    clean_ext = ext.lstrip(".") or "mkv"
    candidate = directory / f"{stem}.{clean_ext}"
    counter = 1
    while candidate.exists():
        candidate = directory / f"{stem} ({counter}).{clean_ext}"
        counter += 1
    return candidate


class DownloadWorkerManager:
    """
    Manages background download execution outside FastAPI's async event loop.
    Uses isolated OS subprocesses for yt-dlp and FFmpeg, enforces max concurrency,
    supports safe cancellation, persists real-time state to SQLite, and recovers cleanly on restart.
    """

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._job_queue: queue.Queue[str] = queue.Queue()
        self._active_procs: dict[str, subprocess.Popen] = {}
        self._cancelled_jobs: set[str] = set()
        self._running_jobs: set[str] = set()
        self._stop_event = threading.Event()
        self._dispatcher_thread: Optional[threading.Thread] = None
        self._started = False

    def start(self) -> None:
        with self._lock:
            if self._started:
                return
            self._stop_event.clear()
            self._started = True
        self.recover_interrupted_jobs()
        self._dispatcher_thread = threading.Thread(
            target=self._dispatch_loop, name="khoihub-worker-dispatcher", daemon=True
        )
        self._dispatcher_thread.start()
        if get_config().file_ttl_minutes > 0:
            threading.Thread(
                target=self._ttl_cleanup_loop, name="khoihub-ttl-cleaner", daemon=True
            ).start()
        logger.info("DownloadWorkerManager started.")

    def _ttl_cleanup_loop(self) -> None:
        while not self._stop_event.wait(120.0):
            ttl = get_config().file_ttl_minutes
            if ttl <= 0:
                continue
            try:
                SessionLocal = get_session_factory()
                with SessionLocal() as db:
                    removed = cleanup_expired_downloads(db, ttl)
                if removed > 0:
                    logger.info("Auto-TTL cleanup removed %d expired cloud file(s) (> %dm)", removed, ttl)
            except Exception as exc:
                logger.warning("Auto-TTL cleanup error: %s", exc)

    def stop(self) -> None:
        self._stop_event.set()
        with self._lock:
            procs = list(self._active_procs.values())
            self._started = False
        for proc in procs:
            _terminate_process_tree(proc)
        logger.info("DownloadWorkerManager stopped.")

    def active_job_count(self) -> int:
        with self._lock:
            return len(self._running_jobs)

    def has_active_jobs(self) -> bool:
        SessionLocal = get_session_factory()
        with SessionLocal() as db:
            count = db.query(DownloadJob).filter(DownloadJob.status.in_(ACTIVE_STATUSES)).count()
            return count > 0

    def recover_interrupted_jobs(self) -> None:
        """Mark interrupted in-flight jobs safely on restart and re-enqueue pending queued jobs."""
        SessionLocal = get_session_factory()
        with SessionLocal() as db:
            in_flight = (
                db.query(DownloadJob)
                .filter(DownloadJob.status.in_({"analyzing", "downloading", "merging", "verifying"}))
                .all()
            )
            for job in in_flight:
                job.status = "failed"
                job.error_stage = job.stage or "recovery"
                job.error_message = "Interrupted by backend restart. Use Retry to download safely from scratch."
                job.pid = None
                cleanup_job_temp_dir(job.id)
                logger.warning("Recovered interrupted job %s -> failed", job.id)

            queued_jobs = (
                db.query(DownloadJob)
                .filter(DownloadJob.status == "queued")
                .order_by(DownloadJob.created_at.asc())
                .all()
            )
            active_ids = {j.id for j in queued_jobs}
            db.commit()

        cleanup_orphan_temp_files(active_ids)
        for job in queued_jobs:
            self._job_queue.put(job.id)

    def enqueue(self, job_id: str) -> None:
        with self._lock:
            self._cancelled_jobs.discard(job_id)
        self._job_queue.put(job_id)
        SessionLocal = get_session_factory()
        with SessionLocal() as db:
            job = db.get(DownloadJob, job_id)
            if job:
                event_bus.publish("job_update", _serialize_job_event(job))

    def cancel(self, job_id: str) -> bool:
        with self._lock:
            self._cancelled_jobs.add(job_id)
            proc = self._active_procs.get(job_id)

        if proc is not None:
            _terminate_process_tree(proc)

        SessionLocal = get_session_factory()
        with SessionLocal() as db:
            job = db.get(DownloadJob, job_id)
            if not job:
                return False
            if job.status in {"completed", "cancelled"}:
                return True
            job.status = "cancelled"
            job.stage = "cancelled"
            job.speed_bytes_per_sec = None
            job.eta_seconds = None
            job.pid = None
            job.error_message = "Cancelled by user."
            db.commit()
            event_bus.publish("job_update", _serialize_job_event(job))

        cleanup_job_temp_dir(job_id)
        return True

    def _get_max_concurrency(self) -> int:
        try:
            SessionLocal = get_session_factory()
            with SessionLocal() as db:
                return max(1, min(6, get_settings(db).max_concurrent_downloads))
        except Exception:
            return get_config().max_concurrent_downloads

    def _dispatch_loop(self) -> None:
        while not self._stop_event.is_set():
            try:
                job_id = self._job_queue.get(timeout=0.5)
            except queue.Empty:
                continue

            while not self._stop_event.is_set():
                with self._lock:
                    if job_id in self._cancelled_jobs:
                        break
                    if len(self._running_jobs) < self._get_max_concurrency():
                        self._running_jobs.add(job_id)
                        worker_thread = threading.Thread(
                            target=self._run_job_wrapper,
                            args=(job_id,),
                            name=f"khoihub-job-{job_id[:8]}",
                            daemon=True,
                        )
                        worker_thread.start()
                        break
                time.sleep(0.25)

    def _run_job_wrapper(self, job_id: str) -> None:
        try:
            self._execute_job(job_id)
        finally:
            with self._lock:
                self._running_jobs.discard(job_id)
                self._active_procs.pop(job_id, None)

    def _is_cancelled(self, job_id: str) -> bool:
        with self._lock:
            return job_id in self._cancelled_jobs

    def _update_job(self, job_id: str, **fields) -> Optional[DownloadJob]:
        SessionLocal = get_session_factory()
        with SessionLocal() as db:
            job = db.get(DownloadJob, job_id)
            if not job:
                return None
            for k, v in fields.items():
                setattr(job, k, v)
            db.commit()
            db.refresh(job)
            event_bus.publish("job_update", _serialize_job_event(job))
            return job

    def _execute_job(self, job_id: str) -> None:
        cfg = get_config()
        SessionLocal = get_session_factory()
        with SessionLocal() as db:
            job = db.get(DownloadJob, job_id)
            if not job or job.status == "cancelled" or self._is_cancelled(job_id):
                return
            settings = get_settings(db)
            downloads_dir = get_active_download_dir(db)
            auto_cleanup = settings.auto_cleanup
            job_url = job.url
            job_title = job.title
            format_expr = job.format_expression or "bv*+ba/b"
            target_container = (job.resolved_container or job.requested_container or "mkv").lower()
            if target_container == "auto":
                target_container = "mkv"
            preserve_streams = job.preserve_original_streams

        job_temp_dir = cfg.temp_dir / job_id
        job_temp_dir.mkdir(parents=True, exist_ok=True)
        current_stage = "analyzing"

        try:
            # Stage 1: Analyzing / preparing streams
            self._update_job(
                job_id,
                status="analyzing",
                stage="analyzing",
                progress_percent=0.0,
                error_stage=None,
                error_message=None,
                merge_status=None,
                verification_status=None,
            )

            if self._is_cancelled(job_id):
                return

            # Stage 2: Downloading via isolated yt-dlp subprocess
            current_stage = "downloading"
            self._update_job(job_id, status="downloading", stage="downloading")

            out_template = str(job_temp_dir / "media.%(ext)s")
            prog_tmpl = (
                "download:KHOIHUB_PROG|%(progress.downloaded_bytes)s|%(progress.total_bytes)s|"
                "%(progress.total_bytes_estimate)s|%(progress.speed)s|%(progress.eta)s|%(progress._percent_str)s"
            )
            post_tmpl = "postprocess:KHOIHUB_MERGE|%(progress.status)s|%(progress.postprocessor)s"

            cmd = [
                sys.executable,
                "-m",
                "yt_dlp",
                *build_ytdlp_cli_base_args(),
                "-f",
                format_expr,
                "--merge-output-format",
                target_container,
                "--no-part",
                "--progress-template",
                prog_tmpl,
                "--progress-template",
                post_tmpl,
                "-o",
                out_template,
            ]

            if cfg.max_filesize_mb > 0:
                cmd.extend(["--max-filesize", f"{cfg.max_filesize_mb}M"])

            # Enforce FFmpeg stream copy (zero re-encoding) during merge
            if target_container == "mp4":
                cmd.extend(["--postprocessor-args", "Merger:-c copy -movflags +faststart"])
            else:
                cmd.extend(["--postprocessor-args", "Merger:-c copy"])

            cmd.append(job_url)

            logger.info("Starting yt-dlp subprocess for job %s (format=%s, container=%s)", job_id, format_expr, target_container)
            proc = subprocess.Popen(
                cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                encoding="utf-8",
                errors="replace",
                bufsize=1,
            )
            with self._lock:
                self._active_procs[job_id] = proc
            self._update_job(job_id, pid=proc.pid)

            last_emit = 0.0
            error_lines: list[str] = []
            max_seen_progress = 0.0
            is_multi_stream = "+" in format_expr
            completed_stream_count = 0

            assert proc.stdout is not None
            for raw_line in proc.stdout:
                if self._is_cancelled(job_id):
                    _terminate_process_tree(proc)
                    return

                line = raw_line.strip()
                if not line:
                    continue

                if line.startswith("KHOIHUB_PROG|"):
                    parts = line.split("|")
                    if len(parts) >= 7:
                        dl_bytes = _parse_int(parts[1]) or 0
                        tot_bytes = _parse_int(parts[2]) or _parse_int(parts[3])
                        speed = _parse_float(parts[4])
                        eta = _parse_int(parts[5])
                        pct = _parse_float(parts[6])

                        if pct is None and tot_bytes and tot_bytes > 0:
                            pct = min(100.0, (dl_bytes / tot_bytes) * 100.0)

                        # Smooth multi-stream display: first stream (video) ~ 0-88%, second stream (audio) ~ 88-96%
                        if pct is not None:
                            if is_multi_stream:
                                if completed_stream_count == 0:
                                    scaled = pct * 0.88
                                else:
                                    scaled = 88.0 + pct * 0.08
                                if pct >= 99.9 and completed_stream_count == 0:
                                    completed_stream_count = 1
                            else:
                                scaled = pct * 0.95
                            max_seen_progress = max(max_seen_progress, min(96.0, scaled))

                        now = time.monotonic()
                        if now - last_emit >= 0.35 or (pct is not None and pct >= 99.9):
                            last_emit = now
                            self._update_job(
                                job_id,
                                status="downloading",
                                stage="downloading",
                                progress_percent=round(max_seen_progress, 2),
                                downloaded_bytes=dl_bytes,
                                total_bytes=tot_bytes,
                                speed_bytes_per_sec=speed,
                                eta_seconds=eta,
                            )
                elif line.startswith("KHOIHUB_MERGE|") or "[Merger]" in line:
                    current_stage = "merging"
                    self._update_job(
                        job_id,
                        status="merging",
                        stage="merging",
                        progress_percent=max(max_seen_progress, 96.5),
                        speed_bytes_per_sec=None,
                        eta_seconds=0,
                        merge_status="Muxing streams via FFmpeg stream copy (-c copy)...",
                    )
                elif line.startswith("ERROR:"):
                    error_lines.append(line)

            retcode = proc.wait()
            if self._is_cancelled(job_id):
                return

            if retcode != 0:
                reason = error_lines[-1] if error_lines else f"yt-dlp exited with code {retcode}"
                raise RuntimeError(reason)

            # Locate resulting media file(s) in job_temp_dir
            produced_files = sorted(
                [
                    p
                    for p in job_temp_dir.iterdir()
                    if p.is_file() and p.suffix.lower() in MEDIA_EXTENSIONS and p.stat().st_size > 0
                ],
                key=lambda p: p.stat().st_size,
                reverse=True,
            )
            if not produced_files:
                raise MediaProcessingError("Download finished but no valid media file was produced.")

            working_file = produced_files[0]

            # If multiple raw stream files remained unmerged, explicitly mux with FFmpeg stream copy
            if len(produced_files) >= 2:
                current_stage = "merging"
                self._update_job(
                    job_id,
                    status="merging",
                    stage="merging",
                    progress_percent=97.0,
                    merge_status="Combining video and audio tracks with FFmpeg (-c copy)...",
                )
                probe0 = inspect_media_ffprobe(produced_files[0])
                probe1 = inspect_media_ffprobe(produced_files[1])
                v_file = produced_files[0] if probe0.has_video else produced_files[1]
                a_file = produced_files[1] if probe0.has_video else produced_files[0]
                compat = check_container_compatibility(
                    probe0.video_codec or probe1.video_codec,
                    probe0.audio_codec or probe1.audio_codec,
                    requested_container=target_container,
                    preserve_original_streams=preserve_streams,
                )
                merged_path = job_temp_dir / f"merged.{compat.resolved_container}"
                mux_streams_copy(
                    v_file,
                    a_file,
                    merged_path,
                    compat.resolved_container,
                    process_callback=lambda p: self._register_proc(job_id, p),
                )
                working_file = merged_path

            # Stage 3: Mandatory FFprobe Verification before marking Completed
            current_stage = "verifying"
            self._update_job(
                job_id,
                status="verifying",
                stage="verifying",
                progress_percent=98.5,
                speed_bytes_per_sec=None,
                eta_seconds=0,
                merge_status="Completed (stream copy)",
                verification_status="Verifying streams with FFprobe...",
            )

            report = inspect_media_ffprobe(working_file)
            if self._is_cancelled(job_id):
                return

            # Build clean, informative Windows-safe output filename
            stem = sanitize_windows_filename(job_title, max_length=100)
            tags: list[str] = []
            if report.height:
                tags.append(f"{report.height}p")
            if report.fps:
                tags.append(f"{int(round(report.fps))}fps")
            if report.dynamic_range and report.dynamic_range != "SDR":
                tags.append(report.dynamic_range.replace(" ", ""))
            if tags:
                stem = f"{stem} [{'_'.join(tags)}]"

            final_ext = working_file.suffix.lstrip(".") or target_container
            final_path = _unique_output_path(downloads_dir, stem, final_ext)
            shutil.move(str(working_file), str(final_path))

            # Final verification on destination file existence
            if not final_path.is_file() or final_path.stat().st_size <= 0:
                raise MediaProcessingError("Final output file verification failed after move.")

            self._update_job(
                job_id,
                status="completed",
                stage="completed",
                progress_percent=100.0,
                speed_bytes_per_sec=None,
                eta_seconds=0,
                downloaded_bytes=report.file_size_bytes,
                total_bytes=report.file_size_bytes,
                merge_status="Stream copy preserved (no re-encoding)",
                verification_status="Verified by FFprobe",
                output_filename=final_path.name,
                output_path=str(final_path),
                resolved_container=final_ext.lower(),
                file_size_bytes=report.file_size_bytes,
                resolution=report.resolution,
                width=report.width,
                height=report.height,
                fps=report.fps,
                video_codec=report.video_codec,
                audio_codec=report.audio_codec,
                dynamic_range=report.dynamic_range,
                bitrate_kbps=report.bitrate_kbps,
                duration_seconds=report.duration_seconds,
                stream_copied=True,
                ffprobe_json=json.dumps(report.raw_json),
                pid=None,
                completed_at=datetime.now(timezone.utc),
            )
            logger.info(
                "Job %s completed & verified: %s (%s @ %s FPS, %d bytes)",
                job_id,
                final_path.name,
                report.resolution or "audio",
                report.fps or "N/A",
                report.file_size_bytes,
            )

        except Exception as exc:
            if self._is_cancelled(job_id):
                return
            logger.error("Job %s failed at stage '%s': %s", job_id, current_stage, exc)
            self._update_job(
                job_id,
                status="failed",
                stage=current_stage,
                speed_bytes_per_sec=None,
                eta_seconds=None,
                verification_status="Failed" if current_stage == "verifying" else None,
                error_stage=current_stage,
                error_message=str(exc),
                pid=None,
            )
        finally:
            if auto_cleanup or self._is_cancelled(job_id):
                cleanup_job_temp_dir(job_id)

    def _register_proc(self, job_id: str, proc: subprocess.Popen) -> None:
        with self._lock:
            self._active_procs[job_id] = proc
        self._update_job(job_id, pid=proc.pid)


worker_manager = DownloadWorkerManager()
