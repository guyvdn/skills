<#
.SYNOPSIS
    Runs a script in the logged-on user's desktop session (or as SYSTEM) and returns its output.

.DESCRIPTION
    Run this ON the target, from an SSH session. An SSH login is a separate network logon:
    drive mappings it makes, GUI apps it starts and OneDrive hydration don't reach the
    user's desktop. This registers a one-shot scheduled task with -LogonType Interactive for
    the console user, runs the payload in their session, waits, prints everything the payload
    wrote (stdout, stderr, warnings) and removes the task again.

    With -AsSystem the task runs as SYSTEM instead (no desktop, no signed-in user needed),
    for what refuses a network logon, such as Windows Update API installs.

    The payload's output goes to a log in %ProgramData%\InDesktopSession, readable only by
    SYSTEM, Administrators and the user the task runs as; the log is deleted afterwards.

.PARAMETER ScriptPath
    Full path of the .ps1 to run (on the target).

.PARAMETER Elevated
    Run with the user's admin token (RunLevel Highest), without a UAC prompt.

.PARAMETER AsSystem
    Run as SYSTEM instead of the console user.

.PARAMETER TimeoutSeconds
    How long to wait for the payload. The task is stopped after that.

.EXAMPLE
    .\Invoke-InDesktopSession.ps1 -ScriptPath C:\Users\me\map-drive.ps1

.EXAMPLE
    .\Invoke-InDesktopSession.ps1 -ScriptPath C:\Users\me\install-store-app.ps1 -Elevated -TimeoutSeconds 900

.EXAMPLE
    .\Invoke-InDesktopSession.ps1 -ScriptPath C:\Users\me\install-updates.ps1 -AsSystem -TimeoutSeconds 3600
#>
[CmdletBinding(DefaultParameterSetName = 'User')]
param(
    [Parameter(Mandatory)][string]$ScriptPath,
    [Parameter(ParameterSetName = 'User')][switch]$Elevated,
    [Parameter(ParameterSetName = 'System', Mandatory)][switch]$AsSystem,
    [int]$TimeoutSeconds = 600
)
$ErrorActionPreference = 'Stop'

if (-not (Test-Path -LiteralPath $ScriptPath)) { throw "Payload not found: $ScriptPath" }

if ($AsSystem) {
    $user = 'SYSTEM'
    $level = 'Highest'
    $principal = New-ScheduledTaskPrincipal -UserId SYSTEM -LogonType ServiceAccount -RunLevel Highest
} else {
    $user = (Get-CimInstance Win32_ComputerSystem).UserName
    if (-not $user) { throw 'Nobody is signed in on the console; an interactive task has no session to run in. Use -AsSystem if no desktop is needed.' }
    $level = if ($Elevated) { 'Highest' } else { 'Limited' }
    $principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel $level
}

# Log folder that only SYSTEM, Administrators and the task's user can read: the payload may
# print secrets, and C:\Users\Public is readable by every user on the machine.
$logDir = Join-Path $env:ProgramData 'InDesktopSession'
New-Item -ItemType Directory -Force $logDir | Out-Null
$grants = @('*S-1-5-18:(OI)(CI)F', '*S-1-5-32-544:(OI)(CI)F')
if (-not $AsSystem) { $grants += "${user}:(OI)(CI)M" }
& icacls.exe $logDir /inheritance:r /grant:r @grants | Out-Null
if ($LASTEXITCODE -ne 0) { throw "icacls failed ($LASTEXITCODE) on $logDir" }

$task = 'InDesktopSession-' + [guid]::NewGuid().ToString('N').Substring(0, 8)
$log = Join-Path $logDir "$task.log"
# Single-quoted PowerShell literals: double any apostrophe in the paths so they stay intact.
$sp = $ScriptPath -replace "'", "''"
$lp = $log -replace "'", "''"
$cmd = "& { & '$sp' } *> '$lp'"
$action = New-ScheduledTaskAction -Execute powershell.exe -Argument "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -Command `"$cmd`""
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -ExecutionTimeLimit (New-TimeSpan -Seconds $TimeoutSeconds)

Register-ScheduledTask -TaskName $task -Action $action -Principal $principal -Settings $settings -Force | Out-Null
try {
    Start-ScheduledTask -TaskName $task
    $t0 = Get-Date
    do { Start-Sleep -Seconds 2 } while ((Get-ScheduledTask -TaskName $task).State -eq 'Running' -and ((Get-Date) - $t0).TotalSeconds -lt $TimeoutSeconds)
    $state = (Get-ScheduledTask -TaskName $task).State
    if ($state -eq 'Running') { Stop-ScheduledTask -TaskName $task; Write-Warning "Payload still running after $TimeoutSeconds s; stopped." }
    '[{0}] {1} as {2} ({3}), result {4}, {5:N0} s' -f $task, (Split-Path $ScriptPath -Leaf), $user, $level, (Get-ScheduledTaskInfo -TaskName $task).LastTaskResult, ((Get-Date) - $t0).TotalSeconds
    if (Test-Path -LiteralPath $log) { Get-Content -LiteralPath $log }
} finally {
    Unregister-ScheduledTask -TaskName $task -Confirm:$false -ErrorAction SilentlyContinue
    Remove-Item -LiteralPath $log -Force -ErrorAction SilentlyContinue
}
