---
name: windows-display-dimming
description: 'Finds and turns off what makes a Windows laptop screen dim or brighten by itself (ambient-light adaptive brightness, content-adaptive dimming such as Intel DPST, AMD Vari-Bright or CABC, and battery-saver dimming), and installs a boot task so the fix survives feature updates. Use only when the user explicitly asks why the screen dims, brightens or shifts contrast on its own, on dark windows or on battery, why it came back after an update, or how to turn off adaptive, dynamic or automatic brightness.'
metadata:
  version: "1.0.0"
---

# Windows display auto-dimming

Three unrelated mechanisms dim a laptop panel on their own, and users describe all of them
as "dynamic brightness". Identify which one before changing anything — the fix for each is
in a different place, and the most common one is *not* the setting people reach for first.

Paths under `scripts/` are relative to this skill's folder: run them by full path, or from that folder.

**Start with the audit.** Read-only, changes nothing. Run it elevated: without admin the GPU
driver registry values may be unreadable (it warns when not elevated).

```powershell
powershell -ExecutionPolicy Bypass -File scripts/Test-DisplayDimming.ps1
```

## The three mechanisms

| # | Mechanism | Reacts to | Where it lives |
|---|---|---|---|
| 1 | **Adaptive brightness** | Room light, via an ambient light sensor | `powercfg` `SUB_VIDEO ADAPTBRIGHT` |
| 2 | **Content-adaptive dimming** (CABC / Intel DPST / AMD Vari-Bright) | What is **on screen** — dims on dark content | GPU driver registry |
| 3 | **Battery-saver dimming** | Unplugging | `powercfg` `SUB_ENERGYSAVER ESBRIGHTNESS` |

The distinguishing question: **does it change when you switch between a dark and a light
window, with the room light constant?** If yes it is #2, and turning off "adaptive
brightness" will do nothing — that setting only governs #1. Most reports land here.

#2 is also the one that looks like a *contrast* change rather than a brightness change,
because the driver raises pixel values as it drops the backlight to disguise the dimming.

## Fixing it

Supported UI paths first — they apply immediately and survive driver updates:

- **#1** — Settings → System → Power & battery → *Screen brightness* → uncheck *Change
  brightness automatically when lighting changes*
- **#2** — Settings → System → Display → **Brightness** → *Change brightness based on
  content* → **Off**. Not "On battery only". On Intel also check **Intel Arc Control /
  Graphics Command Center → System → Power → Display Power Savings**, which has
  **separate toggles for Plugged In and On Battery** — missing the second one is the usual
  reason "I already turned it off" is wrong.
- **#3** — Settings → System → Power & battery → Energy saver → *Lower screen brightness*

Then the script, which enforces #1 and #2 and is idempotent. It **requires** an elevated
session (`#Requires -RunAsAdministrator`), and so do `-InstallTask` / `-UninstallTask` below:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/Disable-AdaptiveDimming.ps1 -RestartAdapter
# from an unelevated agent shell: Windows sudo (11 24H2+, Settings > System > Advanced), one UAC prompt
sudo powershell -NoProfile -ExecutionPolicy Bypass -File "FULL_PATH\scripts\Disable-AdaptiveDimming.ps1" -RestartAdapter
```

### The registry values

Intel DPST, under the display class key
`HKLM\SYSTEM\CurrentControlSet\Control\Class\{4d36e968-e325-11ce-bfc1-08002be10318}\<NNNN>`:

| Value | Meaning | Want |
|---|---|---|
| `PowerDpstAggressivenessLevel` | `REG_BINARY`, first byte 0–6 | `00 00 00 00` |
| `Dpst6_3ApplyExtraDimming` | `REG_DWORD` extra dimming pass | `0` |

AMD equivalent: `PP_VariBrightEnableDefault` = `0`.

**Do not hardcode subkey `0000`.** The index changes when a driver package is re-staged,
which is exactly the situation these scripts exist for. Match on `DriverDesc` instead.

`FeatureTestControl = 0x8000` is the old advice for this and is obsolete — it does nothing
on modern Xe/Arc drivers.

## Changes only apply when the driver reloads

The driver reads these values at init, so a registry write does nothing until the next
driver load. `-RestartAdapter` forces it now via `pnputil /restart-device` (the screen
blanks for a second); otherwise it takes effect at the next boot.

## Making it stick across feature updates

**A Windows feature update re-stages the graphics driver package and resets its power
policy.** This is the usual answer to "it came back" or "this started last week and I
changed nothing" — it is not a setting the user touched. On the Insider channels it
recurs every few weeks.

Confirm the timing before blaming anything else:

```powershell
# feature-update window
Get-ChildItem C:\Windows\Panther\setupact.log | Select-Object LastWriteTime
(Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion').InstallDate  # unix seconds

# when the driver package was staged (iigd* = Intel graphics)
Get-ChildItem C:\Windows\System32\DriverStore\FileRepository -Filter 'iigd*' -Directory |
    Select-Object Name, CreationTime

# Insider channel - if set, expect this to recur
Get-ItemProperty 'HKLM:\SOFTWARE\Microsoft\WindowsSelfHost\Applicability' |
    Select-Object BranchName, EnablePreviewBuilds
```

Note that a feature update often keeps the **same driver version** while still resetting
the values, so comparing version numbers will not reveal it — compare DriverStore folder
`CreationTime` instead.

`iigd*` matches Intel only; for another GPU, filter on the *Original Name* that
`pnputil /enum-drivers /class Display` lists (the `FileRepository` folder names start with it).

Install the self-healing task:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/Disable-AdaptiveDimming.ps1 -InstallTask
powershell -ExecutionPolicy Bypass -File scripts/Disable-AdaptiveDimming.ps1 -UninstallTask
```

It copies the script to `%ProgramData%\AdaptiveDimmingFix` and registers a **SYSTEM** task
at boot with a 1-minute delay. Deploying outside the repo is deliberate: a boot task must
not depend on a working copy that can be moved or deleted.

Two settings matter on a laptop and are **not** the defaults —
`-AllowStartIfOnBatteries` and `-DontStopIfGoingOnBatteries`. Without them the task is
skipped on battery, which is when the dimming is most noticeable.

The task deliberately does **not** restart the adapter: at boot the driver has already
read the registry, so a restart there would be a pointless screen flash. After an update
wipes the settings you get one boot of dimming, then it self-heals.

## Verifying

```powershell
powershell -ExecutionPolicy Bypass -File scripts/Test-DisplayDimming.ps1
Get-Content $env:ProgramData\AdaptiveDimmingFix\adaptive-dimming.log -Tail 10
Get-ScheduledTaskInfo -TaskName 'Disable Adaptive Dimming' | Select-Object LastRunTime, LastTaskResult
```

`LastTaskResult` must be `0`. Run the task once by hand after installing — running as
SYSTEM is not the same as running as the signed-in user, and a task that only fails at
boot is easy to miss.

## Gotchas

- **`powercfg -query` exits 0 and prints only the scheme header when a setting is hidden**
  on the active scheme. Check that the output actually matched; do not trust `$LASTEXITCODE`.
- Vendor power utilities (HP Power Manager, Lenovo Vantage, Dell Power Manager) layer their
  own profiles on top and can re-enable dimming when the user switches profile. If the
  setting reverts without an OS update, look there.
