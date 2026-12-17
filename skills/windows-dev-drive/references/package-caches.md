# Dev Drive: package caches and what belongs on it

## Redirecting package caches

```powershell
powershell -ExecutionPolicy Bypass -File scripts/Set-DevDriveCaches.ps1 -DriveLetter D -WhatIf
powershell -ExecutionPolicy Bypass -File scripts/Set-DevDriveCaches.ps1 -DriveLetter D -Move

# Subset of caches — an array parameter, so use -Command, not -File
powershell -ExecutionPolicy Bypass -Command "& './scripts/Set-DevDriveCaches.ps1' -DriveLetter D -Caches NuGet,Npm -Move"
```

> **`-File` cannot pass arrays.** `-File ... -Caches NuGet,Npm` fails validation (one literal
> string `NuGet,Npm`). The scripts set `PositionalBinding = $false`, so `-Caches NuGet Npm`
> errors instead of binding `Npm` to another parameter; multi-value arguments need `-Command`.

Idempotent, supports `-WhatIf`. Defaults to **User** scope and a per-user root
`D:\packages\USERNAME` (Microsoft's ACL recommendation for multi-user devices); `-Scope Machine`
is the `setx /M` equivalent and needs elevation. `-Move` relocates existing content with
`robocopy /MOVE` — close Visual Studio, IDEs and build agents first. A cache that a running
process still references is **copied, not moved**, and listed at the end for later deletion:
MCP servers launched with `npx` (e.g. `@playwright/mcp`) run straight out of
`npm-cache\_npx`, and moving that folder under them breaks the live session.

| Tool | Variable | Old default |
|---|---|---|
| NuGet (dotnet, MSBuild, VS) | `NUGET_PACKAGES` | `%USERPROFILE%\.nuget\packages` |
| npm | `npm_config_cache` | `%LocalAppData%\npm-cache` (npm 7+), `%AppData%\npm-cache` (older) |
| pnpm | `pnpm_config_store_dir` | `%LocalAppData%\pnpm\store` |
| pip | `PIP_CACHE_DIR` | `%LocalAppData%\pip\Cache` |
| uv | `UV_CACHE_DIR` | `%LocalAppData%\uv\cache` |
| Cargo | `CARGO_HOME` | `%USERPROFILE%\.cargo` |
| vcpkg | `VCPKG_DEFAULT_BINARY_CACHE` | `%LOCALAPPDATA%\vcpkg\archives` |
| Gradle | `GRADLE_USER_HOME` | `%USERPROFILE%\.gradle` |
| Maven | `MAVEN_OPTS` (`-Dmaven.repo.local=`) | `%USERPROFILE%\.m2\repository` |

Environment variable changes need a restart of open consoles, IDEs and Visual Studio — often
a reboot in practice.

### NuGet: prefer NuGet.config over the env var for repo-scoped work

`NUGET_PACKAGES` **overrides** `globalPackagesFolder` in every `NuGet.config`, including
repository-specific settings. For a single repo, set `globalPackagesFolder` in the config
instead; use the env var only for a machine-wide default.

```powershell
dotnet nuget locals global-packages --list   # verify the effective path
```

Known issue: `dotnet tool` does not respect the NuGet packages path
([dotnet/sdk#15306](https://github.com/dotnet/sdk/issues/15306)).

### pnpm: env var, not `pnpm config set`

- **pnpm 11 reads `pnpm_config_*` environment variables** — `npm_config_store_dir` is
  silently ignored (verified 2026-09-26 on pnpm 11.4.0: `pnpm config get store-dir` stays
  `undefined`).
- `pnpm config set store-dir … --global` **refuses to run** if pnpm's global bin directory
  isn't on `PATH` (`The configured global bin directory … is not in PATH`), so the env var is
  also the more reliable route.
- Without an explicit store-dir, pnpm puts a store at the **root of whichever drive the
  project is on** (`<drive>:\.pnpm-store`) so it can hard-link — so old projects leave stray
  stores like `D:\.pnpm-store` behind. Verify from a folder on the Dev Drive with
  `pnpm store path` (should print `<root>\pnpm\v11`).
- Keep store and projects on the **same** volume: across volumes pnpm can't hard-link and
  falls back to full copies. (Whether pnpm's `auto` import method picks ReFS block cloning
  on Windows is untested — check `pnpm config get package-import-method` and install timings
  before claiming it.)

## What belongs on the drive — and what does not

**Yes:** source repos, package caches, build output and intermediates. Point VS build output
at the Dev Drive too (Project properties → *Base output path*).

**No:** the tools themselves. Visual Studio, MSBuild, the .NET SDK and the Windows SDK belong
on `C:` — those locations carry security and isolation guarantees a Dev Drive folder does not,
and binaries there would be scanned asynchronously. Microsoft explicitly does not recommend
installing applications on a Dev Drive.

**Maybe:** `%TEMP%` / `%TMP%`. Real gains, but many programs use them, and Windows Update needs
the `WinSetupMon` filter to be allowed if TEMP lives on a Dev Drive.

**Not useful:** WSL project files. WSL runs in its own VHD and is outside the Windows file
system, so accessing Dev Drive files from a distro gains nothing. ReFS also does not support
WSL's `metadata` mount option, so Linux permissions on Windows-hosted files need NTFS. The same
goes for **Rancher Desktop / Docker Desktop data** (`%LOCALAPPDATA%\rancher-desktop`, often
100 GB+): it is a WSL distro's virtual disk, so it gains nothing from a Dev Drive — leave it
out of the sizing.
