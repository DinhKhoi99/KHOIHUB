# KHOIHUB Troubleshooting Guide

## 1. YouTube only shows 360p or fails signature extraction
- YouTube requires a JavaScript runtime + `yt-dlp-ejs` to decode high-resolution DASH streams (1080p/4K/8K).
- KHOIHUB automatically configures `--js-runtimes node:<path>` and `--remote-components ejs:github`.
- Verify on `/system` that **Node.js** (`D:\app\nodejs\node.exe`) is detected and `yt-dlp` is up to date. Run `.\scripts\update_engine.ps1` if YouTube recently changed its player script.

## 2. "FFmpeg / FFprobe binary not found"
- Run `.\scripts\setup.ps1` to automatically download portable `ffmpeg.exe` and `ffprobe.exe` into `D:\app\TienLoi\KHOIHUB\tools\ffmpeg\bin\`, or install globally via `winget install Gyan.FFmpeg`.

## 3. Phone cannot reach `http://<LAN_IP>:3000`
1. Confirm **LAN Access** is enabled in Settings and an Access Password/Token is set.
2. Restart KHOIHUB with `.\scripts\stop.ps1` then `.\scripts\start.ps1 -Lan`.
3. Verify your phone and PC are on the **same Wi-Fi subnet** (no AP/client isolation enabled on router).
4. Allow TCP ports `3000` and `8000` on **Private** profile in Windows Defender Firewall.

## 4. Video downloaded as `.mkv` instead of `.mp4`
- This is intentional when **Preserve Original Streams** is enabled and the highest-quality stream uses codecs such as `VP9` + `Opus` (or `AV1` + `Opus`).
- Using `MKV` allows lossless FFmpeg stream copy (`-c copy`) with **zero quality loss** and zero slow re-encoding.
- If you specifically need native Apple QuickTime/Photos MP4 playback on iPhone, choose **BALANCED** or **MANUAL** with an `avc1` (H.264) video stream + `mp4a` (AAC) audio stream and container `MP4`.

## 5. Ports 3000 or 8000 already in use
- Run `.\scripts\stop.ps1` first to stop any previous KHOIHUB session.
- Run `.\scripts\check_environment.ps1` to see which PID is listening on ports 3000 or 8000.
