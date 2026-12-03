# SPDX-FileCopyrightText: 2026 alyn3d and contributors
# SPDX-License-Identifier: GPL-3.0-only

# The Microsoft Store package: lays out a Windows build of the desktop app (what the setup installs) with the manifest
# template (src-tauri/msix/AppxManifest.xml) and the Store logos, and packs it with the Windows SDK's makeappx.
# The package is unsigned: the Store signs it after certification. The release workflow runs this on every tag.
#
#   pwsh scripts/pack-msix.ps1 -Source src-tauri/target/release -Out <dir> [-Version 0.7.8] [-Layout <dir>]
#
# -Source: a build output or an installed copy (%LOCALAPPDATA%\YAAIORCH). -Version: defaults to tauri.conf.json's.
# -Layout: keep the unpacked folder there, for a test install in developer mode:
#   Add-AppxPackage -Register <Layout>\AppxManifest.xml   (remove: Get-AppxPackage AlinIon.YAAIORCH | Remove-AppxPackage)

param(
  [Parameter(Mandatory)] [string] $Source,
  [Parameter(Mandatory)] [string] $Out,
  [string] $Version,
  [string] $Layout
)

$ErrorActionPreference = 'Stop'
$ui = Split-Path -Parent $PSScriptRoot

if (-not $Version) { $Version = (Get-Content -Raw (Join-Path $ui 'src-tauri/tauri.conf.json') | ConvertFrom-Json).version }
if ($Version -notmatch '^\d+\.\d+\.\d+$') { throw "MSIX needs a plain x.y.z version, got '$Version'." }

$Source = (Resolve-Path $Source).Path
foreach ($f in 'yaaiorch.exe', 'node.exe', 'resources/orch.mjs', 'resources/server.mjs', 'resources/dist/index.html', 'licenses') {
  if (-not (Test-Path (Join-Path $Source $f))) { throw "Missing in ${Source}: $f" }
}

$kits = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits\10\bin'
$makeappx = Get-ChildItem -Path $kits -Directory -Filter '10.*' -ErrorAction SilentlyContinue |
  Sort-Object { [version]$_.Name } -Descending |
  ForEach-Object { Join-Path $_.FullName 'x64\makeappx.exe' } |
  Where-Object { Test-Path $_ } |
  Select-Object -First 1
if (-not $makeappx) { throw "Windows SDK not found (no makeappx.exe under $kits)." }

$stage = if ($Layout) { $Layout } else { Join-Path ([IO.Path]::GetTempPath()) "yaaiorch-msix-$([Guid]::NewGuid().ToString('N').Substring(0, 8))" }
if (Test-Path $stage) { Remove-Item -Recurse -Force $stage }
New-Item -ItemType Directory -Force -Path (Join-Path $stage 'Assets') | Out-Null
try {
  # What the setup installs, without its uninstaller.
  Copy-Item (Join-Path $Source 'yaaiorch.exe'), (Join-Path $Source 'node.exe') $stage
  Copy-Item -Recurse (Join-Path $Source 'resources'), (Join-Path $Source 'licenses') $stage
  foreach ($logo in 'StoreLogo', 'Square150x150Logo', 'Square44x44Logo') {
    Copy-Item (Join-Path $ui "src-tauri/icons/$logo.png") (Join-Path $stage 'Assets')
  }
  $manifest = (Get-Content -Raw (Join-Path $ui 'src-tauri/msix/AppxManifest.xml')).Replace('{{VERSION}}', "$Version.0")
  Set-Content -NoNewline -Encoding utf8 -Path (Join-Path $stage 'AppxManifest.xml') -Value $manifest

  New-Item -ItemType Directory -Force -Path $Out | Out-Null
  $msix = Join-Path (Resolve-Path $Out).Path "YAAIORCH_${Version}_x64.msix"
  & $makeappx pack /o /h SHA256 /d $stage /p $msix | Out-Host
  if ($LASTEXITCODE -ne 0) { throw "makeappx pack failed ($LASTEXITCODE)." }

  # The package reads back.
  $check = Join-Path ([IO.Path]::GetTempPath()) "yaaiorch-msix-check-$([Guid]::NewGuid().ToString('N').Substring(0, 8))"
  try {
    & $makeappx unpack /o /d $check /p $msix | Out-Null
    if ($LASTEXITCODE -ne 0 -or -not (Test-Path (Join-Path $check 'yaaiorch.exe'))) { throw "The package does not unpack: $msix" }
  }
  finally { Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $check }

  Write-Output $msix
}
finally {
  if (-not $Layout) { Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $stage }
}
