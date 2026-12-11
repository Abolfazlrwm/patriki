# Stages the Windows installers of the current version into release\<version>\ with SHA256SUMS.txt.
# Run from the repository root after `pnpm build:desktop`. Used locally and by the release workflow.
#   -OutDir <dir>          staging folder (default release\<version>)
#   -RequireSignature      fail unless both installers, the application executable inside each of
#                          them and the NSIS uninstaller carry a valid, timestamped Authenticode
#                          signature (set when code signing is configured; installs and removes a
#                          temporary current-user copy to read the NSIS payload)
#   -ExpectedPublisher <s> with -RequireSignature: the signer certificate subject must contain this text
# The checksums are computed from the staged bytes and then re-read and verified independently.
param(
  [string]$OutDir = '',
  [switch]$RequireSignature,
  [string]$ExpectedPublisher = ''
)
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path .).Path
$config = "$root\apps\desktop\src-tauri\tauri.conf.json"
if (!(Test-Path $config)) { throw 'Run in the patriki workspace.' }
$version = (Get-Content -Raw -Encoding UTF8 $config | ConvertFrom-Json).version
$release = "$root\apps\desktop\src-tauri\target\release"
$artifacts = [ordered]@{
  "patriki_${version}_x64-setup.exe" = "$release\bundle\nsis\patriki_${version}_x64-setup.exe"
  "patriki_${version}_x64_en-US.msi" = "$release\bundle\msi\patriki_${version}_x64_en-US.msi"
}
foreach ($path in $artifacts.Values) { if (!(Test-Path -LiteralPath $path)) { throw "Missing build output: $path" } }

function Assert-Signed([string]$path, [string]$label = '') {
  $signature = Get-AuthenticodeSignature -LiteralPath $path
  $name = if ($label) { $label } else { Split-Path -Leaf $path }
  if ($signature.Status -ne 'Valid') { throw "Not validly signed ($($signature.Status)): $name" }
  if ($ExpectedPublisher -and $signature.SignerCertificate.Subject -notlike "*$ExpectedPublisher*") {
    throw "Unexpected signer for ${name}: $($signature.SignerCertificate.Subject)"
  }
  if (!$signature.TimeStamperCertificate) { throw "Signature has no timestamp: $name" }
  Write-Output "PASS signed and timestamped: $name ($($signature.SignerCertificate.Subject))"
}

# Tauri signs the executable before each bundle step and patches the loose copy in target\release
# afterwards, so the payloads inside the installers are what must be checked (verified with a
# test certificate: both installer payloads and the NSIS uninstaller carry the signature).
function Assert-PayloadsSigned {
  $scratch = Join-Path ([IO.Path]::GetTempPath()) "patriki-payload-$([Guid]::NewGuid().ToString('N'))"
  try {
    # MSI: an administrative image extracts the files without installing anything.
    $msi = $artifacts["patriki_${version}_x64_en-US.msi"]
    $p = Start-Process msiexec.exe -Wait -PassThru -ArgumentList "/a `"$msi`" /qn TARGETDIR=`"$scratch\msi`""
    if ($p.ExitCode -ne 0) { throw "MSI administrative extraction failed ($($p.ExitCode))" }
    $exe = Get-ChildItem -LiteralPath "$scratch\msi" -Recurse -Filter 'patriki-desktop.exe' | Select-Object -First 1
    if (!$exe) { throw 'patriki-desktop.exe not found in the MSI' }
    Assert-Signed $exe.FullName 'patriki-desktop.exe inside the MSI'
    # NSIS: a silent current-user install into the scratch folder, then its own uninstaller.
    $key = 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Uninstall\patriki'
    if (Test-Path $key) { throw 'A current-user patriki installation exists; not installing a test copy over its registration.' }
    $setup = $artifacts["patriki_${version}_x64-setup.exe"]
    $p = Start-Process -Wait -PassThru -FilePath $setup -ArgumentList "/S /NS /D=$scratch\nsis"
    if ($p.ExitCode -ne 0) { throw "NSIS test install failed ($($p.ExitCode))" }
    try {
      Assert-Signed "$scratch\nsis\patriki-desktop.exe" 'patriki-desktop.exe inside the NSIS installer'
      Assert-Signed "$scratch\nsis\uninstall.exe" 'NSIS uninstaller'
    } finally {
      $p = Start-Process -Wait -PassThru -FilePath "$scratch\nsis\uninstall.exe" -ArgumentList '/S'
      for ($i = 0; $i -lt 40 -and (Test-Path -LiteralPath "$scratch\nsis\patriki-desktop.exe"); $i++) { Start-Sleep -Milliseconds 250 }
      if ((Test-Path -LiteralPath "$scratch\nsis\patriki-desktop.exe") -or (Test-Path $key)) { throw 'The NSIS test copy was not uninstalled.' }
    }
  } finally {
    if (Test-Path -LiteralPath $scratch) { Remove-Item -LiteralPath $scratch -Recurse -Force }
  }
}

if ($RequireSignature) {
  foreach ($path in $artifacts.Values) { Assert-Signed $path }
  Assert-PayloadsSigned
} else {
  foreach ($path in $artifacts.Values) {
    $status = (Get-AuthenticodeSignature -LiteralPath $path).Status
    Write-Output "Signature status of $(Split-Path -Leaf $path): $status"
  }
}

if (!$OutDir) { $OutDir = "$root\release\$version" }
New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$lines = foreach ($name in $artifacts.Keys) {
  Copy-Item -LiteralPath $artifacts[$name] -Destination (Join-Path $OutDir $name) -Force
  $hash = (Get-FileHash -LiteralPath (Join-Path $OutDir $name) -Algorithm SHA256).Hash.ToLowerInvariant()
  "$hash  $name"
}
# LF line endings and no BOM, so `sha256sum -c SHA256SUMS.txt` works on Linux and macOS too.
[IO.File]::WriteAllText((Join-Path $OutDir 'SHA256SUMS.txt'), (($lines -join "`n") + "`n"), (New-Object Text.UTF8Encoding($false)))

# Independent re-check: parse the manifest and hash the staged files again.
$checked = 0
foreach ($line in Get-Content -LiteralPath (Join-Path $OutDir 'SHA256SUMS.txt')) {
  if ($line -notmatch '^([0-9a-f]{64})  (patriki_[0-9.]+_x64(?:-setup\.exe|_en-US\.msi))$') { throw "Invalid checksum line: $line" }
  $file = Join-Path $OutDir $Matches[2]
  $actual = (Get-FileHash -LiteralPath $file -Algorithm SHA256).Hash.ToLowerInvariant()
  if ($actual -ne $Matches[1]) { throw "Checksum mismatch: $($Matches[2])" }
  if ((Get-FileHash -LiteralPath $artifacts[$Matches[2]] -Algorithm SHA256).Hash.ToLowerInvariant() -ne $actual) { throw "Staged copy differs from the build output: $($Matches[2])" }
  Write-Output ("PASS {0}  {1:N0} bytes  sha256 {2}" -f $Matches[2], (Get-Item -LiteralPath $file).Length, $actual)
  $checked++
}
if ($checked -ne 2) { throw 'Both installer checksums are required.' }
Write-Output "Staged patriki $version installers and SHA256SUMS.txt in $OutDir"
