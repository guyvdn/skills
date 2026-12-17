# Teams and new Outlook hang: the sign-in broker is stuck

Part of the [windows-perf](../SKILL.md) skill. When "everything feels slow" is really
Microsoft 365 apps waiting on a sign-in token that never comes.

## Symptoms

- Teams does not show a message you got an email notification about.
- An app embedded in new Outlook (Org Explorer, other Microsoft 365 apps in the side
  rail) opens and hangs on a spinner.
- The user reports a slow internet connection, but the network and CPU measure fine.

Teams and new Outlook (`olk`) both get tokens silently through the Windows sign-in broker
(`Microsoft.AAD.BrokerPlugin`, an AppX package). When the broker can't run, both stall
with no error on screen.

## Rule out the network properly first

- **Don't time `curl -o NUL` with `Measure-Command`.** It reported 3 Gbit/s over WiFi
  because the transfer ended early. Let curl report the result itself:
  `curl.exe -s -o NUL -w "http=%{http_code} bytes=%{size_download} speed=%{speed_download}" TEST_FILE_URL`.
- **One slow run is not congestion.** Repeat about 5 times while pinging a public IP. A
  steady speed and ping under load within a few ms of idle mean the line is fine. In
  the observed case a single 35 Mbit/s dip sat between 150–200 Mbit/s runs.

## Diagnose

```powershell
# Broker errors, per hour, last 24 h
Get-WinEvent -FilterHashtable @{LogName='Microsoft-Windows-AAD/Operational'; Id=1098; StartTime=(Get-Date).AddHours(-24)} |
  Group-Object { $_.TimeCreated.ToString('MM-dd HH') } | Sort-Object Name | Format-Table Name, Count
```

The finding is hundreds of these, starting from one moment on:

```
Error: 0xCAAD0009 Canceled by background infrastructure. Reason: ExecutionTimeExceeded.
... Operation name: GetTokenSilently
```

Windows is killing the broker's background task for running too long. Check the layer
underneath, the AppX / State Repository services. **Always run this with a timeout**,
because when the layer is stuck the call hangs indefinitely and blocks the shell:

```powershell
$j = Start-Job { (Get-AppxPackage Microsoft.AAD.BrokerPlugin).Version }
if (Wait-Job $j -Timeout 30) { "OK: " + (Receive-Job $j) } else { "Get-AppxPackage hangs: app-package layer is stuck"; Stop-Job $j }
Remove-Job $j -Force
```

## Fix

**Reboot.** That cleared it; nothing smaller did:

- Killing `Microsoft.AAD.BrokerPlugin` does nothing. It was not even running, and the
  errors carried on at the same rate.
- Energy saver, background-app permissions and CPU load were not the cause.

The root cause was not found. It started at boot, and a second reboot fixed it. If it
survives a reboot, the next suspect is a damaged State Repository database (not
verified).

## Verify, and what is noise

- `Get-AppxPackage` returns within a second.
- No more `0xCAAD0009` **after Teams and Outlook have been started**. Zero errors before
  they start proves nothing, because nothing has asked for a token yet.

These showed up before and after the fix. They are not the cause:

| Log | Entry |
|---|---|
| AAD/Operational 1098 at app start | `0xCAA100D8 A login hint was sent that doesn't match any WebAccount`, `0xCAA20003 ... AADSTS9002313 invalid_grant` |
| AppXDeploymentServer 401/404 at boot | `0x80073D02 Unable to install because the following apps need to be closed` (Bing Search, Cross Device) |
| StateRepository/Operational 100 | `Error 0x15: misuse at line ...` |
