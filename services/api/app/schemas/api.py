from __future__ import annotations

from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, Field


QualityMode = Literal[
    "MAX_QUALITY",
    "MAX_RESOLUTION",
    "MAX_FPS",
    "BALANCED",
    "MANUAL",
]

ContainerChoice = Literal["auto", "mkv", "mp4", "webm"]

JobStatus = Literal[
    "queued",
    "analyzing",
    "downloading",
    "merging",
    "verifying",
    "completed",
    "failed",
    "cancelled",
]


class FormatItem(BaseModel):
    format_id: str
    stream_type: Literal["video_only", "audio_only", "muxed"]
    ext: Optional[str] = None
    resolution: Optional[str] = None
    width: Optional[int] = None
    height: Optional[int] = None
    fps: Optional[float] = None
    vcodec: Optional[str] = None
    acodec: Optional[str] = None
    tbr_kbps: Optional[float] = None
    vbr_kbps: Optional[float] = None
    abr_kbps: Optional[float] = None
    hdr: Optional[bool] = None
    dynamic_range: Optional[str] = None
    bit_depth: Optional[int] = None
    chroma_subsampling: Optional[str] = None
    sample_rate: Optional[int] = None
    audio_channels: Optional[int] = None
    filesize_bytes: Optional[int] = None
    filesize_approx_bytes: Optional[int] = None
    format_note: Optional[str] = None
    protocol: Optional[str] = None


class QualityRecommendation(BaseModel):
    mode: QualityMode
    label: str
    description: str
    video_format_id: Optional[str] = None
    audio_format_id: Optional[str] = None
    format_expression: str
    resolution: Optional[str] = None
    width: Optional[int] = None
    height: Optional[int] = None
    fps: Optional[float] = None
    video_codec: Optional[str] = None
    audio_codec: Optional[str] = None
    bitrate_kbps: Optional[float] = None
    dynamic_range: Optional[str] = None
    hdr: Optional[bool] = None
    container: str
    estimated_size_bytes: Optional[int] = None
    stream_copy_possible: bool = True
    requires_merge: bool = False
    tradeoff_note: Optional[str] = None
    compatibility_note: Optional[str] = None


class AnalyzeRequest(BaseModel):
    url: str = Field(..., min_length=8, max_length=2048)


class AnalyzeResponse(BaseModel):
    video_id: str
    url: str
    platform: Literal["youtube", "facebook", "tiktok"]
    extractor_id: Optional[str] = None
    title: str
    channel: Optional[str] = None
    duration: Optional[float] = None
    thumbnail_url: Optional[str] = None
    upload_date: Optional[str] = None
    view_count: Optional[int] = None
    max_resolution: Optional[str] = None
    max_fps: Optional[float] = None
    has_hdr: bool = False
    source_quality_notice: str
    formats: list[FormatItem]
    video_formats: list[FormatItem]
    audio_formats: list[FormatItem]
    muxed_formats: list[FormatItem]
    recommendations: dict[str, QualityRecommendation]


class CreateDownloadRequest(BaseModel):
    url: str = Field(..., min_length=8, max_length=2048)
    video_id: Optional[str] = None
    quality_mode: QualityMode = "MAX_QUALITY"
    video_format_id: Optional[str] = None
    audio_format_id: Optional[str] = None
    container: ContainerChoice = "auto"
    preserve_original_streams: bool = True
    allow_reencode: bool = False


class DownloadJobResponse(BaseModel):
    id: str
    video_id: Optional[str] = None
    url: str
    platform: str
    title: str
    channel: Optional[str] = None
    thumbnail_url: Optional[str] = None
    quality_mode: str
    video_format_id: Optional[str] = None
    audio_format_id: Optional[str] = None
    format_expression: str
    requested_container: str
    resolved_container: Optional[str] = None
    preserve_original_streams: bool
    selection_explanation: Optional[str] = None
    status: str
    stage: str
    progress_percent: float
    speed_bytes_per_sec: Optional[float] = None
    downloaded_bytes: int
    total_bytes: Optional[int] = None
    eta_seconds: Optional[int] = None
    merge_status: Optional[str] = None
    verification_status: Optional[str] = None
    output_filename: Optional[str] = None
    output_path: Optional[str] = None
    file_size_bytes: Optional[int] = None
    resolution: Optional[str] = None
    width: Optional[int] = None
    height: Optional[int] = None
    fps: Optional[float] = None
    video_codec: Optional[str] = None
    audio_codec: Optional[str] = None
    dynamic_range: Optional[str] = None
    bitrate_kbps: Optional[float] = None
    duration_seconds: Optional[float] = None
    stream_copied: Optional[bool] = None
    error_stage: Optional[str] = None
    error_message: Optional[str] = None
    file_exists: bool = False
    created_at: datetime
    updated_at: datetime
    completed_at: Optional[datetime] = None


class DownloadListResponse(BaseModel):
    items: list[DownloadJobResponse]
    total: int
    active_count: int


class SettingsPayload(BaseModel):
    default_quality: QualityMode = "MAX_QUALITY"
    default_fps_mode: Literal["source", "max_fps"] = "source"
    default_resolution: str = "best"
    default_container: ContainerChoice = "auto"
    download_directory: str
    max_concurrent_downloads: int = Field(default=2, ge=1, le=6)
    auto_cleanup: bool = True
    theme: Literal["system", "dark", "light"] = "system"
    language: Literal["vi", "en"] = "vi"
    show_advanced_metadata: bool = True
    preserve_original_streams: bool = True
    lan_access_enabled: bool = False
    access_auth_enabled: bool = True
    has_access_secret: bool = False


class SettingsUpdateRequest(BaseModel):
    default_quality: Optional[QualityMode] = None
    default_fps_mode: Optional[Literal["source", "max_fps"]] = None
    default_resolution: Optional[str] = None
    default_container: Optional[ContainerChoice] = None
    download_directory: Optional[str] = None
    max_concurrent_downloads: Optional[int] = Field(default=None, ge=1, le=6)
    auto_cleanup: Optional[bool] = None
    theme: Optional[Literal["system", "dark", "light"]] = None
    language: Optional[Literal["vi", "en"]] = None
    show_advanced_metadata: Optional[bool] = None
    preserve_original_streams: Optional[bool] = None
    lan_access_enabled: Optional[bool] = None
    access_auth_enabled: Optional[bool] = None
    new_access_secret: Optional[str] = Field(default=None, min_length=6, max_length=128)


class AuthLoginRequest(BaseModel):
    secret: str = Field(..., min_length=1, max_length=256)


class AuthStatusResponse(BaseModel):
    is_local_client: bool
    authenticated: bool
    auth_required: bool
    lan_access_enabled: bool
    cloud_mode: bool = False


class TicketRequest(BaseModel):
    purpose: str = Field(..., min_length=3, max_length=128)


class TicketResponse(BaseModel):
    ticket: str
    expires_in: int


class HealthResponse(BaseModel):
    status: Literal["ok", "degraded"]
    version: str
    database: Literal["ok", "error"]
    yt_dlp_available: bool
    ffmpeg_available: bool
    ffprobe_available: bool
    active_jobs: int


class StorageInfo(BaseModel):
    downloads_dir: str
    downloads_size_bytes: int
    downloads_file_count: int
    temp_size_bytes: int
    disk_total_bytes: int
    disk_used_bytes: int
    disk_free_bytes: int


class SystemInfoResponse(BaseModel):
    khoihub_version: str
    frontend_status: str
    backend_status: str
    database_status: str
    yt_dlp_version: Optional[str] = None
    ffmpeg_version: Optional[str] = None
    ffprobe_version: Optional[str] = None
    python_version: str
    node_version: Optional[str] = None
    os_info: str
    lan_ips: list[str]
    local_web_url: str
    local_api_url: str
    lan_web_urls: list[str]
    lan_access_enabled: bool
    cloud_mode: bool = False
    file_ttl_minutes: int = 0
    active_jobs: int
    storage: StorageInfo
    pwa_https_notice: str
    binaries: dict[str, Optional[str]]


class EngineUpdateResponse(BaseModel):
    status: Literal["updated", "up_to_date", "blocked", "failed"]
    previous_version: Optional[str] = None
    new_version: Optional[str] = None
    message: str
    details: Optional[dict[str, Any]] = None
