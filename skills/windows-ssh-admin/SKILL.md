---
name: windows-ssh-admin
description: 'Manages another Windows PC on the LAN from this one over SSH, with no agent installed on it: enabling OpenSSH Server with one admin paste, finding the PC on the network, running elevated PowerShell remotely, and what plain SSH cannot do (mapped drives, GUI apps, OneDrive downloads, Windows Update and BIOS installs, restarts). Use when asked to manage, configure, debloat or troubleshoot a second Windows PC remotely, or when SSH-driven commands on a Windows target fail confusingly: `;` chains under cmd, PowerShell 5.1 parse errors, output that never arrives, or a UAC prompt nobody can answer. Not for the PC the agent itself runs on.'
compatibility: 'Target: Windows 10/11 with an admin account. Controller: Windows with OpenSSH and Windows PowerShell (the LAN scan and the parse check run there); ssh/scp commands are shown in bash (Git Bash works), target-side commands in PowerShell 5.1.'
metadata:
  version: "1.0.0"
---

# Managing a Windows PC over SSH

Drive a second Windows PC (an old laptop next to a machine, a family PC) from the one you
are on. One paste on the target enables Windows' own OpenSSH server; after that everything
runs from here, nothing extra is installed or signed in on the target, and the work stays
recorded in this session.

Prefer this over installing an agent (Claude Code, a remote-desktop tool) on the target when
the target should stay lean: an agent updates itself, runs in the background and needs a
login of its own.

Paths under `scripts/` are relative to this skill's folder: run them by full path, or from that folder.

| About to… | Read or run |
|---|---|
| Run something in the user's desktop session, or as SYSTEM | [scripts/Invoke-InDesktopSession.ps1](scripts/Invoke-InDesktopSession.ps1) (Step 4) |
| Install Windows Updates or a BIOS capsule, or restart the target and wait | [references/updates-and-restarts.md](references/updates-and-restarts.md) |

## Step 1 — Enable the SSH server (the only step on the target)

Generate a dedicated key on the controller first (`ssh-keygen -t ed25519 -N "" -C
"controller->target" -f ~/.ssh/TARGET_ed25519`) and put its `.pub` line in the block
below. The user pastes it into **PowerShell as Administrator** on the target:

```powershell
Add-WindowsCapability -Online -Name OpenSSH.Server~~~~0.0.1.0
Set-Service sshd -StartupType Automatic; Start-Service sshd
if (-not (Get-NetFirewallRule -Name OpenSSH-Server-In-TCP -EA 0)) { New-NetFirewallRule -Name OpenSSH-Server-In-TCP -DisplayName 'OpenSSH Server (sshd)' -Protocol TCP -LocalPort 22 -Action Allow -Direction Inbound }
Set-NetFirewallRule -Name OpenSSH-Server-In-TCP -RemoteAddress LocalSubnet -Profile Any -Enabled True
Set-Content C:\ProgramData\ssh\administrators_authorized_keys 'PASTE_PUBKEY_LINE_HERE' -Encoding ascii
icacls C:\ProgramData\ssh\administrators_authorized_keys /inheritance:r /grant '*S-1-5-32-544:F' '*S-1-5-18:F'
Get-Service sshd | select Status, StartType
whoami; hostname; Get-NetIPAddress -AddressFamily IPv4 | ? { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } | select InterfaceAlias,IPAddress
```

- **Ask for the last lines of output back**: the username (`whoami`) and the IP address are
  what you need to connect. If the user only says "done", scan for it (Step 2) and try the
  controller's own username, which is often the same Microsoft account.
- **`Add-WindowsCapability` often looks stuck for 5–15 minutes**, longer on a PC that was
  off for months (Windows Update first finishes its backlog). Have the user check from a
  second admin window: `Get-WindowsCapability -Online -Name OpenSSH.Server*` (State
  `Installed` = done) and `Get-Service TrustedInstaller` (Running = still busy). After 15
  minutes, fall back to `winget install --id Microsoft.OpenSSH.Preview -e` (same server and
  same key file, no Windows Update) and run the remaining lines.
- **If the lines after the install never ran** (pasting while a long command runs loses
  them easily), port 22 stays closed. Every line is idempotent, so have the user paste the
  block from `Set-Service` on again.
- Admins authenticate against `administrators_authorized_keys`, not `~\.ssh\authorized_keys`,
  and the file must be owned by Administrators/SYSTEM only (hence the SIDs, which also work
  on non-English Windows). **Key-authenticated admin sessions are elevated**; there is no UAC
  in an SSH session.

## Step 2 — Find it and connect

```powershell
# Every host with port 22 open, in about two seconds. List each /24 of the LAN (a /23 has two).
$ips = foreach ($net in '192.168.1') { 1..254 | % { "$net.$_" } }
$t = foreach ($ip in $ips) { $c = New-Object Net.Sockets.TcpClient; [pscustomobject]@{ ip=$ip; c=$c; t=$c.ConnectAsync($ip,22) } }
[Threading.Thread]::Sleep(2000); $t | ? { $_.t.Status -eq 'RanToCompletion' } | % ip; $t | % { $_.c.Close() }
```

- **Compare the host key before you trust a new address.** `ssh-keyscan -t ed25519 TARGET_IP |
  ssh-keygen -lf -`. A laptop on a USB-C dock has two addresses (dock Ethernet and WiFi)
  with the same host key; the router may name both the same.
- **"Host key has changed" right after enabling SSH is usually a recycled DHCP address**:
  `known_hosts` still holds whatever had that IP before. Fingerprint the stored line
  (`sed -n 12p ~/.ssh/known_hosts | ssh-keygen -lf -`, with the line number from the warning); if it matches another machine you
  know, `ssh-keygen -R TARGET_IP` and accept the new key.
- Ask the user to reserve the target's address in the router (DHCP reservation) once it
  works; its normal connection (WiFi or dock) decides which MAC to reserve.

## Step 3 — Run things on it

- **The default shell is cmd**, not PowerShell. Chain with `&`, never `;` (cmd passes
  `script.ps1;` on as a file name). `%` must be doubled inside `powershell -Command "…"`
  sent through cmd, and nested quotes break quickly.
- **Ship scripts instead of one-liners**: write the `.ps1` locally, `scp` it, run
  `ssh … 'powershell -NoProfile -ExecutionPolicy Bypass -File x.ps1 & del x.ps1'`.
- **Write those files with an editor or file tool, not a bash heredoc**: Git Bash collapsed
  `\\server\share` to `\server\share` in a heredoc, which broke a `net use` silently.
- **Parse-check before shipping**, with the same Windows PowerShell 5.1 the target runs:
  `powershell.exe -NoProfile -Command '$e=$null; [void][Management.Automation.Language.Parser]::ParseFile((Resolve-Path x.ps1),[ref]$null,[ref]$e); $e | % Message'`.
  A parse error makes a scheduled task exit 1 without writing a single log line.
- Long jobs: run the SSH command in the background and read its output when it finishes;
  output from `Write-Output` inside a `-File` script arrives only at the end.
- `wmic` is gone on Windows 11 24H2; use `Get-CimInstance`.

## Step 4 — What SSH cannot do: the desktop session

An SSH login is a separate network logon. It has the user's HKCU and admin rights, but:

| Needs the user's desktop session | Why |
|---|---|
| `net use` / mapped drive letters | A mapping made over SSH lives only in the SSH logon session |
| Starting a GUI app the user should see | It would start invisibly in the SSH session |
| Reading OneDrive cloud-only files | Hydration goes through the OneDrive client running on the desktop |
| `winget` Store installs, `Get-StartApps` | Need the interactive user context |

Run those through a one-shot scheduled task with `-LogonType Interactive` (it runs in the
logged-on user's session). [scripts/Invoke-InDesktopSession.ps1](scripts/Invoke-InDesktopSession.ps1)
does the register-run-wait-collect-unregister cycle; `scp` it and the payload script over, then:

```bash
ssh -i ~/.ssh/TARGET_ed25519 USER@TARGET_IP 'powershell -NoProfile -ExecutionPolicy Bypass -File Invoke-InDesktopSession.ps1 -ScriptPath C:\Users\USER\payload.ps1 -Elevated'
```

`-Elevated` adds `-RunLevel Highest`: the task gets the admin token without a UAC prompt,
so installers that would otherwise ask can run silently. The user must be signed in.
`-AsSystem` runs the payload as SYSTEM instead (no signed-in user needed, no desktop).

For Windows Update installs, BIOS capsules and restarts, read
[references/updates-and-restarts.md](references/updates-and-restarts.md).

## Gotchas

- **Never kill `consent.exe`.** A UAC prompt runs on the secure desktop; killing it from
  SSH left a laptop ignoring keyboard and mouse at the lock screen until a remote restart.
  Kill the process that raised the prompt instead, or ask the user to answer it, and run
  the elevated step from SSH, which needs no prompt.
- **PowerShell 5.1 reads hex literals above `0x7FFFFFFF` as negative `Int32`**: passing
  `0x80000001` to a `uint` P/Invoke parameter throws a conversion error at runtime, which a
  `| Out-Null` hides. Use decimal (`[uint32]2147483649`).
- **`"$name:"` inside a double-quoted string is a drive-qualified variable** (`$env:`,
  `$function:`), so `"REFUSED $latest: …"` is a parse error. Write `"${latest}:"`.
- **Non-ASCII characters in a script without a BOM** are read as ANSI by PowerShell 5.1 and
  can break string literals (a `█` in a regex did). Keep shipped scripts ASCII.
- **Recursive `Get-ChildItem` over a user profile can take tens of minutes** (Defender scans
  each file; OneDrive keeps tens of thousands of placeholders). For sizes use
  `robocopy DIR NUL /L /S /NFL /NDL /NJH /BYTES /R:0 /W:0 /XJ` and read the summary; for
  file lists, name the folders instead of recursing from the profile root.
- **Secrets**: generate them on the controller into a temp file, send the file (`scp`, or
  as SSH stdin), delete it on both sides. In an agent session the clipboard may be
  unreachable (`Set-Clipboard` succeeds, `Get-Clipboard` returns nothing), so confirm the
  user has stored a password before you delete the only copy.
- The target's language changes command output (`Systeemfout 67`, `De opdracht is
  voltooid`); match on exit codes and objects, not on English text.
