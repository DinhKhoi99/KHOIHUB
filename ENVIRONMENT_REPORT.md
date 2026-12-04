# KHOIHUB — Windows Environment Inspection Report

- **Generated At:** 2026-12-03 (Local Time)
- **Operating System:** Microsoft Windows 11 Home Single Language (64-bit, Build `10.0.26300`)
- **Project Root (Mandatory):** `D:\app\TienLoi\KHOIHUB`
- **Default Downloads Directory:** `D:\app\TienLoi\KHOIHUB\storage\downloads`
- **Local LAN IPv4 (Wi-Fi):** `192.168.1.6`

---

## 1. Drive D: & Write Permissions

| Path | Exists | Write Permission | Notes |
| --- | --- | --- | --- |
| `D:\` | Yes | Writable | Used: `193.36 GB` / Free: `62.48 GB` (`67,092,324,352` bytes) — plenty of space for dependencies & 4K downloads |
| `D:\app` | Yes | Writable | Contains existing user applications (untouched) |
| `D:\app\KHOIHUB` | No | N/A | Mentioned in checklist template; NOT created because Master Prompt & user explicitly designated `D:\app\TienLoi\KHOIHUB` |
| `D:\app\TienLoi\KHOIHUB` | Yes (Empty) | **Verified Writable** | Temporary write/delete probe succeeded; no pre-existing files to overwrite |

---

## 2. Installed vs. Missing Components

> Policy: Existing system software was **NOT** modified or uninstalled, and no existing data was deleted.

| Component | Status | Version | Location / Notes |
| --- | --- | --- | --- |
| **Node.js** | Installed | `v26.14.0` | `D:\app\nodejs\node.exe` (present in Machine `PATH`; scripts refresh `PATH` automatically so old terminals find it) |
| **npm** | Installed | `11.21.3` | `D:\app\nodejs\npm.ps1` |
| **Python** | Installed | `3.12.10` | `C:\Users\Thin 15\AppData\Local\Microsoft\WindowsApps\python.exe` (`venv` module verified) |
| **pip** | Installed | `25.3` | Bundled with Python 3.12 |
| **Git** | Installed | `2.56.1.windows.2` | `D:\app\Git\Git\cmd\git.exe` |
| **winget** | Installed | System | Available if user prefers system-wide installation later |
| **FFmpeg** | **Missing (System)** | N/A | Required for lossless stream-copy muxing (`video + audio`). Will be provisioned **portably inside workspace** at `D:\app\TienLoi\KHOIHUB\tools\ffmpeg\bin\ffmpeg.exe` (zero changes to OS/system PATH). |
| **FFprobe** | **Missing (System)** | N/A | Required for real post-download media verification. Bundled with portable FFmpeg at `D:\app\TienLoi\KHOIHUB\tools\ffmpeg\bin\ffprobe.exe`. |
| **yt-dlp** | **Missing (System)** | N/A | Required video extraction/download engine. Will be installed & pinned inside `services\api\.venv` as `yt-dlp[default]` (includes `yt-dlp-ejs`) configured to use the installed Node.js `v26.14.0` runtime for YouTube 4K/DASH JS challenges. |

---

## 3. Network Ports Availability

| Port | Purpose | Protocol | Status |
| --- | --- | --- | --- |
| `3000` | KHOIHUB Frontend (Next.js) | TCP | **Available (Free)** |
| `8000` | KHOIHUB Backend (FastAPI) | TCP | **Available (Free)** |
| `3001`, `4000`, `5000`, `5173`, `8080` | Alternate / Auxiliary | TCP | **Available (Free)** |

> Only an unrelated outbound UDP socket targeting port `8000` was observed; TCP listening sockets on `127.0.0.1:8000`, `0.0.0.0:8000`, `127.0.0.1:3000`, and `0.0.0.0:3000` are completely free.

---

## 4. Minimal Recommended Installations (Workspace-Scoped Only)

To keep the host Windows installation clean while enabling 100% real functionality immediately:

1. **Workspace-local Python Virtual Environment** (`D:\app\TienLoi\KHOIHUB\services\api\.venv`) with pinned `requirements.txt` (FastAPI, Uvicorn, SQLAlchemy, Pydantic, `yt-dlp[default]`, httpx, pytest).
2. **Workspace-local Portable FFmpeg & FFprobe** (`D:\app\TienLoi\KHOIHUB\tools\ffmpeg\bin\`) downloaded from official Windows builds (no system registry/PATH changes). *(Optional: user may later install globally via `winget install Gyan.FFmpeg` if desired; KHOIHUB auto-detects both workspace-local and system PATH binaries.)*
3. **Workspace-local Node Dependencies** (`D:\app\TienLoi\KHOIHUB\apps\web\node_modules`) with `package-lock.json` pinned.

---

## 5. Readiness Verdict

**READY FOR FULL IMPLEMENTATION.** All core runtimes (Node.js `v26.14.0`, npm `11.21.3`, Python `3.12.10`, pip `25.3`, Git `2.56.1`) and disk/port requirements are satisfied. Proceeding directly to Phase 2 (`IMPLEMENTATION_PLAN.md`) and full KHOIHUB + KHOIHUB STREAM deployment inside `D:\app\TienLoi\KHOIHUB`.
