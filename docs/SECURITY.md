# KHOIHUB Security Model

## Core Controls

1. **Local-First Default:**
   - By default (`.\scripts\start.ps1`), FastAPI binds strictly to `127.0.0.1:8000` and Next.js binds to `127.0.0.1:3000`.
2. **Authenticated Private-LAN-Only Expansion:**
   - Enabling `lan_access_enabled` automatically requires an access password/token (stored hashed via PBKDF2-HMAC-SHA256 with 120,000 iterations and per-secret random salt).
   - Non-loopback clients from public Internet IPs are **always rejected** (`403 Forbidden`).
   - LAN clients authenticate via `POST /api/v1/auth/login` (setting an `HttpOnly`, `SameSite=Lax` cookie) or `Authorization: Bearer` / `X-Khoihub-Token` headers.
   - Strict CORS allows only `localhost` and private RFC1918 LAN origins (`192.168.x.x`, `10.x.x.x`, `172.16-31.x.x`).
3. **SSRF & Malicious URL Prevention:**
   - Rejects non-HTTP(S) schemes (`file://`, `ftp://`, `javascript:`, etc.), embedded credentials (`user:pass@`), raw IP URLs, `localhost`/`.local`/`.internal` hostnames, and domains resolving to private/loopback/link-local IPs.
   - Enforces target platform allowlist (`YouTube`, `Facebook`, `TikTok`).
4. **Path Traversal & Arbitrary File Access Prevention:**
   - Clients can **never** pass filesystem paths to download endpoints. Files are served strictly by database `job_id` after verifying `safe_resolve_under(downloads_dir, path)`.
   - Windows Explorer reveal (`POST /downloads/{job_id}/open`) and engine updates are strictly restricted to local loopback clients.
   - All downloaded filenames pass through `sanitize_windows_filename` (removing `<>:"/\|?*`, control characters, and Windows reserved device names like `CON`, `NUL`, `AUX`, `COM1`).
5. **Command Injection Protection:**
   - All `yt-dlp`, `ffmpeg`, `ffprobe`, and `taskkill` invocations use explicit argument lists with `shell=False` (default).
6. **Secret Redaction & Ethical Boundaries:**
   - Log filters automatically scrub `Authorization`, `X-Khoihub-Token`, `token`, `password`, and `cookie` patterns.
   - KHOIHUB never requests social media passwords, never steals browser cookies, and never bypasses DRM, paywalls, or privacy restrictions.
