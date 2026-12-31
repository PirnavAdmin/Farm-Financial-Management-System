param(
    [string]$NgrokDomain = "lubricate-movable-dawdler.ngrok-free.dev",
    [int]$BackendPort = 5147,
    [int]$BackendSecondaryPort = 5200,
    [int]$FrontendPort = 5173,
    [int]$CheckIntervalSeconds = 15,
    [int]$MaxLogBytes = 10485760,
    [switch]$SkipFrontend
)

$ErrorActionPreference = "Continue"
$repoRoot = $PSScriptRoot
$apiDir = Join-Path $repoRoot "backend\AgriMan.Unified.Api"
$frontendDir = Join-Path $repoRoot "frontend"
$logDir = Join-Path $env:LOCALAPPDATA "AgriMan\logs"
if (-not (Test-Path $logDir)) { New-Item -ItemType Directory -Path $logDir -Force | Out-Null }

$watchdogLog = Join-Path $logDir "watchdog.log"
$backendLog  = Join-Path $logDir "backend-auto.log"
$frontendLog = Join-Path $logDir "frontend-auto.log"
$ngrokLog    = Join-Path $logDir "ngrok-auto.log"

# Single-instance guard so duplicate watchdogs never pile up
$createdNew = $false
$mutex = New-Object System.Threading.Mutex($true, "Local\AgriMan_Server_Watchdog", [ref]$createdNew)
if (-not $createdNew) {
    exit 0
}

function Rotate-Log {
    param([string]$Path, [int]$MaxBytes = $MaxLogBytes)
    try {
        if (Test-Path $Path) {
            $item = Get-Item $Path -ErrorAction SilentlyContinue
            if ($item -and $item.Length -gt $MaxBytes) {
                $old = "$Path.old"
                if (Test-Path $old) { Remove-Item $old -Force -ErrorAction SilentlyContinue }
                Move-Item $Path $old -Force -ErrorAction SilentlyContinue
            }
        }
    } catch {}
}

function Write-WatchdogLog {
    param([string]$Message)
    try {
        Rotate-Log -Path $watchdogLog
        $ts = Get-Date -Format "yyyy-MM-dd HH:mm:ss"
        Add-Content -Path $watchdogLog -Value "[$ts] $Message" -Encoding UTF8
    } catch {}
}

# Keep-Awake helper (prevents idle sleep when on AC power; respects battery safety)
$powerHelperLoaded = $false
try {
    Add-Type -TypeDefinition @"
using System;
using System.Runtime.InteropServices;
public static class AgriManPower {
    [DllImport("kernel32.dll")]
    public static extern uint SetThreadExecutionState(uint esFlags);
    public const uint ES_CONTINUOUS      = 0x80000000;
    public const uint ES_SYSTEM_REQUIRED = 0x00000001;
}
"@ -ErrorAction Stop
    Add-Type -AssemblyName System.Windows.Forms -ErrorAction Stop
    $powerHelperLoaded = $true
} catch {
    Write-WatchdogLog "Power helper unavailable: $($_.Exception.Message)"
}

$lastAcState = $null
function Update-KeepAwake {
    if (-not $powerHelperLoaded) { return }
    try {
        $onAc = ([System.Windows.Forms.SystemInformation]::PowerStatus.PowerLineStatus -eq [System.Windows.Forms.PowerLineStatus]::Online)
        [void][AgriManPower]::SetThreadExecutionState([AgriManPower]::ES_CONTINUOUS -bor [AgriManPower]::ES_SYSTEM_REQUIRED)
        if ($lastAcState -ne $onAc) {
            $script:lastAcState = $onAc
            Write-WatchdogLog ("Power state changed: " + ($(if ($onAc) { "AC Online (keep-awake ON)" } else { "Battery (keep-awake ON)" })))
        }
    } catch {}
}

function Test-LocalPort {
    param([int]$Port)
    foreach ($addr in @("127.0.0.1", "::1")) {
        $family = if ($addr -eq "::1") { [System.Net.Sockets.AddressFamily]::InterNetworkV6 } else { [System.Net.Sockets.AddressFamily]::InterNetwork }
        $client = New-Object System.Net.Sockets.TcpClient($family)
        try {
            $iar = $client.BeginConnect($addr, $Port, $null, $null)
            $ok = $iar.AsyncWaitHandle.WaitOne(600, $false)
            if ($ok -and $client.Connected) {
                $client.EndConnect($iar)
                return $true
            }
        } catch {
        } finally {
            $client.Dispose()
        }
    }
    return $false
}

function Invoke-LocalHttpGet {
    param([string]$Url, [int]$TimeoutMs = 5000)
    $req = $null
    $resp = $null
    try {
        $req = [System.Net.HttpWebRequest]::Create($Url)
        $req.Method = "GET"
        $req.Proxy = $null
        $req.Timeout = $TimeoutMs
        $req.ReadWriteTimeout = $TimeoutMs
        $resp = $req.GetResponse()
        $stream = $resp.GetResponseStream()
        $reader = New-Object System.IO.StreamReader($stream)
        $body = $reader.ReadToEnd()
        $code = [int]$resp.StatusCode
        $reader.Dispose()
        $stream.Dispose()
        return @{ Ok = ($code -ge 200 -and $code -lt 300); StatusCode = $code; Body = $body }
    } catch {
        return @{ Ok = $false; StatusCode = 0; Body = "" }
    } finally {
        if ($resp) { $resp.Close() }
    }
}

function Test-BackendHealth {
    $res = Invoke-LocalHttpGet -Url "http://127.0.0.1:$BackendPort/health" -TimeoutMs 5000
    return $res.Ok
}

function Test-NgrokTunnel {
    foreach ($p in 4040..4045) {
        $res = Invoke-LocalHttpGet -Url "http://127.0.0.1:$p/api/tunnels" -TimeoutMs 3000
        if ($res.Ok -and $res.Body -like "*$NgrokDomain*") {
            return $true
        }
    }
    return $false
}

function Start-HiddenPsCommand {
    param([string]$ScriptText)
    $bytes = [System.Text.Encoding]::Unicode.GetBytes($ScriptText)
    $encoded = [Convert]::ToBase64String($bytes)
    return Start-Process -FilePath "powershell.exe" -WindowStyle Hidden `
        -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-EncodedCommand", $encoded -PassThru
}

function Start-BackendOnce {
    Rotate-Log -Path $backendLog
    $assetsFlag = if (Test-Path (Join-Path $apiDir "obj\project.assets.json")) { "--no-restore " } else { "" }
    $cmdLine = "Set-Location '$apiDir'; dotnet run ${assetsFlag}--urls 'http://0.0.0.0:$BackendPort;http://0.0.0.0:$BackendSecondaryPort' *>> '$backendLog'"
    Write-WatchdogLog "Starting backend API on ports $BackendPort & $BackendSecondaryPort..."
    return Start-HiddenPsCommand -ScriptText $cmdLine
}

function Start-FrontendOnce {
    Rotate-Log -Path $frontendLog
    $cmdLine = "Set-Location '$frontendDir'; if (-not (Test-Path 'node_modules\.bin\vite.cmd')) { `$env:NODE_OPTIONS='--use-system-ca'; npm install *>> '$frontendLog' }; npm run dev -- --port $FrontendPort --strictPort *>> '$frontendLog'"
    Write-WatchdogLog "Starting frontend Vite server on port $FrontendPort..."
    return Start-HiddenPsCommand -ScriptText $cmdLine
}

function Start-NgrokOnce {
    Rotate-Log -Path $ngrokLog
    $ngrokCmd = Get-Command "ngrok" -ErrorAction SilentlyContinue
    if (-not $ngrokCmd) {
        $localNgrok = Join-Path $apiDir "ngrok.exe"
        if (Test-Path $localNgrok) {
            $ngrokExe = $localNgrok
        } else {
            Write-WatchdogLog "ERROR: ngrok executable not found on PATH or in $apiDir"
            return $null
        }
    } else {
        $ngrokExe = $ngrokCmd.Source
    }
    $cmdLine = "& '$ngrokExe' http --url=$NgrokDomain $BackendPort --log=stdout *>> '$ngrokLog'"
    Write-WatchdogLog "Starting ngrok tunnel $NgrokDomain -> localhost:$BackendPort..."
    return Start-HiddenPsCommand -ScriptText $cmdLine
}

function Get-BackoffSeconds {
    param([int]$FailCount)
    if ($FailCount -le 1) { return 5 }
    if ($FailCount -eq 2) { return 15 }
    if ($FailCount -eq 3) { return 30 }
    return 60
}

# Re-check immediately on wake from sleep/hibernate
$global:AgriManWakeFlag = $false
try {
    Register-ObjectEvent -InputObject ([Microsoft.Win32.SystemEvents]) -EventName PowerModeChanged -SourceIdentifier "AgriManPowerMode" -Action {
        if ($EventArgs.Mode -eq [Microsoft.Win32.PowerModes]::Resume) {
            $global:AgriManWakeFlag = $true
        }
    } | Out-Null
} catch {}

Write-WatchdogLog "Watchdog started (Backend=$BackendPort/$BackendSecondaryPort, Frontend=$FrontendPort, Ngrok=$NgrokDomain, PID=$PID)."

# Initial wait up to 60s for MySQL after Windows boot
for ($i = 0; $i -lt 60; $i++) {
    if (Test-LocalPort -Port 3306) { break }
    Start-Sleep -Seconds 1
}
if (Test-LocalPort -Port 3306) {
    Write-WatchdogLog "MySQL is reachable on port 3306."
} else {
    Write-WatchdogLog "WARNING: MySQL port 3306 not reachable after 60s; watchdog will keep checking."
}

$backendProc = $null
$frontendProc = $null
$ngrokProc = $null

$backendHealthFails = 0
$backendRestartCount = 0
$nextBackendStart = [DateTime]::MinValue

$ngrokFailCount = 0
$nextNgrokStart = [DateTime]::MinValue

$frontendFailCount = 0
$nextFrontendStart = [DateTime]::MinValue

$adoptedLogged = @{}

try {
    while ($true) {
        Update-KeepAwake

        if ($global:AgriManWakeFlag) {
            $global:AgriManWakeFlag = $false
            Write-WatchdogLog "System resumed from sleep/hibernate; forcing immediate health check."
            $nextBackendStart = [DateTime]::MinValue
            $nextNgrokStart = [DateTime]::MinValue
            $nextFrontendStart = [DateTime]::MinValue
            Start-Sleep -Seconds 3
        }

        $now = Get-Date

        # 1. Backend API health & auto-recovery
        $backendHealthy = Test-BackendHealth
        if ($backendHealthy) {
            $backendHealthFails = 0
            $backendRestartCount = 0
            if (-not $adoptedLogged["backend"]) {
                Write-WatchdogLog "Backend API is healthy on http://127.0.0.1:$BackendPort/health."
                $adoptedLogged["backend"] = $true
            }
        } else {
            $backendProcAlive = ($backendProc -and -not $backendProc.HasExited)
            if ($backendProcAlive -and (Test-LocalPort -Port $BackendPort)) {
                $backendHealthFails++
                Write-WatchdogLog "Backend health check failed ($backendHealthFails/3) while process is running."
                if ($backendHealthFails -ge 3) {
                    Write-WatchdogLog "Restarting unresponsive backend process..."
                    Stop-Process -Name "AgriMan.Unified.Api" -Force -ErrorAction SilentlyContinue
                    Stop-Process -Id $backendProc.Id -Force -ErrorAction SilentlyContinue
                    $backendProc = $null
                    $backendHealthFails = 0
                    $nextBackendStart = $now.AddSeconds(3)
                }
            } elseif (-not $backendProcAlive) {
                $adoptedLogged["backend"] = $false
                if ($now -ge $nextBackendStart) {
                    if (Test-LocalPort -Port 3306) {
                        $backendRestartCount++
                        $backendProc = Start-BackendOnce
                        $waitSec = Get-BackoffSeconds -FailCount $backendRestartCount
                        $nextBackendStart = $now.AddSeconds([Math]::Max(20, $waitSec))
                    } else {
                        Write-WatchdogLog "Skipping backend start because MySQL (3306) is not ready."
                        $nextBackendStart = $now.AddSeconds(15)
                    }
                }
            }
        }

        # 2. Ngrok tunnel health & auto-recovery
        $ngrokHealthy = Test-NgrokTunnel
        if ($ngrokHealthy) {
            $ngrokFailCount = 0
            if (-not $adoptedLogged["ngrok"]) {
                Write-WatchdogLog "ngrok tunnel is active for https://$NgrokDomain."
                $adoptedLogged["ngrok"] = $true
            }
        } else {
            $ngrokProcAlive = ($ngrokProc -and -not $ngrokProc.HasExited)
            if (-not $ngrokProcAlive) {
                $adoptedLogged["ngrok"] = $false
                if ($now -ge $nextNgrokStart) {
                    # Only clear stale ngrok if no tunnel API answered
                    if (Get-Process -Name "ngrok" -ErrorAction SilentlyContinue) {
                        Write-WatchdogLog "Stopping stale ngrok process with no active tunnel..."
                        Stop-Process -Name "ngrok" -Force -ErrorAction SilentlyContinue
                        Start-Sleep -Seconds 2
                    }
                    $ngrokFailCount++
                    $ngrokProc = Start-NgrokOnce
                    $waitSec = Get-BackoffSeconds -FailCount $ngrokFailCount
                    $nextNgrokStart = $now.AddSeconds([Math]::Max(15, $waitSec))
                }
            }
        }

        # 3. Frontend Vite server (optional)
        if (-not $SkipFrontend) {
            if (Test-LocalPort -Port $FrontendPort) {
                $frontendFailCount = 0
                if (-not $adoptedLogged["frontend"]) {
                    Write-WatchdogLog "Frontend dev server is listening on port $FrontendPort."
                    $adoptedLogged["frontend"] = $true
                }
            } else {
                $frontendProcAlive = ($frontendProc -and -not $frontendProc.HasExited)
                if (-not $frontendProcAlive) {
                    $adoptedLogged["frontend"] = $false
                    if ($now -ge $nextFrontendStart) {
                        $frontendFailCount++
                        $frontendProc = Start-FrontendOnce
                        $waitSec = Get-BackoffSeconds -FailCount $frontendFailCount
                        $nextFrontendStart = $now.AddSeconds([Math]::Max(20, $waitSec))
                    }
                }
            }
        }

        Start-Sleep -Seconds $CheckIntervalSeconds
    }
} finally {
    try {
        if ($powerHelperLoaded) {
            [void][AgriManPower]::SetThreadExecutionState([AgriManPower]::ES_CONTINUOUS)
        }
    } catch {}
    try { Unregister-Event -SourceIdentifier "AgriManPowerMode" -ErrorAction SilentlyContinue } catch {}
    try { $mutex.ReleaseMutex() | Out-Null } catch {}
    $mutex.Dispose()
    Write-WatchdogLog "Watchdog stopped."
}
