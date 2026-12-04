from __future__ import annotations

import asyncio
import mimetypes
import re
from pathlib import Path
from typing import AsyncIterator, Optional
from urllib.parse import quote

import aiofiles
from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from sse_starlette.sse import EventSourceResponse

from app.adapters.ytdlp_adapter import ExtractionError
from app.api.v1.deps import (
    SESSION_COOKIE_NAME,
    check_login_rate_limit,
    extract_client_ip,
    is_authenticated_request,
    require_access,
    require_local_only,
)
from app.core.config import get_config
from app.core.security import (
    SecurityError,
    create_signed_ticket,
    derive_session_cookie_value,
    is_ip_loopback,
    is_ip_private_lan,
)
from app.database.session import get_db
from app.models.entities import DownloadJob
from app.schemas.api import (
    AnalyzeRequest,
    AnalyzeResponse,
    AuthLoginRequest,
    AuthStatusResponse,
    CreateDownloadRequest,
    DownloadJobResponse,
    DownloadListResponse,
    EngineUpdateResponse,
    HealthResponse,
    SettingsPayload,
    SettingsUpdateRequest,
    SystemInfoResponse,
    TicketRequest,
    TicketResponse,
)
from app.services.analyzer_service import (
    SOURCE_QUALITY_NOTICE,
    analyze_url,
    get_cached_analysis,
)
from app.services.download_service import (
    clear_history,
    create_download_job,
    delete_download_job,
    get_download_job,
    list_downloads,
    open_job_in_explorer,
    retry_download_job,
)
from app.services.settings_service import (
    get_settings,
    get_stored_secret_hash,
    update_settings,
    verify_access_secret,
)
from app.services.storage_service import resolve_verified_download_file
from app.services.system_service import get_health, get_system_info, update_ytdlp_engine
from app.workers.download_worker import worker_manager
from app.workers.event_bus import event_bus

router = APIRouter(prefix="/api/v1")

CHUNK_SIZE = 1024 * 1024  # 1 MiB streaming chunks (zero full-file RAM buffering)
RANGE_RE = re.compile(r"^bytes=(\d*)-(\d*)$")


# ---------------------------------------------------------------------------
# Health & Auth
# ---------------------------------------------------------------------------


@router.get("/health", response_model=HealthResponse, tags=["System"])
def health_endpoint(db: Session = Depends(get_db)) -> HealthResponse:
    return get_health(db)


@router.get("/auth/status", response_model=AuthStatusResponse, tags=["Auth"])
def auth_status_endpoint(request: Request, db: Session = Depends(get_db)) -> AuthStatusResponse:
    cfg = get_config()
    settings = get_settings(db)
    if cfg.cloud_mode:
        _, authed, auth_req = is_authenticated_request(request, db)
        return AuthStatusResponse(
            is_local_client=False,
            authenticated=authed,
            auth_required=auth_req,
            lan_access_enabled=True,
            cloud_mode=True,
        )

    client_ip = extract_client_ip(request)
    if is_ip_loopback(client_ip):
        return AuthStatusResponse(
            is_local_client=True,
            authenticated=True,
            auth_required=False,
            lan_access_enabled=settings.lan_access_enabled,
            cloud_mode=False,
        )
    if not is_ip_private_lan(client_ip):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Public IP access denied.")
    if not settings.lan_access_enabled:
        return AuthStatusResponse(
            is_local_client=False,
            authenticated=False,
            auth_required=True,
            lan_access_enabled=False,
            cloud_mode=False,
        )
    _, authed, auth_req = is_authenticated_request(request, db)
    return AuthStatusResponse(
        is_local_client=False,
        authenticated=authed,
        auth_required=auth_req,
        lan_access_enabled=settings.lan_access_enabled,
        cloud_mode=False,
    )


@router.post("/auth/login", tags=["Auth"])
def auth_login_endpoint(
    payload: AuthLoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
) -> dict:
    cfg = get_config()
    client_ip = extract_client_ip(request)
    check_login_rate_limit(client_ip)

    if not cfg.cloud_mode:
        if not is_ip_private_lan(client_ip):
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Public IP access denied.")
        settings = get_settings(db)
        if not is_ip_loopback(client_ip) and not settings.lan_access_enabled:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="LAN Access is disabled.")

    if not verify_access_secret(db, payload.secret):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid access password/token.")

    stored_hash = get_stored_secret_hash(db)
    assert stored_hash is not None
    cookie_value = derive_session_cookie_value(stored_hash)
    is_https = request.url.scheme == "https" or request.headers.get("x-forwarded-proto") == "https"
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=cookie_value,
        httponly=True,
        samesite="none" if (cfg.cloud_mode and is_https) else "lax",
        secure=is_https,
        max_age=7 * 24 * 3600,
        path="/",
    )
    return {"authenticated": True, "cloud_mode": cfg.cloud_mode}


@router.post("/auth/logout", tags=["Auth"])
def auth_logout_endpoint(response: Response) -> dict:
    response.delete_cookie(key=SESSION_COOKIE_NAME, path="/")
    return {"authenticated": False}


@router.post(
    "/auth/ticket",
    response_model=TicketResponse,
    dependencies=[Depends(require_access)],
    tags=["Auth"],
)
def issue_ticket_endpoint(
    payload: TicketRequest,
    db: Session = Depends(get_db),
) -> TicketResponse:
    """Issue a short-lived scoped ticket for SSE or file download (works across origins on iOS/Android)."""
    purpose = payload.purpose.strip()
    if purpose != "sse" and not purpose.startswith("file:"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported ticket purpose.")
    stored_hash = get_stored_secret_hash(db)
    if not stored_hash:
        return TicketResponse(ticket="", expires_in=0)
    ttl = 600 if purpose.startswith("file:") else 180
    return TicketResponse(ticket=create_signed_ticket(stored_hash, purpose, ttl_seconds=ttl), expires_in=ttl)


# ---------------------------------------------------------------------------
# Analysis & Formats
# ---------------------------------------------------------------------------


@router.post(
    "/analyze",
    response_model=AnalyzeResponse,
    dependencies=[Depends(require_access)],
    tags=["Stream"],
)
async def analyze_video_endpoint(
    payload: AnalyzeRequest, db: Session = Depends(get_db)
) -> AnalyzeResponse:
    try:
        return await asyncio.to_thread(analyze_url, db, payload.url)
    except SecurityError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except ExtractionError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc


@router.get(
    "/formats/{video_id}",
    response_model=AnalyzeResponse,
    dependencies=[Depends(require_access)],
    tags=["Stream"],
)
def get_formats_endpoint(video_id: str, db: Session = Depends(get_db)) -> AnalyzeResponse:
    cached = get_cached_analysis(db, video_id)
    if not cached:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Analyzed video not found.")
    rec, formats, recs = cached
    video_formats = [f for f in formats if f.stream_type == "video_only"]
    audio_formats = [f for f in formats if f.stream_type == "audio_only"]
    muxed_formats = [f for f in formats if f.stream_type == "muxed"]
    all_vid = video_formats + muxed_formats
    max_res_fmt = max(all_vid, key=lambda f: ((f.width or 0) * (f.height or 0), f.height or 0), default=None)
    max_fps_val = max((f.fps for f in all_vid if f.fps), default=None)
    has_hdr = any(bool(f.hdr) for f in all_vid)

    return AnalyzeResponse(
        video_id=rec.id,
        url=rec.url,
        platform=rec.platform,  # type: ignore[arg-type]
        extractor_id=rec.extractor_id,
        title=rec.title,
        channel=rec.channel,
        duration=rec.duration,
        thumbnail_url=rec.thumbnail_url,
        max_resolution=max_res_fmt.resolution if max_res_fmt else None,
        max_fps=max_fps_val,
        has_hdr=has_hdr,
        source_quality_notice=SOURCE_QUALITY_NOTICE,
        formats=formats,
        video_formats=video_formats,
        audio_formats=audio_formats,
        muxed_formats=muxed_formats,
        recommendations=recs,
    )


# ---------------------------------------------------------------------------
# Downloads & Real-Time Streaming File Delivery
# ---------------------------------------------------------------------------


@router.post(
    "/downloads",
    response_model=DownloadJobResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(require_access)],
    tags=["Downloads"],
)
async def create_download_endpoint(
    payload: CreateDownloadRequest, db: Session = Depends(get_db)
) -> DownloadJobResponse:
    try:
        return await asyncio.to_thread(create_download_job, db, payload, True)
    except SecurityError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    except (ExtractionError, ValueError) as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc


@router.get(
    "/downloads",
    response_model=DownloadListResponse,
    dependencies=[Depends(require_access)],
    tags=["Downloads"],
)
def list_downloads_endpoint(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    platform: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> DownloadListResponse:
    return list_downloads(db, status=status_filter, platform=platform, search=search, limit=limit, offset=offset)


@router.get(
    "/downloads/{job_id}",
    response_model=DownloadJobResponse,
    dependencies=[Depends(require_access)],
    tags=["Downloads"],
)
def get_download_endpoint(job_id: str, db: Session = Depends(get_db)) -> DownloadJobResponse:
    job = get_download_job(db, job_id)
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Download job not found.")
    return job


@router.post(
    "/downloads/{job_id}/cancel",
    response_model=DownloadJobResponse,
    dependencies=[Depends(require_access)],
    tags=["Downloads"],
)
def cancel_download_endpoint(job_id: str, db: Session = Depends(get_db)) -> DownloadJobResponse:
    ok = worker_manager.cancel(job_id)
    if not ok:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Download job not found.")
    job = get_download_job(db, job_id)
    assert job is not None
    return job


@router.post(
    "/downloads/{job_id}/retry",
    response_model=DownloadJobResponse,
    dependencies=[Depends(require_access)],
    tags=["Downloads"],
)
def retry_download_endpoint(job_id: str, db: Session = Depends(get_db)) -> DownloadJobResponse:
    try:
        job = retry_download_job(db, job_id, enqueue=True)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    if not job:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Download job not found.")
    return job


@router.delete(
    "/downloads/{job_id}",
    dependencies=[Depends(require_access)],
    tags=["Downloads"],
)
def delete_download_endpoint(
    job_id: str,
    delete_file: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> dict:
    ok = delete_download_job(db, job_id, delete_file=delete_file)
    if not ok:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Download job not found.")
    return {"deleted": True, "job_id": job_id}


@router.post(
    "/downloads/{job_id}/open",
    dependencies=[Depends(require_access), Depends(require_local_only)],
    tags=["Downloads"],
)
def open_download_folder_endpoint(job_id: str, db: Session = Depends(get_db)) -> dict:
    try:
        path_str = open_job_in_explorer(db, job_id)
        return {"opened": True, "path": path_str}
    except FileNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except SecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc


async def _file_chunk_generator(file_path: Path, start: int, end: int) -> AsyncIterator[bytes]:
    remaining = (end - start) + 1
    async with aiofiles.open(file_path, "rb") as f:
        await f.seek(start)
        while remaining > 0:
            chunk = await f.read(min(CHUNK_SIZE, remaining))
            if not chunk:
                break
            remaining -= len(chunk)
            yield chunk


@router.get(
    "/downloads/{job_id}/file",
    tags=["Downloads"],
)
async def stream_download_file_endpoint(
    job_id: str,
    request: Request,
    inline: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> StreamingResponse:
    """
    Stream completed media file in 1 MiB chunks with HTTP Range support.
    Never loads full video into RAM and strictly validates path within downloads directory.
    Accepts cookie, Bearer/X-Khoihub-Token header, or scoped short-lived ?ticket=.
    """
    _, authed, _ = is_authenticated_request(request, db, ticket_purpose=f"file:{job_id}")
    if not authed:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required to download this file.",
        )
    job = db.get(DownloadJob, job_id)
    if not job or job.status != "completed" or not job.output_path:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Completed media file not found for this job.",
        )

    try:
        file_path = resolve_verified_download_file(db, job.output_path)
    except SecurityError as exc:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc

    file_size = file_path.stat().st_size
    if file_size <= 0:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Output file is empty.")

    media_type, _ = mimetypes.guess_type(str(file_path))
    if not media_type:
        ext = file_path.suffix.lower()
        media_type = {
            ".mkv": "video/x-matroska",
            ".mp4": "video/mp4",
            ".webm": "video/webm",
            ".m4a": "audio/mp4",
            ".opus": "audio/opus",
        }.get(ext, "application/octet-stream")

    safe_ascii_name = file_path.name.encode("ascii", "ignore").decode("ascii").replace('"', "") or f"video{file_path.suffix}"
    encoded_utf8_name = quote(file_path.name)
    disposition_type = "inline" if inline else "attachment"
    headers = {
        "Accept-Ranges": "bytes",
        "Content-Disposition": f'{disposition_type}; filename="{safe_ascii_name}"; filename*=UTF-8\'\'{encoded_utf8_name}',
        "X-Content-Type-Options": "nosniff",
    }

    range_header = request.headers.get("range")
    if range_header:
        match = RANGE_RE.match(range_header.strip())
        if not match:
            raise HTTPException(status_code=status.HTTP_416_REQUESTED_RANGE_NOT_SATISFIABLE, detail="Invalid Range header.")
        start_s, end_s = match.groups()
        if start_s == "" and end_s != "":
            suffix_len = int(end_s)
            start = max(0, file_size - suffix_len)
            end = file_size - 1
        else:
            start = int(start_s) if start_s else 0
            end = int(end_s) if end_s else file_size - 1

        if start < 0 or start >= file_size or end < start:
            raise HTTPException(
                status_code=status.HTTP_416_REQUESTED_RANGE_NOT_SATISFIABLE,
                headers={"Content-Range": f"bytes */{file_size}"},
                detail="Requested range not satisfiable.",
            )
        end = min(end, file_size - 1)
        content_length = (end - start) + 1
        headers["Content-Range"] = f"bytes {start}-{end}/{file_size}"
        headers["Content-Length"] = str(content_length)
        return StreamingResponse(
            _file_chunk_generator(file_path, start, end),
            status_code=status.HTTP_206_PARTIAL_CONTENT,
            media_type=media_type,
            headers=headers,
        )

    headers["Content-Length"] = str(file_size)
    return StreamingResponse(
        _file_chunk_generator(file_path, 0, file_size - 1),
        status_code=status.HTTP_200_OK,
        media_type=media_type,
        headers=headers,
    )


# ---------------------------------------------------------------------------
# History
# ---------------------------------------------------------------------------


@router.get(
    "/history",
    response_model=DownloadListResponse,
    dependencies=[Depends(require_access)],
    tags=["History"],
)
def get_history_endpoint(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    platform: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    db: Session = Depends(get_db),
) -> DownloadListResponse:
    return list_downloads(db, status=status_filter, platform=platform, search=search, limit=limit, offset=offset)


@router.delete(
    "/history",
    dependencies=[Depends(require_access)],
    tags=["History"],
)
def delete_history_endpoint(
    delete_files: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> dict:
    removed = clear_history(db, delete_files=delete_files)
    return {"cleared": removed}


# ---------------------------------------------------------------------------
# Settings
# ---------------------------------------------------------------------------


@router.get(
    "/settings",
    response_model=SettingsPayload,
    dependencies=[Depends(require_access)],
    tags=["Settings"],
)
def get_settings_endpoint(db: Session = Depends(get_db)) -> SettingsPayload:
    return get_settings(db)


@router.put(
    "/settings",
    dependencies=[Depends(require_access)],
    tags=["Settings"],
)
def update_settings_endpoint(
    payload: SettingsUpdateRequest, db: Session = Depends(get_db)
) -> dict:
    cfg = get_config()
    if cfg.cloud_mode:
        # In Cloud Mode, prevent remote clients from altering server storage path or disabling auth
        payload.download_directory = None
        payload.lan_access_enabled = None
        payload.access_auth_enabled = None
        payload.new_access_secret = None
    try:
        updated, generated_secret = update_settings(db, payload)
    except SecurityError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc
    return {
        "settings": updated.model_dump(),
        "generated_access_secret": generated_secret,
    }


# ---------------------------------------------------------------------------
# System Info & Safe Engine Updater
# ---------------------------------------------------------------------------


@router.get(
    "/system/info",
    response_model=SystemInfoResponse,
    dependencies=[Depends(require_access)],
    tags=["System"],
)
def system_info_endpoint(db: Session = Depends(get_db)) -> SystemInfoResponse:
    return get_system_info(db)


@router.post(
    "/system/update-engine",
    response_model=EngineUpdateResponse,
    dependencies=[Depends(require_access), Depends(require_local_only)],
    tags=["System"],
)
async def update_engine_endpoint(
    check_only: bool = Query(default=False),
    db: Session = Depends(get_db),
) -> EngineUpdateResponse:
    return await asyncio.to_thread(update_ytdlp_engine, db, check_only)


# ---------------------------------------------------------------------------
# Server-Sent Events (Real-time progress)
# ---------------------------------------------------------------------------


@router.get(
    "/events",
    tags=["Realtime"],
)
async def sse_events_endpoint(request: Request, db: Session = Depends(get_db)) -> EventSourceResponse:
    _, authed, _ = is_authenticated_request(request, db, ticket_purpose="sse")
    if not authed:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required for live SSE stream.",
        )
    async def event_generator():
        yield {"event": "connected", "data": '{"status":"connected"}'}
        async for message in event_bus.subscribe():
            if await request.is_disconnected():
                break
            yield message

    return EventSourceResponse(event_generator(), ping=15)
