---
name: windows-dev-drive
description: 'Sets up, audits and tunes a Windows Dev Drive: creates a ReFS partition or VHDX, marks it trusted, checks Microsoft Defender performance mode and the filter allow list, redirects NuGet, npm, pnpm, pip, uv, Cargo, vcpkg, Gradle and Maven caches onto it, and moves existing repos across. Use only when the user explicitly asks about a Dev Drive: creating one, an untrusted or still-slow Dev Drive, package caches still on C:, a tool that broke on the Dev Drive (ProjFS, Docker, Process Monitor), or moving repos onto it. Not for Defender exclusions for tools on C: (use windows-defender-dev) or a generally slow PC (use windows-perf).'
metadata:
  version: "1.1.0"
---

# Windows Dev Drive

A Dev Drive is a ReFS volume with developer-specific file system optimisations, a *trusted*
flag, and control over which minifilters attach. On a trusted Dev Drive, Microsoft Defender
runs in **performance mode** — scans are deferred until after the file open completes
(async) instead of blocking it (sync). Microsoft measures large wins on clone, restore and
build; the biggest single factor is that build output and package caches stop being scanned
synchronously.

**Start with the audit.** Most machines already have a Dev Drive that is mis-tuned rather
than missing.

Paths under `scripts/` are relative to this skill's folder: run them by full path, or from that folder.

```powershell
powershell -ExecutionPolicy Bypass -File scripts/Test-DevDrive.ps1
```

Read-only. Reports prerequisites, machine policy, per-volume trust and attached filters,
Defender performance mode, Defender exclusions that overlap the drive, and which package
caches still live on `C:`. Ends with a numbered list of fixes.

## The four things that actually matter

| # | Setting | Check | Fix |
|---|---|---|---|
| 1 | Volume is ReFS **and trusted** | `fsutil devdrv query D:` | `fsutil devdrv trust D:` |
| 2 | Defender performance mode on | `(Get-MpPreference).PerformanceModeStatus` → `1` | `Set-MpPreference -PerformanceModeStatus Enabled` |
| 3 | Package caches point at the drive | `Test-DevDrive.ps1` | `Set-DevDriveCaches.ps1` |
| 4 | **No** Defender folder exclusions on the drive | `(Get-MpPreference).ExclusionPath` | `Remove-MpPreference -ExclusionPath 'D:\...'` |

Untrusted = synchronous real-time protection = no performance benefit at all. Trust is set
automatically at format time and is **per machine**: move the VHDX elsewhere and it comes
back untrusted.

## Do not add Defender exclusions for a Dev Drive

This is the most common mistake, and it points the opposite way from the `windows-defender-dev`
skill (https://github.com/guyvdn/skills/tree/main/skills/windows-defender-dev):

- A **folder exclusion** blocks scanning altogether — faster, but zero protection.
- **Performance mode** defers the scan — nearly the same speed, and the files still get scanned.

Microsoft's own wording: performance mode "provides significantly better protection than
other performance tuning methods, such as using folder exclusions, which block security
scans altogether." So exclude *tool* paths on `C:` (Visual Studio, MSBuild, `VBCSCompiler.exe`)
via `windows-defender-dev`, and leave the Dev Drive itself to performance mode. An exclusion
covering the whole drive root (`d:`) silently makes performance mode irrelevant.

## About to… → read

| About to… | Read |
|---|---|
| Create a Dev Drive (partition or VHDX), or recover one after a Windows reinstall, a lost VHDX or an ESP "Full repair needed" warning | [references/create.md](references/create.md) |
| Redirect package caches (NuGet, npm, pnpm, pip, uv, Cargo, vcpkg, Gradle, Maven), or decide what else belongs on the drive (TEMP, tools, WSL, Docker data) | [references/package-caches.md](references/package-caches.md) |
| Move existing repos onto the Dev Drive | [references/moving-repos.md](references/moving-repos.md) |
| Fix a tool that broke on the Dev Drive (ProjFS, Docker, Process Monitor, EDR), set the filter allow list, or deal with Group Policy / Intune | [references/filters-and-policy.md](references/filters-and-policy.md) |

| Script | What it does |
|---|---|
| `scripts/Test-DevDrive.ps1` | Read-only audit with a numbered list of fixes. Run it first. |
| `scripts/New-DevDriveVhdx.ps1` | Creates, formats and trusts a VHDX Dev Drive (elevated; `-WhatIf`). |
| `scripts/Set-DevDriveCaches.ps1` | Points package-cache variables at the drive, optionally moves content (`-WhatIf`). |
| `scripts/Compare-Trees.ps1` | Hashes two trees file by file after a copy (read-only). |

## Gotchas

- **`PerformanceModeStatus` is read one way and configured the other.** In PowerShell,
  `(Get-MpPreference).PerformanceModeStatus` is **`1` = Enabled, `0` = Disabled** — verified by
  setting each value and reading it back. The Intune CSP
  `./Device/Vendor/MSFT/Defender/Configuration/PerformanceModeStatus` uses the **opposite**
  map (`0` = enable, default; `1` = disable). Don't carry the CSP numbers over to
  `Get-MpPreference` output. Cross-check against Windows Security → Virus & threat protection
  → Manage settings → Dev Drive protection → *See volumes*, which lists each volume's real state.
- **Tamper protection can swallow `Set-MpPreference` silently** — no error, value unchanged.
  Always read the value back after setting it (`(Get-MpPreference).PerformanceModeStatus`)
  rather than trusting that the cmdlet succeeded.
- Performance mode needs Defender as the **primary** AV with real-time protection **on**, platform
  `4.18.2303.8`+ and intelligence `1.385.1455.0`+. Third-party AV gets no performance mode —
  only filter allow-list tuning.
- Performance mode does nothing for high `MsMpEng.exe` CPU. Use the Defender
  [Performance Analyzer](https://learn.microsoft.com/defender-endpoint/tune-performance-defender-antivirus)
  for that, or the `windows-perf` skill (https://github.com/guyvdn/skills/tree/main/skills/windows-perf). Elevated, in one `sudo` call:
  `New-MpPerformanceRecording -RecordTo x.etl -Seconds 30`, then
  `Get-MpPerformanceReport -Path x.etl -TopPaths 15 -TopPathsDepth 4 -TopExtensions 10 -TopFiles 20`.
  `TopProcesses` can come back with blank process names, so find the writer with
  `Get-CimInstance Win32_Process` instead. **A `node_modules` (re)install on the Dev Drive pinning
  MsMpEng at ~7 cores is expected**: performance mode defers each scan but still scans every file
  npm writes. It stops when the install does. Don't treat it as a missing exclusion.

## Reference

- [Set up a Dev Drive on Windows 11](https://learn.microsoft.com/en-us/windows/dev-drive/)
- [Protect Dev Drive using performance mode](https://learn.microsoft.com/en-us/defender-endpoint/microsoft-defender-endpoint-antivirus-performance-mode)
- [Configure Dev Drive security policy for enterprise devices](https://learn.microsoft.com/en-us/windows/dev-drive/group-policy)
- [Dev Drive for Performance Improvements in Visual Studio and Dev Boxes](https://aka.ms/vsdevdrive)
