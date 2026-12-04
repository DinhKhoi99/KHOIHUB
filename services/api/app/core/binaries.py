from __future__ import annotations

import shutil
import subprocess
import sys
from pathlib import Path
from typing import Optional

from app.core.config import get_config


def _first_existing(candidates: list[Path | str | None]) -> Optional[Path]:
    for item in candidates:
        if not item:
            continue
        p = Path(item)
        if p.is_file():
            return p.resolve()
    return None


def find_ffmpeg() -> Optional[Path]:
    cfg = get_config()
    which_path = shutil.which("ffmpeg")
    return _first_existing(
        [
            cfg.ffmpeg_path or None,
            cfg.tools_ffmpeg_bin_dir / "ffmpeg.exe",
            cfg.tools_ffmpeg_bin_dir / "ffmpeg",
            which_path,
        ]
    )


def find_ffprobe() -> Optional[Path]:
    cfg = get_config()
    which_path = shutil.which("ffprobe")
    return _first_existing(
        [
            cfg.ffprobe_path or None,
            cfg.tools_ffmpeg_bin_dir / "ffprobe.exe",
            cfg.tools_ffmpeg_bin_dir / "ffprobe",
            which_path,
        ]
    )


def find_deno() -> Optional[Path]:
    cfg = get_config()
    which_path = shutil.which("deno")
    return _first_existing(
        [
            cfg.deno_path or None,
            which_path,
            "/usr/local/bin/deno",
        ]
    )


def find_node() -> Optional[Path]:
    cfg = get_config()
    which_path = shutil.which("node")
    return _first_existing(
        [
            cfg.node_path or None,
            which_path,
            r"D:\app\nodejs\node.exe",
            r"C:\Program Files\nodejs\node.exe",
            r"C:\Program Files (x86)\nodejs\node.exe",
        ]
    )


def find_ytdlp_executable() -> Optional[Path]:
    venv_dir = Path(sys.executable).parent
    which_path = shutil.which("yt-dlp")
    return _first_existing(
        [
            venv_dir / "yt-dlp.exe",
            venv_dir / "yt-dlp",
            which_path,
        ]
    )


def read_command_version(cmd: list[str], timeout: float = 5.0) -> Optional[str]:
    try:
        completed = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            timeout=timeout,
            check=False,
        )
        output = (completed.stdout or completed.stderr or "").strip()
        if not output:
            return None
        return output.splitlines()[0].strip()
    except Exception:
        return None


def get_ytdlp_version() -> Optional[str]:
    try:
        import yt_dlp.version  # type: ignore

        return str(yt_dlp.version.__version__)
    except Exception:
        exe = find_ytdlp_executable()
        if exe:
            return read_command_version([str(exe), "--version"])
        return None


def get_ffmpeg_version() -> Optional[str]:
    exe = find_ffmpeg()
    if not exe:
        return None
    return read_command_version([str(exe), "-version"])


def get_ffprobe_version() -> Optional[str]:
    exe = find_ffprobe()
    if not exe:
        return None
    return read_command_version([str(exe), "-version"])


def get_node_version() -> Optional[str]:
    exe = find_node()
    if not exe:
        return None
    return read_command_version([str(exe), "-v"])
