param([Parameter(Mandatory)][string]$Origin)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$data = Join-Path $root 'data'
$secret = Join-Path $data 'deepseek.dpapi'
if (Test-Path -LiteralPath $secret) {
    Add-Type -AssemblyName System.Security
    $encrypted = [IO.File]::ReadAllBytes($secret)
    $clear = [Security.Cryptography.ProtectedData]::Unprotect($encrypted, $null, [Security.Cryptography.DataProtectionScope]::LocalMachine)
    try { $env:DEEPSEEK_API_KEY = [Text.Encoding]::UTF8.GetString($clear) }
    finally { [Array]::Clear($clear, 0, $clear.Length) }
}
try {
    & (Join-Path $root 'dialogue-desk.exe') -listen 127.0.0.1:18089 -origin $Origin -data $data
    exit $LASTEXITCODE
} finally {
    Remove-Item Env:DEEPSEEK_API_KEY -ErrorAction SilentlyContinue
}
