# Create an unpublished handoff only from the installer bytes that passed qualification.
$ErrorActionPreference = 'Stop'
$root = (Resolve-Path .).Path
$docs = "$root\docs\release"
$bundle = "$root\apps\desktop\src-tauri\target\release\bundle"
$destination = "$root\dist\windows\patriki-0.2.0-windows-x64.zip"
$files = @{}
foreach ($line in Get-Content "$docs\SHA256SUMS.txt") {
  if ($line -notmatch '^([0-9a-f]{64})  (patriki_0\.1\.0_x64(?:-setup\.exe|_en-US\.msi))$') { throw 'Invalid checksum manifest.' }
  $expected = $Matches[1]
  $name = $Matches[2]
  $folder = if ($name.EndsWith('.msi')) {'msi'} else {'nsis'}
  $path = "$bundle\$folder\$name"
  if ((Get-FileHash $path -Algorithm SHA256).Hash -ne $expected) { throw 'Artifact differs from the tested bytes.' }
  $files[$name] = $path
}
if ($files.Count -ne 2) { throw 'Both installer digests are required.' }
foreach ($name in 'RELEASE_NOTES.md','WINDOWS_INSTALLATION_GUIDE.md','WINDOWS_KNOWN_ISSUES.md','SECURITY_RELEASE_REVIEW.md','WINDOWS_RELEASE_FINAL_REPORT.md','SHA256SUMS.txt','RELEASE_EVIDENCE.md','WINDOWS_RELEASE_FEATURE_MATRIX.md','OPEN_RELEASE_DECISIONS.md','POST_RELEASE_ROADMAP.md','PRODUCTION_DEPLOYMENT_GUIDE.md','WINDOWS_RELEASE_CHECKLIST.md','installed-windows-board.png') {
  $files["docs/release/$name"] = "$docs\$name"
}
foreach ($name in 'LICENSE','NOTICE','THIRD_PARTY_NOTICES.txt') { $files[$name] = "$root\$name" }
New-Item -ItemType Directory -Force (Split-Path $destination) | Out-Null
Add-Type -AssemblyName System.IO.Compression.FileSystem
$temp = "$destination.$([Guid]::NewGuid()).tmp"
try {
  $zip = [IO.Compression.ZipFile]::Open($temp, 'Create')
  try {
    foreach ($name in $files.Keys) {
      [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip,$files[$name],$name) | Out-Null
    }
    if (git status --porcelain) { throw 'Commit the qualified handoff before packaging.' }
    $head = git rev-parse HEAD
    $branch = git branch --show-current
    $history = git log 2e1b8cc..HEAD --format='%H %s'
    $record = $zip.CreateEntry('BUILD_REVISION.txt')
    $writer = New-Object IO.StreamWriter($record.Open())
    try { $writer.WriteLine("Branch: $branch`nCommit: $head`nStatus: clean`nHistory:`n" + ($history -join "`n")) }
    finally { $writer.Dispose() }
  }
  finally { $zip.Dispose() }
  Move-Item -Force $temp $destination
} finally { if (Test-Path $temp) { Remove-Item $temp } }
Get-FileHash $destination -Algorithm SHA256
