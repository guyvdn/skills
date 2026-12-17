# Dev Drive: filters and enterprise policy

## Filters

Filter Manager turns **all** minifilters off on a Dev Drive except antivirus-altitude ones
(`FSFilter Anti-Virus`, altitude 320000–329999). Anything else must be allow-listed, or the
feature depending on it breaks silently.

```powershell
fsutil devdrv query                                       # machine policy + allow list
fsutil devdrv query D:                                    # trust + currently attached filters
fsutil devdrv setfiltersallowed "WdFilter, PrjFlt"        # REPLACES the list, machine-wide
fltmc filters                                             # actual filter names on this machine
```

| Need | Filter |
|---|---|
| Windows Defender | `WdFilter` (attached by default) |
| Defender for Endpoint EDR sensor | `MsSecFlt` |
| GVFS sparse enlistments, VS Live Unit Testing (ProjFS) | `PrjFlt` |
| Docker containers out of the Dev Drive | `bindFlt`, `wcifs` |
| Resource Monitor file names, WPR file system ops | `FileInfo` |
| Process Monitor | `ProcMon24` (version-dependent — confirm with `fltmc filters`) |
| TEMP redirected to the Dev Drive (Windows Update) | `WinSetupMon` |
| WDAC managed installer tracking | `applockerfltr` |

To discover what a scenario needs: temporarily mark the drive untrusted, run the scenario,
note which filters attached, re-trust, then allow-list them and remove one at a time.

`fsutil devdrv enable /disallowAv` detaches antivirus entirely from **all** Dev Drives. Don't —
performance mode already gets most of the speed with the scans intact. `/allowAv` restores it.

## Enterprise / managed machines

Dev Drive is switched off by default on devices whose Windows updates are policy-managed
(temporary enterprise feature control). Group Policy: Computer Configuration → Administrative
Templates → System → Filesystem → **Enable dev drive**, plus *Let antivirus filter protect Dev
Drives* and **Dev Drive filter attach policy**. Backing registry values under
`HKLM:\System\CurrentControlSet\Policies`: `FsEnableDevDrive`, `FltmgrDevDriveAllowAntivirusFilter`,
`FltmgrDevDriveAttachPolicy`. `fsutil devdrv query` shows which lines come from group policy.

Performance mode can also be forced centrally: Intune OMA-URI
`./Device/Vendor/MSFT/Defender/Configuration/PerformanceModeStatus` (`0` = enable, default;
`1` = disable), or Group Policy *Configure performance mode status* under Microsoft Defender
Antivirus → Real-time Protection (24H2+ templates only).
