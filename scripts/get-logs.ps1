# get-logs.ps1 — Pair, connect, and extract app logs via ADB wireless debugging
# Usage: .\scripts\get-logs.ps1

$ADB = "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe"
if (-not (Test-Path $ADB)) {
    Write-Host "adb.exe not found at $ADB. Update the ADB path in this script." -ForegroundColor Red
    exit 1
}

$APP_PACKAGE = "app.find.mobile"

Write-Host ""
Write-Host "=== ADB Wireless Log Extractor ===" -ForegroundColor Cyan
Write-Host "Make sure Wireless Debugging is enabled on your phone (Settings > Developer Options)."
Write-Host ""

# -- Step 1: Check if already connected ----------------------
$connectedDevice = & $ADB devices 2>&1 | Select-String -Pattern "(\d+\.\d+\.\d+\.\d+:\d+)\s+device" | ForEach-Object {
    $_.Matches[0].Groups[1].Value
} | Select-Object -First 1

if ($connectedDevice) {
    Write-Host "Already connected to $connectedDevice" -ForegroundColor Green
    $connectAddress = $connectedDevice
} else {
    # -- Step 2: Home network shortcut ------------------------
    $homeAnswer = Read-Host "Are you testing from home? (y/n)"
    $homeIP = $null
    if ($homeAnswer -match "^[Yy]") {
        $homeIP = "192.168.1.190"
        Write-Host "Using home IP: $homeIP" -ForegroundColor Green
        Write-Host ""
    }

    # -- Step 3: Pair -----------------------------------------
    if ($homeIP) {
        $pairPort    = Read-Host "Enter pairing port (e.g. 45678 - shown on phone under Pair device with pairing code)"
        $pairAddress = "${homeIP}:${pairPort}"
    } else {
        $pairAddress = Read-Host "Enter pairing address (e.g. 192.168.1.190:45678)"
    }
    $pairCode = Read-Host "Enter pairing code (6-digit code shown on phone)"

    Write-Host ""
    Write-Host "Pairing..." -ForegroundColor Yellow
    $pairOutput = & $ADB pair $pairAddress $pairCode 2>&1
    Write-Host $pairOutput

    if ($pairOutput -notmatch "Successfully paired") {
        Write-Host "Pairing may have failed. Check the code and try again." -ForegroundColor Red
        exit 1
    }

    Write-Host "Paired!" -ForegroundColor Green
    Write-Host ""

    # -- Step 4: Connect --------------------------------------
    if ($homeIP) {
        $connectPort    = Read-Host "Enter connection port (e.g. 43109 - shown at top of Wireless Debugging screen)"
        $connectAddress = "${homeIP}:${connectPort}"
    } else {
        $connectAddress = Read-Host "Enter connection address (e.g. 192.168.1.190:43109 - shown at top of Wireless Debugging screen)"
    }

    Write-Host ""
    Write-Host "Connecting..." -ForegroundColor Yellow
    $connectOutput = & $ADB connect $connectAddress 2>&1
    Write-Host $connectOutput

    if ($connectOutput -notmatch "connected") {
        Write-Host "Connection failed." -ForegroundColor Red
        exit 1
    }

    Write-Host "Connected!" -ForegroundColor Green
}

Write-Host ""

# -- Step 5: Extract logs ------------------------------------
Write-Host "Clearing logcat buffer..." -ForegroundColor Yellow
& $ADB -s $connectAddress logcat -c 2>&1 | Out-Null

Write-Host ""
Write-Host "Buffer cleared. Open the app and perform your actions." -ForegroundColor Cyan
Write-Host "Press Enter when you are done and ready to capture logs..." -ForegroundColor Cyan
$null = Read-Host

Write-Host ""
Write-Host "Getting PID for $APP_PACKAGE..." -ForegroundColor Yellow
$appPid = ("$(& $ADB -s $connectAddress shell pidof -s $APP_PACKAGE 2>&1)").Trim()

$timestamp  = Get-Date -Format "yyyy-MM-dd_HH-mm-ss"
$outputFile = "logs_$timestamp.txt"

Write-Host "Extracting logs to $outputFile..." -ForegroundColor Yellow

if ($appPid -and $appPid -notmatch "error" -and $appPid -match "^\d+$") {
    Write-Host "Found PID: $appPid" -ForegroundColor Green
    $rawLogs = & $ADB -s $connectAddress logcat -d --pid=$appPid *:V 2>&1
} else {
    Write-Host "App not running or PID not found - filtering logcat by package name..." -ForegroundColor Yellow
    $rawLogs = & $ADB -s $connectAddress logcat -d *:V 2>&1 | Where-Object { $_ -match $APP_PACKAGE }
}

$rawLogs | Out-File -FilePath $outputFile -Encoding utf8

$lineCount = (Get-Content $outputFile | Measure-Object -Line).Lines
Write-Host "Done! $lineCount lines written to $outputFile" -ForegroundColor Green
Write-Host ""

# -- Step 6: Quick error summary -----------------------------
Write-Host "=== Errors & Warnings ===" -ForegroundColor Cyan
Get-Content $outputFile | Select-String -Pattern " E | W ReactNativeJS| E ReactNativeJS|ERROR|WARN" | Select-Object -Last 30
