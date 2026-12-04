<#
.SYNOPSIS
  KHOIHUB — Safely update yt-dlp inside the workspace Python venv.
  Refuses to update if any download job is currently active.
#>
$ErrorActionPreference = 'Stop'
$RootDir = Split-Path -Parent $PSScriptRoot
$venvPy = Join-Path $RootDir "services\api\.venv\Scripts\python.exe"

if (-not (Test-Path $venvPy)) {
  throw "Python venv not found. Run .\scripts\setup.ps1 first."
}

# Check if KHOIHUB backend is running and has active jobs
try {
  $health = Invoke-RestMethod -Uri "http://127.0.0.1:8000/api/v1/health" -TimeoutSec 2
  if ($health.active_jobs -gt 0) {
    Write-Host "[BLOCKED] $($health.active_jobs) download job(s) are currently active." -ForegroundColor Yellow
    Write-Host "Wait for active jobs to finish or cancel them before updating yt-dlp." -ForegroundColor Yellow
    exit 1
  }
} catch {
  # Backend not running locally; safe to proceed
}

$beforeVer = & $venvPy -c "import yt_dlp.version; print(yt_dlp.version.__version__)" 2>$null
Write-Host "Current yt-dlp version: $beforeVer" -ForegroundColor Cyan
Write-Host "Upgrading yt-dlp[default]..." -ForegroundColor Cyan
& $venvPy -m pip install --upgrade "yt-dlp[default]"
$afterVer = & $venvPy -c "import yt_dlp.version; print(yt_dlp.version.__version__)" 2>$null
Write-Host "Updated yt-dlp version: $afterVer" -ForegroundColor Green
Write-Host "Reminder: if backend was running, restart via .\scripts\stop.ps1 && .\scripts\start.ps1." -ForegroundColor Gray
