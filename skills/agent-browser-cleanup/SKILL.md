---
name: agent-browser-cleanup
description: 'Diagnoses and fixes agent-browser launch failures and leaked Chrome processes on Windows. Use when agent-browser (or a similar CDP automation CLI) fails with "Auto-launch failed: Chrome exited early (exit code: 0) without writing DevToolsActivePort", when hundreds of orphaned chrome.exe processes or gigabytes of RAM pile up on an idle machine, when `agent-browser close --all` reports success while browsers keep running, or when an agent-browser command hangs forever with no output. Not for ordinary browser automation (use agent-browser).'
metadata:
  version: "1.1.0"
---

# agent-browser launch failures and orphan cleanup

Get `agent-browser` launching again, find and remove Chrome trees it launched and then
lost track of, and stop them accumulating.

Paths under `scripts/` are relative to this skill's folder: run them by full path, or from
that folder.

## Symptoms

Two shapes, with the same error text and the same leak:

**A. Every command fails, on an idle machine.** `open`, `get`, even `doctor`'s launch
test report:

```
Auto-launch failed: Chrome exited early (exit code: 0) without writing DevToolsActivePort
(also tried parsing stderr) Chrome exited before providing DevTools URL (no stderr output from Chrome)
Hint: try passing --args "--no-sandbox" if Chrome crashes silently in your environment
```

Reinstalling and adding Defender exclusions change nothing. This is almost always
**cause 1 (an elevated shell)** — check that first (*Which cause* below).

**B. It works, but leaks.** Hundreds of `chrome.exe` processes, gigabytes of working
set, `%TEMP%` filling with `agent-browser-chrome-<guid>` profile directories, and
`agent-browser close --all` saying `✓ Closed session: default` while the processes keep
running. That is **cause 2**, a race under load.

A third symptom has nothing to do with launching — see *Piping stdout hangs forever* in
Gotchas. Rule it out first, because it looks exactly like a hung browser.

## Which cause

Run the elevation check in [references/diagnosis.md](references/diagnosis.md) first.

- `High Mandatory Level` → **cause 1**: pre-launch Chrome and connect over CDP
  ([references/cdp-prelaunch.md](references/cdp-prelaunch.md)).
- Not elevated → time Chrome's cold start to confirm **cause 2**
  ([references/diagnosis.md](references/diagnosis.md)), then prevent it
  ([references/prevention.md](references/prevention.md)).

## Cleaning up leaked trees

```powershell
# see what would go
powershell -ExecutionPolicy Bypass -File scripts/Remove-OrphanedAgentBrowsers.ps1 -DryRun

# remove them
powershell -ExecutionPolicy Bypass -File scripts/Remove-OrphanedAgentBrowsers.ps1
```

No admin needed — these are user-owned processes. The script kills orphaned trees,
drops a daemon left holding stale `.pid`/`.port` files, and removes stale
`%TEMP%\agent-browser-chrome-*` profile directories that no running browser is using.

`-MinAgeMinutes` (default 5) ignores browsers younger than that, so a launch still in
progress is never reaped. `-KeepTempProfiles` leaves the profile directories alone.

Killing a tree's root takes its children with it, so `Stop-Process` on the
already-dead children reports "Cannot find a process with the process identifier N".
That is expected, not a failure.

## About to… → read

| About to… | Read |
|---|---|
| Work out why it fails, measure the cold start, tell cause 1 from cause 2 | [references/diagnosis.md](references/diagnosis.md) |
| Fix an elevated shell: pre-launch Chrome, `--cdp`, `--auto-connect` | [references/cdp-prelaunch.md](references/cdp-prelaunch.md) |
| Ask why a tree was (not) reaped, or clear a cause-1 leak the script spares | [references/orphan-rules.md](references/orphan-rules.md) |
| Stop a cause-2 leak recurring: Defender exclusions, scheduled reaping | [references/prevention.md](references/prevention.md) |

## Gotchas

- **Piping stdout hangs forever.** `agent-browser` spawns a daemon that inherits
  stdout, so `agent-browser open URL | tail -5` never sees EOF and blocks until the
  harness timeout — even though the command itself finished in about a second. It looks
  identical to a browser that never came up, and it will send you diagnosing the wrong
  thing. Redirect instead: `agent-browser open URL >out.log 2>&1 </dev/null`, then
  read the file. Wrapping in `timeout` does not save you; the daemon holds the pipe
  after the CLI is killed.
- **Never match on process name alone.** Filter on `ExecutablePath` under
  `~/.agent-browser`; otherwise you will kill the user's real Chrome.
- **`agent-browser doctor` is inconsistent about the launch test.** Under cause 1 it
  fails it (`Browser launch failed: Chrome exited early`), which is a useful
  confirmation. Under cause 2 it can *pass* while the leak is active, because its
  launch test uses a longer timeout than the `open` path — so a pass is not evidence of
  a healthy launch. `doctor --fix` does clear stale daemon files, which is worth
  running either way.
- **A missing browser is not the problem.** `doctor` lists the Chrome it found under
  `~/.agent-browser/browsers`; if that line passes, `agent-browser install` will not
  help however many times it is run.
- **The handshake timeout is not configurable.** No `AGENT_BROWSER_*` variable exposes
  it — `AGENT_BROWSER_DEFAULT_TIMEOUT` is for actions and `AGENT_BROWSER_IDLE_TIMEOUT_MS`
  is daemon idle. Do not go looking for a knob; remove the launch instead (`--cdp`) or
  reduce its latency.
- **Verify a reap with a negative test too.** Start a session, confirm the script
  leaves it alone, *then* kill the daemon and confirm it reaps. A cleanup that passes
  only the positive test may be killing live sessions. This is not hypothetical: it is
  how the pre-launched-browser exclusion in
  [references/orphan-rules.md](references/orphan-rules.md) was found, on a reaper that had passed
  its positive test for months. With a pre-launched browser up, the pair to run is
  `-DryRun -MinAgeMinutes 0` (must report it spared) and the same with
  `-IncludeExternalProfiles` (must report it orphaned).
