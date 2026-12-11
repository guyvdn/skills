<#
.SYNOPSIS
Installs (or removes) the Copilot usage tray icon as a startup item and keeps it visible.
.DESCRIPTION
- Creates a Startup-folder shortcut (hidden window); no admin rights needed.
- Points it at a pwsh.exe path that survives PowerShell updates (see the comment at $pwsh).
- Starts the icon now, so Windows 11 creates its notification-area setting, and sets IsPromoted
  (HKCU\Control Panel\NotifyIconSettings) so it stays on the taskbar instead of under the ^ arrow.
  Windows keys that setting to the program (pwsh.exe), so every PowerShell 7 tray icon stays
  visible. The tray script re-applies it at each start, because a PowerShell update changes the key.
- The account lives only in the shortcut, not in the script.
.EXAMPLE
./install-copilot-usage-tray.ps1 -GhConfigDir "$HOME\.gh-work" -BudgetCredits 50000
.EXAMPLE
./install-copilot-usage-tray.ps1 -Remove
#>
param(
    [string]$GhConfigDir,
    [int]$BudgetCredits = 0,
    [switch]$Remove
)

$ErrorActionPreference = 'Stop'
$shortcut = Join-Path ([Environment]::GetFolderPath('Startup')) 'Copilot usage tray.lnk'
$script = Join-Path $PSScriptRoot 'copilot-usage-tray.ps1'
# Not $PSHOME: with PowerShell from the Microsoft Store that is a versioned folder, which the next
# update deletes, after which the shortcut silently starts nothing. Get-Command then returns the
# app execution alias in %LOCALAPPDATA%\Microsoft\WindowsApps, which stays put.
$pwsh = (Get-Command pwsh.exe).Source
# Recognise our own process by the script path in its command line
$pattern = 'copilot-usage-tray\.ps1'

function Get-TrayProcess {
    Get-CimInstance Win32_Process -Filter "Name = 'pwsh.exe'" | Where-Object { $_.CommandLine -match $pattern }
}

if ($Remove) {
    Remove-Item $shortcut -ErrorAction SilentlyContinue
    Get-TrayProcess | ForEach-Object { Stop-Process -Id $_.ProcessId }
    Write-Host 'Startup item removed and icon stopped.'
    return
}

$arguments = "-NoProfile -WindowStyle Hidden -File `"$script`""
if ($GhConfigDir) { $arguments += " -GhConfigDir `"$GhConfigDir`"" }
if ($BudgetCredits -gt 0) { $arguments += " -BudgetCredits $BudgetCredits" }

$link = (New-Object -ComObject WScript.Shell).CreateShortcut($shortcut)
$link.TargetPath = $pwsh
$link.Arguments = $arguments
$link.WorkingDirectory = Split-Path $script
$link.WindowStyle = 7
$link.Save()
Write-Host "Shortcut created: $shortcut"

if (-not (Get-TrayProcess)) {
    Start-Process $pwsh -ArgumentList $arguments -WindowStyle Hidden
    Start-Sleep -Seconds 5
}

$settings = Get-ChildItem 'HKCU:\Control Panel\NotifyIconSettings' |
    Where-Object { (Get-ItemProperty $_.PSPath).ExecutablePath -like '*\pwsh.exe' }
if (-not $settings) { Write-Warning 'No notification-area setting for pwsh.exe yet; the icon sets it itself after 5 s.' }
foreach ($s in $settings) { Set-ItemProperty $s.PSPath -Name IsPromoted -Value 1 -Type DWord }
Write-Host "Always-show set for $(@($settings).Count) pwsh icon(s)."
