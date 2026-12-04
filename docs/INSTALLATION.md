# KHOIHUB Installation & Mobile Access Guide (Windows 10/11)

## Prerequisites
- **Windows 10 / 11 (64-bit)**
- **Node.js** (`v20+`, verified on `v26.14.0` at `D:\app\nodejs`)
- **Python** (`3.11+`, verified on `3.12.10` with `venv`)
- **Git**
- **FFmpeg & FFprobe:** Automatically provisioned portably inside `D:\app\TienLoi\KHOIHUB\tools\ffmpeg\bin` by `scripts\setup.ps1` (or auto-detected from system `PATH`).

## Automated Installation
```powershell
cd D:\app\TienLoi\KHOIHUB
.\scripts\setup.ps1
```

## Starting & Stopping KHOIHUB
- **Local PC Only (Default):**
  ```powershell
  .\scripts\start.ps1
  ```
  Open `http://localhost:3000`.

- **Stop Cleanly:**
  ```powershell
  .\scripts\stop.ps1
  ```

## Accessing KHOIHUB from Android / iPhone over Wi-Fi LAN
1. Ensure your phone and Windows PC are connected to the **same Wi-Fi network**.
2. On the PC (`http://localhost:3000/settings`):
   - Enable **LAN Access**.
   - Set a strong **LAN Access Password** (or copy the auto-generated Access Token).
   - Click **Save Changes**.
3. Restart KHOIHUB in LAN mode:
   ```powershell
   .\scripts\stop.ps1
   .\scripts\start.ps1 -Lan
   ```
4. If Windows Defender Firewall prompts, allow inbound connections on **Private networks only** for TCP ports `3000` and `8000` (never Public networks).
5. Scan the QR code shown in Settings / System Information, or open `http://<YOUR_PC_LAN_IP>:3000` (e.g. `http://192.168.1.6:3000`) on your phone and enter your LAN password.
6. When downloading a video from your phone:
   - The video is downloaded and verified on your PC (`D:\app\TienLoi\KHOIHUB\storage\downloads`).
   - Tap **Download to Device** to stream the verified video directly into your phone's Downloads/Files folder.
   - **iOS Safari note:** Tap **Download**, open the Safari Downloads icon, then choose **Save to Files** or **Share → Save Video** (for MP4-compatible streams).

## Optional Local HTTPS for Full Mobile PWA Installation over LAN
Modern browsers (Chrome Android & Safari iOS) allow PWA installation over `http://localhost`, but **require HTTPS** for Service Workers and "Install App" prompts on LAN IP addresses.

To enable trusted local HTTPS on your LAN:
1. Install [`mkcert`](https://github.com/FiloSottile/mkcert) (`winget install FiloSottile.mkcert`) and run `mkcert -install`.
2. Generate a local LAN certificate: `mkcert 192.168.1.6 localhost 127.0.0.1`.
3. Install the generated root CA (`rootCA.pem`) on your phone (Android: Settings → Security → Install CA certificate; iPhone: AirDrop/download profile → Settings → General → VPN & Device Management + Certificate Trust Settings).
4. Place a lightweight local reverse proxy such as **Caddy** (`https://192.168.1.6:3443` → `127.0.0.1:3000` and `https://192.168.1.6:8443` → `127.0.0.1:8000`) using the `mkcert` certificate.
