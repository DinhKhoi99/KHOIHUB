from __future__ import annotations

import json
import subprocess
from dataclasses import dataclass
from fractions import Fraction
from pathlib import Path
from typing import Any, Callable, Optional

from app.core.binaries import find_ffmpeg, find_ffprobe
from app.core.logging import get_logger

logger = get_logger("ffmpeg_adapter")


class MediaProcessingError(RuntimeError):
    """Raised when FFmpeg muxing or FFprobe verification fails."""


@dataclass
class CompatibilityResult:
    compatible: bool
    resolved_container: str
    stream_copy_possible: bool
    warning: Optional[str] = None
    explanation: str = ""


@dataclass
class FFprobeReport:
    file_size_bytes: int
    duration_seconds: Optional[float]
    bitrate_kbps: Optional[float]
    format_name: Optional[str]
    width: Optional[int]
    height: Optional[int]
    resolution: Optional[str]
    fps: Optional[float]
    video_codec: Optional[str]
    audio_codec: Optional[str]
    pix_fmt: Optional[str]
    bit_depth: Optional[int]
    dynamic_range: Optional[str]
    sample_rate: Optional[int]
    audio_channels: Optional[int]
    has_video: bool
    has_audio: bool
    raw_json: dict[str, Any]


def normalize_codec(codec: Optional[str]) -> Optional[str]:
    if not codec or codec.lower() == "none":
        return None
    c = codec.lower().strip()
    if c.startswith(("avc", "h264", "x264")):
        return "h264"
    if c.startswith(("hev", "hvc", "h265", "hevc", "x265")):
        return "hevc"
    if c.startswith(("av01", "av1")):
        return "av1"
    if c.startswith(("vp09", "vp9")):
        return "vp9"
    if c.startswith(("vp08", "vp8")):
        return "vp8"
    if c.startswith(("mp4a", "aac")):
        return "aac"
    if c.startswith("opus"):
        return "opus"
    if c.startswith("vorbis"):
        return "vorbis"
    if c.startswith(("mp3", "mp4a.69", "mp4a.6b")):
        return "mp3"
    if c.startswith("flac"):
        return "flac"
    if c.startswith(("ac-3", "ec-3", "ac3", "eac3")):
        return "ac3"
    return c.split(".")[0]


def check_container_compatibility(
    vcodec: Optional[str],
    acodec: Optional[str],
    requested_container: str = "auto",
    preserve_original_streams: bool = True,
) -> CompatibilityResult:
    """
    Evaluate whether video+audio codecs can be losslessly muxed (`-c copy`) into the target container.
    Never silently recommends re-encoding; defaults to MKV when MP4/WebM cannot hold streams natively.
    """
    vn = normalize_codec(vcodec)
    an = normalize_codec(acodec)
    req = (requested_container or "auto").lower()

    mp4_video_native = {None, "h264", "hevc", "av1"}
    mp4_video_extended = mp4_video_native | {"vp9"}
    mp4_audio_native = {None, "aac", "mp3", "ac3", "flac"}
    mp4_audio_extended = mp4_audio_native | {"opus"}

    webm_video = {None, "vp8", "vp9", "av1"}
    webm_audio = {None, "opus", "vorbis"}

    if req == "auto":
        if vn in mp4_video_native and an in mp4_audio_native:
            return CompatibilityResult(
                compatible=True,
                resolved_container="mp4",
                stream_copy_possible=True,
                explanation="Selected streams are natively compatible with MP4 via lossless stream copy.",
            )
        return CompatibilityResult(
            compatible=True,
            resolved_container="mkv",
            stream_copy_possible=True,
            explanation=(
                f"Auto-selected MKV container to preserve original codecs ({vn or 'N/A'} / {an or 'N/A'}) "
                "losslessly with FFmpeg stream copy (no re-encoding)."
            ),
        )

    if req == "mkv":
        return CompatibilityResult(
            compatible=True,
            resolved_container="mkv",
            stream_copy_possible=True,
            explanation="MKV preserves all video/audio codecs, frame rates, and HDR metadata via lossless stream copy.",
        )

    if req == "mp4":
        if vn in mp4_video_native and an in mp4_audio_native:
            return CompatibilityResult(
                compatible=True,
                resolved_container="mp4",
                stream_copy_possible=True,
                explanation="Streams are fully compatible with MP4 lossless stream copy.",
            )
        if vn in mp4_video_extended and an in mp4_audio_extended:
            return CompatibilityResult(
                compatible=True,
                resolved_container="mp4",
                stream_copy_possible=True,
                warning=(
                    f"Stream codecs ({vn or 'N/A'} + {an or 'N/A'}) can be stream-copied into MP4 by modern FFmpeg, "
                    "but older iOS/QuickTime players may prefer MKV or H.264+AAC."
                ),
                explanation="MP4 stream copy supported with modern muxer; MKV is safer for VP9/Opus playback.",
            )
        if preserve_original_streams:
            return CompatibilityResult(
                compatible=False,
                resolved_container="mkv",
                stream_copy_possible=True,
                warning=(
                    f"Codecs ({vn or 'N/A'} + {an or 'N/A'}) cannot be cleanly stream-copied into MP4. "
                    "Switched output container to MKV to avoid quality loss from re-encoding."
                ),
                explanation="Fallback to MKV preserves original streams without re-encoding.",
            )
        return CompatibilityResult(
            compatible=False,
            resolved_container="mp4",
            stream_copy_possible=False,
            warning=f"Codecs ({vn or 'N/A'} + {an or 'N/A'}) are incompatible with MP4 without re-encoding.",
            explanation="Incompatible container without stream copy.",
        )

    if req == "webm":
        if vn in webm_video and an in webm_audio:
            return CompatibilityResult(
                compatible=True,
                resolved_container="webm",
                stream_copy_possible=True,
                explanation="Streams are natively compatible with WebM lossless stream copy.",
            )
        if preserve_original_streams:
            return CompatibilityResult(
                compatible=False,
                resolved_container="mkv",
                stream_copy_possible=True,
                warning=(
                    f"Codecs ({vn or 'N/A'} + {an or 'N/A'}) cannot be placed in WebM without re-encoding. "
                    "Switched output container to MKV to preserve original stream quality."
                ),
                explanation="Fallback to MKV preserves original streams without re-encoding.",
            )
        return CompatibilityResult(
            compatible=False,
            resolved_container="webm",
            stream_copy_possible=False,
            warning=f"Codecs ({vn or 'N/A'} + {an or 'N/A'}) are incompatible with WebM without re-encoding.",
            explanation="Incompatible container without stream copy.",
        )

    return CompatibilityResult(
        compatible=True,
        resolved_container="mkv",
        stream_copy_possible=True,
        explanation="Defaulted to MKV lossless container.",
    )


def _parse_rational_fps(value: Optional[str]) -> Optional[float]:
    if not value or value in ("0/0", "0/1", "N/A"):
        return None
    try:
        frac = Fraction(value)
        if frac <= 0:
            return None
        val = float(frac)
        if val > 1000:
            return None
        return round(val, 3)
    except Exception:
        return None


def _detect_bit_depth(vstream: dict[str, Any]) -> Optional[int]:
    bits = vstream.get("bits_per_raw_sample")
    if bits is not None:
        try:
            b = int(bits)
            if b > 0:
                return b
        except (ValueError, TypeError):
            pass
    pix_fmt = str(vstream.get("pix_fmt") or "").lower()
    if "12le" in pix_fmt or "12be" in pix_fmt or "p12" in pix_fmt:
        return 12
    if "10le" in pix_fmt or "10be" in pix_fmt or "p10" in pix_fmt:
        return 10
    if pix_fmt in ("yuv420p", "yuv422p", "yuv444p", "nv12", "yuvj420p"):
        return 8
    return None


def _detect_dynamic_range(vstream: dict[str, Any]) -> Optional[str]:
    transfer = str(vstream.get("color_transfer") or "").lower()
    side_data = vstream.get("side_data_list") or []
    for item in side_data:
        sd_type = str(item.get("side_data_type") or "").lower()
        if "dovi" in sd_type or "dolby vision" in sd_type:
            return "Dolby Vision"
        if "hdr10+" in sd_type or "hdr dynamic metadata" in sd_type:
            return "HDR10+"
    if transfer in ("smpte2084",):
        return "HDR10"
    if transfer in ("arib-std-b67",):
        return "HLG"
    if transfer:
        return "SDR"
    return None


def inspect_media_ffprobe(file_path: Path) -> FFprobeReport:
    """Inspect an output media file with FFprobe to verify integrity and extract real metadata."""
    ffprobe = find_ffprobe()
    if not ffprobe:
        raise MediaProcessingError(
            "FFprobe binary not found. Run scripts/setup.ps1 or install FFmpeg/FFprobe."
        )
    if not file_path.is_file():
        raise MediaProcessingError(f"Output file does not exist for verification: {file_path.name}")

    file_size = file_path.stat().st_size
    if file_size <= 0:
        raise MediaProcessingError("Output media file is empty (0 bytes).")

    cmd = [
        str(ffprobe),
        "-v",
        "quiet",
        "-print_format",
        "json",
        "-show_format",
        "-show_streams",
        str(file_path),
    ]
    completed = subprocess.run(cmd, capture_output=True, text=True, timeout=30, check=False)
    if completed.returncode != 0 or not completed.stdout.strip():
        raise MediaProcessingError(
            f"FFprobe verification failed (exit {completed.returncode}): {completed.stderr.strip() or 'unreadable media'}"
        )

    try:
        data = json.loads(completed.stdout)
    except json.JSONDecodeError as exc:
        raise MediaProcessingError("FFprobe returned malformed JSON metadata.") from exc

    streams = data.get("streams") or []
    fmt = data.get("format") or {}

    vstream = next((s for s in streams if s.get("codec_type") == "video"), None)
    astream = next((s for s in streams if s.get("codec_type") == "audio"), None)

    if not vstream and not astream:
        raise MediaProcessingError("Verified file contains no readable video or audio streams.")

    width = int(vstream["width"]) if vstream and vstream.get("width") else None
    height = int(vstream["height"]) if vstream and vstream.get("height") else None
    resolution = f"{width}x{height}" if width and height else None

    fps = None
    if vstream:
        fps = _parse_rational_fps(vstream.get("avg_frame_rate")) or _parse_rational_fps(
            vstream.get("r_frame_rate")
        )

    duration = None
    if fmt.get("duration") is not None:
        try:
            duration = round(float(fmt["duration"]), 3)
        except (ValueError, TypeError):
            duration = None

    bitrate_kbps = None
    if fmt.get("bit_rate") is not None:
        try:
            bitrate_kbps = round(float(fmt["bit_rate"]) / 1000.0, 1)
        except (ValueError, TypeError):
            bitrate_kbps = None

    sample_rate = None
    if astream and astream.get("sample_rate"):
        try:
            sample_rate = int(astream["sample_rate"])
        except (ValueError, TypeError):
            sample_rate = None

    audio_channels = None
    if astream and astream.get("channels"):
        try:
            audio_channels = int(astream["channels"])
        except (ValueError, TypeError):
            audio_channels = None

    return FFprobeReport(
        file_size_bytes=file_size,
        duration_seconds=duration,
        bitrate_kbps=bitrate_kbps,
        format_name=fmt.get("format_name"),
        width=width,
        height=height,
        resolution=resolution,
        fps=fps,
        video_codec=vstream.get("codec_name") if vstream else None,
        audio_codec=astream.get("codec_name") if astream else None,
        pix_fmt=vstream.get("pix_fmt") if vstream else None,
        bit_depth=_detect_bit_depth(vstream) if vstream else None,
        dynamic_range=_detect_dynamic_range(vstream) if vstream else None,
        sample_rate=sample_rate,
        audio_channels=audio_channels,
        has_video=vstream is not None,
        has_audio=astream is not None,
        raw_json=data,
    )


def mux_streams_copy(
    video_input: Path,
    audio_input: Optional[Path],
    output_path: Path,
    container: str,
    process_callback: Optional[Callable[[subprocess.Popen], None]] = None,
) -> None:
    """
    Mux separate video and audio inputs using pure FFmpeg stream copy (`-c copy`).
    Preserves original video/audio codecs, resolution, FPS, and HDR metadata without re-encoding.
    """
    ffmpeg = find_ffmpeg()
    if not ffmpeg:
        raise MediaProcessingError("FFmpeg binary not found.")

    output_path.parent.mkdir(parents=True, exist_ok=True)

    cmd: list[str] = [
        str(ffmpeg),
        "-y",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(video_input),
    ]
    if audio_input is not None:
        cmd.extend(["-i", str(audio_input)])
        cmd.extend(["-map", "0:v:0", "-map", "1:a:0"])
    else:
        cmd.extend(["-map", "0"])

    cmd.extend(["-c", "copy"])

    if container.lower() == "mp4":
        cmd.extend(["-movflags", "+faststart"])

    cmd.append(str(output_path))
    logger.info("Running FFmpeg stream-copy mux into %s", output_path.name)

    proc = subprocess.Popen(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.PIPE,
        text=True,
    )
    if process_callback:
        process_callback(proc)

    _, stderr = proc.communicate()
    if proc.returncode != 0:
        raise MediaProcessingError(
            f"FFmpeg stream-copy merge failed (exit {proc.returncode}): {stderr.strip() or 'unknown error'}"
        )
