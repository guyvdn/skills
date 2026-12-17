---
name: windows-defender-dev
description: 'Adds Microsoft Defender path and process exclusions for developer tools on C: (Visual Studio 2022/2026, VS Code, JetBrains Rider, .NET SDK, NuGet, MSBuild, SSMS) and for project folders the user names, and finds bogus quoted exclusions left by earlier runs. Use only when the user explicitly asks to add, check or fix Windows Defender exclusions for development, or blames Defender for slow builds or IntelliSense lag. Not for folders on a Dev Drive, which rely on performance mode instead (use windows-dev-drive), nor for general slowness or high MsMpEng CPU (use windows-perf).'
metadata:
  version: "1.1.0"
---

# Windows Defender Exclusions for Developers

Configure Windows Defender to stop scanning build output, compiler processes, and IDE caches — the main cause of slow builds and IntelliSense lag on Windows.

Paths under `scripts/` are relative to this skill's folder: run them by full path, or from that folder.

## What this costs

An exclusion is not a speed-up for free: it switches scanning **off**, it does not defer it.

- A **path exclusion** means nothing written under that folder is scanned. Several of the
  paths below are user-writable (`%LOCALAPPDATA%\Temp\VS`, `%APPDATA%\Code`,
  `%USERPROFILE%\.vscode\extensions`, the NuGet caches), so a malicious package or extension
  landing there is not caught on write.
- A **process exclusion** by bare name (`Code.exe`, `testhost.exe`) skips scanning of the files
  that process opens, and it applies to any process with that name, wherever it runs from.

Tell the user this before applying, and prefer a Dev Drive with performance mode for source
and package caches: it defers scans instead of skipping them (see the `windows-dev-drive` skill,
https://github.com/guyvdn/skills/tree/main/skills/windows-dev-drive).

## Step 1 — Ask for project folders

Before applying, ask the user:
> "What are the paths to your project/source folders? (e.g. D:\source, D:\projects)"

> **Skip folders that live on a Dev Drive.** A ReFS Dev Drive already gets Microsoft Defender
> *performance mode* (async scanning), which is faster than nothing and still scans the files.
> A path exclusion blocks scanning altogether and gains almost nothing on top. Check with
> `Get-Volume | Where-Object FileSystemType -eq 'ReFS'`, then confirm it is *trusted* with
> `fsutil devdrv query D:` (elevated) — it should print "This is a trusted developer volume"
> and list `WdFilter` among the attached filters. An untrusted ReFS volume gets full
> synchronous scanning. See the `windows-dev-drive` skill
> (https://github.com/guyvdn/skills/tree/main/skills/windows-dev-drive). Tool paths
> on `C:` (below) are still worth excluding.

## Step 2 — Run the script

Requires an elevated session (`#Requires -RunAsAdministrator`). It never prompts: pass the
folders with `-ProjectFolders`, or `-NoProjectFolders` to add only the tool paths. With neither,
it stops with an error and changes nothing.

From an elevated PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -Command "& './scripts/Set-DefenderExclusions.ps1' -ProjectFolders 'D:\projects','D:\source'"
powershell -ExecutionPolicy Bypass -File scripts/Set-DefenderExclusions.ps1 -NoProjectFolders
```

From an unelevated agent shell, use Windows `sudo` (Windows 11 24H2+, enabled in Settings ▸
System ▸ Advanced), one UAC prompt per call, with the script's full path:

```powershell
sudo pwsh -NoProfile -ExecutionPolicy Bypass -Command "& 'FULL_PATH\scripts\Set-DefenderExclusions.ps1' -ProjectFolders 'D:\projects','D:\source'"
```

The script is idempotent — safe to re-run, skips already-present exclusions.

> `-ProjectFolders` takes an array, so it needs `-Command` rather than `-File`. With
> `powershell -File`, `-ProjectFolders "D:\a","D:\b"` binds as a **single** string with the
> quotes embedded, which Defender would store as one bogus path. The script splits such a
> value back into separate paths and warns about any existing bogus entry; `-Command` is
> still the form to use.

## Step 3 — Verify

Reading exclusions needs elevation too — unelevated, `ExclusionPath` returns
`N/A: Must be an administrator to view exclusions`. From an unelevated agent shell, use
Windows `sudo` (Windows 11 24H2+, enabled in Settings ▸ System ▸ Advanced) rather than
elevating the whole session: `sudo pwsh -NoProfile -Command "(Get-MpPreference).ExclusionPath"`.

```powershell
$p = Get-MpPreference
$p.ExclusionPath
$p.ExclusionProcess
$p.ExclusionPath | Where-Object { $_ -match '"' }   # must print nothing
```

An entry with quotes inside it (`"D:\a","D:\b"`) is one bogus path from an older `-File`
run. It matches nothing, so it excludes nothing; remove it with
`Remove-MpPreference -ExclusionPath 'ENTRY_AS_PRINTED'` (elevated), pasting the entry
exactly as printed, quotes included.

## What the script adds

### Path exclusions

| Path | Notes |
|---|---|
| User-supplied project folders | Provided interactively |
| `C:\Program Files\Microsoft Visual Studio` | Covers VS 2022 (v17, `\2022\`) and VS 2026 (v18, `\2026\`) |
| `C:\Program Files (x86)\Microsoft Visual Studio` | VS 2019 and earlier (x86 installer host) |
| `C:\Program Files\Microsoft VS Code` | VS Code system-wide install |
| `%LOCALAPPDATA%\Programs\Microsoft VS Code` | VS Code per-user install |
| `%USERPROFILE%\.vscode\extensions` | VS Code extensions — most-scanned VS Code path |
| `%APPDATA%\Code` | VS Code user data, settings, and language server caches |
| `C:\Program Files\dotnet`, `C:\Program Files (x86)\dotnet` | .NET SDK |
| `C:\Program Files\Microsoft SDKs`, `C:\Program Files (x86)\Microsoft SDKs` | Windows/Azure SDKs |
| `C:\Program Files\Microsoft SQL Server`, `C:\Program Files (x86)\Microsoft SQL Server` | SQL Server tooling |
| `C:\Program Files (x86)\Microsoft SQL Server Management Studio 18` | SSMS 18 — 32-bit installer, lives in `(x86)` |
| `C:\Program Files\Microsoft SQL Server Management Studio 19/20/21` | SSMS 19+ — 64-bit, lives in `Program Files` |
| `C:\Program Files\JetBrains` | Full Rider install |
| `%LOCALAPPDATA%\JetBrains` | Rider per-version caches |
| `%APPDATA%\JetBrains` | Rider settings |
| `%USERPROFILE%\.nuget`, `%LOCALAPPDATA%\NuGet`, `%APPDATA%\NuGet` | NuGet package caches |
| `%USERPROFILE%\.dotnet`, `%LOCALAPPDATA%\Microsoft\dotnet` | .NET SDK user cache |
| `%USERPROFILE%\.librarymanager` | LibMan (client-side library manager) |
| `%LOCALAPPDATA%\Temp\VS`, `%LOCALAPPDATA%\Temp\VSFeedbackIntelliCodeLogs` | VS temp files |
| `%LOCALAPPDATA%\GitCredentialManager`, `%LOCALAPPDATA%\GitHubVisualStudio` | Git credential helpers |
| `%LOCALAPPDATA%\Microsoft\VisualStudio`, `%LOCALAPPDATA%\Microsoft\VisualStudio Services` | VS IDE state |
| `%LOCALAPPDATA%\Microsoft\VSApplicationInsights`, `%LOCALAPPDATA%\Microsoft\VSCommon` | VS telemetry/common |
| `%APPDATA%\Microsoft\VisualStudio`, `%APPDATA%\Visual Studio Setup`, `%APPDATA%\vstelemetry` | VS roaming state |
| `C:\ProgramData\Microsoft\VisualStudio`, `C:\ProgramData\Microsoft Visual Studio` | VS machine-wide state |
| `C:\ProgramData\Microsoft\NetFramework` | .NET Framework machine cache |
| `C:\Windows\Microsoft.NET`, `C:\Windows\assembly` | .NET runtime |

### Process exclusions

| Process | Notes |
|---|---|
| `devenv.exe` | Visual Studio IDE |
| `MSBuild.exe` | Build engine |
| `VBCSCompiler.exe` | Roslyn compiler server — biggest build-time impact |
| `ServiceHub.Host.dotnet.x64.exe` | VS 2022 v17.4+ / v18 ServiceHub host |
| `ServiceHub.RoslynCodeAnalysisService.exe` | IntelliSense / code analysis |
| `ServiceHub.Host.CLR.x86.exe` | VS 2022 v17.3 and earlier |
| `ServiceHub.SettingsHost.exe` | VS settings |
| `ServiceHub.IdentityHost.exe` | VS identity |
| `ServiceHub.VSDetouredHost.exe` | VS detoured host |
| `Microsoft.ServiceHub.Controller.exe` | ServiceHub controller |
| `vstest.console.exe` | Test runner |
| `testhost.exe` | Test host |
| `PerfWatson2.exe` | VS performance watcher |
| `sqlwriter.exe` | SQL Server VSS writer |
| `Code.exe` | Visual Studio Code |
| `Ssms.exe` | SQL Server Management Studio |

## Gotchas

- Requires an **elevated (admin) PowerShell** session.
- Visual Studio 2022 (v17) installs under `\2022\` and Visual Studio 2026 (v18) installs under `\2026\` — both are covered by excluding the parent path `C:\Program Files\Microsoft Visual Studio`.
- All JetBrains Rider per-version folders (`Rider2024.1`, `Rider2024.2`, etc.) are covered by excluding the parent `%LOCALAPPDATA%\JetBrains`.
- `VBCSCompiler.exe` is the single biggest win — it stays resident between builds and Defender hammers it on every recompile.
