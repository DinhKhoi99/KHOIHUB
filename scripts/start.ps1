<#
.SYNOPSIS
  KHOIHUB — Start Backend (FastAPI) and Frontend (Next.js) cleanly on Windows.
.PARAMETER Lan
  Bind backend & frontend to 0.0.0.0 so devices on the same Wi-Fi LAN can connect (requires LAN Access enabled in Settings).
.PARAMETER Dev
  Run Next.js in development mode instead of the built production bundle.
#>
param(
  [switch]$Lan,
  [switch]$Dev
)

$ErrorActionPreference = 'Stop'
$RootDir = Split-Path -Parent $PSScriptRoot
$env:Path = "D:\app\nodejs;$RootDir\tools\ffmpeg\bin;" + [Environment]::GetEnvironmentVariable('Path', 'Machine') + ";" + [Environment]::GetEnvironmentVariable('Path', 'User')

$LogsDir = Join-Path $RootDir "storage\logs"
New-Item -ItemType Directory -Path $LogsDir -Force | Out-Null
$PidsFile = Join-Path $LogsDir "pids.json"

# Stop any stale KHOIHUB instance first
if (Test-Path $PidsFile) {
  & (Join-Path $PSScriptRoot "stop.ps1") | Out-Null
}

$apiDir = Join-Path $RootDir "services\api"
$venvPy = Join-Path $apiDir ".venv\Scripts\python.exe"
$webDir = Join-Path $RootDir "apps\web"
$nodeExe = (Get-Command node -ErrorAction Stop).Source

if (-not (Test-Path $venvPy)) {
  throw "Python virtual environment missing. Please run .\scripts\setup.ps1 first."
}

# Auto-detect whether LAN Access is enabled in SQLite if -Lan wasn't explicitly passed
if (-not $Lan) {
  Push-Location $apiDir
  $dbLan = & $venvPy -c "from app.database.session import init_db, get_session_factory; from app.services.settings_service import get_settings; init_db(); db = get_session_factory()(); print('1' if get_settings(db).lan_access_enabled else '0'); db.close()" 2>$null
  Pop-Location
  if ($dbLan -eq "1") {
    $Lan = $true
  }
}

$bindHost = if ($Lan) { "0.0.0.0" } else { "127.0.0.1" }
$apiPort = 8000
$webPort = 3000

$backendLog = Join-Path $LogsDir "backend.log"
$backendErr = Join-Path $LogsDir "backend.err.log"
$frontendLog = Join-Path $LogsDir "frontend.log"
$frontendErr = Join-Path $LogsDir "frontend.err.log"

Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "  STARTING KHOIHUB ECOSYSTEM" -ForegroundColor Cyan
Write-Host "  Mode: $(if ($Lan) { 'PC + Authenticated Wi-Fi LAN' } else { 'Local PC Only (127.0.0.1)' })" -ForegroundColor Gray
Write-Host "=============================================" -ForegroundColor Cyan

# Start FastAPI Backend
Write-Host "[1/2] Starting KHOIHUB Backend API on ${bindHost}:${apiPort}..." -ForegroundColor Cyan
$backendProc = Start-Process -FilePath $venvPy `
  -ArgumentList @("-m", "uvicorn", "app.main:app", "--host", $bindHost, "--port", "$apiPort") `
  -WorkingDirectory $apiDir `
  -RedirectStandardOutput $backendLog `
  -RedirectStandardError $backendErr `
  -WindowStyle Hidden `
  -PassThru

# Wait for backend health
$backendReady = $false
for ($i = 0; $i -lt 30; $i++) {
  Start-Sleep -Milliseconds 500
  try {
    $h = Invoke-RestMethod -Uri "http://127.0.0.1:${apiPort}/api/v1/health" -TimeoutSec 2
    if ($h.status) {
      $backendReady = $true
      break
    }
  } catch {}
}

if (-not $backendReady) {
  Write-Host "[ERROR] Backend failed to start cleanly. Inspect $backendErr" -ForegroundColor Red
  if (-not $backendProc.HasExited) { Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue }
  exit 1
}

# Start Next.js Frontend
$nextCli = Join-Path $RootDir "node_modules\next\dist\bin\next"
if (-not (Test-Path $nextCli)) {
  $nextCli = Join-Path $webDir "node_modules\next\dist\bin\next"
}
$hasProdBuild = Test-Path (Join-Path $webDir ".next\BUILD_ID")
$nextCmd = if ($Dev -or (-not $hasProdBuild)) { "dev" } else { "start" }

Write-Host "[2/2] Starting KHOIHUB Frontend ($nextCmd) on ${bindHost}:${webPort}..." -ForegroundColor Cyan
$frontendProc = Start-Process -FilePath $nodeExe `
  -ArgumentList @($nextCli, $nextCmd, "-H", $bindHost, "-p", "$webPort") `
  -WorkingDirectory $webDir `
  -RedirectStandardOutput $frontendLog `
  -RedirectStandardError $frontendErr `
  -WindowStyle Hidden `
  -PassThru

# Wait for frontend readiness
$webReady = $false
for ($i = 0; $i -lt 40; $i++) {
  Start-Sleep -Milliseconds 500
  try {
    $resp = Invoke-WebRequest -Uri "http://127.0.0.1:${webPort}" -UseBasicParsing -TimeoutSec 2
    if ($resp.StatusCode -ge 200 -and $resp.StatusCode -lt 500) {
      $webReady = $true
      break
    }
  } catch {}
}

# Persist exact PIDs for stop.ps1
$pidData = @{
  started_at   = (Get-Date).ToString("o")
  lan_mode     = [bool]$Lan
  backend_pid  = $backendProc.Id
  frontend_pid = $frontendProc.Id
  api_port     = $apiPort
  web_port     = $webPort
}
$pidData | ConvertTo-Json | Set-Content -Path $PidsFile -Encoding utf8

Write-Host ""
if ($webReady) {
  Write-Host "KHOIHUB IS RUNNING!" -ForegroundColor Green
} else {
  Write-Host "[WARN] Frontend is still warming up. Check $frontendLog if it does not respond shortly." -ForegroundColor Yellow
}

Write-Host "  PC Web UI   : http://localhost:${webPort}" -ForegroundColor Cyan
Write-Host "  PC Stream   : http://localhost:${webPort}/stream" -ForegroundColor Cyan
Write-Host "  Backend API : http://127.0.0.1:${apiPort}/docs" -ForegroundColor Gray

if ($Lan) {
  $lanIps = Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -match "^(192\.168\.|10\.|172\.(1[6-9]|2[0-9]|3[0-1])\.)" } | Select-Object -ExpandProperty IPAddress -Unique
  foreach ($ip in $lanIps) {
    Write-Host "  Mobile LAN  : http://${ip}:${webPort}" -ForegroundColor Green
  }
} else {
  Write-Host "  Mobile LAN  : Disabled (enable LAN Access in Settings, then run .\scripts\start.ps1 -Lan)" -ForegroundColor DarkGray
}
Write-Host "  Logs        : $LogsDir" -ForegroundColor DarkGray
Write-Host "  Stop safely : .\scripts\stop.ps1" -ForegroundColor DarkGray
