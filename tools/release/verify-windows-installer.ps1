# Run from the repository root, as the current user. Never install over an existing user copy.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path .).Path
if (!(Test-Path "$root\apps\desktop\src-tauri\tauri.conf.json")) { throw 'Run in the patriki workspace.' }
$target = "$root\.cache\windows-install-check"
$installer = "$root\apps\desktop\src-tauri\target\release\bundle\nsis\patriki_0.2.0_x64-setup.exe"
$keys = @('HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\patriki',
  'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\patriki',
  'HKCU:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\patriki',
  'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\patriki')
$existing = Get-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*',
  'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*','HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*' -ErrorAction SilentlyContinue | Where-Object DisplayName -eq 'patriki'
if ($existing -or ($keys | Where-Object { Test-Path $_ }) -or (Test-Path $target)) { throw 'Existing patriki installation or test directory: not proceeding.' }
if (!(Test-Path $installer)) { throw 'Build the default NSIS installer first.' }
function Install-TestCopy {
  $process = Start-Process -Wait -PassThru -FilePath $installer -ArgumentList "/S /NS /D=$target"
  if ($process.ExitCode -ne 0) { throw "Installer returned $($process.ExitCode)" }
  $registration = $keys | Where-Object { Test-Path $_ } | ForEach-Object {Get-ItemProperty $_} | Select-Object -First 1
  if (!$registration -or $registration.InstallLocation.Trim('"') -ne $target -or $registration.DisplayVersion -ne '0.2.0' -or $registration.Publisher -ne 'patriki contributors') { throw 'Unexpected installer identity or location.' }
  foreach ($file in 'patriki-desktop.exe','uninstall.exe','LICENSE','NOTICE','THIRD_PARTY_NOTICES.txt') {
    if (!(Test-Path "$target\$file")) { throw "Missing packaged file: $file" }
  }
}
try {
  Install-TestCopy
  Write-Output 'PASS clean current-user installation, metadata and notices'
  node apps/desktop/scripts/windows-release.mjs installed
  if ($LASTEXITCODE -ne 0) { throw 'Installed WebView checks failed.' }
  Install-TestCopy
  Write-Output 'PASS same-version install over existing copy'
} finally {
  # Only run the uninstaller we just installed into our previously nonexistent workspace directory.
  if (Test-Path "$target\uninstall.exe") {
    $process = Start-Process -Wait -PassThru -FilePath "$target\uninstall.exe" -ArgumentList '/S'
    if ($process.ExitCode -ne 0) { throw "Uninstaller returned $($process.ExitCode)" }
    for ($i=0; $i -lt 40 -and (Test-Path "$target\patriki-desktop.exe"); $i++) { Start-Sleep -Milliseconds 250 }
    if ((Test-Path "$target\patriki-desktop.exe") -or ($keys | Where-Object { Test-Path $_ })) { throw 'Uninstall left binaries or registration.' }
    Write-Output 'PASS uninstall removed the application and uninstall registration'
  }
}
