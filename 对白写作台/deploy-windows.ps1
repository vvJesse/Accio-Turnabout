param(
    [Parameter(Mandatory)][ValidateSet('Prepare', 'StartApp', 'StartHttps')][string]$Step,
    [Parameter(Mandatory)][ValidatePattern('^[a-z0-9][a-z0-9.-]+\.[a-z]{2,}$')][string]$SiteName
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
$root = Join-Path $env:ProgramData 'DialogueDesk'
$data = Join-Path $root 'data'
$certs = Join-Path $root 'certificates'
$logs = Join-Path $root 'logs'
$setupFile = Join-Path $env:LOCALAPPDATA 'DialogueDesk-setup.txt'
$listen = '127.0.0.1:18089'
$localService = 'S-1-5-19'

function Grant-Folder([string]$Path, [string[]]$Grants, [bool]$Inherit) {
    if (!$Inherit) {
        & icacls.exe $Path /inheritance:r /grant:r @Grants | Out-Null
    } else {
        & icacls.exe $Path /grant:r @Grants | Out-Null
    }
    if ($LASTEXITCODE -ne 0) { throw "Cannot configure permissions for $Path" }
}

function Register-WebsiteTask([string]$Name, [string]$Exe, [string]$Arguments) {
    if (Get-ScheduledTask -TaskName $Name -ErrorAction SilentlyContinue) {
        throw "Task $Name already exists. Existing deployment was preserved."
    }
    $action = New-ScheduledTaskAction -Execute $Exe -Argument $Arguments -WorkingDirectory $root
    $trigger = New-ScheduledTaskTrigger -AtStartup
    $principal = New-ScheduledTaskPrincipal -UserId $localService -LogonType ServiceAccount
    $settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew `
        -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 10 -RestartInterval (New-TimeSpan -Minutes 1) `
        -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
    Register-ScheduledTask -TaskName $Name -Action $action -Trigger $trigger -Principal $principal -Settings $settings | Out-Null
    Start-ScheduledTask -TaskName $Name
}

if ($Step -eq 'Prepare') {
    if (Test-Path -LiteralPath $root) { throw "Deployment folder already exists: $root" }
    $arch = [Environment]::GetEnvironmentVariable('PROCESSOR_ARCHITECTURE')
    if ($arch -ne 'AMD64') { throw "Expected an AMD64 Windows host, got $arch" }
    New-Item -ItemType Directory -Path $root | Out-Null
    Grant-Folder $root @('*S-1-5-32-544:(OI)(CI)(F)', '*S-1-5-18:(OI)(CI)(F)', '*S-1-5-19:(OI)(CI)(RX)') $false
    New-Item -ItemType Directory -Path $data,$certs,$logs | Out-Null
    foreach ($folder in $data,$certs,$logs) {
        Grant-Folder $folder @('*S-1-5-19:(OI)(CI)(M)') $true
    }
    Write-Output "Ready: $root"
    exit 0
}

if ($Step -eq 'StartApp') {
    $exe = Join-Path $root 'dialogue-desk.exe'
    if (!(Test-Path -LiteralPath $exe)) { throw 'Upload the writing desk binary first' }
    if (Get-NetTCPConnection -State Listen -LocalPort 18089 -ErrorAction SilentlyContinue) {
        throw 'Internal port 18089 is in use'
    }
    if (!(Test-Path -LiteralPath (Join-Path $data 'account.json'))) {
        $code = & $exe -init -data $data
        if ($LASTEXITCODE -ne 0 -or $code -notmatch '^[A-Za-z0-9_-]{32}$') { throw 'Account initialization failed' }
        Set-Content -LiteralPath $setupFile -Value $code -Encoding ascii
    }
    Register-WebsiteTask 'DialogueDesk-App' $exe "-listen $listen -origin https://$SiteName -data $data"
    foreach ($attempt in 1..25) {
        try {
            $session = Invoke-RestMethod -Uri "http://$listen/api/session" -TimeoutSec 2
            if ($session.needsSetup -ne $true) { throw 'Unexpected account state' }
            Write-Output 'Internal writing desk is ready for first-time setup'
            exit 0
        } catch { Start-Sleep -Milliseconds 500 }
    }
    Get-ScheduledTaskInfo -TaskName 'DialogueDesk-App' | Select-Object LastTaskResult | ConvertTo-Json -Compress
    throw 'The internal writing desk did not become ready'
}

$exe = Join-Path $root 'caddy.exe'
$config = Join-Path $root 'Caddyfile'
if (!(Test-Path -LiteralPath $exe)) { throw 'Upload the verified Caddy binary first' }
if (Get-NetTCPConnection -State Listen -LocalPort 80,443 -ErrorAction SilentlyContinue) {
    throw 'A service already listens on port 80 or 443'
}
$caddyRoot = $root.Replace('\','/')
@"
{
    admin off
    storage file_system {
        root $caddyRoot/certificates
    }
    log {
        output file $caddyRoot/logs/caddy.log
    }
}
$SiteName {
    reverse_proxy $listen {
        header_up X-Real-IP {remote_host}
    }
}
"@ | Set-Content -LiteralPath $config -Encoding ascii
& $exe validate --config $config --adapter caddyfile
if ($LASTEXITCODE -ne 0) { throw 'Invalid Caddy configuration' }
$rule = 'DialogueDesk-PublicWeb'
if (!(Get-NetFirewallRule -Name $rule -ErrorAction SilentlyContinue)) {
    New-NetFirewallRule -Name $rule -DisplayName 'Dialogue Desk HTTPS and certificate issuance' `
        -Enabled True -Direction Inbound -Protocol TCP -LocalPort 80,443 -Action Allow -Program $exe | Out-Null
}
Register-WebsiteTask 'DialogueDesk-HTTPS' $exe "run --config $config --adapter caddyfile"
Write-Output 'HTTPS task started. Check certificate issuance and public connectivity.'
