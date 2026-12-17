<#
.SYNOPSIS
    Verifies a copied tree by content: hashes every file on both sides and reports the ones
    that differ, are missing, or could not be hashed.
.DESCRIPTION
    Read-only. robocopy compares size and timestamp only, so a successful copy still needs a
    content check. Every file under -Source is hashed together with its counterpart under
    -Destination. A file that cannot be hashed on either side (locked, access denied) is
    reported as UNHASHED, never as a match: a failed hash returns $null on both sides, and
    $null -eq $null would otherwise "pass" every file without reading one.

    Writes one line per problem to stdout ("DIFF<TAB>relative\path"; also MISSING, EXTRA,
    UNHASHED) and a summary to the host. Exit code 0 = identical, 1 = problems found.
    Do not edit files in either tree while it runs, or they show up as false DIFFs.
.PARAMETER Source
    The original tree.
.PARAMETER Destination
    The copy.
.PARAMETER Algorithm
    Hash algorithm. Get-FileHash accepts only these; MD5 is the fastest and enough to catch
    copy errors.
.PARAMETER ThrottleLimit
    Files hashed in parallel. 12 kept an NVMe target busy without starving the machine.
.EXAMPLE
    pwsh -File scripts/Compare-Trees.ps1 -Source D:\Projects -Destination E:\Projects
#>
#Requires -Version 7
[CmdletBinding(PositionalBinding = $false)]
param(
    [Parameter(Mandatory)][string]$Source,
    [Parameter(Mandatory)][string]$Destination,
    [ValidateSet('MD5', 'SHA1', 'SHA256', 'SHA384', 'SHA512')][string]$Algorithm = 'MD5',
    [ValidateRange(1, 64)][int]$ThrottleLimit = 12
)

$ErrorActionPreference = 'Stop'
$src = (Resolve-Path -LiteralPath $Source).ProviderPath.TrimEnd('\')
$dst = (Resolve-Path -LiteralPath $Destination).ProviderPath.TrimEnd('\')

function Get-RelativeFiles([string]$Root) {
    Get-ChildItem -LiteralPath $Root -Recurse -File -Force -ErrorAction SilentlyContinue |
        ForEach-Object { $_.FullName.Substring($Root.Length + 1) }
}
$srcFiles = @(Get-RelativeFiles $src)
$dstSet = [Collections.Generic.HashSet[string]]::new([string[]]@(Get-RelativeFiles $dst), [StringComparer]::OrdinalIgnoreCase)
Write-Host "Hashing $($srcFiles.Count) files ($Algorithm, $ThrottleLimit in parallel)..."

$results = $srcFiles | ForEach-Object -ThrottleLimit $ThrottleLimit -Parallel {
    $rel = $_
    $b = Join-Path $using:dst $rel
    if (-not ($using:dstSet).Contains($rel)) { return "MISSING`t$rel" }
    $h1 = (Get-FileHash -LiteralPath (Join-Path $using:src $rel) -Algorithm $using:Algorithm -ErrorAction SilentlyContinue).Hash
    $h2 = (Get-FileHash -LiteralPath $b -Algorithm $using:Algorithm -ErrorAction SilentlyContinue).Hash
    if (-not $h1 -or -not $h2) { "UNHASHED`t$rel" } elseif ($h1 -ne $h2) { "DIFF`t$rel" }
}
$srcSet = [Collections.Generic.HashSet[string]]::new([string[]]$srcFiles, [StringComparer]::OrdinalIgnoreCase)
$extra = @($dstSet | Where-Object { -not $srcSet.Contains($_) } | ForEach-Object { "EXTRA`t$_" })

$problems = @($results) + $extra | Where-Object { $_ }
$problems
$byKind = $problems | Group-Object { ($_ -split "`t")[0] } | ForEach-Object { "$($_.Name)=$($_.Count)" }
if ($problems) {
    Write-Host ("{0} files checked; problems: {1}" -f $srcFiles.Count, ($byKind -join ', ')) -ForegroundColor Yellow
    exit 1
}
Write-Host "$($srcFiles.Count) files checked; content identical." -ForegroundColor Green
