<#
.SYNOPSIS
  KHOIHUB — Safely stop only processes launched by KHOIHUB (never touches other system apps).
#>
$ErrorActionPreference = 'Continue'
$RootDir = Split-Path -Parent $PSScriptRoot
$PidsFile = Join-Path $RootDir "storage\logs\pids.json"

if (-not (Test-Path $PidsFile)) {
  Write-Host "No active KHOIHUB PID record found ($PidsFile)." -ForegroundColor Yellow
  exit 0
}

try {
  $data = Get-Content -Path $PidsFile -Raw | ConvertFrom-Json
} catch {
  Write-Host "PID file unreadable; removing stale file." -ForegroundColor Yellow
  Remove-Item $PidsFile -Force -ErrorAction SilentlyContinue
  exit 0
}

function Stop-ProcessTreeSafe([int]$TargetPid, [string]$Label) {
  if ($TargetPid -le 0) { return }
  $proc = Get-Process -Id $TargetPid -ErrorAction SilentlyContinue
  if (-not $proc) {
    Write-Host "[INFO] $Label (PID $TargetPid) is already stopped." -ForegroundColor DarkGray
    return
  }
  Write-Host "[STOP] Stopping $Label (PID $TargetPid)..." -ForegroundColor Cyan
  & taskkill.exe /F /T /PID $TargetPid 2>$null | Out-Null
  Write-Host "[OK]   $Label stopped." -ForegroundColor Green
}

Stop-ProcessTreeSafe $data.frontend_pid "KHOIHUB Frontend"
Stop-ProcessTreeSafe $data.backend_pid "KHOIHUB Backend"

Remove-Item $PidsFile -Force -ErrorAction SilentlyContinue
Write-Host "KHOIHUB stopped cleanly." -ForegroundColor Green
