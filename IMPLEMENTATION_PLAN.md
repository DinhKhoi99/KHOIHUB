# KHOIHUB — Implementation Plan

## 1. Overview & Goals

Build **KHOIHUB**, a modular personal software ecosystem running locally on Windows 11 with optional authenticated LAN access for Android/iOS mobile devices, launching with its first production module: **KHOIHUB STREAM — Ultimate Video Downloader**.

- **Project Root:** `D:\app\TienLoi\KHOIHUB`
- **Downloads Storage:** `D:\app\TienLoi\KHOIHUB\storage\downloads`
- **Design Language:** **KHOIHUB Liquid Glass (OS27 Inspired)** — layered refractive translucency, curved glass specular rims, optical SVG displacement refraction (with smooth CSS fallback), floating capsule navigation & live-activity pill, crisp Dark & Light themes with automatic system theme detection.

---

## 2. Technology Stack & Pinned Dependency Strategy

### Frontend (`apps/web` + `packages/*`)
- **Runtime:** Node.js `v26.14.0`, npm `11.21.3`
- **Framework:** Next.js `16.5.0` (App Router), React `19.3.1`, TypeScript `5.9.x`
- **Styling & Motion:** Tailwind CSS `4.3.5`, Framer Motion `14.14.0`, Lucide React `1.86.0`, Radix UI primitives (`@radix-ui/react-tabs`, `@radix-ui/react-dialog`, `@radix-ui/react-switch`, `@radix-ui/react-select`, `@radix-ui/react-tooltip`)
- **Dependency Pinning:** Exact versions in `package.json` + committed `package-lock.json`

### Backend (`services/api`)
- **Runtime:** Python `3.12.10` in isolated venv (`services/api/.venv`)
- **Framework:** FastAPI, Uvicorn, Pydantic v2, SQLAlchemy 2.x, SQLite (WAL mode)
- **Media & Download Engine:**
  - `yt-dlp[default]` (`2026.11.23`, includes `yt-dlp-ejs` for YouTube JS challenges using installed Node.js `v26.14.0`)
  - Portable workspace-local **FFmpeg & FFprobe** (`tools/ffmpeg/bin/`, auto-detected alongside system PATH)
- **Testing:** `pytest`, `httpx`, real FFmpeg-synthesized test fixtures (no flaky third-party URLs in automated tests)
- **Dependency Pinning:** Pinned `requirements.txt` and `requirements-dev.txt`

---

## 3. Architecture & Directory Blueprint

```text
D:\app\TienLoi\KHOIHUB\
├── apps/web/                 # Next.js App Router frontend
│   ├── app/                  # Routes: / (Hub), /stream, /stream/manager, /stream/history, /settings, /system, /offline
│   ├── components/           # Layout, Hub, and Stream feature components
│   ├── hooks/                # SSE live progress, settings, jobs, system status, recent apps
│   ├── services/             # Typed API client (REST, SSE, Range-capable download links, LAN auth)
│   ├── types/                # Shared TypeScript interfaces
│   └── public/               # PWA manifest, Service Worker, SVG & PNG app icons
├── packages/
│   ├── ui/                   # Shared Liquid Glass component library, SVG refraction filters, Logo, Theme Engine
│   ├── shared/               # Module registry, formatters, URL platform detector, VI/EN translations
│   └── config/               # Brand tokens, default URLs, storage limits, app metadata
├── services/api/
│   ├── app/
│   │   ├── api/v1/           # analyze, formats, downloads, history, settings, health, system, events (SSE), auth
│   │   ├── core/             # config, security (SSRF, Path Traversal, LAN IP/Token auth), redacting logger, binaries
│   │   ├── database/         # SQLAlchemy SQLite engine + session + migrations/init
│   │   ├── models/           # DownloadJob, AnalyzedVideo, AppSetting, EngineUpdateLog
│   │   ├── schemas/          # Strict Pydantic v2 contracts
│   │   ├── adapters/         # ytdlp_adapter (Node EJS runtime), ffmpeg_adapter (stream copy + ffprobe verification)
│   │   ├── services/         # quality_engine, analyzer_service, download_service, settings_service, storage_service, system_service
│   │   ├── workers/          # Isolated subprocess worker manager + SSE event broadcaster + restart recovery
│   │   └── utils/            # URL sanitizer, Windows safe filename builder, LAN IP detector
│   └── tests/                # Full automated backend & integration test suite
├── storage/                  # downloads/, temp/, thumbnails/, database/, logs/
├── tools/ffmpeg/             # Workspace-local portable FFmpeg + FFprobe binaries
├── scripts/                  # setup.ps1, start.ps1, stop.ps1, check_environment.ps1, update_engine.ps1
├── docs/                     # ARCHITECTURE.md, INSTALLATION.md, API.md, SECURITY.md, TROUBLESHOOTING.md
├── ENVIRONMENT_REPORT.md
├── IMPLEMENTATION_PLAN.md
├── AGENTS.md
├── README.md
├── .env.example
└── .gitignore
```

---

## 4. Key Engineering Decisions

1. **Zero Quality Loss Policy:**
   - Default `preserve_original_streams = True`. Never resize, upscale, interpolate FPS, cap FPS at 30/60, or auto-re-encode.
   - Always prefer FFmpeg `-c copy` stream muxing. Auto-select `mkv` when video/audio codecs cannot be losslessly muxed into `mp4`, and explicitly warn the user if a manual container choice conflicts with selected codecs.
   - Clearly distinguish *Original Uploaded Source* vs. *Best Available Platform Stream* vs. *Processed Output* in the UI.
   - Display `N/A` for any technical field not reported by the extractor or FFprobe—never fabricate values.
2. **Real Subprocess Worker & Crash Recovery:**
   - Heavy downloads and FFmpeg merges run in managed OS subprocesses outside FastAPI's event loop, capped by configurable `max_concurrent_downloads` (default `2`).
   - Cancellation kills the subprocess tree cleanly and removes job temp files.
   - Startup recovery detects interrupted jobs from previous runs and transitions them safely without marking incomplete files as `completed`.
3. **True Streamed File Delivery & LAN Access Security:**
   - Frontend communicates directly with the API host matching `window.location.hostname` (e.g. `127.0.0.1:8000` locally or `<LAN_IP>:8000` when LAN mode is active) so large 4K/8K files stream directly via HTTP `Range` chunks without buffering in Next.js or loading into RAM.
   - Default binding is local-only (`127.0.0.1`). Enabling LAN access requires an access password/token, restricts clients to RFC1918 private networks, redacts all secrets from logs, and applies strict CORS.
   - SSRF protection blocks private/loopback/link-local hostnames and non-HTTP(S) schemes in analyzed URLs, and strictly allows supported target domains (YouTube, Facebook, TikTok).
4. **PWA & Mobile Honesty:**
   - Full Web App Manifest, icons, offline page, and mobile-first responsive Liquid Glass floating dock.
   - Clearly documents HTTPS requirement for Service Worker / PWA installation over LAN and provides step-by-step local HTTPS setup instructions (`mkcert` / Caddy reverse proxy) in `docs/INSTALLATION.md` and `docs/SECURITY.md`.

---

## 5. Phased Execution Checklist

- [x] **Phase 1 — Inspection:** Environment verified, `ENVIRONMENT_REPORT.md` created.
- [x] **Phase 2 — Planning:** `IMPLEMENTATION_PLAN.md` finalized.
- [x] **Phase 3 — Foundation:** Directory scaffold, portable FFmpeg/FFprobe, Python venv, Next.js + Liquid Glass packages.
- [x] **Phase 4 — Backend:** FastAPI layered backend, SQLite models, security guards, Settings, Health, System Info.
- [x] **Phase 5 — Stream Engine:** `yt-dlp` adapter (with Node.js EJS runtime), Quality Selection Engine (5 modes), Worker Manager, FFmpeg stream-copy muxing, FFprobe verification, SSE progress.
- [x] **Phase 6 — Liquid Glass UI & Hub:** Custom SVG Logo, Refractive Liquid Glass surfaces, Dark/Light/System themes, Hub Launcher, Mobile Floating Dock, Live Activity Pill, PWA.
- [x] **Phase 7 — Stream Frontend & Integration:** URL Analyzer, Preview Card, 5-tab Quality Selector, Manual Format Table, Download Manager, History, Settings, System Info & Engine Updater.
- [x] **Phase 8 — Security Hardening:** SSRF, Path Traversal, Command Injection, LAN Private-Net & Auth Token enforcement, secret redaction.
- [x] **Phase 9 — Testing:** Automated backend/integration `pytest` suite (with real FFmpeg test media), frontend build & tests, real live 4K YouTube analysis & download verification.
- [x] **Phase 10 — Delivery:** PowerShell scripts, `AGENTS.md`, `README.md`, `docs/*`, live app startup & final handover report.
