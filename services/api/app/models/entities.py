from __future__ import annotations

from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.database.session import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class AnalyzedVideo(Base):
    """Cached metadata & extracted streams from yt-dlp analysis."""

    __tablename__ = "analyzed_videos"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    url: Mapped[str] = mapped_column(Text, nullable=False)
    platform: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    extractor_id: Mapped[str | None] = mapped_column(String(128), nullable=True)
    title: Mapped[str] = mapped_column(String(512), nullable=False)
    channel: Mapped[str | None] = mapped_column(String(256), nullable=True)
    duration: Mapped[float | None] = mapped_column(Float, nullable=True)
    thumbnail_url: Mapped[str | None] = mapped_column(Text, nullable=True)
    local_thumbnail: Mapped[str | None] = mapped_column(String(256), nullable=True)
    formats_json: Mapped[str] = mapped_column(Text, nullable=False)
    recommendations_json: Mapped[str] = mapped_column(Text, nullable=False)
    raw_metadata_json: Mapped[str] = mapped_column(Text, nullable=False, default="{}")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class DownloadJob(Base):
    """Persistent download & media processing task."""

    __tablename__ = "download_jobs"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    video_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    url: Mapped[str] = mapped_column(Text, nullable=False)
    platform: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(512), nullable=False)
    channel: Mapped[str | None] = mapped_column(String(256), nullable=True)
    thumbnail_url: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Selection parameters
    quality_mode: Mapped[str] = mapped_column(String(32), nullable=False, default="MAX_QUALITY")
    video_format_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    audio_format_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    format_expression: Mapped[str] = mapped_column(String(256), nullable=False, default="bv*+ba/b")
    requested_container: Mapped[str] = mapped_column(String(16), nullable=False, default="auto")
    resolved_container: Mapped[str | None] = mapped_column(String(16), nullable=True)
    preserve_original_streams: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    selection_explanation: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Lifecycle & real-time progress
    status: Mapped[str] = mapped_column(String(32), nullable=False, default="queued", index=True)
    stage: Mapped[str] = mapped_column(String(32), nullable=False, default="queued")
    progress_percent: Mapped[float] = mapped_column(Float, nullable=False, default=0.0)
    speed_bytes_per_sec: Mapped[float | None] = mapped_column(Float, nullable=True)
    downloaded_bytes: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    total_bytes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    eta_seconds: Mapped[int | None] = mapped_column(Integer, nullable=True)
    merge_status: Mapped[str | None] = mapped_column(String(128), nullable=True)
    verification_status: Mapped[str | None] = mapped_column(String(64), nullable=True)

    # Verified output media info (populated strictly from FFprobe / real file stats)
    output_filename: Mapped[str | None] = mapped_column(String(512), nullable=True)
    output_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    file_size_bytes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    resolution: Mapped[str | None] = mapped_column(String(32), nullable=True)
    width: Mapped[int | None] = mapped_column(Integer, nullable=True)
    height: Mapped[int | None] = mapped_column(Integer, nullable=True)
    fps: Mapped[float | None] = mapped_column(Float, nullable=True)
    video_codec: Mapped[str | None] = mapped_column(String(64), nullable=True)
    audio_codec: Mapped[str | None] = mapped_column(String(64), nullable=True)
    dynamic_range: Mapped[str | None] = mapped_column(String(32), nullable=True)
    bitrate_kbps: Mapped[float | None] = mapped_column(Float, nullable=True)
    duration_seconds: Mapped[float | None] = mapped_column(Float, nullable=True)
    stream_copied: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    ffprobe_json: Mapped[str | None] = mapped_column(Text, nullable=True)

    # Errors & audit
    error_stage: Mapped[str | None] = mapped_column(String(32), nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    pid: Mapped[int | None] = mapped_column(Integer, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False, index=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class AppSettingRecord(Base):
    """Key-value persisted application settings."""

    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[str] = mapped_column(Text, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class EngineUpdateLog(Base):
    """Audit trail of yt-dlp engine update checks and updates."""

    __tablename__ = "engine_update_logs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    previous_version: Mapped[str | None] = mapped_column(String(64), nullable=True)
    new_version: Mapped[str | None] = mapped_column(String(64), nullable=True)
    status: Mapped[str] = mapped_column(String(32), nullable=False)
    message: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
