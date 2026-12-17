# Diagnosing the launch failure: cause 1 or cause 2

## Why it happens

Both causes share one mechanism. `agent-browser` launches `chrome.exe` and waits for
the browser to write `DevToolsActivePort` into the profile directory. On Windows the
process it launched is only a **launcher**: it detaches the real browser and exits 0.
If the port file is not there yet at that moment, `agent-browser` reads "exited 0, no
port" as a crash, reports failure and retries — while the browser from the "failed"
attempt is alive and no longer tracked by anything.

### Cause 1 — the shell is elevated (Chrome de-elevates itself)

Chrome refuses to run elevated on Windows. Launched from a High Mandatory Level
process, it **relaunches itself de-elevated** and the original exits 0 immediately.
The relaunched browser does come up and does write `DevToolsActivePort` — but it is a
different process that `agent-browser` never had a handle on, so auto-launch fails
*every single time*, not just under load, and leaks a full tree on every attempt.

Claude Code's shell runs elevated on some Windows setups, which is exactly this case.
Check before anything else:

```powershell
$id = [Security.Principal.WindowsIdentity]::GetCurrent()
"elevated: " + (New-Object Security.Principal.WindowsPrincipal($id)).IsInRole(
    [Security.Principal.WindowsBuiltInRole]::Administrator)
whoami /groups | Select-String 'Mandatory Level'
```

`High Mandatory Level` plus a fast port write (see the measurement below) confirms it.
A second confirmation is in the process table: the tree root's parent pid is already
gone.

Do not reach for `--args "--no-sandbox"` here. The printed hint is about sandbox
crashes; de-elevation happens regardless of the sandbox flag.

### Cause 2 — cold start loses the race

Without elevation in play, the same failure appears when Chrome's cold start drifts
past the handshake wait, which is on the order of a second. This one compounds: every
leaked browser makes the next launch slower, so one `open` can leave several live
trees and a busy session dozens.

**Measure before blaming latency** — this is what separates the two causes:

```powershell
$exe = (Get-ChildItem "$env:USERPROFILE\.agent-browser\browsers\*\chrome.exe" | Sort-Object LastWriteTime -Descending | Select-Object -First 1).FullName
$udd = Join-Path $env:TEMP "ab-timing-$(Get-Random)"
$sw  = [Diagnostics.Stopwatch]::StartNew()
Start-Process $exe -ArgumentList "--headless","--remote-debugging-port=0","--user-data-dir=`"$udd`"","--no-first-run","about:blank" -WindowStyle Hidden | Out-Null
while ($sw.Elapsed.TotalSeconds -lt 30 -and -not (Test-Path (Join-Path $udd 'DevToolsActivePort'))) { Start-Sleep -Milliseconds 20 }
"$([math]::Round($sw.Elapsed.TotalSeconds,2))s to DevToolsActivePort"
```

- A few hundred milliseconds **and** `agent-browser` still fails → cause 1. Latency is
  not the problem; stop tuning it.
- Close to or past a second → cause 2. Cut the cold start ([prevention.md](prevention.md)).
