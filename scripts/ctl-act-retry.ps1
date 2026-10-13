#!/usr/bin/env pwsh
# Retries chrome-extension-ctl.ps1 when another window holds the foreground.
# kb protocol 2026-10-07: retry on "could not bring window" with 1-2 s sleeps.
# Any other failure is returned as-is (output and exit code), never as success.
# `-Action act` REQUIRES -ExpectTitle: a window handle can end up showing the
# user's work (2026-10-12: an F5 meant for the preview reloaded the user's tab).
# Usage: pwsh scripts/ctl-act-retry.ps1 <same arguments as chrome-extension-ctl.ps1>
$ctl = Join-Path $PSScriptRoot 'chrome-extension-ctl.ps1'
$joined = ' ' + ($args -join ' ') + ' '
if ($joined -match ' -(a|Action) act ' -and $joined -notmatch ' -(e|ExpectTitle) ') {
  Write-Error 'refusing -Action act without -ExpectTitle <regex>'; exit 2
}
for ($i = 1; $i -le 30; $i++) {
  $out = & pwsh -NoProfile -File $ctl @args 2>&1 | Out-String
  $code = $LASTEXITCODE
  if ($out -notmatch 'could not bring window') {
    $out.TrimEnd()
    exit $code
  }
  Start-Sleep -Seconds 2
}
Write-Error 'foreground never became available after 30 attempts'; exit 1
