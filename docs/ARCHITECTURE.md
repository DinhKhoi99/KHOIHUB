# KHOIHUB Architecture

## Modular Monolith / Monorepo Layout

KHOIHUB is structured so future personal applications (`CONVERT`, `IMAGE`, `FILES`, `TOOLS`, `MEDIA`) reuse the exact same shell, design system, theme engine, settings store, and API patterns without duplicating code.

```text
D:\app\TienLoi\KHOIHUB\
├── apps/web/              # Next.js 16 App Router (React 19 + TypeScript + Tailwind v4 + Framer Motion)
├── packages/
│   ├── config/            # Brand identity, default ports, routes
│   ├── shared/            # Ecosystem registry, formatters, URL detection, VI/EN i18n
│   └── ui/                # KHOIHUB Liquid Glass components, SVG refraction filters, Logo, Theme Engine
├── services/api/          # FastAPI backend (Python 3.12 + SQLAlchemy + SQLite WAL)
│   └── app/
│       ├── api/v1/        # Versioned REST, SSE (/events), Range-capable chunked file streaming, LAN auth
│       ├── core/          # Config, binary discovery, secret-redacting logger, SSRF/path/token security
│       ├── database/      # SQLite WAL engine & session lifecycle
│       ├── models/        # DownloadJob, AnalyzedVideo, AppSettingRecord, EngineUpdateLog
│       ├── schemas/       # Strict Pydantic v2 validation schemas
│       ├── adapters/      # ytdlp_adapter (Node.js EJS runtime) & ffmpeg_adapter (stream copy + FFprobe)
│       ├── services/      # quality_engine, analyzer_service, download_service, settings, storage, system
│       └── workers/       # DownloadWorkerManager (isolated subprocesses) + thread-safe SSE EventBus
├── storage/               # downloads/, temp/, thumbnails/, database/, logs/
├── tools/ffmpeg/bin/      # Portable workspace-local FFmpeg & FFprobe binaries
└── scripts/               # PowerShell lifecycle scripts
```

## Video Processing Pipeline

1. **URL Validation & SSRF Guard:** Validates scheme (`http/https`), blocks loopback/private/link-local targets and raw IPs, enforces supported platform domains (`YouTube`, `Facebook`, `TikTok`).
2. **Metadata Extraction (`ytdlp_adapter`):** Runs `yt-dlp` off the async event loop with `--js-runtimes node` and `ejs:github` so YouTube 4K/8K DASH streams are exposed accurately.
3. **Quality Selection Engine (`quality_engine`):** Computes multi-factor scores across pixel area, native FPS, HDR/bit-depth, codec efficiency (`AV1 > VP9 > HEVC > H.264`), bitrate, non-DRC audio preference, and container compatibility (`auto`, `mkv`, `mp4`, `webm`).
4. **Isolated Subprocess Worker (`download_worker`):** Runs `python -m yt_dlp` in managed subprocesses with machine-readable `--progress-template`, merges via FFmpeg `-c copy` (never re-encoding automatically), and publishes real-time updates to SQLite + SSE subscribers.
5. **Mandatory FFprobe Verification (`ffmpeg_adapter`):** Inspects the resulting output file before moving it into `storage/downloads/` and marking the job `completed`. Interrupted jobs on backend restart are safely marked `failed` for clean retry.
6. **Zero-RAM File Streaming (`GET /api/v1/downloads/{job_id}/file`):** Streams output files in 1 MiB async chunks with full HTTP `Range` (`206 Partial Content`) support for desktop and mobile downloads.
