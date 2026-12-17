# guyvdn/skills

[![skills.sh](https://skills.sh/b/guyvdn/skills?v=3)](https://skills.sh/guyvdn/skills)

A collection of AI agent skills for developer workflows on Windows.

## Install

```bash
npx skills@1.11.0 add guyvdn/skills
```

## Skills

| Skill | Description |
|---|---|
| [windows-perf](skills/windows-perf/) | Diagnose CPU load honestly (kernel vs user vs DPC, simultaneous sampling), name the tab or command behind a busy browser or Node process (including parallel agent sessions' test runs), work out why a laptop fan never stops (sustained background load vs sustained turbo on light load, and how to actually disable turbo on Speed Shift hardware), disable telemetry services and unnecessary startup items, and make an app that keeps starting despite Startup Apps (e.g. Check Point VPN) start on demand only |
| [windows-defender-dev](skills/windows-defender-dev/) | Configure Windows Defender path and process exclusions for a Windows developer machine (and spot a bogus quoted exclusion left by an earlier run) — covers Visual Studio 2022 (v17) and 2026 (v18), VS Code, JetBrains Rider, .NET SDK, NuGet, MSBuild, SSMS, and user-supplied project folders. Idempotent, safe to re-run. |
| [windows-dev-drive](skills/windows-dev-drive/) | Set up, audit and tune a Windows Dev Drive — ReFS/VHDX creation, trust, Microsoft Defender performance mode, filter allow lists, redirecting NuGet/npm/pnpm/pip/uv/cargo/Gradle/Maven package caches onto it, and moving existing repos onto it. |
| [windows-display-dimming](skills/windows-display-dimming/) | Diagnose and stop a laptop screen dimming by itself — ambient-light adaptive brightness, content-adaptive dimming (Intel DPST / AMD Vari-Bright / CABC), battery-saver dimming, plus a boot task so the fix survives Windows feature updates. |
| [windows-printer-duplicates](skills/windows-printer-duplicates/) | Sort out a printer that appears twice in Windows — rescue the jobs stranded on the dead WSD queue by repointing its port instead of editing spool files, work out which of the two queues to keep, remove the duplicate and its orphaned port, and stop the default printer drifting back. |
| [windows-crash-dump](skills/windows-crash-dump/) | Work out why Windows crashed — bugcheck, hardware and update events without admin, getting the admin-only dump out with one UAC prompt, `!analyze -v` with the cdb that ships inside the WinDbg package, and reading the stack to tell a driver crash from a Windows bug, a hardware fault or a power loss. |
| [windows-everything-search](skills/windows-everything-search/) | Get voidtools Everything fast again on a developer PC — audit and fix Match Path, millions of `node_modules`/`.git`/`bin`/`obj` and package-cache entries, and subst drives indexed twice; edits `Everything.ini` safely (closed first, CRLF and doubled backslashes kept, backed up), then proves it by the database size before and after. |
| [windows-edge-profile-pins](skills/windows-edge-profile-pins/) | Give each Microsoft Edge profile its own taskbar icon that opens that profile, with its avatar badge: read what the existing pins and implicit shortcuts point at, create one shortcut per profile from `Local State` (`--profile-directory` plus the profile's `Edge Profile.ico`), and pin them when Edge has no "Create desktop shortcut" and the Windows 11 menu has no "Pin to taskbar". |
| [windows-screen-off](skills/windows-screen-off/) | Turn every monitor off on demand without locking or sleeping — a one-off command and a global hotkey (default Ctrl+Alt+O) via a Start Menu shortcut, with no resident process. Covers why a too-early off message is undone by the hotkey's own key-up. |
| [windows-ssh-admin](skills/windows-ssh-admin/) | Manage another Windows PC on the LAN from this one with no agent installed on it — enable its OpenSSH server with one admin paste (and a winget fallback when `Add-WindowsCapability` hangs), find it by scanning for an open port 22 and comparing host keys, run elevated PowerShell over SSH, and get past what SSH alone can't do (mapped drives, GUI apps, OneDrive hydration, Windows Update and BIOS installs) with interactive and SYSTEM scheduled tasks. Covers cmd as the default shell, PowerShell 5.1 parse traps and why you never kill `consent.exe`. |
| [windows-single-app-pc](skills/windows-single-app-pc/) | Turn an old laptop into a quiet PC for one program (laser, CNC, 3D printer host) — a turbo-off power plan, a SYSTEM task that blocks idle sleep while the app runs so a USB job is never cut off, silent uninstalls and the exit codes that lie, removing OneDrive without losing redirected Desktop/Documents files, clearing old family accounts safely, and a signed, rolled-back auto-update for Qt Installer Framework apps such as Falcon Design Space. |
| [thinkpad-charge-limit](skills/thinkpad-charge-limit/) | Get a ThinkPad charging past 80 % again on Windows, or set its charge thresholds without Vantage — the per-battery registry keys, the Power Manager task that actually pushes them to the embedded controller (and that debloat scripts disable, after which Vantage claims a driver is missing), and how to tell a threshold from a weak USB-C dock. |
| [agent-browser-cleanup](skills/agent-browser-cleanup/) | Get `agent-browser` launching again when every command dies with "Chrome exited early (exit code: 0)", and remove the Chrome trees it leaks (hundreds of processes, gigabytes of RAM) — covers the elevated-shell cause that reinstalls and Defender exclusions cannot fix, why `close --all` misses the leak, and why "parent is dead" is the wrong orphan test. |
| [reveal-md](skills/reveal-md/) | Create, run, and export reveal-md presentations. Use when the user wants to create a new slide deck, serve a presentation locally, or export one to PDF. |
| [interactive-reveal-deck](skills/interactive-reveal-deck/) | Build a presentation as a reveal.js deck with a designed interface and interactive demo panels instead of static bullets — per-part accent colours, a chapter rail, a jump-to-slide palette, an annotation layer, and widgets the presenter drives from the clicker. Ships the theme, the code-window tokenizer (C#, JSON, TS, YAML), six widget patterns, a scaffold script and a layout verifier, plus guidance on story, audience, slide budget and cutting repetition, drawn from the rework real decks needed. |
| [create-skill](skills/create-skill/) | Create, review or split an Agent Skill for Claude Code, Copilot or any agent reading the format: layout and frontmatter (including who may invoke it), a description that triggers on the right prompts and survives listing truncation, `SKILL.md` as a short index over `references/`, the shell traps specific to skills (argument placeholders substituted at load time, a fresh shell per call, load-time `!` injection), links that survive vendoring, public-repo hygiene, security scanning (which findings are real, and how to run a skill scan in CI without it becoming noise), and testing by loading rather than reading. Follows Anthropic's skill-authoring guidance, with corrections where field use showed it was not enough (a ~150-line index instead of 500 lines). |
| [claude-code-sessions](skills/claude-code-sessions/) | Identify the Claude Code sessions running on this machine — map each one's friendly name to its session id, working directory and pid. Covers why the name is the address and the id usually is not, and why a live pid alone is not a live session. |
| [t3-code-provider-failures](skills/t3-code-provider-failures/) | Fix T3 Code's "Provider turn failed" and Claude threads that never answer — read T3's provider and server logs to see which Claude Code executable a thread actually ran, remove the stale npm install it falls back to while the native `claude.exe` is mid-update, and get past `npm uninstall -g` reporting "up to date" when the copy sits under a pre-nvm prefix. |
| [t3-code-copilot](skills/t3-code-copilot/) | Run GitHub Copilot CLI inside T3 Code as a local ACP provider, signed in as a chosen GitHub account (work, client, EMU) that stays separate from `gh` and any other Copilot login: the provider instance in the UI or in `settings.json`, one `COPILOT_HOME` per account, a device-code login, the token variables that override it, and why "Available" and the "Sign in" button prove nothing until a thread answers. Plus a local stand-in hub that puts Copilot's premium-request quota in T3's Limits view, which has no Copilot source of its own. |
| [github-multi-account](skills/github-multi-account/) | Make each folder of repos commit, push and run `gh` as its own GitHub account on one machine: an `includeIf` for git, an isolated `gh` config dir per account, and a way to get that dir into each kind of shell (a direnv-style `.envrc.ps1` for terminals, a T3 Code provider environment, a Claude Code SessionStart/CwdChanged hook that writes `GH_TOKEN`). Covers the traps: `gh auth switch` is machine-wide, logging in to a second config dir overwrites the shared keyring slot, `gh auth token -u` loses to a token variable, and the PowerShell tool drops env-file values that contain paths. |
| [remarkable](skills/remarkable/) | Read, transcribe and summarize handwritten notebooks from a reMarkable tablet — lists the tablet over USB (10.11.99.1) or the cloud (rmapi), exports a notebook to PDF, rasterises the pages for vision OCR, and writes a transcript plus a summary of decisions, actions and unanswered questions. Also makes ruled templates (standup, meeting, weekly) and emoji cover pages that install on the tablet. Includes the transcription honesty rules and why a VPN makes a plugged-in tablet unreachable. |
| [ha-wall-dashboard](skills/ha-wall-dashboard/) | Build and maintain a Home Assistant wall-tablet dashboard — a themeable vanilla-JS web app served from HA's own `www` folder, live over the WebSocket API. A setup wizard discovers the entities, picks panels, theme (five built in, previewable on the tablet) and layout, with an optional long-press history chart (consumption and temperatures over a day, week or month); scripts scaffold, validate the config against the live HA, deploy with cache-busting, and upgrade without trampling local edits. |
| [home-lan-dropouts](skills/home-lan-dropouts/) | Work out why a device on a home network keeps dropping for a second or two (a console kicked from online games, a TV that stalls): a timestamped multi-target ping watch from a wired host with the router, switch neighbours and internet hops as controls, the link-up broadcast fingerprint that proves a cable or port flap, PlayStation rest-mode detection over its discovery port, and the false alarms (Google ICMP throttling, unsynced clocks) that point at the wrong culprit. |
| [ubuntu-home-server](skills/ubuntu-home-server/) | Rebuild runbook for a headless Ubuntu Server box driven from Windows — install from the USB (keyboard-layout trap, enable SSH), find it on the LAN by SSH banner and MAC, fix the WiFi that subiquity breaks (netplan's networkd backend rejects `match:`; define by interface name), stop cloud-init reverting the fix, apply netplan without dropping your own session, bootstrap sudo over paramiko (key connect + `sudo -S`, password from the clipboard in memory), then switch to a dedicated key, passwordless sudo and no password SSH in one checked script, keep it running with the lid closed, and pin the IP via a DHCP reservation. Plus the operations reference, one file per topic: deploying Docker apps under `/srv/<app>`, restic backups with SQLite hooks and an HA webhook report, unattended upgrades with a timed reboot, Beszel and Glances → Home Assistant monitoring, Tailscale + T3 Code agent sessions from the phone, and a Samba share Windows PCs map as a drive letter. |
| [pc-game-graphics](skills/pc-game-graphics/) | Make a PC game look better by editing its config instead of describing menus: a read-only audit (install folder, engine, shipped DLSS/XeSS/FSR DLLs and versions, config files, GPU, the refresh rates Windows offers each monitor), Unreal enum values read straight from the shipping exe, a dated backup, edits with the game closed and a line diff to prove only the intended keys changed. Covers what actually improves the image (DLAA, Lumen + ray reconstruction, lens effects off), what to leave alone (frame gen, weak HDR) and the traps (CRLF lost to `sed -i`, enum order stored reversed, legacy keys, a monitor Windows left at 60 Hz while the cable supported more). Per-game notes, starting with Everspace 2. |

## Usage

After installing, ask your AI agent:
- *"My CPU keeps spiking, can you have a look?"*
- *"My fan never stops but Task Manager shows nothing using CPU"*
- *"These CPU numbers don't add up"*
- *"Set up Windows Defender exclusions for my dev machine (Visual Studio, VS Code, Rider, SSMS)"*
- *"Tune my Windows machine for development"*
- *"Audit my Dev Drive setup"*
- *"Set up a Dev Drive and move my NuGet cache onto it"*
- *"My screen keeps dimming on its own, can you turn that off?"*
- *"Disable dynamic/adaptive brightness on my laptop"*
- *"My printer got added twice and the jobs are stuck on the offline one"*
- *"Can you move these documents to the working print queue?"*
- *"Which of these two printer entries should I delete?"*
- *"Why can't I see which printer is the default any more?"*
- *"My default printer keeps changing by itself"*
- *"My PC just crashed, can you find why?"*
- *"I got a blue screen — which driver was it?"*
- *"Everything has become really slow, can you investigate?"*
- *"Tune Everything's index on this PC"*
- *"Both my Edge taskbar icons open the same profile"*
- *"Add a shortcut to turn off my screens"*
- *"Something left hundreds of chrome.exe processes running"*
- *"agent-browser said it closed everything but the browsers are still there"*
- *"agent-browser can't launch Chrome — it says Chrome exited early without writing DevToolsActivePort"*
- *"I get Provider turn failed in T3"*
- *"Can I use Copilot in T3?"*
- *"Set up Copilot CLI with my work GitHub account"*
- *"Why doesn't T3 show my Copilot usage and limit?"*
- *"Create a reveal-md presentation about microservices"*
- *"Serve my slides.md locally"*
- *"Export my presentation to PDF"*
- *"Make me an interactive reveal.js deck about X"*
- *"This deck is too static — can you make it look designed?"*
- *"Turn my slides.md into a proper reveal.js presentation"*
- *"Add a live demo panel to this slide"*
- *"Check my deck fits on the projector before I present"*
- *"Which Claude session am I in?"*
- *"What other Claude sessions are running?"*
- *"Tell the session in D:\projects\foo what I just changed"*
- *"What is the session id for this window?"*
- *"What's on my reMarkable?"*
- *"Summarize my 'Architecture notes' notebook"*
- *"Transcribe the handwritten notes from last week's meeting"*
- *"Pull the action items out of my reMarkable notebook"*
- *"Which notebook did I write about the migration in?"*
- *"My reMarkable is plugged in but I can't reach 10.11.99.1"*
- *"The PlayStation keeps disconnecting for a second, can you find out why?"*
- *"Is it my Wi-Fi, the switch or the internet that keeps dropping?"*
- *"Set up a Home Assistant dashboard for the tablet on my wall"*
- *"Add the garden lights to my wall dashboard"*
- *"My wall dashboard shows a dash instead of the temperature"*
- *"Make the dashboard switch to a light theme during the day"*
- *"Can you set up the old laptop from here, or should I install Claude on it?"*
- *"Enable SSH on my other PC so you can manage it"*
- *"Make this old laptop quiet and battery-friendly for my laser cutter"*
- *"The laptop must not go to sleep while it is sending a job to the laser"*
- *"Get rid of OneDrive on that PC but keep my files"*
- *"Keep Falcon Design Space up to date automatically"*
- *"My ThinkPad only charges to 79 %"*
- *"Vantage says the battery and power driver is not installed"*
- *"I think the graphics in Everspace 2 can be better, can you configure it?"*
- *"Turn on DLAA and Lumen in this game for me"*

## Scripts

Skills include standalone PowerShell scripts (requires admin). Run from the **repo root**:

Node scripts (Node 22+, any OS):

```bash
# Home Assistant wall dashboard: new project, inventory, validate, deploy, upgrade
node skills/ha-wall-dashboard/scripts/scaffold.mjs --to ~/wall-dashboard --name wall --ha-url http://homeassistant.local:8123
node skills/ha-wall-dashboard/scripts/discover.mjs --project ~/wall-dashboard
node skills/ha-wall-dashboard/scripts/check-config.mjs --project ~/wall-dashboard
node skills/ha-wall-dashboard/scripts/deploy.mjs --project ~/wall-dashboard --to '\\homeassistant.local\config\www\wall'
node skills/ha-wall-dashboard/scripts/scaffold.mjs --to ~/wall-dashboard --upgrade
```

Python scripts (Python 3, any OS, no admin):

```bash
# Watch a device, its switch neighbours, the router and the internet; events only on stdout
python skills/home-lan-dropouts/scripts/netwatch.py --minutes 30 --log watch.log console=192.168.1.50 tv=192.168.1.51 router=192.168.1.1 cf=1.1.1.1 --ps-state 192.168.1.50
python skills/home-lan-dropouts/scripts/summarize.py watch.log --min 2

# Clock offset against NTP, before lining up logs from several hosts
python skills/home-lan-dropouts/scripts/clock_offset.py
```

```powershell
# Service & startup cleanup (leaves IIS alone by default)
powershell -ExecutionPolicy Bypass -File skills/windows-perf/scripts/Disable-UnnecessaryServices.ps1

# ...and also disable IIS, if you know you don't host on local IIS
powershell -ExecutionPolicy Bypass -File skills/windows-perf/scripts/Disable-UnnecessaryServices.ps1 -IncludeIIS

# Orphaned agent-browser cleanup (no admin needed; -DryRun to preview)
powershell -ExecutionPolicy Bypass -File skills/agent-browser-cleanup/scripts/Remove-OrphanedAgentBrowsers.ps1 -DryRun

# List what is on a connected reMarkable (no admin needed)
powershell -ExecutionPolicy Bypass -File skills/remarkable/scripts/Get-RemarkableDocs.ps1

# Export one notebook, then split it into pages for reading
powershell -ExecutionPolicy Bypass -File skills/remarkable/scripts/Export-RemarkableDoc.ps1 -Name 'Architecture notes' -OutFile out/source.pdf
python skills/remarkable/scripts/pdf_to_pages.py out/source.pdf --out out/pages

# Chrome on a fixed CDP port for `agent-browser --cdp 9222` (no admin needed; -Stop to shut down)
powershell -ExecutionPolicy Bypass -File skills/agent-browser-cleanup/scripts/Start-AgentBrowserCdp.ps1

# Dev Drive audit (read-only)
powershell -ExecutionPolicy Bypass -File skills/windows-dev-drive/scripts/Test-DevDrive.ps1

# Redirect package caches onto a Dev Drive
powershell -ExecutionPolicy Bypass -File skills/windows-dev-drive/scripts/Set-DevDriveCaches.ps1 -DriveLetter D -Move

# Defender exclusions, tool paths only (elevated)
powershell -ExecutionPolicy Bypass -File skills/windows-defender-dev/scripts/Set-DefenderExclusions.ps1 -NoProjectFolders

# Defender exclusions with project folders (elevated)
# Multi-value parameters need -Command, not -File: with -File a quoted comma list
# binds as ONE string (quotes included).
powershell -ExecutionPolicy Bypass -Command "& './skills/windows-defender-dev/scripts/Set-DefenderExclusions.ps1' -ProjectFolders 'D:\projects','D:\source'"

# Print queue audit - duplicates, stranded jobs, orphaned ports (read-only, no admin needed)
powershell -ExecutionPolicy Bypass -File skills/windows-printer-duplicates/scripts/Test-PrinterQueues.ps1

# ...as JSON, for a script or an agent to consume
powershell -ExecutionPolicy Bypass -File skills/windows-printer-duplicates/scripts/Test-PrinterQueues.ps1 -Json

# Crash report: bugchecks, WHEA errors, dumps, recent updates (read-only, no admin needed)
powershell -ExecutionPolicy Bypass -File skills/windows-crash-dump/scripts/Get-CrashReport.ps1

# ...plus !analyze -v of a dump copied out of C:\Windows (needs WinDbg: winget install Microsoft.WinDbg)
powershell -ExecutionPolicy Bypass -File skills/windows-crash-dump/scripts/Get-CrashReport.ps1 -DumpPath $env:TEMP\crash.dmp

# ThinkPad charge thresholds: show, or set (elevated)
powershell -ExecutionPolicy Bypass -File skills/thinkpad-charge-limit/scripts/Set-ThinkPadChargeThreshold.ps1 -Status
powershell -ExecutionPolicy Bypass -File skills/thinkpad-charge-limit/scripts/Set-ThinkPadChargeThreshold.ps1 -Start 95 -Stop 100

# Block idle sleep while one app runs, e.g. a laser or CNC host (elevated; -Uninstall to remove)
powershell -ExecutionPolicy Bypass -File skills/windows-single-app-pc/scripts/Install-KeepAwake.ps1 -ProcessName FalconDesignSpace

# On a target PC over SSH: run a script in the signed-in user's desktop session
powershell -ExecutionPolicy Bypass -File Invoke-InDesktopSession.ps1 -ScriptPath C:\Users\me\map-drive.ps1

# Display auto-dimming audit (read-only)
powershell -ExecutionPolicy Bypass -File skills/windows-display-dimming/scripts/Test-DisplayDimming.ps1

# Turn off auto-dimming now, and keep it off across feature updates
powershell -ExecutionPolicy Bypass -File skills/windows-display-dimming/scripts/Disable-AdaptiveDimming.ps1 -RestartAdapter -InstallTask

# Game graphics audit: install folder, engine, upscaler DLLs, config files, GPU, monitor modes (read-only)
powershell -ExecutionPolicy Bypass -File skills/pc-game-graphics/scripts/Find-GameConfig.ps1 -Name 'Everspace|ES2'

# Valid values of an Unreal game's settings enums, read from its exe (read-only)
powershell -ExecutionPolicy Bypass -File skills/pc-game-graphics/scripts/Get-UEEnums.ps1 -Exe 'EXE_PATH' -Pattern 'Upscaler|GlobalIllumination'

# Global hotkey (Ctrl+Alt+O) that turns off every monitor (no admin needed; -Uninstall to remove)
powershell -ExecutionPolicy Bypass -File skills/windows-screen-off/scripts/Install-ScreenOffShortcut.ps1

# List the Claude Code sessions running on this machine (read-only, no admin)
powershell -ExecutionPolicy Bypass -File skills/claude-code-sessions/scripts/Get-ClaudeSessions.ps1

# Scaffold an interactive reveal.js deck (no admin needed)
powershell -ExecutionPolicy Bypass -File skills/interactive-reveal-deck/scripts/New-RevealDeck.ps1 -Path D:\talks\my-talk\deck -Title "My Talk"

# ...with your own parts, which set the per-part accent colours
powershell -ExecutionPolicy Bypass -Command "& './skills/interactive-reveal-deck/scripts/New-RevealDeck.ps1' -Path D:\talks\my-talk\deck -Title 'Kafka for .NET devs' -Parts 'intro:Intro','ingest:Ingest','stream:Streaming','ops:Operations'"

# Check every slide fits the frame and raises no JS errors (needs agent-browser)
powershell -ExecutionPolicy Bypass -File skills/interactive-reveal-deck/scripts/Test-DeckLayout.ps1 -Path D:\talks\my-talk\deck

# ...as JSON, for a script or an agent to consume
powershell -ExecutionPolicy Bypass -File skills/claude-code-sessions/scripts/Get-ClaudeSessions.ps1 -Json
```

## Contributing

The JavaScript the skills ship is linted with ESLint; CI runs it on every push and PR that touches JS, together with the `ha-wall-dashboard` tests. Run the same locally from the repo root:

```bash
npm ci
npm run lint
```

The root `package.json` is repo tooling only — `npx skills add` installs skill folders, so none of it reaches an installed skill. A skill that adds browser globals or a new folder of scripts gets its own block in `eslint.config.mjs`.

## Support

If these skills are useful to you, you can [buy me a coffee on Ko-fi](https://ko-fi.com/guyvdn).
