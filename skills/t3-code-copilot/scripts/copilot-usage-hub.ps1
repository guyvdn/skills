<#
.SYNOPSIS
A local stand-in for a CLIProxyAPI hub that feeds GitHub Copilot's premium-request quota to
T3 Code's Limits view.
.DESCRIPTION
T3 Code has no Copilot usage source. It can read limits from a CLIProxyAPI hub
(Settings -> "Add a CLIProxyAPI hub"), and this script answers the two management calls T3 makes:
- GET  /v0/management/auth-files  lists one "account" per gh config dir.
- POST /v0/management/api-call    answers T3's Codex usage request (.../wham/usage) with the
  Copilot quota from /copilot_internal/user, reshaped as one monthly Codex window. Every other
  upstream call (e.g. Codex reset credits) gets a 404, which T3 treats as "none".
Limits: T3 only accepts the providers codex/claude/xai/antigravity from a hub, so the account
is listed under Codex. Both /copilot_internal/user and T3's hub protocol are undocumented.

Each account is a gh config dir (GH_CONFIG_DIR), so the machine-wide active gh account never
changes. Without -GhConfigDir it uses gh's default config, i.e. the active account.
The management key is created on first run in %LOCALAPPDATA%\copilot-usage-hub\management-key.txt;
paste it into T3 as the hub's "Management key".
.EXAMPLE
./copilot-usage-hub.ps1
.EXAMPLE
./copilot-usage-hub.ps1 -GhConfigDir "$HOME\.gh-work", "$HOME\.gh-client" -Port 8330
.EXAMPLE
# Report usage against a budget of your own (or a cost centre with no quota) instead of the quota
./copilot-usage-hub.ps1 -GhConfigDir "$HOME\.gh-work" -BudgetCredits 50000
#>
param(
    [string[]]$GhConfigDir = @(''),
    [int]$Port = 8329,
    [int]$CacheSeconds = 120,
    # > 0: used_percent = credits_used / BudgetCredits, for every account, instead of the quota
    [int]$BudgetCredits = 0
)

$ErrorActionPreference = 'Stop'

$keyDir = Join-Path $env:LOCALAPPDATA 'copilot-usage-hub'
$keyFile = Join-Path $keyDir 'management-key.txt'
if (-not (Test-Path $keyFile)) {
    New-Item -ItemType Directory -Force $keyDir | Out-Null
    $bytes = [System.Security.Cryptography.RandomNumberGenerator]::GetBytes(24)
    Set-Content -Path $keyFile -Value ([Convert]::ToHexString($bytes).ToLowerInvariant()) -NoNewline
}
$managementKey = (Get-Content $keyFile -Raw).Trim()

# Runs gh with GH_CONFIG_DIR set for this call only; '' means gh's default config.
# A config dir only counts when GH_TOKEN/GITHUB_TOKEN are unset (they override it), so they are
# cleared for that call.
function Invoke-Gh([string]$configDir, [string[]]$arguments) {
    $names = 'GH_CONFIG_DIR', 'GH_TOKEN', 'GITHUB_TOKEN'
    $saved = @{}; foreach ($n in $names) { $saved[$n] = [Environment]::GetEnvironmentVariable($n) }
    try {
        [Environment]::SetEnvironmentVariable('GH_CONFIG_DIR', $(if ($configDir) { $configDir } else { $null }))
        if ($configDir) { foreach ($n in 'GH_TOKEN', 'GITHUB_TOKEN') { [Environment]::SetEnvironmentVariable($n, $null) } }
        $out = gh @arguments
        if ($LASTEXITCODE -ne 0) { throw "gh $($arguments -join ' ') failed (config dir: '$configDir')." }
        $out
    }
    finally {
        foreach ($n in $names) { [Environment]::SetEnvironmentVariable($n, $saved[$n]) }
    }
}

# One account per config dir; its position is the auth_index T3 sends back.
$accounts = @(for ($i = 0; $i -lt $GhConfigDir.Count; $i++) {
        $login = Invoke-Gh $GhConfigDir[$i] @('api', 'user', '--jq', '.login')
        [pscustomobject]@{ Index = "$i"; ConfigDir = $GhConfigDir[$i]; Login = $login; Cached = $null; CachedAt = [datetime]::MinValue }
    })

function Get-CodexUsageBody($account) {
    if (-not $account.Cached -or ([datetime]::UtcNow - $account.CachedAt).TotalSeconds -ge $CacheSeconds) {
        $user = Invoke-Gh $account.ConfigDir @('api', '/copilot_internal/user') | ConvertFrom-Json
        $q = $user.quota_snapshots.premium_interactions
        $used = if ($BudgetCredits -gt 0) { [math]::Round([double]$q.credits_used / $BudgetCredits * 100, 2) }
        elseif ($q.unlimited) { 0 } else { [math]::Round(100 - $q.percent_remaining, 2) }
        $reset = [datetimeoffset]::ParseExact($user.quota_reset_date, 'yyyy-MM-dd', [cultureinfo]::InvariantCulture,
            [System.Globalization.DateTimeStyles]::AssumeUniversal)
        $account.Cached = @{
            rate_limit = @{
                primary_window = @{
                    used_percent         = $used
                    reset_at             = $reset.ToUnixTimeSeconds()
                    limit_window_seconds = 30 * 24 * 3600   # >= 30 days is "Monthly" in T3
                }
            }
        } | ConvertTo-Json -Depth 5 -Compress
        $account.CachedAt = [datetime]::UtcNow
    }
    $account.Cached
}

function Send-Json($context, [int]$status, $object) {
    $bytes = [Text.Encoding]::UTF8.GetBytes(($object | ConvertTo-Json -Depth 6 -Compress))
    $context.Response.StatusCode = $status
    $context.Response.ContentType = 'application/json'
    $context.Response.OutputStream.Write($bytes, 0, $bytes.Length)
    $context.Response.Close()
}

# http://localhost:<port>/ needs no URL ACL or admin rights; 127.0.0.1 or + would.
$listener = [System.Net.HttpListener]::new()
$listener.Prefixes.Add("http://localhost:$Port/")
$listener.Start()
Write-Host "Copilot usage hub on http://localhost:$Port for: $($accounts.Login -join ', ')"
Write-Host "Management key: $keyFile"

try {
    while ($listener.IsListening) {
        $context = $listener.GetContext()
        $request = $context.Request
        try {
            if ($request.Headers['Authorization'] -ne "Bearer $managementKey") {
                Send-Json $context 401 @{ error = 'unauthorized' }; continue
            }
            switch -Regex ("$($request.HttpMethod) $($request.Url.AbsolutePath)") {
                '^GET /v0/management/auth-files/?$' {
                    Send-Json $context 200 @{ files = @($accounts | ForEach-Object {
                                @{ id = "copilot-$($_.Login)"; auth_index = $_.Index; provider = 'codex'; email = "Copilot · $($_.Login)" }
                            })
                    }
                    break
                }
                '^POST /v0/management/api-call/?$' {
                    $body = [IO.StreamReader]::new($request.InputStream).ReadToEnd() | ConvertFrom-Json
                    $account = $accounts | Where-Object Index -EQ $body.auth_index
                    if ($account -and $body.url -match '/wham/usage$') {
                        Send-Json $context 200 @{ status_code = 200; body = (Get-CodexUsageBody $account) }
                    }
                    else {
                        Send-Json $context 200 @{ status_code = 404; body = '' }
                    }
                    break
                }
                default { Send-Json $context 404 @{ error = 'not found' } }
            }
        }
        catch {
            Write-Warning $_.Exception.Message
            try { Send-Json $context 500 @{ error = $_.Exception.Message } } catch {}
        }
    }
}
finally {
    $listener.Stop()
}
