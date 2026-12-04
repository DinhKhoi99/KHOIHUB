from __future__ import annotations

import json
import uuid
from sqlalchemy.orm import Session

from app.adapters.ytdlp_adapter import extract_video_metadata
from app.core.security import validate_media_url
from app.models.entities import AnalyzedVideo
from app.schemas.api import AnalyzeResponse, FormatItem, QualityRecommendation
from app.services.quality_engine import build_all_recommendations
from app.services.settings_service import get_settings


SOURCE_QUALITY_NOTICE = (
    "Quality transparency: Platforms often transcode uploads before delivery. "
    "KHOIHUB downloads the best available platform stream and preserves it via lossless FFmpeg stream copy "
    "(no upscaling, no artificial FPS, no automatic re-encoding)."
)


def analyze_url(db: Session, raw_url: str, resolve_dns: bool = True) -> AnalyzeResponse:
    clean_url, platform = validate_media_url(raw_url, resolve_dns=resolve_dns)
    info, formats = extract_video_metadata(clean_url)
    settings = get_settings(db)

    recommendations = build_all_recommendations(
        formats,
        default_container=settings.default_container,
        preserve_original_streams=settings.preserve_original_streams,
    )

    video_id = uuid.uuid4().hex[:16]
    title = str(info.get("title") or "Untitled Video").strip()
    channel = info.get("uploader") or info.get("channel") or info.get("creator")
    duration = float(info["duration"]) if info.get("duration") is not None else None
    thumbnail_url = info.get("thumbnail")
    upload_date = info.get("upload_date")
    view_count = int(info["view_count"]) if info.get("view_count") is not None else None

    video_formats = sorted(
        [f for f in formats if f.stream_type == "video_only"],
        key=lambda f: (f.height or 0, f.fps or 0.0, f.vbr_kbps or f.tbr_kbps or 0.0),
        reverse=True,
    )
    audio_formats = sorted(
        [f for f in formats if f.stream_type == "audio_only"],
        key=lambda f: (f.abr_kbps or f.tbr_kbps or 0.0, f.sample_rate or 0),
        reverse=True,
    )
    muxed_formats = sorted(
        [f for f in formats if f.stream_type == "muxed"],
        key=lambda f: (f.height or 0, f.fps or 0.0, f.tbr_kbps or 0.0),
        reverse=True,
    )

    all_with_video = video_formats + muxed_formats
    max_res_fmt = max(all_with_video, key=lambda f: ((f.width or 0) * (f.height or 0), f.height or 0), default=None)
    max_fps_val = max((f.fps for f in all_with_video if f.fps), default=None)
    has_hdr = any(bool(f.hdr) for f in all_with_video)

    record = AnalyzedVideo(
        id=video_id,
        url=clean_url,
        platform=platform,
        extractor_id=str(info.get("id")) if info.get("id") else None,
        title=title,
        channel=str(channel) if channel else None,
        duration=duration,
        thumbnail_url=str(thumbnail_url) if thumbnail_url else None,
        formats_json=json.dumps([f.model_dump() for f in formats]),
        recommendations_json=json.dumps({k: v.model_dump() for k, v in recommendations.items()}),
        raw_metadata_json=json.dumps(
            {
                "upload_date": upload_date,
                "view_count": view_count,
                "extractor": info.get("extractor_key") or info.get("extractor"),
            }
        ),
    )
    db.add(record)
    db.commit()

    return AnalyzeResponse(
        video_id=video_id,
        url=clean_url,
        platform=platform,
        extractor_id=record.extractor_id,
        title=title,
        channel=record.channel,
        duration=duration,
        thumbnail_url=record.thumbnail_url,
        upload_date=str(upload_date) if upload_date else None,
        view_count=view_count,
        max_resolution=max_res_fmt.resolution if max_res_fmt else None,
        max_fps=max_fps_val,
        has_hdr=has_hdr,
        source_quality_notice=SOURCE_QUALITY_NOTICE,
        formats=formats,
        video_formats=video_formats,
        audio_formats=audio_formats,
        muxed_formats=muxed_formats,
        recommendations=recommendations,
    )


def get_cached_analysis(db: Session, video_id: str) -> tuple[AnalyzedVideo, list[FormatItem], dict[str, QualityRecommendation]] | None:
    rec = db.get(AnalyzedVideo, video_id)
    if not rec:
        return None
    formats = [FormatItem(**item) for item in json.loads(rec.formats_json)]
    recs = {
        k: QualityRecommendation(**v) for k, v in json.loads(rec.recommendations_json).items()
    }
    return rec, formats, recs
