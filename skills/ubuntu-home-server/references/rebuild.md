# Rebuild: from installer USB to a networked box

Part of the [ubuntu-home-server](../SKILL.md) skill. Placeholders (`USER`, `SERVER_IP`, …) are
listed there; the real values are in the private instructions file.

- [Prerequisites (the Windows side)](#prerequisites-the-windows-side)
- [1. Install from the USB](#1-install-from-the-usb)
- [2. Find the box on the LAN (from Windows)](#2-find-the-box-on-the-lan-from-windows)
- [3. First contact & installing your key](#3-first-contact--installing-your-key)
- [4. Driving the box from Windows (sudo over paramiko)](#4-driving-the-box-from-windows-sudo-over-paramiko)
  - [Then: go key-only with passwordless sudo](#then-go-key-only-with-passwordless-sudo)
- [5. The core WiFi fix (netplan + networkd)](#5-the-core-wifi-fix-netplan--networkd)
- [6. Make the fix survive reboot (cloud-init)](#6-make-the-fix-survive-reboot-cloud-init)
- [7. Apply without killing your own session](#7-apply-without-killing-your-own-session)
- [8. Pin the address (DHCP reservation)](#8-pin-the-address-dhcp-reservation)
- [9. WiFi-only checkout](#9-wifi-only-checkout)

Reads top to bottom, from a flashed installer USB to a verified WiFi-only server.

## Prerequisites (the Windows side)

- **Git Bash** — its OpenSSH scripts cleanly (`ssh`, `ssh-keygen`, `ssh-keyscan`). Windows'
  bundled `ssh.exe` also works here (no MAC-algorithm workaround needed).
- **Python + paramiko** for scripted password-sudo (Windows OpenSSH can't answer a password
  prompt non-interactively, and there's no `sshpass`/`plink`):
  ```bash
  python -m pip install --user paramiko==5.1.0
  ```
- An existing SSH keypair to install on the box (reusing an existing deploy key is fine; the
  specific key path is in the private instructions file).

## 1. Install from the USB

Boot the installer and run through subiquity (the Ubuntu Server installer). Three things
matter:

1. **Check the keyboard layout BEFORE typing any password.** See the keyboard-layout trap
   in [SKILL.md](../SKILL.md)'s Gotchas — a password typed under the wrong AZERTY variant is silently stored as
   *different characters*, and you won't find out until you can't log in.
2. **Enable "Install OpenSSH server"** on the SSH page. On a headless box this is the only
   way in. Without it you're stuck with a keyboard and monitor.
3. **Don't rely on the installer's WiFi.** Subiquity *will* let you join WiFi and will save
   it, but it writes the config in a form that breaks on every boot (see §5). Expect to fix
   networking after first boot. If you have an Ethernet cable, plug it in for the install and
   first contact; it makes everything below easier.

---

## 2. Find the box on the LAN (from Windows)

The box comes up with a DHCP address you don't know yet. Scan the **whole subnet** for SSH
servers and read their banners; the Ubuntu box identifies itself. Check the prefix length
first (`Get-NetIPAddress -AddressFamily IPv4`): a `/23` is two `/24`s, so list both third
octets in `$thirds`. Set the two variables to the values from the private instructions file and run
the block as one call:

```powershell
$base = '192.168'; $thirds = 1   # e.g. $thirds = 0,1 for a /23
$ips = foreach($a in $thirds){ foreach($b in 1..254){ "$base.$a.$b" } }
$ips | ForEach-Object -Parallel {
  $c = [System.Net.Sockets.TcpClient]::new()
  try {
    if ($c.ConnectAsync($_,22).Wait(400) -and $c.Connected) {
      $s=$c.GetStream(); $s.ReadTimeout=1500; $buf=New-Object byte[] 256
      $n=0; try { $n=$s.Read($buf,0,256) } catch {}
      "$_ " + [Text.Encoding]::ASCII.GetString($buf,0,$n).Trim()
    }
  } catch {} finally { $c.Dispose() }
} -ThrottleLimit 128
```

The Ubuntu box shows a banner like `SSH-2.0-OpenSSH_10.2p1 Ubuntu-...`; other hosts (a Pi,
printers) look different. To re-find it by MAC after an IP change, refresh ARP and look it
up:

```powershell
$net = '192.168.1'   # the /24 the box was last seen in
1..254 | ForEach-Object -Parallel { $null = Test-Connection "$using:net.$_" -Count 1 -TimeoutSeconds 1 -Quiet } -ThrottleLimit 128 | Out-Null
Get-NetNeighbor -AddressFamily IPv4 | Where-Object LinkLayerAddress -eq 'MAC'
```

---

## 3. First contact & installing your key

First login is password-based. Confirm which auth methods are offered, then install your key
so everything afterward is key-based (far more robust — see the clipboard note in §4):

```bash
ssh-copy-id -i KEY.pub USER@SERVER_IP
# then verify:
ssh -i KEY -o BatchMode=yes USER@SERVER_IP 'echo ok as $(whoami)'
```

If `ssh-copy-id` isn't available from your shell, append the `.pub` line to
`~/.ssh/authorized_keys` over a password session (paramiko can do this — see §4).

**`known_hosts` staleness (bites after any IP change / DHCP reuse):** if SSH fails with
`Host key verification failed` — or a confusing `Connection closed by IP port 22` right
after the box changed address — the IP is remembered against a *different* device's key.
Clear it and reconnect:

```bash
ssh-keygen -R SERVER_IP
# sanity-check the box presents the SAME key on each of its addresses:
ssh-keyscan -t ed25519 SERVER_IP 2>/dev/null | ssh-keygen -lf -
```

---

## 4. Driving the box from Windows (sudo over paramiko)

`sudo` on the box needs a password (not NOPASSWD), and Windows OpenSSH can't feed a password
prompt non-interactively. Pattern that works: **connect key-based**, then run a root shell
with `sudo -S` and feed the password on stdin.

```python
import sys, base64, os, paramiko
HOST, USER = "SERVER_IP", "USER"
KEY = os.path.expanduser("KEY")
pw = sys.stdin.readline().rstrip("\r\n")      # password read from clipboard, in memory only

c = paramiko.SSHClient()
c.set_missing_host_key_policy(paramiko.AutoAddPolicy())
c.connect(HOST, username=USER, key_filename=KEY, look_for_keys=False, allow_agent=False, timeout=10)

chan = c.get_transport().open_session()
chan.settimeout(60)                            # do NOT get_pty(): a pty hangs on pagers
chan.exec_command('sudo -S -p "" bash -s')     # -p "" suppresses the prompt text
chan.sendall((pw + "\n").encode())             # password first...
chan.sendall(b'export SYSTEMD_PAGER=;\n')      # disable pagers so systemctl/journalctl can't hang
chan.sendall(b'<<< your root commands here >>>\n')
chan.shutdown_write()
out = b""
while True:
    d = chan.recv(4096)
    if not d: break
    out += d
print(out.decode(errors="replace"))
c.close()
```

Run it feeding the password from the clipboard, in memory — never written to disk:

```powershell
Get-Clipboard -Raw | python script.py
```

Key rules, each learned the hard way:

- **Connect with the key, not the password.** The clipboard contents change between steps; a
  password-based *connect* breaks the moment the clipboard is overwritten. Keys don't.
- **Never write the password to a file.** The auto-mode guard blocks it as credential
  leakage. Pipe `Get-Clipboard` into the script's stdin instead.
- **Two secrets at once?** Put them on the clipboard as **two lines** (e.g. login password
  on line 1, WiFi passphrase on line 2) and read both from stdin. This avoids clipboard
  collisions when you need the sudo password *and* another secret in one run.
- **Don't `get_pty()`** — it makes `systemctl`/`journalctl` hang on their pager. Set
  `SYSTEMD_PAGER=` / use `--no-pager` instead.
- **base64-encode file bodies and scripts** you send over the channel (YAML, the SSID, the
  passphrase). It sidesteps every shell-quoting problem with special characters:
  `echo B64 | base64 -d > /etc/netplan/....yaml`.
- A paramiko `AuthenticationException` is **identical for wrong-username and wrong-password**.
  Don't guess which, and never brute-force — confirm the exact user/password with the human.

### Then: go key-only with passwordless sudo

The clipboard routine above is only needed while bootstrapping. Once the box is reachable,
switch it to **a dedicated key, NOPASSWD sudo and no password SSH**, and from then on it's
plain `ssh -i NEW_KEY USER@SERVER_IP 'sudo …'`. With password login off, the key is the
security boundary. Give this box **its own key** and don't reuse a key that unlocks other
machines, so a lost key exposes one machine only.

The skill's [`scripts/keys_only.py`](../scripts/keys_only.py) does it in one run. The human runs it
themselves: in the interactive Claude Code CLI with the `!` prefix (which exists only there),
or in their own terminal (in T3 Code, Copilot or any other host). Claude Code's auto mode blocks *Claude* from installing keys and granting root (it calls that
"unauthorized persistence"), and that decision rightly belongs to the human. Copy the sudo
password to the clipboard, then **type or recall** the command. Pasting the command overwrites
the clipboard, and sudo then fails with three "Authentication failed" messages, because it
reads the next script lines as two more password attempts.

In a terminal, from the skill's folder:

```bash
python scripts/keys_only.py SERVER_IP USER --bootstrap-key KEY --key ~/.ssh/NEW_KEY
```

In the interactive Claude Code CLI, the same line with `!` and a space in front.

Each step checks its result before the next one can change access, and a re-run skips what's
done: create the key → install it and test it → write the sudoers drop-in (checked with
`visudo -c` before it's moved into place) and `sshd_config.d/00-keys-only.conf` → require
`sudo -n` in a fresh session → only then remove the bootstrap key → confirm the server offers
only `publickey`. The sshd drop-in must sort **before** `50-cloud-init.conf`: sshd keeps the
*first* value it reads, and cloud-init's file can set `PasswordAuthentication yes`.

You can't lock yourself out this way. A console login still takes the password, and sudo works there.

---

## 5. The core WiFi fix (netplan + networkd)

**Symptom:** WiFi interface stays `DOWN`/`NO-CARRIER`; `netplan generate` fails with:

```
ERROR: WIFI_IFACE: networkd backend does not support wifi with match:, only by interface name
```

**Cause:** subiquity writes the WiFi netdef in `/etc/netplan/00-installer-config.yaml` using
`match: {macaddress: ...}` + `set-name:`. netplan's **networkd** backend rejects WiFi defined
by `match:`, so `netplan generate` fails *entirely* — every boot — and WiFi never comes up.

**Fix:** define the interface **by name** and drop the whole `match:` block and `set-name:`.
The working file looks like:

```yaml
network:
  version: 2
  wifis:
    WIFI_IFACE:
      dhcp4: true
      optional: true
      access-points:
        "SSID":
          password: "WIFI_PASSPHRASE"
```

Edit it robustly — a `sed` under `set -e` once aborted silently and left the file unchanged,
so **always re-read the file after editing**. A small Python pass that strips the indented
`match:` block by indentation is more reliable than line-delete regexes:

```python
p = "/etc/netplan/00-installer-config.yaml"
lines = open(p).read().splitlines(); out=[]; i=0
while i < len(lines):
    ln=lines[i]; s=ln.strip()
    if s == "match:":
        indent=len(ln)-len(ln.lstrip()); i+=1
        while i < len(lines):
            s2=lines[i]; ind2=len(s2)-len(s2.lstrip())
            if s2.strip()=="" or ind2>indent: i+=1
            else: break
        continue
    if s.startswith("set-name:"): i+=1; continue
    out.append(ln); i+=1
open(p,"w").write("\n".join(out)+"\n")
```

**This box has no NetworkManager** — no `nmcli`, no `iw`, no `rfkill` tool. It's pure
networkd + `wpa_supplicant`. Ignore any guide that reaches for NetworkManager.

---

## 6. Make the fix survive reboot (cloud-init)

**cloud-init regenerates `/etc/netplan/*.yaml` on boot** from its own stored config, so a
hand-edit to `00-installer-config.yaml` gets *reverted* on the next boot (tell-tale: the file
is back to the `match:` form, with a `.bak` sitting next to it). Disable cloud-init's network
management so your edit sticks:

```bash
echo "network: {config: disabled}" | sudo tee /etc/cloud/cloud.cfg.d/99-disable-network-config.cfg
```

Do this **before or together with** the §5 edit, or you'll fix WiFi and lose it on reboot.

---

## 7. Apply without killing your own session

`netplan apply` restarts `systemd-networkd`, which **blips the link you are connected over**.
If you run apply + checks as one in-band command, the output is lost to pipe buffering and you
get silence. Run it **detached**, logging to a file, then reconnect and read the log:

```bash
# (as root, e.g. via the §4 paramiko pattern)
setsid bash -c '
  netplan generate 2>&1
  netplan apply 2>&1
  for i in $(seq 1 20); do ip -4 -br addr show WIFI_IFACE | grep -q "[0-9]" && break; sleep 2; done
  { echo IFACE:; ip -br addr show WIFI_IFACE;
    echo ROUTE:; ip route | grep WIFI_IFACE;
    echo PING:;  ping -c3 -W2 1.1.1.1;
    echo DNS:;   ping -c2 -W2 archive.ubuntu.com; } 
' >/tmp/np.log 2>&1 </dev/null &
```

Then, from Windows, wait and read it (key-based, no sudo needed for these reads):

```bash
ssh -i KEY -o BatchMode=yes USER@SERVER_IP 'sleep 40; cat /tmp/np.log'
```

**Verification battery** — don't declare success on one check:
`ip -br addr` (has an IP), `ip route | grep WIFI_IFACE` (default route via WiFi), raw ping
`1.1.1.1` (connectivity), and a **DNS** ping like `archive.ubuntu.com` (resolution works).

---

## 8. Pin the address (DHCP reservation)

Give the box a stable address so bookmarks and SSH configs keep working.

**Prefer a DHCP reservation on the router** over a device-set static IP (no conflict risk).
But note two things seen on a consumer ISP gateway:

- The router's **local admin UI may be firewalled off the WiFi segment** (ports 80/443/8080/
  8443 all closed from the client). In that case you manage reservations through the **ISP's
  cloud portal / app**, not `http://GATEWAY`. The actual portal + menu path is in the
  private `CLAUDE.md`.
- A reservation must sit **inside** the router's private DHCP pool. (The inverse rule applies
  only if you ever set a static IP *on the device itself* — that must sit *outside* the pool.)
  Picking the device by name in the portal usually auto-fills its MAC and IP.

After reserving: if the current lease already equals the reserved address, there's nothing to
do. Otherwise force a renew:

```bash
sudo networkctl renew WIFI_IFACE     # or: sudo systemctl restart systemd-networkd
```

**Static-in-netplan alternative** (if you can't do a reservation) — pick an address *outside*
the DHCP pool and add to the WiFi netdef:

```yaml
      dhcp4: false
      addresses: [STATIC_IP/PREFIX]
      routes: [{to: default, via: GATEWAY}]
      nameservers: {addresses: [GATEWAY]}
```

---

## 9. WiFi-only checkout

If the box is meant to run on WiFi alone, unplug Ethernet and confirm from Windows that it's
fully up on its **WiFi** address (which is a *different* IP than the Ethernet one — update any
bookmarks):

```bash
ssh -i KEY -o BatchMode=yes USER@SERVER_IP '
  hostname; ip -br addr | grep -vE "^lo";
  ip route | grep default;
  ping -c2 -W2 archive.ubuntu.com | tail -2'
```
