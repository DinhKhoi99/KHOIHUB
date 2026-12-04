# KHOIHUB API Reference (`/api/v1`)

Interactive OpenAPI documentation is served live at `http://127.0.0.1:8000/docs` (Swagger UI) and `/api/v1/openapi.json`.

## Endpoints

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | Public | Backend, SQLite, yt-dlp, FFmpeg, FFprobe health and active job count |
| `GET` | `/api/v1/auth/status` | Private/Local | Returns client locality, LAN flag, and current authentication status |
| `POST` | `/api/v1/auth/login` | Private/Local | Verifies LAN secret and sets `HttpOnly` `khoihub_session` cookie |
| `POST` | `/api/v1/auth/logout` | Any | Clears session cookie |
| `POST` | `/api/v1/analyze` | Required | Validates URL (SSRF + platform allowlist), extracts all real formats & 5 recommendations |
| `GET` | `/api/v1/formats/{video_id}` | Required | Retrieves cached format list and quality recommendations |
| `POST` | `/api/v1/downloads` | Required | Creates a persistent download job and schedules background worker |
| `GET` | `/api/v1/downloads` | Required | Lists jobs with optional `status`, `platform`, `search`, `limit`, `offset` |
| `GET` | `/api/v1/downloads/{job_id}` | Required | Gets full state and verified FFprobe metadata for a single job |
| `POST` | `/api/v1/downloads/{job_id}/cancel` | Required | Safely terminates subprocess tree, cleans temp dir, marks `cancelled` |
| `POST` | `/api/v1/downloads/{job_id}/retry` | Required | Resets a failed/cancelled job and re-enqueues it |
| `DELETE` | `/api/v1/downloads/{job_id}` | Required | Deletes job record (optional `?delete_file=true`) |
| `POST` | `/api/v1/downloads/{job_id}/open` | Local PC Only | Reveals verified output file in Windows Explorer |
| `GET` | `/api/v1/downloads/{job_id}/file` | Required | Streams verified output file in 1 MiB chunks with HTTP `Range` support |
| `GET` | `/api/v1/history` | Required | Lists download history with search and filters |
| `DELETE` | `/api/v1/history` | Required | Clears completed/failed/cancelled history entries |
| `GET` | `/api/v1/settings` | Required | Reads persisted settings (never exposes credential hash) |
| `PUT` | `/api/v1/settings` | Required | Updates settings; enforces access secret when enabling LAN Access |
| `GET` | `/api/v1/system/info` | Required | Returns versions, paths, disk stats, LAN IPs, and PWA notice |
| `POST` | `/api/v1/system/update-engine` | Local PC Only | Checks (`?check_only=true`) or upgrades `yt-dlp` (blocked if jobs are active) |
| `GET` | `/api/v1/events` | Required | Server-Sent Events stream (`connected`, `job_update`) |
