# YAAIORCH installer for Windows, in PowerShell:
#
#   irm https://yaaiorch.dev/install.ps1 | iex
#
# It downloads the desktop app's setup from the project's GitHub releases with Invoke-WebRequest. A file downloaded
# that way is not marked as coming from the internet (no Zone.Identifier), so SmartScreen does not stop the setup,
# which is not code-signed. The download is checked against the release's SHA256SUMS.txt, then the setup runs
# silently for the current user (%LOCALAPPDATA%\YAAIORCH, no administrator rights) and the app starts.
#
# Settings, all optional:
#   $env:YAAIORCH_VERSION = '0.7.8'   a version instead of the latest
#   $env:YAAIORCH_NO_LAUNCH = '1'     do not start the app afterwards
#   $env:YAAIORCH_DRY_RUN = '1'       download and check, install nothing
#
# Read it before you run it: https://github.com/alyn3d/yaaiorch/blob/main/docs/install.ps1
# Works in Windows PowerShell 5.1 and PowerShell 7. It never calls `exit`, which would close your window.

& {
  $ErrorActionPreference = 'Stop'
  # Invoke-WebRequest is many times slower with its progress bar in Windows PowerShell 5.1.
  $ProgressPreference = 'SilentlyContinue'
  [Net.ServicePointManager]::SecurityProtocol = [Net.ServicePointManager]::SecurityProtocol -bor [Net.SecurityProtocolType]::Tls12

  $releases = if ($env:YAAIORCH_RELEASES) { $env:YAAIORCH_RELEASES } else { 'https://github.com/alyn3d/yaaiorch/releases' }

  if (-not [Environment]::Is64BitOperatingSystem) { throw 'YAAIORCH needs 64-bit Windows.' }

  $version = "$env:YAAIORCH_VERSION".TrimStart('v')
  if (-not $version) {
    # The updater manifest of the latest release names its version (no API call, no rate limit).
    $version = (Invoke-RestMethod -UseBasicParsing "$releases/latest/download/latest.json").version
    if (-not $version) { throw "No release found at $releases" }
  }
  $base = "$releases/download/v$version"
  $asset = "YAAIORCH_${version}_x64-setup.exe"
  Write-Host "Installing YAAIORCH $version"

  $tmp = Join-Path ([IO.Path]::GetTempPath()) ("yaaiorch-install-" + [Guid]::NewGuid().ToString('N').Substring(0, 8))
  New-Item -ItemType Directory -Path $tmp | Out-Null
  try {
    $exe = Join-Path $tmp $asset
    Write-Host "Downloading $asset ..."
    try { Invoke-WebRequest -UseBasicParsing "$base/$asset" -OutFile $exe }
    catch { throw "Download failed: $base/$asset ($($_.Exception.Message))" }

    $sums = $null
    try { $sums = (Invoke-WebRequest -UseBasicParsing "$base/SHA256SUMS.txt").Content } catch {}
    if ($sums -is [byte[]]) { $sums = [Text.Encoding]::UTF8.GetString($sums) }
    if ($sums) {
      $line = ($sums -split "`r?`n") | Where-Object { ($_ -split '\s+', 2)[1] -in @($asset, "*$asset") } | Select-Object -First 1
      if (-not $line) { throw "$asset is not listed in SHA256SUMS.txt" }
      $expected = ($line -split '\s+')[0].ToLowerInvariant()
      $actual = (Get-FileHash -Algorithm SHA256 $exe).Hash.ToLowerInvariant()
      if ($actual -ne $expected) { throw "Checksum mismatch for $asset (expected $expected, got $actual)" }
      Write-Host 'Checksum OK.'
    }
    else {
      Write-Warning "v$version has no SHA256SUMS.txt; the download is not checked."
    }

    if ($env:YAAIORCH_DRY_RUN -eq '1') {
      Write-Host 'Dry run: nothing installed.'
      return
    }

    if (Get-Process -Name yaaiorch -ErrorAction SilentlyContinue) {
      throw 'YAAIORCH is running. Quit it (tray icon > Quit) and run this again.'
    }

    Write-Host 'Running the setup ...'
    $setup = Start-Process -FilePath $exe -ArgumentList '/S' -Wait -PassThru
    if ($setup.ExitCode -ne 0) { throw "The setup failed (exit code $($setup.ExitCode))." }

    $app = Join-Path $env:LOCALAPPDATA 'YAAIORCH\yaaiorch.exe'
    Write-Host ''
    Write-Host "YAAIORCH $version is installed. It is in the Start menu."
    if ($env:YAAIORCH_NO_LAUNCH -ne '1' -and (Test-Path $app)) { Start-Process -FilePath $app }
    Write-Host 'YAAIORCH needs Claude Code (installed and logged in) and git.'
  }
  finally {
    Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $tmp
  }
}
