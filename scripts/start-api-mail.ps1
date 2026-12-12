param(
    [Parameter(Mandatory)][ValidateSet('mailpit','brevo')][string]$Mode,
    [switch]$Diagnose,
    [switch]$CheckProfile,
    [switch]$UseBuild
)
$ErrorActionPreference = 'Stop'
$workspace = Split-Path -Parent $PSScriptRoot
$api = Join-Path $workspace 'apps/api'
$env:NODE_ENV = 'development'
$env:ORVIA_SMTP_MODE = $Mode
# Empty strings prevent dotenv from restoring a different provider's credentials.
$env:SMTP_USER = ''
$env:SMTP_PASSWORD = ''
if ($Mode -eq 'mailpit') {
    $env:SMTP_HOST = '127.0.0.1'
    $env:SMTP_PORT = '1025'
    $env:SMTP_FROM = 'ORVIA <no-reply@orvia.test>'
} else {
    $env:SMTP_HOST = 'smtp-relay.brevo.com'
    $env:SMTP_PORT = '587'
    $profile = Join-Path $api '.env.brevo.local'
    $credentialPath = Join-Path $env:LOCALAPPDATA 'ORVIA/brevo-smtp-credential.xml'
    try {
        Push-Location $api
        try {
            $profileJson = & node -e "const { SMTP_FROM, FRONTEND_URL } = require('dotenv').parse(require('node:fs').readFileSync(process.argv[1])); console.log(JSON.stringify({ from: SMTP_FROM, frontendUrl: FRONTEND_URL }));" $profile 2>$null
            if ($LASTEXITCODE -ne 0) { throw 'Sender profile unavailable.' }
            $settings = $profileJson | ConvertFrom-Json
        } finally { Pop-Location }
        if (!$settings.from) { throw 'Sender missing.' }
        $credential = Import-Clixml -LiteralPath $credentialPath
        if ($credential -isnot [System.Management.Automation.PSCredential]) { throw 'Credential format invalid.' }
        $env:SMTP_USER = $credential.UserName
        $env:SMTP_PASSWORD = $credential.GetNetworkCredential().Password
        if (!$env:SMTP_USER -or !$env:SMTP_PASSWORD) { throw 'Credential incomplete.' }
        $env:SMTP_FROM = $settings.from
        if ($settings.frontendUrl) { $env:FRONTEND_URL = $settings.frontendUrl }
    } catch {
        Write-Error 'Brevo configuration unavailable. Check the local sender profile and the DPAPI credential under the Windows account that saved it.'
    }
}
try {
    Set-Location $api
    Write-Host "ORVIA SMTP profile selected: $Mode"
    if ($CheckProfile) {
        Write-Host 'Local SMTP profile loaded successfully.'
        exit 0
    } elseif ($Diagnose) {
        & node scripts/check-smtp.mjs
    } elseif ($UseBuild) {
        & node dist/main.js
    } else {
        & pnpm.cmd run start:dev
    }
    exit $LASTEXITCODE
} finally {
    Remove-Item Env:SMTP_PASSWORD,Env:SMTP_USER -ErrorAction SilentlyContinue
}
