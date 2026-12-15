param(
    [string]$NgrokDomain = "lubricate-movable-dawdler.ngrok-free.dev",
    [int]$BackendPort = 5147,
    [int]$FrontendPort = 5173
)

$ErrorActionPreference = "Continue"
$repoRoot = $PSScriptRoot
$apiDir = Join-Path $repoRoot "backend\AgriMan.Unified.Api"
$frontendDir = Join-Path $repoRoot "frontend"
$logDir = Join-Path $env:LOCALAPPDATA "AgriMan\logs"
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }

function Test-LocalPort {
    param([int]$Port)
    $client = New-Object System.Net.Sockets.TcpClient
    try {
        $iar = $client.BeginConnect("127.0.0.1", $Port, $null, $null)
        $ok = $iar.AsyncWaitHandle.WaitOne(800, $false)
        if ($ok -and $client.Connected) {
            $client.EndConnect($iar)
            return $true
        }
        return $false
    } catch {
        return $false
    } finally {
        $client.Dispose()
    }
}

# 1. Wait up to 45s for MySQL (port 3306) after Windows boot
for ($i = 0; $i -lt 45; $i++) {
    if (Test-LocalPort -Port 3306) { break }
    Start-Sleep -Seconds 1
}

# 2. Ensure Backend API is running (ports 5147 & 5200)
if (-not (Test-LocalPort -Port $BackendPort)) {
    $dllPath = Join-Path $apiDir "bin\Debug\net8.0\AgriMan.Unified.Api.dll"
    $backendCmd = if (Test-Path $dllPath) {
        "Set-Location '$apiDir'; while (`$true) { dotnet '$dllPath' --urls 'http://0.0.0.0:$BackendPort;http://0.0.0.0:5200' *>> '$logDir\backend-auto.log'; Start-Sleep -Seconds 3 }"
    } else {
        "Set-Location '$apiDir'; while (`$true) { dotnet run --no-build --urls 'http://0.0.0.0:$BackendPort;http://0.0.0.0:5200' *>> '$logDir\backend-auto.log'; Start-Sleep -Seconds 3 }"
    }
    Start-Process powershell -WindowStyle Minimized -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", $backendCmd | Out-Null
}

# 3. Ensure Frontend Vite server is running (port 5173)
if (-not (Test-LocalPort -Port $FrontendPort)) {
    $frontendCmd = "Set-Location '$frontendDir'; if (-not (Test-Path 'node_modules\vite') -or -not (Test-Path 'node_modules\i18next')) { `$env:NODE_OPTIONS='--use-system-ca'; npm install }; while (`$true) { npm run dev *>> '$logDir\frontend-auto.log'; Start-Sleep -Seconds 3 }"
    Start-Process powershell -WindowStyle Minimized -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", $frontendCmd | Out-Null
}

# 4. Ensure Ngrok tunnel is running on your reserved domain -> port 5147
$ngrokRunning = $false
foreach ($p in 4040..4045) {
    try {
        $t = Invoke-RestMethod -Uri "http://127.0.0.1:$p/api/tunnels" -TimeoutSec 1 -ErrorAction Stop
        if ($t.tunnels -and ($t.tunnels | Where-Object { $_.public_url -like "*$NgrokDomain*" })) {
            $ngrokRunning = $true
            break
        }
    } catch {}
}

if (-not $ngrokRunning -and -not (Get-Process -Name "ngrok" -ErrorAction SilentlyContinue)) {
    $ngrokCmd = "while (`$true) { ngrok http --url=$NgrokDomain $BackendPort --log=stdout *>> '$logDir\ngrok-auto.log'; Start-Sleep -Seconds 5 }"
    Start-Process powershell -WindowStyle Minimized -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", $ngrokCmd | Out-Null
}
