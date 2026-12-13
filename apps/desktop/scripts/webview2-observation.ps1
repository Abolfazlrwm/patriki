# Observe only the spawned Patriki host and its WebView2 descendants. Never log command
# lines, URLs, mailbox data or environment contents. This script has no write operations.
param([Parameter(Mandatory)][int]$AppPid, [Parameter(Mandatory)][int]$Port, [int]$BoundPort = 0)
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
$listenerOwned = $false
if ($BoundPort -gt 0) {
  foreach ($line in @(netstat.exe -ano -p TCP)) {
    if ($line -match "^\s*TCP\s+(?:127\.0\.0\.1|\[::1\]):$BoundPort\s+\S+\s+LISTENING\s+(\d+)\s*$" -and [int]$Matches[1] -in $views.ProcessId) { $listenerOwned = $true }
  }
}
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
  listenerOwnedByWebView = $listenerOwned
} | ConvertTo-Json -Compress
