# Dev Drive: create, recover, remove

## Creating a Dev Drive

Existing volumes **cannot** be converted — the Dev Drive designation happens only at format
time, and reformatting destroys the content. Before picking a route, settle two questions:

1. **Which physical disk?** Dev Drive changes how Defender and the filesystem behave; it does
   not make the disk faster. Check `Get-PhysicalDisk | ft FriendlyName,MediaType,BusType,Size`
   and `Get-Partition | ft DiskNumber,DriveLetter,Size` — the obvious "data drive" is often a
   SATA SSD while `C:` sits on NVMe. Put the Dev Drive on the fastest disk; moving code from
   SATA to NVMe can matter more than the Dev Drive itself.
2. **How does the user reinstall Windows?** A VHDX is a *file* on its host volume, so a VHDX
   stored on `C:` is wiped by a clean install that formats `C:`. A **partition** on the same
   disk survives, as long as only the Windows partition is formatted. Ask — users who
   routinely format `C:` should get a partition (or a VHDX on another volume).

Then two routes:

**Partition** — faster (no virtual disk layer), survives a `C:` reformat, less flexible. Do
this from Windows Settings: System → Storage → Advanced storage settings → Disks & volumes
→ *Create dev drive* → *Resize an existing volume*, so the destructive resize/format step is
explicit and visible. Shrinking `C:` online works — Windows is running from it, and the wizard
handles that (verified 2026-09-26: a 150 GB Dev Drive carved out of `C:`, no reboot). Give it a
distinctive label (e.g. `DEVDRIVE`) and a size unlike any other partition: Windows Setup lists
partitions by disk, size and label, never by drive letter. Growing it later means shrinking
the neighbour again, so size generously (150 GB+ for repos plus caches) rather than at the
50 GB minimum.

**VHDX** — slightly slower, portable and resizable. Scripted:

```powershell
# elevated
powershell -ExecutionPolicy Bypass -File scripts/New-DevDriveVhdx.ps1 `
  -VhdxPath $env:USERPROFILE\DevDrives\dev.vhdx -SizeGB 250 -DriveLetter E
```

Creates and attaches the vdisk via `diskpart`, formats with `Format-Volume -DevDrive`, marks
it trusted, and prints next steps. Supports `-WhatIf`, `-Fixed`, `-Filters`, `-RegisterAutoMount`.

Minimum size is 50 GB. Prefer **dynamically expanding VHDX** on a **per-user path**, and keep
it off removable disks (unsupported). BitLocker on the host volume already covers the VHDX —
no need to encrypt the mounted drive separately.

After the first reboot, confirm the drive still mounts. If it does not, re-run with
`-RegisterAutoMount` to add a logon task that calls `Mount-DiskImage`.

Formatting from the command line directly, if you already have an empty volume:

```powershell
Format-Volume -DriveLetter E -DevDrive        # PowerShell
format E: /DevDrv /Q                          # CMD
```

## Gotchas when creating or reinstalling

- Trust and filter policy are stored **per machine**. A VHDX copied to another machine mounts
  as an ordinary volume and must be re-designated.
- **After a clean Windows reinstall, a surviving Dev Drive partition keeps its data but loses
  its trust** (and the user-scope cache variables). Re-run `fsutil devdrv trust D:` (elevated),
  reassign the drive letter in Disk Management if it changed, then `Set-DevDriveCaches.ps1`.
  Until re-trusted, Defender scans it synchronously — slow, but nothing is lost.
- **"Full repair needed" on the EFI system partition** may show up in Disks & volumes while
  you are there. Usually it's only the FAT32 dirty bit (left by BCD writes before
  hibernate/power-off), not damage — and not caused by resizing `C:`, which never touches the
  ESP. Confirm with a read-only `chkdsk \\?\Volume{guid}` (elevated; GUID from
  `Get-Partition -DiskNumber N -PartitionNumber 1`). If it reports no problems,
  `chkdsk \\?\Volume{guid} /f /x` clears the bit. `Set-Volume -UniqueId … -NewFileSystemLabel BOOT`
  labels it safely — firmware finds the ESP by partition-type GUID, never by label.
- ReFS uses slightly more RAM than NTFS — 8 GB minimum, 16 GB recommended.
- Block cloning (Windows 11 24H2+ / Server 2025) makes file copies on the drive near-free
  metadata operations. Nothing to configure; check cluster size with
  `fsutil fsinfo refsinfo D:` (4 KB default is right for source trees).
- Unsupported: `C:`, removable/hot-pluggable disks, dynamic disks (use Storage Spaces),
  converting a volume in place.
- Deleting a VHDX Dev Drive takes two steps: delete the volume in Settings, then **Detach VHD**
  in Disk Management before the `.vhdx` file can be removed.
- Lost track of a Dev Drive VHDX: `diskpart` → `list vdisk`, or
  `Get-Disk | Select-Object FriendlyName, Location`.
