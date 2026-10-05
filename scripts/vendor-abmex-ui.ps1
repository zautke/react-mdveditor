#!/usr/bin/env pwsh
# Rebuild the @abmex/ui kit, pack it into vendor/, and point package.json at it.
[CmdletBinding()]
param(
    [Alias('s')][string]$Source,
    [Alias('n')][switch]$NoInstall,
    [Alias('h')][switch]$Help
)
$ErrorActionPreference = 'Stop'

function Usage {
    @'
Usage: scripts/vendor-abmex-ui.ps1 [-s|-Source <kit-package-dir>] [-n|-NoInstall] [-h|-Help]

  -s, -Source      Path to the kit's packages/ui (default: MDE_ABMEX_UI_PATH from .env)
  -n, -NoInstall   Skip `pnpm install` after updating package.json
  -h, -Help        Show this help
'@
}

if ($Help) { Usage; exit 0 }
$repoRoot = Split-Path -Parent $PSScriptRoot
if (-not $Source) {
    $line = Get-Content (Join-Path $repoRoot '.env') | Where-Object { $_ -match '^MDE_ABMEX_UI_PATH=' } | Select-Object -Last 1
    if (-not $line) { throw 'MDE_ABMEX_UI_PATH is not set in .env and -Source was not given' }
    $Source = ($line -split '=', 2)[1].Trim()
}
if (-not [System.IO.Path]::IsPathRooted($Source)) { $Source = Join-Path $repoRoot $Source }
if (-not (Test-Path (Join-Path $Source 'package.json'))) { throw "No package.json in $Source" }

$vendor = Join-Path $repoRoot 'vendor'
pnpm --dir $Source build
if ($LASTEXITCODE) { exit $LASTEXITCODE }
New-Item -ItemType Directory -Force $vendor | Out-Null
Get-ChildItem $vendor -Filter 'abmex-ui-*.tgz' | Remove-Item -Confirm:$false
pnpm --dir $Source pack --pack-destination $vendor | Out-Null
if ($LASTEXITCODE) { exit $LASTEXITCODE }
$tarball = (Get-ChildItem $vendor -Filter 'abmex-ui-*.tgz' | Select-Object -First 1).Name
$pkgPath = Join-Path $repoRoot 'package.json'
node -e "const fs=require('fs');const f=process.argv[1];const p=JSON.parse(fs.readFileSync(f,'utf8'));p.dependencies['@abmex/ui']='file:vendor/'+process.argv[2];fs.writeFileSync(f,JSON.stringify(p,null,2)+'\n')" $pkgPath $tarball
Write-Output "vendored $tarball"
if (-not $NoInstall) { Push-Location $repoRoot; try { pnpm install } finally { Pop-Location } }
