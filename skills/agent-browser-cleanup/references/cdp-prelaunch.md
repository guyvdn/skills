# Fixing cause 1 — pre-launch Chrome, connect over CDP

An elevated shell cannot hand `agent-browser` a browser it can track, so do not let it
launch one. Start Chrome yourself and attach:

```powershell
powershell -ExecutionPolicy Bypass -File scripts/Start-AgentBrowserCdp.ps1
# -Headed to watch it, -Port to move off 9222, -Force if the profile is locked,
# -Stop to shut it down
```

Idempotent: if the port already answers it reuses that browser and launches nothing.
It picks the newest Chrome under `~/.agent-browser/browsers` (then puppeteer's cache,
then a system install) and puts the profile in `%LOCALAPPDATA%`, deliberately outside
`%TEMP%` so the cleanup script's stale-profile sweep cannot delete it.

It also **polls the DevTools endpoint rather than watching the process it started** —
under de-elevation that process is gone within milliseconds while the real browser is
still coming up, so the process handle is worthless as a readiness signal. This is the
same trap `agent-browser` itself falls into.

Then every call gets `--cdp`, and no pipes (`URL` is the page to open):

```bash
agent-browser --cdp 9222 open URL            >out.log 2>&1 </dev/null
agent-browser --cdp 9222 screenshot shot.png >>out.log 2>&1 </dev/null
```

The de-elevation relaunch still happens, but it is Chrome's own business now: the
DevTools endpoint binds on localhost and is reachable whatever integrity level the
browser ended up at. Measured cost: endpoint up in ~0.4s, and one browser is reused by
every subsequent command.

`--auto-connect` (or `AGENT_BROWSER_AUTO_CONNECT`) does the same thing by discovering a
running Chrome, which is nicer when you can tolerate the user's own browser and its
auth state. `--cdp` on a dedicated profile is the predictable choice for automation.

A pre-launched browser does not die with the session — close it when done
(`-Stop`), or leave it as the working setup and say so.
