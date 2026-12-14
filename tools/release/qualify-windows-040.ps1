# Destructive install/upgrade verification belongs on a disposable runner, never a developer's installation.
param([Parameter(Mandatory = $true)][string]$Root)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows') {
  throw 'This qualification entry point requires a disposable Windows Actions runner.'
}
Set-Location -LiteralPath $Root
# Historical assets are read-only inputs, never replaced by locally rebuilt installers.
$baselines = @{
  '0.3.1' = @{
    'x64-setup.exe' = '934bbc7f724022728fdc886d5a96a910c97f15175d6e009ce08298242173b9e7'
    'x64_en-US.msi' = '8d0dd6900cf863a2c0b20a8c62b7d0a375375ad7de723e355dfccd44c6666a21'
  }
  '0.5.0' = @{
    'x64-setup.exe' = '93cc200e62ab2d823bf2ec46ae0cb6e6922237f7abbc10f368ce84000332ff96'
    'x64_en-US.msi' = '8b4917c02bb23a1dcce0eb254129414b454389b85f94f4442ca7d41ec45c5f20'
  }
}
foreach ($baseline in '0.3.1', '0.5.0') {
  $old = Join-Path $Root "release/$baseline"
  New-Item -ItemType Directory -Path $old -Force | Out-Null
  foreach ($suffix in $baselines[$baseline].Keys) {
    $name = "patriki_${baseline}_$suffix"
    $file = Join-Path $old $name
    if (!(Test-Path -LiteralPath $file)) {
      gh release download "v$baseline" --repo Abolfazlrwm/patriki --pattern $name --dir $old
      if ($LASTEXITCODE -ne 0) { throw "Cannot fetch baseline: $name" }
    }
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
& ./tools/release/qualify-nsis-standard-user.ps1 -MsiProfile -OldVersion '0.5.0'
if ($LASTEXITCODE -ne 0) { throw 'MSI user-profile upgrade failed.' }
