# Installs the NSIS build into a new test folder as the current user, checks it, and uninstalls it.
# Run from the repository root. Never installs over an existing user copy of patriki.
#   -Target <dir>     test folder (default .cache\windows-install-check; may contain spaces or
#                     non-ASCII characters)
#   -Shortcuts        let the installer create its Start Menu shortcut and check it (removed again by
#                     the uninstaller); by default /NS keeps the user's Start Menu untouched
#   -Upgrade          install -OldInstaller first, then install the new build over it and check
#                     that stored settings survive (uses a dedicated WebView profile in .cache)
param(
  [string]$Target = '',
  [string]$Installer = '',
  [switch]$Shortcuts,
  [switch]$Upgrade,
  [string]$OldInstaller = '',
  [string]$OldVersion = '0.2.0'
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path .).Path
if (!(Test-Path "$root\apps\desktop\src-tauri\tauri.conf.json")) { throw 'Run in the patriki workspace.' }
$version = '0.3.0'
if (!$Target) { $Target = "$root\.cache\windows-install-check" }
if (!$Installer) { $Installer = "$root\apps\desktop\src-tauri\target\release\bundle\nsis\patriki_${version}_x64-setup.exe" }
if (!$OldInstaller) { $OldInstaller = "$root\apps\desktop\src-tauri\target\release\bundle\nsis\patriki_${OldVersion}_x64-setup.exe" }
$keys = @('HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\patriki',
  'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\patriki',
  'HKCU:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\patriki',
  'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\patriki')
$shortcut = Join-Path ([Environment]::GetFolderPath('Programs')) 'patriki.lnk'
$existing = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
  'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue | Where-Object DisplayName -eq 'patriki'
if ($existing -or ($keys | Where-Object { Test-Path $_ }) -or (Test-Path -LiteralPath $Target) -or (Test-Path -LiteralPath $shortcut)) { throw 'Existing patriki installation, shortcut or test directory: not proceeding.' }
if (!(Test-Path -LiteralPath $Installer)) { throw 'Build the default NSIS installer first.' }
if ($Upgrade -and !(Test-Path -LiteralPath $OldInstaller)) { throw "Old installer not found: $OldInstaller" }
$env:PATRIKI_INSTALL_DIR = $Target

function Install-Copy([string]$setup, [string]$expected) {
  $arguments = if ($Shortcuts) { "/S /D=$Target" } else { "/S /NS /D=$Target" }
  $process = Start-Process -Wait -PassThru -FilePath $setup -ArgumentList $arguments
  if ($process.ExitCode -ne 0) { throw "Installer returned $($process.ExitCode)" }
  $registration = $keys | Where-Object { Test-Path $_ } | ForEach-Object {Get-ItemProperty $_} | Select-Object -First 1
  if (!$registration -or $registration.InstallLocation.Trim('"') -ne $Target -or $registration.DisplayVersion -ne $expected -or $registration.Publisher -ne 'patriki contributors') { throw 'Unexpected installer identity or location.' }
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
    $link = (New-Object -ComObject WScript.Shell).CreateShortcut($shortcut)
    if ($link.TargetPath -ne (Join-Path $Target 'patriki-desktop.exe')) { throw "Shortcut points to $($link.TargetPath)" }
  }
}

$upgradeProfile = "$root\.cache\windows-profile-upgrade"
try {
  if ($Upgrade) {
    if (Test-Path -LiteralPath $upgradeProfile) { Remove-Item -LiteralPath $upgradeProfile -Recurse -Force }
    New-Item -ItemType Directory -Path $upgradeProfile | Out-Null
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
    node apps/desktop/scripts/windows-release.mjs installed
    if ($LASTEXITCODE -ne 0) { throw 'Installed WebView checks failed.' }
    Install-Copy $Installer $version
    Write-Output 'PASS same-version install over existing copy'
  }
} finally {
  # Only run the uninstaller we just installed into our previously nonexistent test directory.
  $uninstaller = Join-Path $Target 'uninstall.exe'
  if (Test-Path -LiteralPath $uninstaller) {
    # Let the test copy and its WebView2 processes finish closing before removing their files.
    for ($i=0; $i -lt 40 -and (Get-Process patriki-desktop -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($Target) }); $i++) { Start-Sleep -Milliseconds 250 }
    Start-Sleep -Seconds 2
    # A silent uninstall right after an install can fail while Windows still scans the new files
    # (exit code 2, files left behind). Retry a few times and report it; only the end state counts.
    $codes = @()
    for ($attempt = 1; $attempt -le 3 -and (Test-Path -LiteralPath (Join-Path $Target 'patriki-desktop.exe')); $attempt++) {
      if ($attempt -gt 1) { Start-Sleep -Seconds 3 }
      $process = Start-Process -Wait -PassThru -FilePath $uninstaller -ArgumentList '/S'
      $codes += $process.ExitCode
      for ($i=0; $i -lt 40 -and (Test-Path -LiteralPath (Join-Path $Target 'patriki-desktop.exe')); $i++) { Start-Sleep -Milliseconds 250 }
    }
    if ($codes.Count -gt 1) { Write-Output "NOTE silent uninstall needed $($codes.Count) attempts (exit codes: $($codes -join ', '))" }
    if ((Test-Path -LiteralPath (Join-Path $Target 'patriki-desktop.exe')) -or ($keys | Where-Object { Test-Path $_ })) { throw 'Uninstall left binaries or registration.' }
    if (Test-Path -LiteralPath $shortcut) { throw 'Uninstall left the Start Menu shortcut.' }
    Write-Output 'PASS uninstall removed the application, its registration and shortcut'
  }
  if (Test-Path -LiteralPath $upgradeProfile) { Remove-Item -LiteralPath $upgradeProfile -Recurse -Force }
}
