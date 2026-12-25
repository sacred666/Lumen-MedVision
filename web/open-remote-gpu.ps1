param(
    [ValidateRange(1, 65535)]
    [int]$LocalPort = 18765,

    [ValidatePattern('^[a-zA-Z0-9][a-zA-Z0-9_.-]*$')]
    [string]$SshHost = 'AutoDL-MyGPU',

    [string]$NetworkInterface = 'WLAN',

    [switch]$CheckOnly
)

$baseUrl = "http://127.0.0.1:$LocalPort"
$studioUrl = "$baseUrl/#studio"
$startupTimeoutSeconds = 90

function Get-GpuHealth {
    $response = & curl.exe --noproxy '*' --silent --fail --max-time 3 "$baseUrl/api/health"
    if ($LASTEXITCODE -ne 0) {
        return $null
    }

    try {
        return ConvertFrom-Json -InputObject ($response -join "`n") -ErrorAction Stop
    } catch {
        return $null
    }
}

function Test-GpuReady($health) {
    return $health.cuda -is [bool] -and $health.cuda -and $health.status -eq 'ready'
}

function Show-GpuStudio($health) {
    Write-Output "GPU ready: $($health.device) (CUDA $($health.cuda_version))"
    Write-Output $studioUrl
    if (-not $CheckOnly) {
        Start-Process -FilePath $studioUrl
    }
}

$health = Get-GpuHealth
if (Test-GpuReady $health) {
    Show-GpuStudio $health
    return
}
if ($CheckOnly) {
    throw "No ready UG-SSM GPU service at $baseUrl/api/health. Check the service status and local port."
}

$portProbe = [System.Net.Sockets.TcpListener]::new([System.Net.IPAddress]::Loopback, $LocalPort)
try {
    $portProbe.ExclusiveAddressUse = $true
    $portProbe.Start()
} catch {
    throw "Local port $LocalPort is unavailable and has no ready UG-SSM service. Free the port before starting the SSH tunnel."
} finally {
    $portProbe.Stop()
}

$adapter = [System.Net.NetworkInformation.NetworkInterface]::GetAllNetworkInterfaces() |
    Where-Object { $_.Name -eq $NetworkInterface -and $_.OperationalStatus -eq 'Up' } |
    Select-Object -First 1
if (-not $adapter) {
    throw "Network interface '$NetworkInterface' is not connected. Connect Wi-Fi or pass -NetworkInterface with the active adapter name."
}

$sourceAddress = $adapter.GetIPProperties().UnicastAddresses |
    Where-Object {
        $_.Address.AddressFamily -eq [System.Net.Sockets.AddressFamily]::InterNetwork -and
        $_.DuplicateAddressDetectionState -eq 'Preferred' -and
        $_.Address.IPAddressToString -notlike '169.254.*'
    } |
    Select-Object -First 1 -ExpandProperty Address
if (-not $sourceAddress) {
    throw "Network interface '$NetworkInterface' has no usable IPv4 address yet."
}

$sshConfig = Join-Path $PSScriptRoot 'autodl-ssh.conf'
$remoteCommand = @(
    'cd /root/autodl-tmp/UGSSM_Inference &&',
    'if curl --noproxy ''*'' -fsS --max-time 3 http://127.0.0.1:8000/api/health >/dev/null 2>&1;',
    'then echo UG-SSM service already running on AutoDL; exec sleep infinity;',
    'else exec env HOST=127.0.0.1 PORT=8000 bash web/start.sh; fi'
) -join ' '
$sshArguments = @(
    '-F', ('"' + $sshConfig + '"'),
    '-b', $sourceAddress.IPAddressToString,
    '-tt',
    '-o', 'ExitOnForwardFailure=yes',
    '-o', 'ConnectTimeout=15',
    '-o', 'ServerAliveInterval=30',
    '-o', 'ServerAliveCountMax=3',
    '-L', "127.0.0.1:${LocalPort}:127.0.0.1:8000",
    $SshHost,
    $remoteCommand
)

Write-Host "Connecting to $SshHost via $NetworkInterface and forwarding local $LocalPort to AutoDL port 8000..."
$connection = Start-Process -FilePath 'ssh.exe' -ArgumentList $sshArguments -NoNewWindow -PassThru -ErrorAction Stop
$startupTime = [System.Diagnostics.Stopwatch]::StartNew()
try {
    while ($startupTime.Elapsed.TotalSeconds -lt $startupTimeoutSeconds) {
        if ($connection.HasExited) {
            throw 'SSH exited before UG-SSM became ready. See the SSH message above.'
        }

        $health = Get-GpuHealth
        if (Test-GpuReady $health) {
            Show-GpuStudio $health
            Write-Host 'Keep this terminal open to keep the SSH tunnel running.'
            $connection.WaitForExit()
            if ($null -ne $connection.ExitCode -and $connection.ExitCode -ne 0) {
                throw "SSH tunnel stopped (exit $($connection.ExitCode)). See the SSH message above."
            }
            return
        }

        Start-Sleep -Seconds 1
    }
    throw "UG-SSM did not become ready within $startupTimeoutSeconds seconds. See the remote startup messages above."
} finally {
    if (-not $connection.HasExited) {
        Stop-Process -InputObject $connection -ErrorAction SilentlyContinue
    }
    $connection.Dispose()
}
