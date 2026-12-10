# Stages the Windows installers of the current version into release\<version>\ with SHA256SUMS.txt.
# Run from the repository root after `pnpm build:desktop`. Used locally and by the release workflow.
#   -OutDir <dir>          staging folder (default release\<version>)
#   -RequireSignature      fail unless the application executable and both installers carry a valid
#                          Authenticode signature (set when code signing is configured)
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

function Assert-Signed([string]$path) {
  $signature = Get-AuthenticodeSignature -LiteralPath $path
  if ($signature.Status -ne 'Valid') { throw "Not validly signed ($($signature.Status)): $path" }
  if ($ExpectedPublisher -and $signature.SignerCertificate.Subject -notlike "*$ExpectedPublisher*") {
    throw "Unexpected signer for ${path}: $($signature.SignerCertificate.Subject)"
  }
  if (!$signature.TimeStamperCertificate) { throw "Signature has no timestamp: $path" }
  Write-Output "PASS signed and timestamped: $(Split-Path -Leaf $path) ($($signature.SignerCertificate.Subject))"
}
if ($RequireSignature) {
  Assert-Signed "$release\patriki-desktop.exe"
  foreach ($path in $artifacts.Values) { Assert-Signed $path }
} else {
  foreach ($path in @("$release\patriki-desktop.exe") + @($artifacts.Values)) {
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
