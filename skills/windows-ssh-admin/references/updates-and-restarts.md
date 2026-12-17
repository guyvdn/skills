# Windows Update, firmware and restarts

Part of the [windows-ssh-admin](../SKILL.md) skill.

## Windows Update and firmware

**Run as SYSTEM instead** (`Invoke-InDesktopSession.ps1 -AsSystem`, which uses
`New-ScheduledTaskPrincipal -UserId SYSTEM -LogonType ServiceAccount`) for Windows Update API installs: the Update Session COM object refuses to
install from a network logon. Searching works over SSH directly. The default SSH shell is
cmd, so ship this as a `.ps1` (or wrap it in `powershell -Command`); pasted as is, it fails:

```powershell
$s = New-Object -ComObject Microsoft.Update.Session; $q = $s.CreateUpdateSearcher(); $q.ServerSelection = 2
$q.Search("IsInstalled=0 and Type='Driver'").Updates | % { '{0} | {1:yyyy-MM-dd}' -f $_.Title, $_.DriverVerDate }
```

That list includes OEM firmware (`Lenovo Ltd. - Firmware - 1.63.0.0` is a BIOS capsule).
To install one: in a SYSTEM task, `AcceptEula()`, add it to a `Microsoft.Update.UpdateColl`,
`CreateUpdateDownloader().Download()`, `CreateUpdateInstaller().Install()`, then restart.
**Get the user's go-ahead for firmware**, check `root\wmi BatteryStatus.PowerOnline` first,
and tell them to leave the machine alone on the charger during the flash.

## Restart and wait

```bash
ssh -i ~/.ssh/TARGET_ed25519 USER@TARGET_IP 'shutdown /r /t 15 /c "Restart by ADMIN_NAME: leave the charger in"'
```

Then poll port 22 until it goes away and comes back (a reboot took 50–70 s, a BIOS flash
about 4 minutes), and verify with `(Get-CimInstance Win32_OperatingSystem).LastBootUpTime`.
