# MSI checks: fresh per-machine install, launch, uninstall; upgrade from the previous release's
# MSI; MSI and NSIS side by side. Needs an elevated (administrator) PowerShell, for example:
#   Start-Process powershell -Verb RunAs -WindowStyle Minimized -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File tools\release\verify-windows-msi.ps1 -Root <repo>'
# Results go to .cache\msi-test.log (msiexec logs to .cache\msi-*.log). Refuses to run when any
# patriki installation is registered or C:\Program Files\patriki exists.
# The NSIS installer records its folder in HKCU\Software\patriki contributors\patriki (default
# value; a normal NSIS uninstall leaves it behind). The MSI records its own InstallDir in the same
# key under HKLM, and up to 0.7.0 under HKCU.
# The script exports that key, removes it for the tests, restores it exactly at the end, and
# checks (K-1 regression) that the MSI ignores a stale or side-by-side NSIS location.
# Start it minimized: a click into the console starts QuickEdit selection, which pauses the script.
param(
  [string]$Root = (Resolve-Path .).Path,
  [string]$OldVersion = '0.3.0'
)
$ErrorActionPreference = 'Stop'
Set-Location $Root
$version = (Get-Content -Raw -Encoding UTF8 "$Root\apps\desktop\src-tauri\tauri.conf.json" | ConvertFrom-Json).version
New-Item -ItemType Directory -Force "$Root\.cache" | Out-Null
$log = "$Root\.cache\msi-test.log"
"MSI test started $(Get-Date -Format o) as $([Security.Principal.WindowsIdentity]::GetCurrent().Name)" | Set-Content -Encoding utf8 $log
# Write-Host, not Write-Output: functions below return values, which output would corrupt.
function Note([string]$text) { $text | Add-Content -Encoding utf8 $log; Write-Host $text }
$isAdmin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
Note "Elevated: $isAdmin; testing $version, upgrade from $OldVersion"
if (-not $isAdmin) { Note 'BLOCKED not elevated'; exit 2 }
$old = "$Root\release\$OldVersion\patriki_${OldVersion}_x64_en-US.msi"
$new = "$Root\apps\desktop\src-tauri\target\release\bundle\msi\patriki_${version}_x64_en-US.msi"
$nsis = "$Root\apps\desktop\src-tauri\target\release\bundle\nsis\patriki_${version}_x64-setup.exe"
$installDir = "$env:ProgramFiles\patriki"
# The Tauri MSI creates Start Menu\Programs\patriki\patriki.lnk, a Public Desktop shortcut and an
# "Uninstall patriki" shortcut inside the installation folder.
$commonShortcut = Join-Path ([Environment]::GetFolderPath('CommonPrograms')) 'patriki\patriki.lnk'
$uninstallShortcut = Join-Path $installDir 'Uninstall patriki.lnk'
$desktopShortcut = Join-Path ([Environment]::GetFolderPath('CommonDesktopDirectory')) 'patriki.lnk'
$userShortcut = Join-Path ([Environment]::GetFolderPath('Programs')) 'patriki.lnk'
$userData = Join-Path $env:LOCALAPPDATA 'io.github.abolfazlrwm.patriki'
$userDataBefore = Test-Path -LiteralPath $userData
$uninstallRoots = 'HKLM:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\*', 'HKLM:\Software\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall\*'
function Entries { Get-ItemProperty $uninstallRoots -ErrorAction SilentlyContinue | Where-Object DisplayName -eq 'patriki' }
if (Entries) { Note 'BLOCKED an existing patriki installation is registered; not proceeding'; exit 3 }
if (Test-Path -LiteralPath $installDir) { Note "BLOCKED $installDir already exists; not proceeding"; exit 3 }
$nsisKey = 'HKCU:\Software\patriki contributors\patriki'
$nsisKeyBackup = "$Root\.cache\nsis-location-key.reg"
$nsisKeyFound = Test-Path $nsisKey
if ($nsisKeyFound) {
  $previous = (Get-ItemProperty $nsisKey).'(default)'
  Note "NSIS location key present (default value: $previous); exported and removed for the default-location tests"
  # reg.exe reports success on stderr; run it through cmd so that is not an error record.
  cmd /c "reg export `"HKCU\Software\patriki contributors\patriki`" `"$nsisKeyBackup`" /y >nul 2>&1"
  if ($LASTEXITCODE -ne 0) { throw 'Could not export the NSIS location key.' }
  Remove-Item $nsisKey -Recurse
}
$failures = 0
function Check([bool]$ok, [string]$label) {
  if ($ok) { Note "PASS $label" } else { Note "FAIL $label"; $script:failures++ }
}
function Msi([string]$arguments, [string]$name) {
  $p = Start-Process msiexec.exe -Wait -PassThru -ArgumentList "$arguments /qn /norestart /l*v `"$Root\.cache\msi-$name.log`""
  Note "msiexec $name -> exit code $($p.ExitCode)"
  return [int]$p.ExitCode
}
function Assert-Installed([string]$version, [string]$label) {
  $entries = @(Entries)
  Check ($entries.Count -eq 1) "${label}: exactly one patriki uninstall entry (found $($entries.Count))"
  if ($entries.Count -ge 1) {
    $e = $entries[0]
    Check ($e.DisplayVersion -eq $version) "${label}: registered version $($e.DisplayVersion)"
    Check ($e.Publisher -eq 'patriki contributors') "${label}: publisher '$($e.Publisher)'"
    Check ($e.PSPath -like '*HKEY_LOCAL_MACHINE*') "${label}: per-machine registration (HKLM)"
    Check ($e.UninstallString -match 'MsiExec') "${label}: uninstall via Windows Installer ($($e.UninstallString))"
  }
  $exe = Join-Path $installDir 'patriki-desktop.exe'
  Check (Test-Path -LiteralPath $exe) "${label}: $exe exists"
  if (Test-Path -LiteralPath $exe) {
    $info = (Get-Item -LiteralPath $exe).VersionInfo
    Check ($info.ProductVersion -eq $version -and $info.FileVersion -eq $version) "${label}: executable version $($info.ProductVersion)"
  }
  foreach ($file in 'LICENSE', 'NOTICE', 'THIRD_PARTY_NOTICES.txt') { Check (Test-Path -LiteralPath (Join-Path $installDir $file)) "${label}: $file installed" }
  foreach ($link in $commonShortcut, $desktopShortcut) {
    Check (Test-Path -LiteralPath $link) "${label}: shortcut $link"
    if (Test-Path -LiteralPath $link) {
      $target = (New-Object -ComObject WScript.Shell).CreateShortcut($link).TargetPath
      Check ($target -eq $exe) "${label}: shortcut target $target"
    }
  }
  Check (Test-Path -LiteralPath $uninstallShortcut) "${label}: 'Uninstall patriki' shortcut in the installation folder"
}
function Assert-Removed([string]$label) {
  Check (@(Entries).Count -eq 0) "${label}: no uninstall entry left"
  Check (-not (Test-Path -LiteralPath (Join-Path $installDir 'patriki-desktop.exe'))) "${label}: executable removed"
  Check (-not ((Test-Path -LiteralPath $commonShortcut) -or (Test-Path -LiteralPath $desktopShortcut) -or (Test-Path -LiteralPath $uninstallShortcut))) "${label}: Start Menu and desktop shortcuts removed"
  if ($userDataBefore) { Check (Test-Path -LiteralPath $userData) "${label}: user app data kept" }
}
function Assert-RecordedFolder([string]$folder, [string]$label) {
  $value = (Get-ItemProperty 'HKLM:\Software\patriki contributors\patriki' -ErrorAction SilentlyContinue).InstallDir
  Check ($value -and $value.TrimEnd('\') -eq $folder) "${label}: folder recorded for the machine ($value)"
}
function Launch-Check([string]$label) {
  $exe = Join-Path $installDir 'patriki-desktop.exe'
  $env:WEBVIEW2_USER_DATA_FOLDER = "$Root\.cache\msi-profile"
  $app = Start-Process -PassThru -FilePath $exe
  Start-Sleep -Seconds 6
  $alive = -not $app.HasExited
  Check $alive "${label}: installed app starts and keeps running"
  if ($alive) {
    $null = $app.CloseMainWindow()
    $closed = $app.WaitForExit(10000)
    Check $closed "${label}: normal window shutdown"
    if (!$closed) {
      # Cleanup is separate from the test verdict; forced termination is not a passing shutdown.
      Stop-Process -Id $app.Id -Force
      $null = $app.WaitForExit(5000)
    }
  }
  Check ($app.HasExited) "${label}: tested process is no longer running"
}
try {
  # 1. Fresh install, launch, uninstall
  if ((Msi "/i `"$new`"" 'fresh-install') -eq 0) { Assert-Installed $version "fresh $version"; Assert-RecordedFolder $installDir "fresh $version"; Launch-Check "fresh $version" } else { $failures++ }
  if ((Msi "/x `"$new`"" 'fresh-uninstall') -eq 0) { Assert-Removed "uninstall $version" } else { $failures++ }
  # 2. Upgrade from the previous release's MSI, then uninstall
  if ((Msi "/i `"$old`"" 'old-install') -eq 0) { Assert-Installed $OldVersion "install $OldVersion" } else { $failures++ }
  if ((Msi "/i `"$new`"" 'upgrade') -eq 0) { Assert-Installed $version "upgrade $OldVersion -> $version"; Assert-RecordedFolder $installDir "upgrade $OldVersion -> $version"; Launch-Check "upgraded $version" } else { $failures++ }
  if ((Msi "/x `"$new`"" 'upgrade-uninstall') -eq 0) { Assert-Removed 'uninstall after upgrade' } else { $failures++ }
  #    An upgrade also keeps a folder that was chosen at the first installation.
  $chosenDir = "$env:ProgramFiles\patriki chosen folder"
  if ((Msi "/i `"$old`" INSTALLDIR=`"$chosenDir`"" 'old-install-chosen-folder') -eq 0 -and (Msi "/i `"$new`"" 'upgrade-chosen-folder') -eq 0) {
    Check (Test-Path -LiteralPath (Join-Path $chosenDir 'patriki-desktop.exe')) "upgrade $OldVersion -> ${version}: stays in the chosen folder"
    Check (-not (Test-Path -LiteralPath (Join-Path $installDir 'patriki-desktop.exe'))) 'upgrade in a chosen folder: nothing in the default folder'
    Assert-RecordedFolder $chosenDir 'upgrade in a chosen folder'
    if ((Msi "/x `"$new`"" 'chosen-folder-uninstall') -eq 0) {
      Assert-Removed 'uninstall from a chosen folder'
      Check (-not (Test-Path -LiteralPath (Join-Path $chosenDir 'patriki-desktop.exe'))) 'uninstall from a chosen folder: executable removed'
    } else { $failures++ }
  } else { $failures++ }
  # 3. NSIS first, then the MSI (the order that exposed K-1): two separate installations in
  #    separate folders; the MSI must not take the NSIS folder.
  $nsisDir = "$Root\.cache\msi-nsis-coexist"
  $p = Start-Process -Wait -PassThru -FilePath $nsis -ArgumentList "/S /D=$nsisDir"
  Note "NSIS install before the MSI -> exit code $($p.ExitCode)"
  if ($p.ExitCode -eq 0 -and (Msi "/i `"$new`"" 'coexist-install') -eq 0) {
    $entries = @(Entries)
    Note ("Registered entries side by side: " + (($entries | ForEach-Object { "$($_.PSChildName) $($_.DisplayVersion) $(if ($_.PSPath -like '*HKEY_LOCAL_MACHINE*') {'HKLM'} else {'HKCU'}) $($_.InstallLocation)" }) -join '; '))
    Check ($entries.Count -eq 2) 'MSI and NSIS register as two separate installations'
    $msiEntry = $entries | Where-Object { $_.PSPath -like '*HKEY_LOCAL_MACHINE*' } | Select-Object -First 1
    Check ($msiEntry -and $msiEntry.InstallLocation.TrimEnd('\') -eq $installDir) "K-1 regression: MSI installed into $($msiEntry.InstallLocation), not the NSIS folder"
    Check (Test-Path -LiteralPath (Join-Path $installDir 'patriki-desktop.exe')) 'MSI files in Program Files'
    Check (Test-Path -LiteralPath (Join-Path $nsisDir 'patriki-desktop.exe')) 'NSIS files still in the NSIS folder'
    Check ((Test-Path -LiteralPath $commonShortcut) -and (Test-Path -LiteralPath $userShortcut)) 'both Start Menu shortcuts exist (all users and current user)'
    $u = Start-Process -Wait -PassThru -FilePath (Join-Path $nsisDir 'uninstall.exe') -ArgumentList '/S'
    for ($i = 0; $i -lt 40 -and (Test-Path -LiteralPath (Join-Path $nsisDir 'patriki-desktop.exe')); $i++) { Start-Sleep -Milliseconds 250 }
    Note "NSIS uninstall -> exit code $($u.ExitCode)"
    Check (-not (Test-Path -LiteralPath $userShortcut)) 'NSIS uninstall removed only its own shortcut'
    Check (Test-Path -LiteralPath (Join-Path $installDir 'patriki-desktop.exe')) 'MSI installation untouched by the NSIS uninstall'
    if ((Msi "/x `"$new`"" 'coexist-uninstall') -eq 0) { Assert-Removed 'MSI uninstall after coexistence' } else { $failures++ }
  } else { $failures++ }
  if (Test-Path -LiteralPath $nsisDir) { Remove-Item -LiteralPath $nsisDir -Recurse -Force }
  # 4. Stale NSIS location (what a normal NSIS uninstall leaves behind) pointing at a user folder:
  #    the MSI must still install per-machine into Program Files.
  $decoy = "$Root\.cache\stale-nsis-location"
  New-Item -Path $nsisKey -Force | Out-Null
  Set-ItemProperty -Path $nsisKey -Name '(default)' -Value $decoy
  if ((Msi "/i `"$new`"" 'stale-nsis-key-install') -eq 0) {
    $entry = @(Entries)[0]
    Check ($entry.InstallLocation.TrimEnd('\') -eq $installDir) "K-1 regression: with a stale NSIS location the MSI installed into $($entry.InstallLocation)"
    Check (-not (Test-Path -LiteralPath (Join-Path $decoy 'patriki-desktop.exe'))) 'nothing installed into the stale NSIS location'
    if ((Msi "/x `"$new`"" 'stale-nsis-key-uninstall') -eq 0) { Assert-Removed 'MSI uninstall after the stale-location test' } else { $failures++ }
  } else { $failures++ }
  Remove-Item -Path $nsisKey -Recurse -ErrorAction SilentlyContinue
  if (Test-Path -LiteralPath $decoy) { Remove-Item -LiteralPath $decoy -Recurse -Force }
} finally {
  if (Test-Path $nsisKey) { Remove-Item -Path $nsisKey -Recurse -ErrorAction SilentlyContinue }
  if ($nsisKeyFound) { cmd /c "reg import `"$nsisKeyBackup`" >nul 2>&1" }
  if ($nsisKeyFound) { Note "NSIS location key restored: $(Test-Path $nsisKey)" }
  if (Test-Path -LiteralPath "$Root\.cache\msi-profile") { Remove-Item -LiteralPath "$Root\.cache\msi-profile" -Recurse -Force -ErrorAction SilentlyContinue }
  Note "MSI test finished: $failures failure(s)"
}
exit ([int]($failures -gt 0))
