# Preventing a cause-2 leak

**1. Cut Chrome's cold start.** The race is against a hardcoded timeout, so the fix is
to win it. Exclude the browser cache and the profile directories from Defender
real-time scanning. `Add-MpPreference` needs admin: run it in a separate elevated
window, never in the agent's own shell (an elevated agent shell is cause 1):

```powershell
Add-MpPreference -ExclusionPath "$env:USERPROFILE\.agent-browser\browsers",
                                "$env:TEMP\agent-browser-chrome-*"
```

Then re-run the measurement in [diagnosis.md](diagnosis.md) rather than assuming it worked. Exclusions help but
may not fully close the gap, and they do **nothing** for cause 1 — if the port write is
already fast, adding them is treating the wrong problem.

**2. Reap on a schedule.** Because the leak compounds *within* a session, cleaning up
only at session start lets it grow all day. Run the cleanup script periodically — e.g.
from an agent lifecycle hook that fires when a turn ends.

Gate it, though: spawning a PowerShell host costs roughly half a second before the
script does anything, which is too much to pay every turn. A stamp-file check in a
cheaper runtime keeps the common path near-free:

```javascript
const fs = require('fs'), path = require('path');
const { spawnSync } = require('child_process');
const INTERVAL_MS = 5 * 60 * 1000;
const stamp = path.join(process.env.TEMP || '.', '.agent-browser-reap-stamp');
try { if (Date.now() - fs.statSync(stamp).mtimeMs < INTERVAL_MS) process.exit(0); } catch {}
try { fs.writeFileSync(stamp, ''); } catch {}   // touch first, so a slow run still backs off
const r = spawnSync('powershell', ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File',
                    'SKILL_DIR/scripts/Remove-OrphanedAgentBrowsers.ps1'],
                    { encoding: 'utf8', windowsHide: true });
if (r.stdout?.trim()) process.stdout.write(r.stdout);
```

Replace `SKILL_DIR` with this skill's folder, written with forward slashes.

A 5-minute interval costs nothing in coverage: the script's own `-MinAgeMinutes`
default is 5, so running more often cannot surface anything new.

**3. Reuse one browser.** The `--cdp` / `--auto-connect` setup in [cdp-prelaunch.md](cdp-prelaunch.md) sidesteps the
launch race entirely, so it is worth having even when elevation is not the problem.
