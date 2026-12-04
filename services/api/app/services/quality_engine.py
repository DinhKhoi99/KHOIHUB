from __future__ import annotations

from typing import Optional, Tuple

from app.adapters.ffmpeg_adapter import check_container_compatibility, normalize_codec
from app.schemas.api import FormatItem, QualityMode, QualityRecommendation


VIDEO_CODEC_RANK = {
    "av1": 4.0,
    "vp9": 3.6,
    "hevc": 3.5,
    "h264": 3.0,
    "vp8": 2.0,
}

AUDIO_CODEC_EFFICIENCY = {
    "flac": 2.0,
    "opus": 1.35,
    "aac": 1.0,
    "ac3": 1.0,
    "vorbis": 1.15,
    "mp3": 0.85,
}


def _pixel_area(fmt: FormatItem) -> int:
    if fmt.width and fmt.height:
        return fmt.width * fmt.height
    if fmt.height:
        return int(fmt.height * (fmt.height * 16 / 9))
    return 0


def _effective_size(fmt: Optional[FormatItem]) -> Optional[int]:
    if not fmt:
        return None
    return fmt.filesize_bytes or fmt.filesize_approx_bytes


def _video_codec_score(fmt: FormatItem) -> float:
    return VIDEO_CODEC_RANK.get(normalize_codec(fmt.vcodec) or "", 1.5)


def _audio_quality_key(fmt: FormatItem) -> Tuple[float, int, float, int, int]:
    codec = normalize_codec(fmt.acodec) or ""
    eff = AUDIO_CODEC_EFFICIENCY.get(codec, 0.9)
    abr = fmt.abr_kbps or fmt.tbr_kbps or 0.0
    weighted_bitrate = abr * eff
    # Prefer full dynamic range (non-DRC) and direct HTTPS over HLS when quality is equal
    is_not_drc = 0 if "-drc" in fmt.format_id.lower() else 1
    asr = fmt.sample_rate or 0
    ch = fmt.audio_channels or 0
    return (round(weighted_bitrate, 1), is_not_drc, abr, asr, ch)


def _is_direct_https(fmt: FormatItem) -> int:
    proto = (fmt.protocol or "").lower()
    if proto in ("https", "http"):
        return 1
    return 0


def select_best_audio(audio_formats: list[FormatItem], prefer_mp4_native: bool = False) -> Optional[FormatItem]:
    if not audio_formats:
        return None
    if prefer_mp4_native:
        mp4_audio = [
            f for f in audio_formats if normalize_codec(f.acodec) in ("aac", "mp3", "flac", "ac3")
        ]
        if mp4_audio:
            return max(mp4_audio, key=_audio_quality_key)
    return max(audio_formats, key=_audio_quality_key)


def _combine_estimate(video: Optional[FormatItem], audio: Optional[FormatItem]) -> Optional[int]:
    vs = _effective_size(video)
    as_ = _effective_size(audio)
    if vs and as_:
        return vs + as_
    return vs or as_


def _build_recommendation(
    mode: QualityMode,
    label: str,
    description: str,
    video: Optional[FormatItem],
    audio: Optional[FormatItem],
    requested_container: str = "auto",
    preserve_original_streams: bool = True,
    tradeoff_note: Optional[str] = None,
) -> QualityRecommendation:
    if video is None:
        return QualityRecommendation(
            mode=mode,
            label=label,
            description=description,
            format_expression="bv*+ba/b",
            container="mkv" if requested_container == "auto" else requested_container,
            tradeoff_note=tradeoff_note,
        )

    requires_merge = video.stream_type == "video_only" and audio is not None
    actual_acodec = audio.acodec if requires_merge and audio else video.acodec
    compat = check_container_compatibility(
        video.vcodec,
        actual_acodec,
        requested_container=requested_container,
        preserve_original_streams=preserve_original_streams,
    )

    if requires_merge and audio:
        expr = f"{video.format_id}+{audio.format_id}"
        audio_id = audio.format_id
        bitrate = round((video.vbr_kbps or video.tbr_kbps or 0) + (audio.abr_kbps or audio.tbr_kbps or 0), 1) or None
    else:
        expr = video.format_id
        audio_id = None
        bitrate = video.tbr_kbps or video.vbr_kbps

    return QualityRecommendation(
        mode=mode,
        label=label,
        description=description,
        video_format_id=video.format_id,
        audio_format_id=audio_id,
        format_expression=expr,
        resolution=video.resolution or (f"{video.height}p" if video.height else None),
        width=video.width,
        height=video.height,
        fps=video.fps,
        video_codec=video.vcodec,
        audio_codec=actual_acodec,
        bitrate_kbps=bitrate,
        dynamic_range=video.dynamic_range,
        hdr=video.hdr,
        container=compat.resolved_container,
        estimated_size_bytes=_combine_estimate(video, audio if requires_merge else None),
        stream_copy_possible=compat.stream_copy_possible,
        requires_merge=requires_merge,
        tradeoff_note=tradeoff_note,
        compatibility_note=compat.warning or compat.explanation,
    )


def build_all_recommendations(
    formats: list[FormatItem],
    default_container: str = "auto",
    preserve_original_streams: bool = True,
) -> dict[str, QualityRecommendation]:
    """
    Evaluate all extracted streams and compute real recommendations for:
    MAX_QUALITY, MAX_RESOLUTION, MAX_FPS, BALANCED, and MANUAL (pre-filled with best stream).
    """
    video_only = [f for f in formats if f.stream_type == "video_only"]
    audio_only = [f for f in formats if f.stream_type == "audio_only"]
    muxed = [f for f in formats if f.stream_type == "muxed"]

    video_candidates = video_only + muxed
    best_audio = select_best_audio(audio_only, prefer_mp4_native=False)

    if not video_candidates:
        # Audio-only source fallback
        return {
            "MAX_QUALITY": _build_recommendation(
                "MAX_QUALITY",
                "Maximum Quality",
                "Best available audio-only stream exposed by the platform.",
                best_audio,
                None,
                default_container,
                preserve_original_streams,
            )
        }

    # Global reference peaks for transparent trade-off explanations
    peak_res_stream = max(
        video_candidates,
        key=lambda f: (
            _pixel_area(f),
            f.height or 0,
            1 if f.hdr else 0,
            f.fps or 0.0,
            _is_direct_https(f),
            f.vbr_kbps or f.tbr_kbps or 0.0,
            _video_codec_score(f),
        ),
    )
    peak_fps_stream = max(
        video_candidates,
        key=lambda f: (
            f.fps or 0.0,
            _pixel_area(f),
            1 if f.hdr else 0,
            _is_direct_https(f),
            f.vbr_kbps or f.tbr_kbps or 0.0,
            _video_codec_score(f),
        ),
    )

    # 1. MAX_QUALITY: Multi-factor scoring balancing resolution, HDR/bit-depth, FPS, codec efficiency & bitrate
    def max_quality_score(f: FormatItem) -> Tuple[float, int, float, float, float]:
        area = _pixel_area(f)
        hdr_mult = 1.12 if f.hdr else 1.0
        bit_mult = 1.05 if (f.bit_depth and f.bit_depth >= 10) else 1.0
        fps_val = f.fps or 30.0
        # Reward higher FPS without letting a tiny 720p60 stream outscore a 4K30 master
        fps_mult = 1.0 + min(max(fps_val - 30.0, 0.0), 120.0) / 300.0
        codec_mult = 1.0 + (_video_codec_score(f) - 2.0) * 0.04
        composite = area * hdr_mult * bit_mult * fps_mult * codec_mult
        vbr = f.vbr_kbps or f.tbr_kbps or 0.0
        return (composite, area, fps_val, vbr, _video_codec_score(f))

    max_quality_video = max(video_candidates, key=max_quality_score)
    max_quality_audio = best_audio if max_quality_video.stream_type == "video_only" else None

    max_q_tradeoff = None
    if peak_fps_stream.fps and max_quality_video.fps and peak_fps_stream.fps > max_quality_video.fps:
        max_q_tradeoff = (
            f"Selected {max_quality_video.resolution or f'{max_quality_video.height}p'} at {max_quality_video.fps:g} FPS "
            f"for highest overall clarity. Higher frame rate ({peak_fps_stream.fps:g} FPS) is available under MAX FPS."
        )

    # 2. MAX_RESOLUTION: Strictly maximize pixel count, then HDR, FPS, bitrate
    max_res_video = peak_res_stream
    max_res_audio = best_audio if max_res_video.stream_type == "video_only" else None
    max_res_tradeoff = None
    if peak_fps_stream.fps and max_res_video.fps and peak_fps_stream.fps > max_res_video.fps:
        max_res_tradeoff = (
            f"Prioritizing maximum resolution ({max_res_video.resolution or f'{max_res_video.height}p'} at "
            f"{max_res_video.fps:g} FPS) over peak frame rate ({peak_fps_stream.fps:g} FPS at "
            f"{peak_fps_stream.resolution or f'{peak_fps_stream.height}p'})."
        )

    # 3. MAX_FPS: Strictly maximize real source FPS (no 30/60 cap)
    max_fps_video = peak_fps_stream
    max_fps_audio = best_audio if max_fps_video.stream_type == "video_only" else None
    max_fps_tradeoff = None
    if _pixel_area(max_fps_video) < _pixel_area(peak_res_stream):
        max_fps_tradeoff = (
            f"Prioritizing highest native frame rate ({max_fps_video.fps:g} FPS at "
            f"{max_fps_video.resolution or f'{max_fps_video.height}p'}). "
            f"Higher resolution ({peak_res_stream.resolution or f'{peak_res_stream.height}p'}) is only offered at "
            f"{peak_res_stream.fps:g} FPS on this source."
            if max_fps_video.fps and peak_res_stream.fps
            else "Prioritizing highest native frame rate offered by the source."
        )

    # 4. BALANCED: High visual clarity (ideally 1080p-1440p) + good FPS + broad compatibility & reasonable size
    balanced_pool = [f for f in video_candidates if (f.height or 0) <= 1440] or video_candidates

    def balanced_score(f: FormatItem) -> Tuple[float, float, float]:
        h = f.height or 0
        # Target sweet spot around 1080p-1440p
        res_score = min(h, 1440) / 1440.0
        fps_bonus = 0.15 if (f.fps and f.fps >= 50) else 0.0
        codec = normalize_codec(f.vcodec)
        compat_bonus = 0.2 if codec in ("h264", "av1", "vp9") else 0.0
        mp4_bonus = 0.12 if codec == "h264" else 0.0
        bitrate = f.vbr_kbps or f.tbr_kbps or 0.0
        # Prefer healthy bitrate without bloated outliers
        br_norm = min(bitrate, 16000.0) / 16000.0 * 0.15
        return (res_score + fps_bonus + compat_bonus + mp4_bonus + br_norm, float(h), bitrate)

    balanced_video = max(balanced_pool, key=balanced_score)
    prefer_mp4_audio = normalize_codec(balanced_video.vcodec) in ("h264", "hevc", "av1")
    balanced_audio = (
        select_best_audio(audio_only, prefer_mp4_native=prefer_mp4_audio)
        if balanced_video.stream_type == "video_only"
        else None
    )

    balanced_tradeoff = None
    if _pixel_area(balanced_video) < _pixel_area(peak_res_stream):
        balanced_tradeoff = (
            f"Balanced between sharpness ({balanced_video.resolution or f'{balanced_video.height}p'}), "
            f"file size, and smooth playback. Up to {peak_res_stream.resolution or f'{peak_res_stream.height}p'} is available in MAX RESOLUTION."
        )

    recs: dict[str, QualityRecommendation] = {
        "MAX_QUALITY": _build_recommendation(
            "MAX_QUALITY",
            "Maximum Quality",
            "Highest overall visual and audio fidelity from streams provided by the platform.",
            max_quality_video,
            max_quality_audio,
            default_container,
            preserve_original_streams,
            tradeoff_note=max_q_tradeoff,
        ),
        "MAX_RESOLUTION": _build_recommendation(
            "MAX_RESOLUTION",
            "Maximum Resolution",
            "Strict highest native pixel resolution (up to 4K / 8K when available).",
            max_res_video,
            max_res_audio,
            default_container,
            preserve_original_streams,
            tradeoff_note=max_res_tradeoff,
        ),
        "MAX_FPS": _build_recommendation(
            "MAX_FPS",
            "Maximum FPS",
            "Strict highest native frame rate delivered by the source without frame interpolation.",
            max_fps_video,
            max_fps_audio,
            default_container,
            preserve_original_streams,
            tradeoff_note=max_fps_tradeoff,
        ),
        "BALANCED": _build_recommendation(
            "BALANCED",
            "Balanced",
            "Optimal balance of resolution, FPS, bitrate, file size, and broad device playback.",
            balanced_video,
            balanced_audio,
            default_container,
            preserve_original_streams,
            tradeoff_note=balanced_tradeoff,
        ),
        "MANUAL": _build_recommendation(
            "MANUAL",
            "Manual Format",
            "Choose exact video stream, audio stream, and output container from real extracted formats.",
            max_quality_video,
            max_quality_audio,
            default_container,
            preserve_original_streams,
        ),
    }

    return recs


def resolve_manual_selection(
    formats: list[FormatItem],
    video_format_id: Optional[str],
    audio_format_id: Optional[str],
    requested_container: str = "auto",
    preserve_original_streams: bool = True,
) -> QualityRecommendation:
    """Resolve and validate a user's explicit manual video/audio format selection."""
    by_id = {f.format_id: f for f in formats}
    video = by_id.get(video_format_id) if video_format_id else None
    audio = by_id.get(audio_format_id) if audio_format_id else None

    if video_format_id and video is None:
        raise ValueError(f"Requested video format_id '{video_format_id}' does not exist on this source.")
    if audio_format_id and audio is None:
        raise ValueError(f"Requested audio format_id '{audio_format_id}' does not exist on this source.")

    if video is None and audio is None:
        raise ValueError("Please select at least a video format or an audio format in MANUAL mode.")

    if video is None and audio is not None:
        # Audio-only manual download
        compat = check_container_compatibility(
            None,
            audio.acodec,
            requested_container=requested_container,
            preserve_original_streams=preserve_original_streams,
        )
        return QualityRecommendation(
            mode="MANUAL",
            label="Manual Audio Stream",
            description="Selected audio-only stream preserved without re-encoding.",
            video_format_id=None,
            audio_format_id=audio.format_id,
            format_expression=audio.format_id,
            audio_codec=audio.acodec,
            bitrate_kbps=audio.abr_kbps or audio.tbr_kbps,
            container=audio.ext or compat.resolved_container,
            estimated_size_bytes=_effective_size(audio),
            stream_copy_possible=True,
            requires_merge=False,
            compatibility_note="Audio-only stream downloaded directly without re-encoding.",
        )

    assert video is not None
    # If user picked video_only without audio, automatically keep video-only unless audio was specified
    return _build_recommendation(
        "MANUAL",
        "Manual Selection",
        "User-selected video and audio streams with container compatibility verification.",
        video,
        audio,
        requested_container=requested_container,
        preserve_original_streams=preserve_original_streams,
    )
