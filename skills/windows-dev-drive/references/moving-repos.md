# Dev Drive: moving repos

## Moving existing repos onto the Dev Drive

Copy, verify, repoint, and only then retire the old tree. Worked through end to end on
2026-09-26, moving a 19 GB projects folder from a SATA SSD to a Dev Drive on NVMe.

The commands below use `SRC`, `DST`, `LOGFILE` and `OLD_PATH` as stand-ins: replace them with
real paths before running.

1. **Check for junctions and symlinks first** —
   `Get-ChildItem SRC -Recurse -Force -Attributes ReparsePoint`. Absolute junction targets
   (pnpm's `node_modules` on some setups) would still point at the old drive after a copy.
2. **Check nothing runs from the tree** — `Get-CimInstance Win32_Process` filtered on the
   path in `CommandLine`/`ExecutablePath`.
3. **Copy** — `robocopy SRC DST /E /COPY:DAT /DCOPY:DAT /R:1 /W:1 /MT:16 /LOG:LOGFILE`.
   SATA → NVMe ran at ~290 MB/s. **Exit code 1 means "files copied, no
   errors"** — tools that treat non-zero as failure will report a successful copy as
   failed; read the summary table (`FAILED` column) instead. Codes ≥ 8 are real failures.
4. **Verify content, not just counts.** robocopy compares size and timestamp only. Hash both
   sides, and make an empty hash a failure. `scripts/Compare-Trees.ps1` does exactly that
   (PowerShell 7; read-only; exit code 1 when anything differs, is missing or is unhashed):
   ```powershell
   pwsh -File scripts/Compare-Trees.ps1 -Source SRC -Destination DST > compare.txt
   ```
   `Get-FileHash` accepts only SHA1/SHA256/SHA384/SHA512/MD5. An unsupported algorithm
   (e.g. `XXH128`) with `-ErrorAction SilentlyContinue` yields `$null` on **both** sides, and
   `$null -eq $null` — so a naive compare "passes" every file without reading one. With
   `ForEach-Object -Parallel -ThrottleLimit 12` (the script's default) MD5 of 2 × 19 GB took ~33 minutes. Don't edit
   files in the new tree until it finishes, or they show up as false `DIFF`s.
5. **Repoint what references the old path:**
   - Scheduled tasks — `Get-ScheduledTask | ? { $_.Actions.Arguments + $_.Actions.WorkingDirectory -match [regex]::Escape('OLD_PATH') }`,
     then `Set-ScheduledTask -Action (New-ScheduledTaskAction …)`. A daily backup task is
     exactly what silently keeps running the stale copy.
   - Agent instructions that name the old path: `CLAUDE.md`, `AGENTS.md`,
     `.github/copilot-instructions.md`, project skills.
   - **If the user uses Claude Code:** `.claude/settings.local.json` permission rules name
     paths too, and per-project data lives in `~/.claude/projects/PATH-SLUG/`
     (`D:\Projects\Foo` → `D--Projects-Foo`), including `memory/`. A session opened at the new
     path uses the new slug and starts with **no memories** — copy each folder to the new slug
     (`E--Projects-Foo` for `E:\Projects\Foo`). Project trust in `~/.claude.json` is also keyed
     by path, so expect the trust prompt once per project.
6. **Retire the old tree by renaming, not deleting** (e.g. `Projects-todelete`), so any
   surviving reference fails loudly instead of quietly reading stale files.
