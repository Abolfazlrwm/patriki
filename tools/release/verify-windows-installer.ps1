# Installs the NSIS build into a new test folder as the current user, checks it, and uninstalls it.
# Run from the repository root. Never installs over an existing user copy of patriki.
#   -Target <dir>     test folder (default .cache\windows-install-check; may contain spaces or
#                     non-ASCII characters)
#   -Shortcuts        let the installer create its Start Menu shortcut and check it (removed again by
#                     the uninstaller); by default /NS keeps the user's Start Menu untouched
#   -Upgrade          install -OldInstaller first (default: release\<OldVersion>\), then install the new
#                     build over it and check that stored settings and favorites survive (uses a
#                     dedicated WebView profile in .cache)
#   -Reinstall        after the uninstall, install and uninstall once more and check that no stale
#                     registration or shortcut was left in between
#   -NoLaunch         skip the WebView checks that start the app (for CI runners without a desktop)
#   -AllowInstalledMsi  run although the per-machine MSI is installed (a separate product with its
#                     own product-code registration, folder and shortcuts); still refuses any NSIS
#                     installation
# The expected version is read from apps/desktop/src-tauri/tauri.conf.json.
param(
  [string]$Target = '',
  [string]$Installer = '',
  [switch]$Shortcuts,
  [switch]$Upgrade,
  [switch]$Reinstall,
  [switch]$LanPair,
  [switch]$NoLaunch,
  [switch]$AllowInstalledMsi,
  [string]$OldInstaller = '',
  [string]$OldVersion = '0.3.0'
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path .).Path
$config = "$root\apps\desktop\src-tauri\tauri.conf.json"
if (!(Test-Path $config)) { throw 'Run in the patriki workspace.' }
$tauri = Get-Content -Raw -Encoding UTF8 $config | ConvertFrom-Json
$version = $tauri.version
$bundleId = $tauri.identifier
if (!$Target) { $Target = "$root\.cache\windows-install-check" }
if (!$Installer) { $Installer = "$root\apps\desktop\src-tauri\target\release\bundle\nsis\patriki_${version}_x64-setup.exe" }
if (!$OldInstaller) {
  $OldInstaller = "$root\release\$OldVersion\patriki_${OldVersion}_x64-setup.exe"
  if (!(Test-Path -LiteralPath $OldInstaller)) { $OldInstaller = "$root\apps\desktop\src-tauri\target\release\bundle\nsis\patriki_${OldVersion}_x64-setup.exe" }
}
$keys = @('HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\patriki',
  'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\patriki',
  'HKCU:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\patriki',
  'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\patriki')
$shortcut = Join-Path ([Environment]::GetFolderPath('Programs')) 'patriki.lnk'
$existing = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
  'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue | Where-Object DisplayName -eq 'patriki'
# The MSI registers under its product code ({GUID}); the NSIS installer under the key name 'patriki'.
if ($AllowInstalledMsi) { $existing = $existing | Where-Object { $_.PSChildName -notmatch '^\{[0-9A-Fa-f-]{36}\}$' } }
if ($existing -or ($keys | Where-Object { Test-Path $_ }) -or (Test-Path -LiteralPath $Target) -or (Test-Path -LiteralPath $shortcut)) { throw 'Existing patriki installation, shortcut or test directory: not proceeding.' }
if (!(Test-Path -LiteralPath $Installer)) { throw "Build the NSIS installer first: $Installer" }
if ($Upgrade -and !(Test-Path -LiteralPath $OldInstaller)) { throw "Old installer not found: $OldInstaller" }
if ($Upgrade -and $NoLaunch) { throw '-Upgrade checks stored data in the running app; it cannot be combined with -NoLaunch.' }
$env:PATRIKI_INSTALL_DIR = $Target
# The user's own app data (WebView2 profile with settings, favorites and statistics) must survive a
# normal uninstall; only the explicit "delete app data" choice of the interactive uninstaller removes it.
$userData = Join-Path $env:LOCALAPPDATA $bundleId
$userDataBefore = Test-Path -LiteralPath $userData
Write-Output "Testing patriki $version from $Installer"

function Install-Copy([string]$setup, [string]$expected) {
  $arguments = if ($Shortcuts) { "/S /D=$Target" } else { "/S /NS /D=$Target" }
  $process = Start-Process -Wait -PassThru -NoNewWindow -FilePath $setup -ArgumentList $arguments
  if ($process.ExitCode -ne 0) { throw "Installer returned $($process.ExitCode)" }
  $registration = $keys | Where-Object { Test-Path $_ } | ForEach-Object {Get-ItemProperty $_} | Select-Object -First 1
  if (!$registration -or $registration.InstallLocation.Trim('"') -ne $Target -or $registration.DisplayVersion -ne $expected -or $registration.Publisher -ne 'patriki contributors') { throw 'Unexpected installer identity or location.' }
  if ($registration.UninstallString.Trim('"') -ne (Join-Path $Target 'uninstall.exe')) { throw "Unexpected uninstall command: $($registration.UninstallString)" }
  foreach ($file in 'patriki-desktop.exe','uninstall.exe','LICENSE','NOTICE','THIRD_PARTY_NOTICES.txt') {
    if (!(Test-Path -LiteralPath (Join-Path $Target $file))) { throw "Missing packaged file: $file" }
  }
}

function Assert-Contents {
  # Only the application, its uninstaller and the license texts are installed: no source maps,
  # environment files, test fixtures or debug symbols.
  $files = Get-ChildItem -LiteralPath $Target -Recurse -File | ForEach-Object { $_.FullName.Substring($Target.Length + 1) } | Sort-Object
  $expected = @('LICENSE','NOTICE','THIRD_PARTY_NOTICES.txt','patriki-desktop.exe','uninstall.exe') | Sort-Object
  if (Compare-Object $files $expected) { throw "Unexpected installed files: $($files -join ', ')" }
  $info = (Get-Item -LiteralPath (Join-Path $Target 'patriki-desktop.exe')).VersionInfo
  if ($info.ProductVersion -ne $version -or $info.FileVersion -ne $version -or $info.ProductName -ne 'patriki' -or $info.CompanyName -ne 'patriki contributors') { throw 'Unexpected executable version metadata.' }
  if ($Shortcuts) {
    if (!(Test-Path -LiteralPath $shortcut)) { throw 'Start Menu shortcut missing.' }
    # WScript.Shell can return an ANSI rendering of a valid Unicode target. Ask the
    # Windows shell for its own resolved path; a lossy or nonexistent target still fails.
    $shell = New-Object -ComObject Shell.Application
    $folder = $shell.NameSpace([IO.Path]::GetDirectoryName($shortcut))
    $item = $folder.ParseName([IO.Path]::GetFileName($shortcut))
    if (!$item -or !$item.IsLink) { throw 'Start Menu entry is not a shell link.' }
    $resolvedTarget = $item.GetLink.Path
    if (!$resolvedTarget -or $resolvedTarget -ne (Join-Path $Target 'patriki-desktop.exe') -or !(Test-Path -LiteralPath $resolvedTarget -PathType Leaf)) {
      throw 'Windows shell did not resolve the Start Menu link to the installed executable.'
    }
  }
}

function Uninstall-Copy {
  $uninstaller = Join-Path $Target 'uninstall.exe'
  if (!(Test-Path -LiteralPath $uninstaller)) { return }
  # Let the test copy finish closing before removing its files: the uninstaller aborts (exit code 2)
  # when the Restart Manager still reports patriki-desktop.exe in use and cannot close it.
  for ($i=0; $i -lt 40 -and (Get-Process patriki-desktop -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($Target) }); $i++) { Start-Sleep -Milliseconds 250 }
  Start-Sleep -Seconds 2
  # The 0.3.0 qualification saw 2 failed silent uninstalls in 7 runs; 24 dedicated 0.3.1 cycles
  # (plain, after a reinstall, after launching the app) did not reproduce it. Keep a bounded retry,
  # but print the uninstaller's own console message and any process still using the folder.
  $codes = @()
  for ($attempt = 1; $attempt -le 3 -and (Test-Path -LiteralPath (Join-Path $Target 'patriki-desktop.exe')); $attempt++) {
    if ($attempt -gt 1) {
      Get-Process | Where-Object { $_.Path -and $_.Path.StartsWith($Target) } | ForEach-Object { Write-Output "NOTE still running from the test folder: $($_.Name) ($($_.Id))" }
      Start-Sleep -Seconds 3
    }
    $process = Start-Process -Wait -PassThru -NoNewWindow -FilePath $uninstaller -ArgumentList '/S'
    $codes += $process.ExitCode
    for ($i=0; $i -lt 40 -and (Test-Path -LiteralPath (Join-Path $Target 'patriki-desktop.exe')); $i++) { Start-Sleep -Milliseconds 250 }
  }
  if ($codes.Count -gt 1 -or ($codes | Where-Object { $_ -ne 0 })) { Write-Output "NOTE silent uninstall attempts: $($codes.Count) (exit codes: $($codes -join ', '))" }
  if ((Test-Path -LiteralPath (Join-Path $Target 'patriki-desktop.exe')) -or ($keys | Where-Object { Test-Path $_ })) { throw 'Uninstall left binaries or registration.' }
  if (Test-Path -LiteralPath $shortcut) { throw 'Uninstall left the Start Menu shortcut.' }
  if ($userDataBefore -and !(Test-Path -LiteralPath $userData)) { throw "Uninstall deleted the user's app data in $userData" }
  Write-Output 'PASS uninstall removed the application, its registration and shortcut and kept user app data'
}

# Preserve the current user's saved install location. Only the default value written by
# this test may be undone; never replace an unrelated concurrent change or delete sibling values.
$locationKeyName = 'Software\patriki contributors\patriki'
$previousKey = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($locationKeyName, $false)
$hadLocationKey = $null -ne $previousKey
$hadDefault = $false
if ($hadLocationKey) {
  try {
    $hadDefault = $previousKey.GetValueNames() -contains ''
    if ($hadDefault) {
      $savedDefault = $previousKey.GetValue('', $null, [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
      $savedKind = $previousKey.GetValueKind('')
    }
  } finally { $previousKey.Dispose() }
}
function Restore-TestLocation {
  $key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey($locationKeyName, $true)
  if (!$key) {
    if ($hadLocationKey) { throw 'Pre-existing installer location key disappeared; restoration not confirmed.' }
    return
  }
  $removeEmpty = $false
  try {
    $value = $key.GetValue('', $null, [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames)
    if ($value -eq $Target -or ($null -eq $value -and $hadDefault)) {
      if ($hadDefault) { $key.SetValue('', $savedDefault, $savedKind) }
      else { $key.DeleteValue('', $false) }
    }
    $defaultExists = $key.GetValueNames() -contains ''
    if ($defaultExists -ne $hadDefault) { throw 'Installer default value presence differs after cleanup.' }
    if ($hadDefault -and ($key.GetValue('', $null, [Microsoft.Win32.RegistryValueOptions]::DoNotExpandEnvironmentNames) -ne $savedDefault -or $key.GetValueKind('') -ne $savedKind)) {
      throw 'Installer location changed unexpectedly; unrelated value left untouched.'
    }
    $removeEmpty = !$hadLocationKey -and $key.GetValueNames().Length -eq 0 -and $key.GetSubKeyNames().Length -eq 0
  } finally { $key.Dispose() }
  if ($removeEmpty) { [Microsoft.Win32.Registry]::CurrentUser.DeleteSubKey($locationKeyName, $false) }
  Write-Output 'PASS pre-test NSIS default value and type restored'
}
$upgradeProfile = Join-Path "$root\.cache" ('windows-profile-upgrade-' + [Guid]::NewGuid().ToString('N'))
$createdUpgradeProfile = $false
try {
  if ($Upgrade) {
    New-Item -ItemType Directory -Path $upgradeProfile | Out-Null
    $createdUpgradeProfile = $true
    $env:PATRIKI_UPGRADE_PROFILE = $upgradeProfile
    $env:PATRIKI_OLD_VERSION = $OldVersion
    Install-Copy $OldInstaller $OldVersion
    Write-Output "PASS clean installation of the old version $OldVersion"
    node apps/desktop/scripts/windows-release.mjs upgrade-before
    if ($LASTEXITCODE -ne 0) { throw 'Old-version WebView checks failed.' }
    Install-Copy $Installer $version
    Assert-Contents
    Write-Output "PASS upgrade $OldVersion -> $version in place: registration, version metadata and contents"
    node apps/desktop/scripts/windows-release.mjs upgrade-after
    if ($LASTEXITCODE -ne 0) { throw 'Upgraded WebView checks failed.' }
  } else {
    Install-Copy $Installer $version
    Assert-Contents
    Write-Output 'PASS clean current-user installation, metadata, executable version, contents and notices'
    if (!$NoLaunch) {
      node apps/desktop/scripts/windows-release.mjs installed
      if ($LASTEXITCODE -ne 0) { throw 'Installed WebView checks failed.' }
      if ($LanPair) {
        node apps/desktop/scripts/lan-windows.mjs
        if ($LASTEXITCODE -ne 0) { throw 'Installed LAN two-window UI qualification failed.' }
      }
    }
    Install-Copy $Installer $version
    Assert-Contents
    Write-Output 'PASS same-version install over existing copy'
  }
  if ($Reinstall) {
    Uninstall-Copy
    Install-Copy $Installer $version
    Assert-Contents
    Write-Output 'PASS reinstall after uninstall: fresh registration, contents and shortcut'
  }
} finally {
  # Only run the uninstaller we installed into our previously nonexistent test directory.
  try {
    Uninstall-Copy
  } finally {
    Restore-TestLocation
    if ($createdUpgradeProfile -and (Test-Path -LiteralPath $upgradeProfile)) {
      Remove-Item -LiteralPath $upgradeProfile -Recurse -Force
    }
  }
}
