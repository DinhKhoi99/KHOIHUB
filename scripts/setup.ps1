<#
.SYNOPSIS
  KHOIHUB — Automated Windows Setup Script
  Creates Python venv, installs pinned backend/frontend dependencies, ensures portable FFmpeg/FFprobe,
  creates storage folders, initializes SQLite DB, and runs smoke verification.
#>
$ErrorActionPreference = 'Stop'
$RootDir = Split-Path -Parent $PSScriptRoot
$env:Path = "D:\app\nodejs;$RootDir\tools\ffmpeg\bin;" + [Environment]::GetEnvironmentVariable('Path', 'Machine') + ";" + [Environment]::GetEnvironmentVariable('Path', 'User')

Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "  KHOIHUB SETUP — $RootDir" -ForegroundColor Cyan
Write-Host "=============================================" -ForegroundColor Cyan

# 1. Verify required core runtimes
foreach ($tool in @("python", "node", "npm", "git")) {
  if (-not (Get-Command $tool -ErrorAction SilentlyContinue)) {
    throw "Required runtime '$tool' is missing. Please install it before running setup.ps1."
  }
}

# 2. Ensure storage directories
foreach ($sub in @("storage\downloads", "storage\temp", "storage\thumbnails", "storage\database", "storage\logs", "tools\ffmpeg\bin")) {
  New-Item -ItemType Directory -Path (Join-Path $RootDir $sub) -Force | Out-Null
}

# 3. Ensure FFmpeg & FFprobe (system PATH or portable workspace tools\ffmpeg\bin)
$hasFfmpeg = (Get-Command ffmpeg -ErrorAction SilentlyContinue) -or (Test-Path (Join-Path $RootDir "tools\ffmpeg\bin\ffmpeg.exe"))
$hasFfprobe = (Get-Command ffprobe -ErrorAction SilentlyContinue) -or (Test-Path (Join-Path $RootDir "tools\ffmpeg\bin\ffprobe.exe"))
if (-not ($hasFfmpeg -and $hasFfprobe)) {
  Write-Host "[SETUP] Downloading portable Windows FFmpeg & FFprobe into tools\ffmpeg\bin..." -ForegroundColor Yellow
  $rel = Invoke-RestMethod -Uri "https://api.github.com/repos/BtbN/FFmpeg-Builds/releases/latest" -Headers @{"User-Agent"="KHOIHUB"} -TimeoutSec 30
  $asset = $rel.assets | Where-Object { $_.name -match "^ffmpeg-n\d+\.\d+-latest-win64-gpl\.zip$" } | Sort-Object name -Descending | Select-Object -First 1
  if (-not $asset) {
    $asset = $rel.assets | Where-Object { $_.name -eq "ffmpeg-master-latest-win64-gpl.zip" } | Select-Object -First 1
  }
  $zipPath = Join-Path $RootDir "tools\ffmpeg\ffmpeg.zip"
  $binDir = Join-Path $RootDir "tools\ffmpeg\bin"
  & curl.exe -fL --retry 3 -o $zipPath $asset.browser_download_url
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $zip = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
  try {
    foreach ($entry in $zip.Entries) {
      if ($entry.Name -in @("ffmpeg.exe", "ffprobe.exe")) {
        [System.IO.Compression.ZipFileExtensions]::ExtractToFile($entry, (Join-Path $binDir $entry.Name), $true)
      }
    }
  } finally {
    $zip.Dispose()
  }
  Remove-Item $zipPath -Force
  Write-Host "[OK] Portable FFmpeg & FFprobe installed." -ForegroundColor Green
}

# 4. Create Python virtual environment & install pinned backend requirements
$apiDir = Join-Path $RootDir "services\api"
$venvDir = Join-Path $apiDir ".venv"
$venvPy = Join-Path $venvDir "Scripts\python.exe"
if (-not (Test-Path $venvPy)) {
  Write-Host "[SETUP] Creating Python virtual environment..." -ForegroundColor Cyan
  python -m venv $venvDir
}
Write-Host "[SETUP] Installing pinned Python backend dependencies..." -ForegroundColor Cyan
& $venvPy -m pip install --upgrade pip --quiet
& $venvPy -m pip install -r (Join-Path $apiDir "requirements-dev.txt") --quiet

# 5. Initialize SQLite database
Write-Host "[SETUP] Initializing SQLite database..." -ForegroundColor Cyan
Push-Location $apiDir
& $venvPy -c "from app.database.session import init_db; init_db(); print('Database initialized cleanly.')"
Pop-Location

# 6. Install pinned Frontend dependencies & build
Write-Host "[SETUP] Installing Frontend dependencies..." -ForegroundColor Cyan
Push-Location $RootDir
if (Test-Path (Join-Path $RootDir "package-lock.json")) {
  npm ci --no-audit --no-fund
} else {
  npm install --no-audit --no-fund
}
Write-Host "[SETUP] Building Next.js production bundle..." -ForegroundColor Cyan
npm run build:web
Pop-Location

# 7. Run final environment check
Write-Host "`n[SETUP] Running environment verification..." -ForegroundColor Cyan
& (Join-Path $PSScriptRoot "check_environment.ps1")
Write-Host "`nKHOIHUB setup complete! Run .\scripts\start.ps1 to launch." -ForegroundColor Green
