# Provision only a disposable hosted Windows test runner. Never install or change a developer's
# runtime from this script. See Microsoft's WebView2 distribution documentation for the pv keys.
$ErrorActionPreference = 'Stop'
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_OS -ne 'Windows') {
  throw 'WebView2 test provisioning requires a disposable Windows Actions runner.'
}
function Runtime-Version {
  foreach ($key in @(
    'HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}',
    'HKCU:\Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
  )) {
    $pv = (Get-ItemProperty -LiteralPath $key -ErrorAction SilentlyContinue).pv
    if ($pv -and $pv -ne '0.0.0.0') { return $pv }
  }
}
$version = Runtime-Version
if (!$version) {
  $setup = Join-Path $env:RUNNER_TEMP 'MicrosoftEdgeWebview2Setup.exe'
  Invoke-WebRequest -UseBasicParsing -Uri 'https://go.microsoft.com/fwlink/p/?LinkId=2124703' -OutFile $setup
  try {
    $signature = Get-AuthenticodeSignature -LiteralPath $setup
    if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'O=Microsoft Corporation') {
      throw 'WebView2 bootstrapper does not have the expected valid Microsoft signature.'
    }
    $process = Start-Process -Wait -PassThru -FilePath $setup -ArgumentList '/silent /install'
    if ($process.ExitCode -ne 0) { throw "WebView2 bootstrapper exit $($process.ExitCode)" }
  } finally {
    Remove-Item -LiteralPath $setup -ErrorAction SilentlyContinue
  }
  $version = Runtime-Version
}
if (!$version) { throw 'No registered Evergreen runtime after provisioning.' }
Write-Output "Verified runner WebView2 registration: $version"
