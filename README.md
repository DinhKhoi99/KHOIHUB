# KHOIHUB — Personal Digital Ecosystem

> **"One Ecosystem. Unlimited Possibilities."**

**KHOIHUB** is a modular personal software platform running locally on Windows 10/11 with optional authenticated Wi-Fi LAN access for Android and iPhone/iPad browsers.

Its first production module is **KHOIHUB STREAM — Ultimate Video Downloader**, powered by `yt-dlp` (with Node.js EJS runtime for YouTube 4K/DASH streams), lossless `FFmpeg` stream-copy muxing (`-c copy`), and `FFprobe` post-download verification.

- **Project Root:** `D:\app\TienLoi\KHOIHUB`
- **Default Video Storage:** `D:\app\TienLoi\KHOIHUB\storage\downloads`
- **Design System:** KHOIHUB Liquid Glass (Dark Mode, Light Mode, Auto System Theme)

---

## Key Features

- **KHOIHUB Hub (`/`):** Central launcher with search, recently used apps, live system pulse, theme switcher, and modular roadmap (`STREAM` active; `CONVERT`, `IMAGE`, `FILES`, `TOOLS`, `MEDIA` marked *Coming Soon*).
- **KHOIHUB STREAM (`/stream`):**
  - Supports YouTube, Facebook, and TikTok public content you have rights to save.
  - Real format inspection up to **4K / 8K**, **60 / 120+ FPS**, and **HDR** — displaying exact extracted metrics (`N/A` if unavailable, zero fabricated specs).
  - **5 Quality Modes:** `MAX QUALITY`, `MAX RESOLUTION`, `MAX FPS`, `BALANCED`, and `MANUAL` (full video/audio format picker + container compatibility engine).
  - **Lossless Preservation:** Uses `FFmpeg -c copy` stream copy by default (auto-selects `MKV` when codecs cannot be losslessly muxed into `MP4`) and verifies every completed file with `FFprobe`.
- **Download Manager (`/stream/manager`) & History (`/stream/history`):** Real-time Server-Sent Events (SSE) progress, speed, ETA, cancel/retry/delete, Range-capable chunked file downloads to PC/phone, and searchable history.
- **Settings (`/settings`) & System Information (`/system`):** Concurrency control, storage directory, Liquid Glass theme, VI/EN language, authenticated LAN Wi-Fi access with QR code, and safe `yt-dlp` engine updater (blocked while jobs are running).

---

## Quick Start (Windows PowerShell)

```powershell
cd D:\app\TienLoi\KHOIHUB

# 1. Inspect environment
.\scripts\check_environment.ps1

# 2. Setup dependencies & build (idempotent)
.\scripts\setup.ps1

# 3. Start KHOIHUB (Local PC only by default)
.\scripts\start.ps1

# Optional: Start with Wi-Fi LAN enabled (after enabling LAN Access & password in Settings)
.\scripts\start.ps1 -Lan

# 4. Stop only KHOIHUB processes cleanly
.\scripts\stop.ps1

# 5. Safely update yt-dlp when no downloads are active
.\scripts\update_engine.ps1
```

### Default Access URLs
- **PC Web UI:** `http://localhost:3000`
- **PC KHOIHUB STREAM:** `http://localhost:3000/stream`
- **Backend OpenAPI Docs:** `http://127.0.0.1:8000/docs`

---

## Documentation
- [ARCHITECTURE.md](docs/ARCHITECTURE.md)
- [INSTALLATION.md](docs/INSTALLATION.md)
- [CLOUD_DEPLOY.md](docs/CLOUD_DEPLOY.md) (Deploy 0 đồng lên Render Free + Vercel)
- [API.md](docs/API.md)
- [SECURITY.md](docs/SECURITY.md)
- [TROUBLESHOOTING.md](docs/TROUBLESHOOTING.md)
- [ENVIRONMENT_REPORT.md](ENVIRONMENT_REPORT.md)
- [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md)
- [AGENTS.md](AGENTS.md)
