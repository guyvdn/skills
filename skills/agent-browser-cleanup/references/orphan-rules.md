# How the cleanup script decides what is orphaned

## Detecting an orphan — do not use "the parent is dead"

`agent-browser` **detaches every browser it launches**, so a perfectly healthy tree
also has a dead parent. Using dead-parent as the signal flags live sessions and will
kill browsers out from under a running agent.

The reliable signal is the daemon: a browser can only belong to a daemon that already
existed when the browser started. So a tree is an orphan when:

- there is **no live daemon at all**, or
- it **started before the earliest live daemon**.

Trees started after a live daemon are left alone — from outside the process table
there is no way to tell which one that daemon actually holds.

Match browsers by **executable path** under `~/.agent-browser`, never by process name.
A bare `chrome` name match also hits the user's real browser.

One more exclusion is needed once you pre-launch for `--cdp`. That browser is started
by hand *before* any daemon exists, so the rule above flags it every single time — and
reaping it kills the browser the session is working in (see [cdp-prelaunch.md](cdp-prelaunch.md)). It also uses the same
`~/.agent-browser` Chrome, so the executable-path filter does not separate it either.
What does separate it is the profile: only `agent-browser`'s own launches land in
`%TEMP%\agent-browser-chrome-*`, so the script treats that profile shape as the only
fair game and spares everything else, reporting `spared : N pre-launched`.
`-IncludeExternalProfiles` opts out when you know no pre-launched browser is in play.

## The script will not reap a cause-1 leak

Under cause 1 the daemon starts fine and stays alive; only the browsers fail. Every
leaked tree is therefore *newer* than the live daemon, so the orphan rule above spares
all of them — a dry run reports something like `6 browser trees (0 orphaned)` while a
hundred processes sit there. That is the rule working as designed, not a bug: from
outside, any one of those trees could be the daemon's.

Clear them by hand once the daemon is stopped, filtering on executable path so the
user's own Chrome is untouched:

```powershell
agent-browser close --all
agent-browser doctor --fix
Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" |
    Where-Object { $_.ExecutablePath -like "*\.agent-browser\*" } |
    ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
```

Then fix the launch path, or the next command starts the pile again.
