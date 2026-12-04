<#
.SYNOPSIS
  KHOIHUB — Windows Environment Verification Script
#>
$ErrorActionPreference = 'Continue'
$RootDir = Split-Path -Parent $PSScriptRoot
$env:Path = "D:\app\nodejs;$RootDir\tools\ffmpeg\bin;" + [Environment]::GetEnvironmentVariable('Path', 'Machine') + ";" + [Environment]::GetEnvironmentVariable('Path', 'User')

Write-Host "=============================================" -ForegroundColor Cyan
Write-Host "  KHOIHUB ENVIRONMENT CHECK" -ForegroundColor Cyan
Write-Host "  Root: $RootDir" -ForegroundColor Gray
Write-Host "=============================================" -ForegroundColor Cyan

$missing = @()

function Test-Tool($name, $argsList) {
  $cmd = Get-Command $name -ErrorAction SilentlyContinue
  if ($cmd) {
    $ver = (& $cmd.Source @argsList 2>&1 | Select-Object -First 1)
    Write-Host "[OK]   $($name.PadRight(10)) $ver ($($cmd.Source))" -ForegroundColor Green
    return $true
  } else {
    Write-Host "[MISS] $($name.PadRight(10)) Not found" -ForegroundColor Yellow
    return $false
  }
}

if (-not (Test-Tool "python" @("--version"))) { $missing += "python" }
if (-not (Test-Tool "pip" @("--version"))) { $missing += "pip" }
if (-not (Test-Tool "node" @("-v"))) { $missing += "node" }
if (-not (Test-Tool "npm" @("-v"))) { $missing += "npm" }
if (-not (Test-Tool "git" @("--version"))) { $missing += "git" }
if (-not (Test-Tool "ffmpeg" @("-version"))) { $missing += "ffmpeg" }
if (-not (Test-Tool "ffprobe" @("-version"))) { $missing += "ffprobe" }

$venvPy = Join-Path $RootDir "services\api\.venv\Scripts\python.exe"
if (Test-Path $venvPy) {
  $ytVer = & $venvPy -c "import yt_dlp.version; print(yt_dlp.version.__version__)" 2>$null
  if ($ytVer) {
    Write-Host "[OK]   yt-dlp     $ytVer (venv)" -ForegroundColor Green
  } else {
    Write-Host "[MISS] yt-dlp     Not installed in venv" -ForegroundColor Yellow
    $missing += "yt-dlp"
  }
} else {
  Write-Host "[INFO] venv       Not created yet (run scripts\setup.ps1)" -ForegroundColor Yellow
}

Write-Host "`n--- Directory & Write Permission Check ---" -ForegroundColor Cyan
$checkDirs = @(
  $RootDir,
  (Join-Path $RootDir "storage"),
  (Join-Path $RootDir "storage\downloads"),
  (Join-Path $RootDir "storage\temp"),
  (Join-Path $RootDir "storage\database"),
  (Join-Path $RootDir "storage\logs")
)
foreach ($dir in $checkDirs) {
  if (Test-Path $dir) {
    $probe = Join-Path $dir ".khoihub_write_probe"
    try {
      "ok" | Out-File -FilePath $probe -Encoding ascii -Force
      Remove-Item $probe -Force
      Write-Host "[OK]   Writable: $dir" -ForegroundColor Green
    } catch {
      Write-Host "[FAIL] Not writable: $dir" -ForegroundColor Red
    }
  } else {
    Write-Host "[INFO] Missing dir (will be created by setup.ps1): $dir" -ForegroundColor Yellow
  }
}

Write-Host "`n--- Port Availability Check ---" -ForegroundColor Cyan
foreach ($port in @(3000, 8000)) {
  $listener = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
  if ($listener) {
    Write-Host "[BUSY] TCP Port $port is in use by PID $($listener[0].OwningProcess)" -ForegroundColor Yellow
  } else {
    Write-Host "[FREE] TCP Port $port is available" -ForegroundColor Green
  }
}

Write-Host "`n--- Drive Free Space ---" -ForegroundColor Cyan
$driveLetter = (Split-Path -Qualifier $RootDir).TrimEnd(':')
$drive = Get-PSDrive -Name $driveLetter -ErrorAction SilentlyContinue
if ($drive) {
  $freeGb = [math]::Round($drive.Free / 1GB, 2)
  Write-Host "[OK]   Drive ${driveLetter}: $freeGb GB free" -ForegroundColor Green
}

Write-Host ""
if ($missing.Count -eq 0) {
  Write-Host "Environment check PASSED." -ForegroundColor Green
  exit 0
} else {
  Write-Host "Missing tools: $($missing -join ', '). Run scripts\setup.ps1 to provision workspace dependencies." -ForegroundColor Yellow
  exit 1
}
