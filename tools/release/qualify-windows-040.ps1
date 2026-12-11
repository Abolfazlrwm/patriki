# Destructive install/upgrade verification belongs on a disposable runner, never a developer's installation.
param([Parameter(Mandatory = $true)][string]$Root)
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_OS -ne 'Windows') {
  throw 'This qualification entry point requires a disposable Windows Actions runner.'
}
Set-Location -LiteralPath $Root
$old = Join-Path $Root 'release/0.3.1'
New-Item -ItemType Directory -Path $old -Force | Out-Null
$digests = @{
  'patriki_0.3.1_x64-setup.exe' = '934bbc7f724022728fdc886d5a96a910c97f15175d6e009ce08298242173b9e7';
  'patriki_0.3.1_x64_en-US.msi' = '8d0dd6900cf863a2c0b20a8c62b7d0a375375ad7de723e355dfccd44c6666a21'
}
foreach ($name in $digests.Keys) {
  $file = Join-Path $old $name
  if (!(Test-Path -LiteralPath $file)) {
    gh release download v0.3.1 --repo Abolfazlrwm/patriki --pattern $name --dir $old
    if ($LASTEXITCODE -ne 0) { throw "Cannot fetch baseline: $name" }
  }
  if ((Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash -ne $digests[$name]) {
    throw "Baseline digest mismatch: $name"
  }
}
# No self-elevation: the MSI script fails closed if this runner is not already an administrator.
& ./tools/release/verify-windows-msi.ps1 -Root $Root -OldVersion '0.3.1'
if ($LASTEXITCODE -ne 0) { throw 'MSI lifecycle or coexistence test failed.' }
$persian = -join ([char[]](0x0622, 0x0632, 0x0645, 0x0648, 0x0646))
$target = Join-Path $env:RUNNER_TEMP "Patriki upgrade $persian"
& ./tools/release/verify-windows-installer.ps1 -Target $target -Shortcuts -Upgrade -Reinstall -OldVersion '0.3.1'
if ($LASTEXITCODE -ne 0) { throw 'NSIS upgrade test failed.' }
