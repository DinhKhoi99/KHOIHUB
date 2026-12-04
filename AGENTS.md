# AGENTS.md — KHOIHUB Engineering Rules for Antigravity

These mandatory principles govern all future sessions working inside `D:\app\TienLoi\KHOIHUB`.

## 1. Architectural Integrity
- **Do not change the project root** (`D:\app\TienLoi\KHOIHUB`) or default downloads location (`D:\app\TienLoi\KHOIHUB\storage\downloads`).
- **Preserve the Modular Monolith / Monorepo architecture**:
  - `apps/web` hosts the unified KHOIHUB shell and module routes (`/`, `/stream`, future `/convert`, `/image`, `/files`, `/tools`, `/media`).
  - `packages/ui`, `packages/shared`, and `packages/config` hold shared Design System primitives, Theme Engine, module registry, formatters, and configuration. **Never duplicate UI or utility code across modules.**
  - `services/api/app` maintains strict layer separation (`api`, `core`, `database`, `models`, `schemas`, `adapters`, `services`, `workers`, `utils`).
- Heavy download or FFmpeg operations must **never** execute directly on FastAPI's async event loop. Keep them inside `app/workers/`.

## 2. Visual & UX Consistency (KHOIHUB Liquid Glass)
- Maintain the unified **KHOIHUB Liquid Glass** design system across Dark Mode, Light Mode, and System auto-detection.
- Never sacrifice text contrast or legibility for blur or gradients.
- Never ship fake or non-functional buttons. Future ecosystem modules must remain clearly marked `Coming Soon` until genuinely implemented.
- Every UI change must remain responsive across Windows Desktop, Android, and iPhone/iPad.

## 3. Video Quality & Media Integrity
- Default to **Preserve Original Streams** (`-c copy` lossless muxing via FFmpeg).
- Never upscale, cap FPS at 30/60, interpolate fake frames, or silently re-encode video/audio streams.
- Never fabricate metadata values—display `N/A` when not reported by the extractor or FFprobe.
- Never mark a download job `completed` until FFprobe confirms the output file is readable and non-empty.
- Never claim downloaded platform streams are identical to the uploader's raw source file.

## 4. Security & User Data Safety
- **Never delete user downloads or database data** without explicit confirmation.
- Keep localhost-only binding as the default. LAN access must always require authentication and restrict clients to private RFC1918 networks.
- Maintain SSRF protection, path traversal guards (`safe_resolve_under`), Windows filename sanitization, no `shell=True` subprocesses, and secret redaction in logs.
- Never add DRM, paywall, privacy, or account-authentication bypasses.

## 5. Testing & Documentation Discipline
- Run backend tests (`services\api\.venv\Scripts\pytest.exe`) and frontend tests/build (`npm run test:web` & `npm run build:web`) after every meaningful change.
- Automated tests must use deterministic local fixtures (e.g., FFmpeg-synthesized media), never relying on external third-party URLs staying online.
- Update `docs/API.md`, `docs/ARCHITECTURE.md`, and `README.md` whenever endpoints, settings, or modules change.
