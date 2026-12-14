# Destructive install/upgrade verification belongs on a disposable runner, never a developer's installation.
param([Parameter(Mandatory = $true)][string]$Root)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
  throw 'This qualification entry point requires a disposable Windows Actions runner.'
}
Set-Location -LiteralPath $Root
# Historical assets are read-only inputs, never replaced by locally rebuilt installers.
$baselines = Import-PowerShellDataFile -LiteralPath (Join-Path $PSScriptRoot 'windows-upgrade-baselines.psd1')
foreach ($baseline in '0.3.1', '0.5.0', '0.7.0') {
  if ($baselines[$baseline].Count -ne 2) { throw "Both published installers required for $baseline" }
  $old = Join-Path $Root "release/$baseline"
  New-Item -ItemType Directory -Path $old -Force | Out-Null
  foreach ($suffix in $baselines[$baseline].Keys) {
    $name = "patriki_${baseline}_$suffix"
    $file = Join-Path $old $name
    if (!(Test-Path -LiteralPath $file)) {
      gh release download "v$baseline" --repo Abolfazlrwm/patriki --pattern $name --dir $old
      if ($LASTEXITCODE -ne 0) { throw "Cannot fetch baseline: $name" }
    }
    if ($baselines[$baseline][$suffix] -notmatch '^[a-f0-9]{64}$') { throw 'Missing baseline digest.' }
    if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $baselines[$baseline][$suffix]) {
      throw "Baseline digest mismatch: $name"
    }
  }
  Write-Host "Testing MSI and NSIS upgrades from verified v$baseline"
  & ./tools/release/verify-windows-msi.ps1 -Root $Root -OldVersion $baseline
  if ($LASTEXITCODE -ne 0) { throw 'MSI lifecycle or coexistence test failed.' }
  & ./tools/release/qualify-nsis-standard-user.ps1 -Upgrade -OldVersion $baseline
  if ($LASTEXITCODE -ne 0) { throw 'Per-user NSIS upgrade test failed.' }
}
# Exercise WebView state through machine-wide upgrades too, in a new non-admin user profile.
foreach ($baseline in '0.5.0', '0.7.0') {
  & ./tools/release/qualify-nsis-standard-user.ps1 -MsiProfile -OldVersion $baseline
  if ($LASTEXITCODE -ne 0) { throw "MSI user-profile upgrade failed for $baseline." }
}
