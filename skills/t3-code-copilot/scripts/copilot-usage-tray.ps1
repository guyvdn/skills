<#
.SYNOPSIS
Shows GitHub Copilot premium-request usage as a taskbar (notification area) icon that refreshes itself.
.DESCRIPTION
The icon shows the percentage used, coloured by pace: green while on or under an even spread over
the period's workdays (weekends don't count), orange above it, red more than 10 points above it.
The tooltip shows credits used, a progress bar with the expected position, and the reset date.
Right-click: refresh now or exit. Double-click also refreshes.

The percentage comes from the quota, or from -BudgetCredits when set (for a cost centre with no
quota, or a self-imposed budget). With neither, the icon shows raw credits in blue.

The account is a gh config dir (GH_CONFIG_DIR), as for copilot-usage-hub.ps1, so the machine-wide
active gh account never matters or changes. Without -GhConfigDir it uses gh's default config.
The source, /copilot_internal/user, is undocumented and can change.
.EXAMPLE
./copilot-usage-tray.ps1 -GhConfigDir "$HOME\.gh-work"
.EXAMPLE
./copilot-usage-tray.ps1 -GhConfigDir "$HOME\.gh-work" -BudgetCredits 50000
#>
param(
    [string]$GhConfigDir = '',
    [int]$IntervalMinutes = 5,
    [int]$BudgetCredits = 0
)

Add-Type -AssemblyName System.Windows.Forms, System.Drawing

if (-not ('Native.Icons' -as [type])) {
    Add-Type -Namespace Native -Name Icons -MemberDefinition '[DllImport("user32.dll")] public static extern bool DestroyIcon(IntPtr h);'
}

# This process only runs gh for this one account. GH_TOKEN/GITHUB_TOKEN override a config dir,
# so they are cleared (an identity hook may have set them in the shell that starts this).
if ($GhConfigDir) {
    $env:GH_CONFIG_DIR = $GhConfigDir
    Remove-Item Env:GH_TOKEN, Env:GITHUB_TOKEN -ErrorAction SilentlyContinue
}

function New-UsageIcon([string]$text, [System.Drawing.Color]$color) {
    $bmp = New-Object System.Drawing.Bitmap 32, 32
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = 'AntiAlias'
    $g.TextRenderingHint = 'AntiAliasGridFit'
    $g.FillEllipse((New-Object System.Drawing.SolidBrush $color), 0, 0, 31, 31)
    $size = if ($text.Length -ge 3) { 13 } else { 17 }
    $font = New-Object System.Drawing.Font 'Segoe UI', $size, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
    $fmt = New-Object System.Drawing.StringFormat
    $fmt.Alignment = 'Center'; $fmt.LineAlignment = 'Center'
    $g.DrawString($text, $font, [System.Drawing.Brushes]::White, (New-Object System.Drawing.RectangleF 0, 1, 32, 32), $fmt)
    $handle = $bmp.GetHicon()
    $icon = [System.Drawing.Icon]::FromHandle($handle).Clone()
    [Native.Icons]::DestroyIcon($handle) | Out-Null
    $g.Dispose(); $bmp.Dispose()
    $icon
}

# Expected usage in % if the budget is spread evenly over the workdays of the period
function Get-ExpectedPercent([datetime]$periodEnd) {
    $start = $periodEnd.AddMonths(-1)
    $now = Get-Date
    $total = 0.0; $elapsed = 0.0
    for ($d = $start.Date; $d -lt $periodEnd.Date; $d = $d.AddDays(1)) {
        if ($d.DayOfWeek -in 'Saturday', 'Sunday') { continue }
        $total++
        if ($d -lt $now.Date) { $elapsed++ }
        elseif ($d -eq $now.Date) {
            # today counts in proportion to the working day (08:00-18:00)
            $elapsed += [math]::Min(1, [math]::Max(0, ($now.TimeOfDay.TotalHours - 8) / 10))
        }
    }
    if ($total -eq 0) { return $null }
    [math]::Round($elapsed / $total * 100, 1)
}

$tray = New-Object System.Windows.Forms.NotifyIcon
$tray.Visible = $true

function Update-Usage {
    try {
        $json = gh api /copilot_internal/user
        if ($LASTEXITCODE -ne 0) { throw "gh api failed (config dir: '$GhConfigDir')." }
        $user = $json | ConvertFrom-Json
        $q = $user.quota_snapshots.premium_interactions
        $credits = [int]$q.credits_used
        $reset = [datetime]::ParseExact($user.quota_reset_date, 'yyyy-MM-dd', [cultureinfo]::InvariantCulture)
        $stamp = "Reset $($reset.ToString('d MMM')) | $(Get-Date -Format 'HH:mm')"
        if ($BudgetCredits -gt 0) {
            $used = [math]::Round($credits / $BudgetCredits * 100, 1)
        }
        elseif (-not $q.unlimited) {
            $used = [math]::Round(100 - $q.percent_remaining, 1)
        }
        else { $used = $null }   # no quota and no budget: credits only, no percentage
        if ($null -eq $used) {
            $label = if ($credits -ge 1000) { '{0}k' -f [math]::Round($credits / 1000) } else { [string]$credits }
            $color = 'SteelBlue'
            $tip = "Copilot: $credits credits used (no quota)`n$stamp"
        }
        else {
            $label = if ($used -ge 10) { [string][math]::Round($used) } else { $used.ToString('0.#', [cultureinfo]::InvariantCulture) }
            $expected = Get-ExpectedPercent $reset
            if ($null -ne $expected) {
                # colour follows pace: above the workday schedule = orange, more than 10 points above = red
                $ahead = $used - $expected
                $color = if ($ahead -gt 10) { 'Firebrick' } elseif ($ahead -gt 0) { 'DarkOrange' } else { 'SeaGreen' }
                $sign = if ($ahead -gt 0) { '+' } else { '' }
                $cells = 20
                $filled = [math]::Min($cells, [math]::Round($used / 100 * $cells))
                $mark = [math]::Min($cells - 1, [math]::Round($expected / 100 * $cells))
                $bar = -join (0..($cells - 1) | ForEach-Object {
                        if ($_ -eq $mark) { [char]0x2503 } elseif ($_ -lt $filled) { [char]0x2588 } else { [char]0x2591 }
                    })
                $tip = "Copilot: $credits credits ($used%)`n$bar`nSchedule $expected% ($sign$([math]::Round($ahead,1)))`n$stamp"
            }
            else {
                $color = if ($used -ge 90) { 'Firebrick' } elseif ($used -ge 70) { 'DarkOrange' } else { 'SeaGreen' }
                $tip = "Copilot: $credits credits used`nQuota: $used% used`n$stamp"
            }
        }
        $old = $tray.Icon
        $tray.Icon = New-UsageIcon $label ([System.Drawing.Color]::FromName($color))
        if ($old) { $old.Dispose() }
    }
    catch {
        $tip = "Copilot: refresh failed`n$($_.Exception.Message)"
        $tray.Icon = New-UsageIcon '!' ([System.Drawing.Color]::Gray)
    }
    # NotifyIcon.Text is limited to 127 characters
    $tray.Text = $tip.Substring(0, [math]::Min(127, $tip.Length))
}

$menu = New-Object System.Windows.Forms.ContextMenuStrip
$menu.Items.Add('Refresh now').add_Click({ Update-Usage }) | Out-Null
$menu.Items.Add('Exit').add_Click({
        $tray.Visible = $false; $tray.Dispose(); [System.Windows.Forms.Application]::Exit()
    }) | Out-Null
$tray.ContextMenuStrip = $menu
$tray.add_DoubleClick({ Update-Usage })

$timer = New-Object System.Windows.Forms.Timer
$timer.Interval = $IntervalMinutes * 60 * 1000
$timer.add_Tick({ Update-Usage })
$timer.Start()

Update-Usage

# "Always show" (IsPromoted) is keyed in Windows to the exact pwsh.exe path. With PowerShell from the
# Store that path contains the version, so after an update the icon drops back under the ^ arrow.
# Windows only creates the setting once the icon has been shown: wait, then set it.
$promote = New-Object System.Windows.Forms.Timer
$promote.Interval = 5000
$promote.add_Tick({
        $promote.Stop()
        $exe = "*\$(Split-Path $PSHOME -Leaf)\pwsh.exe"
        Get-ChildItem 'HKCU:\Control Panel\NotifyIconSettings' -ErrorAction SilentlyContinue |
            Where-Object { $p = Get-ItemProperty $_.PSPath; $p.ExecutablePath -like $exe -and $p.IsPromoted -ne 1 } |
            ForEach-Object { Set-ItemProperty $_.PSPath -Name IsPromoted -Value 1 -Type DWord }
    })
$promote.Start()

[System.Windows.Forms.Application]::Run()
