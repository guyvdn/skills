# Copilot usage and limits in T3 Code

Part of the [t3-code-copilot](../SKILL.md) skill. Paths under `scripts/` are relative to the
skill's folder.

- [Why T3 shows nothing for Copilot](#why-t3-shows-nothing-for-copilot)
- [Workaround: a local stand-in hub](#workaround-a-local-stand-in-hub): [set it up](#set-it-up),
  [keep it running](#keep-it-running)
- [Outside T3: a taskbar icon](#outside-t3-a-taskbar-icon)

## Why T3 shows nothing for Copilot

T3 Code has no Copilot usage source (checked against the server bundle of T3 0.1.11,
`resources/server.asar`):

- **Limits** (bars with a reset time) come from per-provider probes: Claude (`get_usage`), Codex
  (`account/rateLimits`), Cursor, OpenCode Go, Antigravity and Gemini OAuth. Copilot runs through
  the generic ACP driver (registry id `github-copilot-cli`), which never fills `usageLimits`.
- **Usage** (token and cost totals) comes from transcript readers for claude, codex, cursor, grok,
  muse, opencode, pi and antigravity. There is no Copilot reader.
- Nothing in the bundle calls GitHub's quota endpoint (`/copilot_internal/user`).

So it isn't a setting or a login problem. The proper fix is a Copilot source in T3 itself.

## Workaround: a local stand-in hub

The only source you can add yourself is a **CLIProxyAPI hub** (Settings → **Add a CLIProxyAPI hub**:
URL, management key, optional label). T3 makes two management calls to it
(`src/usage/cliproxyApi.ts`):

1. `GET v0/management/auth-files` → `{ files: [{ id, auth_index, provider, email? }] }`
2. `POST v0/management/api-call` with `{ auth_index, method, url, header, data? }` → `{ status_code, body }`.
   The hub is supposed to call `url` with that account's token; T3 then parses `body` as that
   provider's own usage response.

[`scripts/copilot-usage-hub.ps1`](../scripts/copilot-usage-hub.ps1) answers both on
`http://localhost:8329`, reads the quota with `gh api /copilot_internal/user` and returns it as a
Codex `wham/usage` response: one window, `used_percent = 100 - percent_remaining` of
`premium_interactions`, `reset_at` from `quota_reset_date`, `limit_window_seconds` of 30 days
(T3 calls anything of 43,200 minutes or more "Monthly"). With `-BudgetCredits N` it reports
`credits_used / N` instead, for a cost centre with no quota (where `percent_remaining` says
nothing) or a budget of your own.

Trade-offs to state up front:

- **It shows under Codex.** A hub may only list `codex`, `claude`, `xai` or `antigravity` accounts
  and T3 files each under that provider. The label and the account's `email` field ("Copilot ·
  `LOGIN`") are what tell it apart.
- **Two undocumented interfaces.** `/copilot_internal/user` is the editors' internal endpoint and
  T3's hub protocol is internal too; either can change in any release. If the bar goes blank after
  a T3 update, re-read `cliproxyApi.ts` in the new `server.asar`.
- `percent_remaining` can disagree with `credits_used / entitlement` when billing is token based;
  the script follows `percent_remaining`, the same figure the editors show.

### Set it up

1. **Pick the gh account(s).** Each `-GhConfigDir` is one account (see the `github-multi-account`
   skill for one config dir per account). Without it, the script uses gh's default config, so the
   machine-wide active account; that can change under it when someone runs `gh auth switch`.
   `gh auth token -u USER` only honours `-u` when `GH_TOKEN` and `GITHUB_TOKEN` are unset, so a
   config dir is the more reliable pin. Those two variables override any config dir, so the
   script clears them for each config-dir call (an identity hook may have set `GH_TOKEN` in the shell that starts it).
2. **Start it** and check the startup line names the right login(s):

   ```powershell
   pwsh -NoProfile -File SKILL_DIR\scripts\copilot-usage-hub.ps1 -GhConfigDir "$HOME\.gh-work"
   ```

   `http://localhost:PORT/` needs no admin rights or URL ACL. The first run writes a random
   management key to `%LOCALAPPDATA%\copilot-usage-hub\management-key.txt`.
3. **Check it** before touching T3:

   ```powershell
   $h = @{ Authorization = "Bearer $((Get-Content "$env:LOCALAPPDATA\copilot-usage-hub\management-key.txt" -Raw).Trim())" }
   Invoke-RestMethod http://localhost:8329/v0/management/auth-files -Headers $h
   Invoke-RestMethod http://localhost:8329/v0/management/api-call -Method Post -Headers $h -ContentType application/json `
     -Body '{"auth_index":"0","method":"GET","url":"https://chatgpt.com/backend-api/wham/usage","header":{}}'
   ```

   Expect the account list, then `status_code 200` with a `rate_limit.primary_window` body. A call
   without the header must get `401`.
4. **Register it in T3**: Settings → **Add a CLIProxyAPI hub**, URL `http://localhost:8329`,
   label `Copilot`, and the key (`Get-Content "$env:LOCALAPPDATA\copilot-usage-hub\management-key.txt" -Raw | Set-Clipboard`).
   T3 keeps the key as a secret setting. Use the UI rather than editing `settings.json` while T3
   runs.
5. The account appears in the **Limits** view under Codex. Responses are cached for 120 s
   (`-CacheSeconds`).

### Keep it running

The hub has to be up whenever T3 reads limits; after a reboot without it, T3 shows
`The hub request failed (ECONNREFUSED)`. A Startup-folder shortcut starts it at logon without
admin rights. Launch it through `conhost.exe --headless` (Windows 11): `pwsh.exe` is a console
program, so `-WindowStyle Hidden` alone still flashes a console window at logon, while a headless
console host never creates one.

Point it at a `pwsh.exe` path that survives updates. With PowerShell from the Microsoft Store,
`$PSHOME` is a versioned folder (`...\WindowsApps\Microsoft.PowerShell_7.7.0.0_x64__...`): the
next Store update deletes it, the shortcut then fails silently at logon, and T3 shows
`ECONNREFUSED` after the next reboot. Use the app execution alias in
`%LOCALAPPDATA%\Microsoft\WindowsApps` instead (an MSI install's `C:\Program Files\PowerShell\7`
is stable too):

```powershell
$s = 'SKILL_DIR\scripts\copilot-usage-hub.ps1'   # full path to the skill's folder
$pwsh = (Get-Command pwsh.exe).Source   # the alias for the Store install; never $PSHOME
$lnk = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('Startup')) 'Copilot usage hub.lnk'))
$lnk.TargetPath = "$env:WINDIR\System32\conhost.exe"
$lnk.Arguments = "--headless `"$pwsh`" -NoProfile -File `"$s`" -GhConfigDir `"$HOME\.gh-work`""
$lnk.WorkingDirectory = Split-Path $s; $lnk.Save()
Start-Process $lnk.FullName   # start it now too
```

Stop it by finding the `pwsh.exe` whose command line contains `copilot-usage-hub.ps1`
(`Get-CimInstance Win32_Process -Filter "Name='pwsh.exe'"`) and remove the hub in T3's settings.

## Outside T3: a taskbar icon

[`scripts/copilot-usage-tray.ps1`](../scripts/copilot-usage-tray.ps1) shows the same quota as a
notification-area icon that refreshes every 5 minutes. It is independent of the hub and of T3. The
icon shows the percentage used, and its colour shows the pace against an even spread over the
period's workdays: green on or under, orange above, red more than 10 points above. The tooltip
holds credits, a progress bar with the expected mark, and the reset date. Use `-BudgetCredits` for
a cost centre with no quota, or for a budget of your own; with neither, it shows raw credits in
blue. The account is a gh config dir (`-GhConfigDir`), as for the hub.

Install it as a startup item with
[`scripts/install-copilot-usage-tray.ps1`](../scripts/install-copilot-usage-tray.ps1)
`-GhConfigDir "$HOME\.gh-work"`, optionally with `-BudgetCredits N`; `-Remove` takes it away again.

Two traps it handles, both of which make the icon disappear after a PowerShell Store update:

- **The shortcut's `pwsh.exe` path.** Same as for the hub above: the installer uses the app
  execution alias, never `$PSHOME`.
- **"Always show on the taskbar".** Windows stores this as `IsPromoted` under
  `HKCU\Control Panel\NotifyIconSettings`, keyed to the exact exe path, which for a Store install
  contains the version. After an update the icon runs but drops back under the `^` arrow, which
  looks like it is gone. The setting only appears once the icon has been shown, so the tray script
  sets it on itself 5 seconds after start.
