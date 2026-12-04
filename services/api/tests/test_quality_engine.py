from __future__ import annotations

import pytest

from app.adapters.ffmpeg_adapter import check_container_compatibility
from app.schemas.api import FormatItem
from app.services.quality_engine import build_all_recommendations, resolve_manual_selection


def _sample_formats() -> list[FormatItem]:
    return [
        FormatItem(
            format_id="401",
            stream_type="video_only",
            ext="mp4",
            resolution="3840x2160",
            width=3840,
            height=2160,
            fps=30.0,
            vcodec="av01.0.12M.10",
            vbr_kbps=18500.0,
            hdr=True,
            dynamic_range="HDR10",
            bit_depth=10,
            filesize_bytes=180_000_000,
            protocol="https",
        ),
        FormatItem(
            format_id="315",
            stream_type="video_only",
            ext="webm",
            resolution="3840x2160",
            width=3840,
            height=2160,
            fps=60.0,
            vcodec="vp09.00.51.08",
            vbr_kbps=16000.0,
            hdr=False,
            dynamic_range="SDR",
            bit_depth=8,
            filesize_bytes=165_000_000,
            protocol="https",
        ),
        FormatItem(
            format_id="299_120",
            stream_type="video_only",
            ext="mp4",
            resolution="1920x1080",
            width=1920,
            height=1080,
            fps=120.0,
            vcodec="avc1.640032",
            vbr_kbps=9500.0,
            hdr=False,
            dynamic_range="SDR",
            bit_depth=8,
            filesize_bytes=92_000_000,
            protocol="https",
        ),
        FormatItem(
            format_id="137",
            stream_type="video_only",
            ext="mp4",
            resolution="1920x1080",
            width=1920,
            height=1080,
            fps=30.0,
            vcodec="avc1.640028",
            vbr_kbps=4200.0,
            hdr=False,
            dynamic_range="SDR",
            bit_depth=8,
            filesize_bytes=45_000_000,
            protocol="https",
        ),
        FormatItem(
            format_id="251-drc",
            stream_type="audio_only",
            ext="webm",
            acodec="opus",
            abr_kbps=160.0,
            sample_rate=48000,
            audio_channels=2,
            filesize_bytes=3_200_000,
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
            filesize_bytes=3_200_000,
            protocol="https",
        ),
        FormatItem(
            format_id="140",
            stream_type="audio_only",
            ext="m4a",
            acodec="mp4a.40.2",
            abr_kbps=128.0,
            sample_rate=44100,
            audio_channels=2,
            filesize_bytes=2_600_000,
            protocol="https",
        ),
    ]


def test_quality_engine_all_modes_and_120fps_tradeoff():
    recs = build_all_recommendations(_sample_formats(), default_container="auto", preserve_original_streams=True)

    # Non-DRC opus (251) must beat 251-drc
    assert recs["MAX_QUALITY"].audio_format_id == "251"
    assert recs["MAX_QUALITY"].height == 2160
    assert recs["MAX_QUALITY"].container == "mkv"

    # MAX_RESOLUTION strictly selects 4K
    assert recs["MAX_RESOLUTION"].height == 2160
    assert recs["MAX_RESOLUTION"].tradeoff_note is not None

    # MAX_FPS supports 120 FPS (no 30/60 cap) and explains resolution trade-off
    assert recs["MAX_FPS"].video_format_id == "299_120"
    assert recs["MAX_FPS"].fps == 120.0
    assert recs["MAX_FPS"].tradeoff_note is not None
    assert "120" in recs["MAX_FPS"].tradeoff_note

    # BALANCED selects 1080p H.264 + AAC -> MP4 natively
    assert recs["BALANCED"].height <= 1440
    assert recs["BALANCED"].video_format_id in ("299_120", "137")
    assert recs["BALANCED"].audio_format_id == "140"
    assert recs["BALANCED"].container == "mp4"


def test_container_compatibility_preserves_original_streams():
    # H.264 + AAC into WebM is incompatible -> switches to MKV when preserve_original_streams=True
    res = check_container_compatibility("avc1.640028", "mp4a.40.2", requested_container="webm", preserve_original_streams=True)
    assert res.compatible is False
    assert res.resolved_container == "mkv"
    assert res.stream_copy_possible is True
    assert res.warning is not None

    # VP9 + Opus into WebM is natively stream-copy compatible
    res2 = check_container_compatibility("vp09.00.51.08", "opus", requested_container="webm", preserve_original_streams=True)
    assert res2.compatible is True
    assert res2.resolved_container == "webm"


def test_manual_selection_validation():
    fmts = _sample_formats()
    sel = resolve_manual_selection(fmts, "137", "140", requested_container="mp4")
    assert sel.format_expression == "137+140"
    assert sel.container == "mp4"
    assert sel.requires_merge is True

    with pytest.raises(ValueError):
        resolve_manual_selection(fmts, "999999", "140")
