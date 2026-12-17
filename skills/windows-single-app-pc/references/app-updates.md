# Keeping a vendor app current without winget

## Check the easy routes first

```powershell
winget search "APP NAME"; winget search VENDOR
# Chocolatey, without installing it:
Invoke-RestMethod "https://community.chocolatey.org/api/v2/Search()?searchTerm='APP'&targetFramework=''&includePrerelease=false"
```

If the app's folder has `maintenancetool.exe`, read `maintenancetool.ini`: the
`DefaultRepositories` value is a base64 URL inside a Qt variant. `file:///C:/Program Files/…/repository/`
means an offline installer with no online update channel, so `maintenancetool.exe update`
cannot help.

## Find the version endpoint and download URL

1. **Where the last installer came from.** Windows stores it in the download's alternate
   data stream: `Get-Content "$env:USERPROFILE\Downloads\INSTALLER.exe" -Stream Zone.Identifier` →
   `HostUrl=…`. Two versions usually reveal the pattern (`…/VERSION/Windows/APP VERSION.exe`).
2. **What the app's own "check for updates" calls.** The app log often only says
   `checkUpdateAction`; the URL is in the binary. Pull strings from a copy of the exe:
   ```bash
   LC_ALL=C grep -aoE "/(pc|app|api|client)[-a-z]*/[A-Za-z0-9/_.?=%-]+" app.exe | sort -u
   LC_ALL=C grep -aoiE "[A-Za-z_/-]{0,30}(latestVersion|checkUpdate|newVersion|upgrade)[A-Za-z_/-]{0,30}" app.exe | sort -u
   ```
   Combine a path such as `pc-api/pcVersion/latestVersion` with the base URLs found the same
   way, and try a plain `GET`. Only use endpoints that answer without credentials, and only
   read from them.
3. **Check the installer's signature**: `Get-AuthenticodeSignature INSTALLER.exe`. Pin a
   stable part of the subject (an EV certificate's `SERIALNUMBER=` company number), not the
   thumbprint: that changes with every certificate renewal.

## Register the updater

```powershell
$dir = 'C:\ProgramData\APP_NAME Update'
New-Item -ItemType Directory -Force $dir | Out-Null
Copy-Item ./scripts/Update-QtIfwApp.ps1 $dir
# It runs elevated, so only SYSTEM and Administrators may change it.
icacls $dir /inheritance:r /grant:r '*S-1-5-18:(OI)(CI)F' '*S-1-5-32-544:(OI)(CI)F' '*S-1-5-32-545:(OI)(CI)RX'
# Seed the cache with the installed version's installer, named "APP_FOLDER_NAME VERSION.exe": it is the rollback target.

# Double quotes (escaped with backticks) around every value: with -File, single quotes are passed on literally.
$argLine = "-NoProfile -NonInteractive -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$dir\Update-QtIfwApp.ps1`" -AppDir `"APP_DIR`" -ExeName EXE_NAME.exe -LatestVersionUrl `"VERSION_URL`" -VersionProperty VERSION_PATH -InstallerUrl `"INSTALLER_URL_WITH_{0}`" -SignerMatch `"SIGNER_SUBJECT_PART`" -CacheDir `"$dir`""
$t = New-ScheduledTaskTrigger -AtLogOn -User "$env:COMPUTERNAME\USER_NAME"; $t.Delay = 'PT2M'
Register-ScheduledTask -TaskName 'APP_NAME Update' -Action (New-ScheduledTaskAction -Execute powershell.exe -Argument $argLine) -Trigger $t `
  -Principal (New-ScheduledTaskPrincipal -UserId "$env:COMPUTERNAME\USER_NAME" -LogonType Interactive -RunLevel Highest) `
  -Settings (New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -RunOnlyIfNetworkAvailable -StartWhenAvailable -ExecutionTimeLimit (New-TimeSpan -Hours 1))
```

At logon, not at startup: the installer creates shortcuts for the user it runs as (a SYSTEM
run puts them in the system profile), and a PC used only for jobs is signed into when needed.
Test with `Start-ScheduledTask` and read `update.log`.

## Qt Installer Framework, headless

```text
maintenancetool.exe --confirm-command --accept-messages purge
INSTALLER.exe --root "C:\Program Files\APP" --accept-licenses --accept-obligations --accept-messages --confirm-command install
```

- **Options before the command.** `purge --confirm-command` treats the option as a package
  name and then stops at "Do you want to continue?" with *"User input is required but the
  output device is not associated with a terminal"*, exit code 1.
- **`--accept-messages` and `--default-answer` are mutually exclusive**; together they print
  the help and exit 1 without doing anything.
- An IFW installer won't install into a non-empty target folder, so a manual update also
  means uninstalling first; `purge` removes the program folder only, not `%LOCALAPPDATA%`.
- `INSTALLER.exe --help` and `maintenancetool.exe --version` show the IFW version.

## Falcon Design Space (Creality Falcon lasers)

| | |
|---|---|
| Install folder / exe | `C:\Program Files\Falcon Design Space\FalconDesignSpace.exe` (Qt IFW 4.6.1, offline installer) |
| Latest version | `GET https://webapp.craftseek.com/pc-api/pcVersion/latestVersion` → `data.latestVersion` (also release notes); no login |
| Installer | `https://download.craftseek.com/VERSION/Windows/Falcon%20Design%20Space%20VERSION.exe` (~380 MB) |
| Signer | EV certificate, subject contains `SERIALNUMBER=91440300094231378E`; pin that, not the thumbprint, which changes on every renewal |
| User data | `%LOCALAPPDATA%\Falcon Design Space\conf\falcondesignspace.conf` (`DefaultOpenSavePath`, JSON), `private.ini`, `appsettings.ini` |
| Keep-awake process name | `FalconDesignSpace` |

Check winget and Chocolatey first (above); neither carried it at the time. The 1.9.6 → 1.10.7 update went through
the script above; afterwards the user had to sign in to their Creality account again because
1.10.7 emptied `private.ini` on its first start, two minutes after the install finished.
Expect that on version jumps.
