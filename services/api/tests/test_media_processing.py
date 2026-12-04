from __future__ import annotations

import subprocess
from pathlib import Path
import pytest

from app.adapters.ffmpeg_adapter import (
    MediaProcessingError,
    inspect_media_ffprobe,
    mux_streams_copy,
)
from app.core.binaries import find_ffmpeg, find_ffprobe


def test_real_ffmpeg_stream_copy_and_ffprobe_verification(tmp_path: Path):
    ffmpeg = find_ffmpeg()
    ffprobe = find_ffprobe()
    assert ffmpeg is not None and ffmpeg.is_file(), "FFmpeg binary must be available"
    assert ffprobe is not None and ffprobe.is_file(), "FFprobe binary must be available"

    video_only = tmp_path / "video_only.mp4"
    audio_only = tmp_path / "audio_only.m4a"
    merged_mkv = tmp_path / "merged.mkv"
    merged_mp4 = tmp_path / "merged.mp4"

    # Synthesize a real 1280x720 @ 60 FPS video-only fixture (1.5s)
    subprocess.run(
        [
            str(ffmpeg),
            "-y",
            "-f",
            "lavfi",
            "-i",
            "testsrc2=size=1280x720:rate=60:duration=1.5",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-an",
            str(video_only),
        ],
        check=True,
        capture_output=True,
    )

    # Synthesize a real 48kHz stereo AAC audio-only fixture (1.5s)
    subprocess.run(
        [
            str(ffmpeg),
            "-y",
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=440:sample_rate=48000:duration=1.5",
            "-ac",
            "2",
            "-c:a",
            "aac",
            "-vn",
            str(audio_only),
        ],
        check=True,
        capture_output=True,
    )

    # Stream-copy mux into MKV and MP4 without re-encoding
    mux_streams_copy(video_only, audio_only, merged_mkv, container="mkv")
    mux_streams_copy(video_only, audio_only, merged_mp4, container="mp4")

    for out_file in (merged_mkv, merged_mp4):
        report = inspect_media_ffprobe(out_file)
        assert report.has_video is True
        assert report.has_audio is True
        assert report.width == 1280
        assert report.height == 720
        assert report.resolution == "1280x720"
        assert report.fps is not None and abs(report.fps - 60.0) < 0.2
        assert report.video_codec == "h264"
        assert report.audio_codec == "aac"
        assert report.sample_rate == 48000
        assert report.audio_channels == 2
        assert report.file_size_bytes > 0


def test_ffprobe_rejects_empty_and_corrupted_files(tmp_path: Path):
    empty = tmp_path / "empty.mkv"
    empty.write_bytes(b"")
    with pytest.raises(MediaProcessingError):
        inspect_media_ffprobe(empty)

    corrupt = tmp_path / "corrupt.mkv"
    corrupt.write_bytes(b"not a valid media stream at all")
    with pytest.raises(MediaProcessingError):
        inspect_media_ffprobe(corrupt)
