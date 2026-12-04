from __future__ import annotations

import re
from typing import Any, Optional

import yt_dlp  # type: ignore

from app.core.binaries import find_deno, find_ffmpeg, find_node
from app.core.logging import get_logger
from app.schemas.api import FormatItem

logger = get_logger("ytdlp_adapter")


class ExtractionError(RuntimeError):
    """Raised when yt-dlp cannot extract formats from a URL."""


def build_ytdlp_base_options() -> dict[str, Any]:
    """Build safe, standardized yt-dlp options including Node.js EJS runtime & local FFmpeg."""
    opts: dict[str, Any] = {
        "quiet": True,
        "no_warnings": True,
        "noplaylist": True,
        "socket_timeout": 20,
        "retries": 2,
        "extractor_retries": 2,
        "nocheckcertificate": False,
        "remote_components": ["ejs:github"],
    }

    js_runtimes: dict[str, dict[str, str]] = {}
    deno_exe = find_deno()
    if deno_exe:
        js_runtimes["deno"] = {"path": str(deno_exe)}
    node_exe = find_node()
    if node_exe:
        js_runtimes["node"] = {"path": str(node_exe)}
    if js_runtimes:
        opts["js_runtimes"] = js_runtimes

    ffmpeg_exe = find_ffmpeg()
    if ffmpeg_exe:
        opts["ffmpeg_location"] = str(ffmpeg_exe.parent)

    return opts


def build_ytdlp_cli_base_args() -> list[str]:
    """Build explicit argument list (no shell=True) for invoking yt-dlp as a subprocess."""
    args: list[str] = [
        "--no-playlist",
        "--newline",
        "--progress",
        "--socket-timeout",
        "20",
        "--retries",
        "3",
        "--fragment-retries",
        "5",
        "--remote-components",
        "ejs:github",
    ]
    deno_exe = find_deno()
    if deno_exe:
        args.extend(["--js-runtimes", f"deno:{deno_exe}"])
    node_exe = find_node()
    if node_exe:
        args.extend(["--js-runtimes", f"node:{node_exe}"])

    ffmpeg_exe = find_ffmpeg()
    if ffmpeg_exe:
        args.extend(["--ffmpeg-location", str(ffmpeg_exe.parent)])

    return args


def _infer_bit_depth_from_codec(vcodec: Optional[str], dynamic_range: Optional[str]) -> Optional[int]:
    """Only infer bit depth when explicitly encoded in standard codec profile identifiers."""
    if not vcodec:
        return None
    vc = vcodec.lower()
    # AV1 codec string: av01.P.LLT.DD (DD = 08, 10, 12)
    av1_match = re.match(r"^av01\.\d+\.\d+[mh]\.(\d{2})", vc)
    if av1_match:
        return int(av1_match.group(1))
    # VP9 codec string: vp09.PP.LL.DD (DD = 08, 10, 12) or vp9.2 (Profile 2 = 10-bit)
    vp9_match = re.match(r"^vp09\.\d{2}\.\d{2}\.(\d{2})", vc)
    if vp9_match:
        return int(vp9_match.group(1))
    if vc.startswith("vp9.2"):
        return 10
    if dynamic_range and dynamic_range.upper() not in ("SDR", ""):
        return 10
    return None


def _parse_format(raw: dict[str, Any]) -> Optional[FormatItem]:
    fmt_id = str(raw.get("format_id") or "").strip()
    if not fmt_id:
        return None

    vcodec_raw = raw.get("vcodec")
    acodec_raw = raw.get("acodec")
    ext = raw.get("ext")

    has_video = bool(vcodec_raw and str(vcodec_raw).lower() != "none")
    has_audio = bool(acodec_raw and str(acodec_raw).lower() != "none")

    # Skip storyboards / metadata-only formats
    if not has_video and not has_audio:
        return None
    if ext == "mhtml":
        return None

    if has_video and has_audio:
        stream_type = "muxed"
    elif has_video:
        stream_type = "video_only"
    else:
        stream_type = "audio_only"

    width = int(raw["width"]) if raw.get("width") else None
    height = int(raw["height"]) if raw.get("height") else None
    resolution: Optional[str] = None
    if width and height:
        resolution = f"{width}x{height}"
    elif raw.get("resolution") and raw.get("resolution") != "audio only":
        resolution = str(raw["resolution"])

    fps_raw = raw.get("fps")
    fps = round(float(fps_raw), 3) if fps_raw is not None and float(fps_raw) > 0 else None

    dynamic_range_raw = raw.get("dynamic_range")
    dynamic_range = str(dynamic_range_raw) if dynamic_range_raw else None
    hdr: Optional[bool] = None
    if dynamic_range:
        hdr = dynamic_range.upper() != "SDR"

    vcodec = str(vcodec_raw) if has_video else None
    acodec = str(acodec_raw) if has_audio else None

    tbr = round(float(raw["tbr"]), 1) if raw.get("tbr") is not None else None
    vbr = round(float(raw["vbr"]), 1) if raw.get("vbr") is not None else None
    abr = round(float(raw["abr"]), 1) if raw.get("abr") is not None else None

    asr = int(raw["asr"]) if raw.get("asr") else None
    audio_channels = int(raw["audio_channels"]) if raw.get("audio_channels") else None

    filesize = int(raw["filesize"]) if raw.get("filesize") else None
    filesize_approx = int(raw["filesize_approx"]) if raw.get("filesize_approx") else None

    bit_depth = _infer_bit_depth_from_codec(vcodec, dynamic_range)

    return FormatItem(
        format_id=fmt_id,
        stream_type=stream_type,
        ext=str(ext) if ext else None,
        resolution=resolution,
        width=width,
        height=height,
        fps=fps,
        vcodec=vcodec,
        acodec=acodec,
        tbr_kbps=tbr,
        vbr_kbps=vbr,
        abr_kbps=abr,
        hdr=hdr,
        dynamic_range=dynamic_range,
        bit_depth=bit_depth,
        chroma_subsampling=None,  # Only populated if explicitly provided by ffprobe/extractor
        sample_rate=asr,
        audio_channels=audio_channels,
        filesize_bytes=filesize,
        filesize_approx_bytes=filesize_approx,
        format_note=str(raw["format_note"]) if raw.get("format_note") else None,
        protocol=str(raw["protocol"]) if raw.get("protocol") else None,
    )


def _friendly_extraction_error(raw_message: str) -> str:
    msg = raw_message.strip()
    lower = msg.lower()
    if "drm" in lower:
        return "This media is protected by DRM. KHOIHUB does not bypass DRM or access protections."
    if "private video" in lower or "sign in" in lower or "login required" in lower or "cookies" in lower:
        return (
            "The platform requires authentication or the content is private/restricted. "
            "KHOIHUB only downloads publicly accessible content you have rights to save and never bypasses privacy controls."
        )
    if "geo" in lower or "not available in your country" in lower:
        return "This video is geo-restricted by the platform in your region."
    if "video unavailable" in lower or "removed" in lower or "does not exist" in lower:
        return "This video is unavailable or has been removed by the uploader/platform."
    if "unsupported url" in lower:
        return "The URL format is not supported by the extractor."
    return msg


def extract_video_metadata(url: str) -> tuple[dict[str, Any], list[FormatItem]]:
    """Extract real metadata and all available streams from the URL using yt-dlp."""
    opts = build_ytdlp_base_options()
    try:
        with yt_dlp.YoutubeDL(opts) as ydl:
            info = ydl.extract_info(url, download=False)
    except yt_dlp.utils.DownloadError as exc:
        raise ExtractionError(_friendly_extraction_error(str(exc))) from exc
    except Exception as exc:
        raise ExtractionError(f"Failed to analyze URL: {exc}") from exc

    if not info or not isinstance(info, dict):
        raise ExtractionError("Extractor returned no metadata for this URL.")

    if info.get("_type") == "playlist" and info.get("entries"):
        first = next((e for e in info["entries"] if e), None)
        if not first:
            raise ExtractionError("Playlist contains no accessible video entries.")
        info = first

    raw_formats = info.get("formats") or []
    parsed_formats: list[FormatItem] = []
    for raw in raw_formats:
        item = _parse_format(raw)
        if item is not None:
            parsed_formats.append(item)

    if not parsed_formats and info.get("url"):
        single = _parse_format(info)
        if single:
            parsed_formats.append(single)

    if not parsed_formats:
        raise ExtractionError(
            "No downloadable video or audio streams were exposed by the platform extractor."
        )

    return info, parsed_formats
