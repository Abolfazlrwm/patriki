# Observe only the spawned Patriki host and its WebView2 descendants. Never log command
# lines, URLs, mailbox data or environment contents. This script has no write operations.
param([Parameter(Mandatory)][int]$AppPid, [Parameter(Mandatory)][int]$Port)
$ErrorActionPreference = 'Stop'
$hostProcess = Get-Process -Id $AppPid -ErrorAction Stop
if ($hostProcess.ProcessName -ne 'patriki-desktop') { throw 'Unexpected process in WebView2 observation.' }
$pending = @($AppPid)
$views = @()
for ($depth = 0; $depth -lt 4 -and $pending.Count -gt 0; $depth++) {
  $following = @()
  foreach ($ancestor in $pending) {
    $children = @(Get-CimInstance Win32_Process -Filter "ParentProcessId=$ancestor AND Name='msedgewebview2.exe'" -ErrorAction Stop)
    foreach ($child in $children) {
      $following += $child.ProcessId
      $views += $child
    }
  }
  $pending = $following
}
$browser = @($views | Where-Object { $_.CommandLine -and $_.CommandLine -notmatch '(?:^|\s)--type=' })
$renderer = @($views | Where-Object { $_.CommandLine -match '(?:^|\s)--type=renderer' })
$flag = "(?:^|\s)--remote-debugging-port=$Port(?:\s|$)"
$listeners = @(Get-NetTCPConnection -State Listen -LocalPort $Port -ErrorAction SilentlyContinue)
$integrity = [regex]::Match(((whoami /groups /fo csv /nh) -join "`n"), 'S-1-16-(\d+)').Groups[1].Value
[pscustomobject]@{
  integrityRid = $integrity
  session = $hostProcess.SessionId
  userInteractive = [Environment]::UserInteractive
  mainWindow = ($hostProcess.MainWindowHandle -ne [IntPtr]::Zero)
  webviewProcesses = $views.Count
  browserProcesses = $browser.Count
  renderers = $renderer.Count
  browserHasRequestedPort = (@($browser | Where-Object { $_.CommandLine -match $flag }).Count -gt 0)
  browserHasRequestedProfile = (@($browser | Where-Object { $_.CommandLine.IndexOf($env:PATRIKI_OBSERVE_PROFILE, [StringComparison]::OrdinalIgnoreCase) -ge 0 }).Count -gt 0)
  listenerOwnedByWebView = (@($listeners | Where-Object { $_.OwningProcess -in $views.ProcessId }).Count -gt 0)
} | ConvertTo-Json -Compress
