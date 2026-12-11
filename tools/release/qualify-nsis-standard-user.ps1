# NSIS is a per-user installer. WebView2 150+ deliberately ignores user-supplied browser
# switch overrides in a high-integrity host. Run the real UI tests at ordinary user
# integrity instead of setting HKLM policies, disabling the sandbox or changing the app.
[CmdletBinding()]
param([switch]$Upgrade, [switch]$Worker)
$ErrorActionPreference = 'Stop'
function Integrity-Rid {
  $groups = (whoami /groups /fo csv /nh) -join "`n"
  return [int]([regex]::Match($groups, 'S-1-16-(\d+)').Groups[1].Value)
}
$principal = [Security.Principal.WindowsPrincipal]::new([Security.Principal.WindowsIdentity]::GetCurrent())
$isAdmin = $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if ($Worker) {
  $fixture = (Resolve-Path .).Path
  $spec = Get-Content -Raw -LiteralPath (Join-Path $fixture 'fixture.json') | ConvertFrom-Json
  $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
  if ($identity.User.Value -ne $spec.sid -or $isAdmin -or (Integrity-Rid) -ne 8192) {
    throw 'The per-user test must run as the designated medium-integrity non-administrator.'
  }
  $env:PATH = "$($spec.nodeDir);$env:SystemRoot\system32;$env:SystemRoot\System32\WindowsPowerShell\v1.0"
  $env:USERPROFILE = [Environment]::GetFolderPath('UserProfile')
  $env:LOCALAPPDATA = [Environment]::GetFolderPath('LocalApplicationData')
  $env:APPDATA = [Environment]::GetFolderPath('ApplicationData')
  $env:TEMP = Join-Path $fixture '.cache\temp'
  $env:TMP = $env:TEMP
  New-Item -ItemType Directory -Path $env:TEMP -Force | Out-Null
  $params = @{ Installer = (Join-Path $fixture 'new.exe'); Reinstall = $true; Shortcuts = $true }
  if ($Upgrade) {
    $unicode = -join ([char[]](0x0622, 0x0632, 0x0645, 0x0648, 0x0646))
    $params.Target = Join-Path $fixture ".cache\upgrade $unicode"
    $params.Upgrade = $true
    $params.OldVersion = '0.3.1'
    $params.OldInstaller = Join-Path $fixture 'old.exe'
  } else {
    $params.Target = Join-Path $fixture '.cache\fresh install'
  }
  Write-Output "Required per-user UI suite: medium integrity, interactive=$([Environment]::UserInteractive), session=$((Get-Process -Id $PID).SessionId)"
  & ./tools/release/verify-windows-installer.ps1 @params
  if ($LASTEXITCODE -ne 0) { throw 'Required NSIS UI assertions did not pass.' }
  Set-Content -LiteralPath (Join-Path $fixture '.cache/verified') -Value 'Installer assertions completed.'
  exit 0
}
if ($env:GITHUB_ACTIONS -ne 'true' -or $env:RUNNER_ENVIRONMENT -ne 'github-hosted' -or $env:RUNNER_OS -ne 'Windows' -or !$isAdmin) {
  throw 'Account provisioning is restricted to an already elevated, ephemeral GitHub-hosted Windows job. No self-elevation is supported.'
}
$root = (Resolve-Path .).Path
if ($root -ne (Resolve-Path -LiteralPath $env:GITHUB_WORKSPACE).Path) { throw 'Not in the expected checkout.' }
$version = (Get-Content -Raw -LiteralPath 'apps/desktop/src-tauri/tauri.conf.json' | ConvertFrom-Json).version
$setup = (Resolve-Path "apps/desktop/src-tauri/target/release/bundle/nsis/patriki_${version}_x64-setup.exe").Path
$node = (Get-Command node.exe -CommandType Application | Select-Object -First 1).Source
if (!$Upgrade) {
  # Same executable as the one subsequently installed. An observation only, never substitutes for the worker's tests.
  $env:PATRIKI_INSTALL_DIR = (Resolve-Path 'apps/desktop/src-tauri/target/release').Path
  try {
    & $node apps/desktop/scripts/windows-release.mjs integrity-probe
    if ($LASTEXITCODE -ne 0) { throw 'Control launch failed.' }
  } finally { Remove-Item Env:PATRIKI_INSTALL_DIR -ErrorAction SilentlyContinue }
}
$nonce = [Guid]::NewGuid().ToString('N')
$name = 'pqa' + $nonce.Substring(0,12)
$fixture = Join-Path $env:RUNNER_TEMP "patriki-per-user-$nonce"
$account = $null
New-Item -ItemType Directory -Path $fixture | Out-Null
try {
  $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
  $bytes = New-Object byte[] 32
  try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
  $secret = ConvertTo-SecureString -AsPlainText -Force ([Convert]::ToBase64String($bytes) + 'aA1!')
  [Array]::Clear($bytes,0,$bytes.Length)
  $account = New-LocalUser -Name $name -Password $secret -AccountExpires (Get-Date).AddDays(1) -Description 'Disposable Patriki standard-user installer QA'
  $sid = $account.SID.Value
  $users = Get-LocalGroup -SID 'S-1-5-32-545'
  if (!(Get-LocalGroupMember $users.Name | Where-Object { $_.SID.Value -eq $sid })) {
    Add-LocalGroupMember -Group $users.Name -Member $account
  }
  $files = @('tools/release/qualify-nsis-standard-user.ps1','tools/release/verify-windows-installer.ps1',
    'apps/desktop/src-tauri/tauri.conf.json','apps/desktop/scripts/windows-release.mjs','apps/desktop/scripts/webview2-observation.ps1')
  foreach ($relative in $files) {
    $dest = Join-Path $fixture $relative
    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    Copy-Item -LiteralPath (Join-Path $root $relative) -Destination $dest
  }
  Copy-Item -LiteralPath $setup -Destination (Join-Path $fixture 'new.exe')
  if ((Get-FileHash $setup).Hash -ne (Get-FileHash (Join-Path $fixture 'new.exe')).Hash) { throw 'NSIS copy differs from build.' }
  if ($Upgrade) {
    $old = (Resolve-Path 'release/0.3.1/patriki_0.3.1_x64-setup.exe').Path
    Copy-Item -LiteralPath $old -Destination (Join-Path $fixture 'old.exe')
    if ((Get-FileHash (Join-Path $fixture 'old.exe')).Hash -ne '934bbc7f724022728fdc886d5a96a910c97f15175d6e009ce08298242173b9e7') { throw 'Unexpected 0.3.1 installer.' }
  }
  # Copy the installed dependency closure required to connect Playwright to WebView2; no package install,
  # Git credentials, repository write access or signing key is given to the test account.
  $findPackages = @'
const {createRequire} = require('node:module');
const {join,dirname} = require('node:path');
let from = createRequire(join(process.cwd(),'apps','desktop','package.json'));
const items = {};
for (const name of ['@playwright/test','playwright','playwright-core']) {
  const manifest = from.resolve(name+'/package.json');
  items[name] = dirname(manifest);
  from = createRequire(manifest);
}
process.stdout.write(JSON.stringify(items));
'@
  $deps = (& $node -e $findPackages) | ConvertFrom-Json
  if ($LASTEXITCODE -ne 0) { throw 'Could not resolve pinned test drivers.' }
  foreach ($dep in $deps.PSObject.Properties) {
    $dest = Join-Path "$fixture/node_modules" $dep.Name
    New-Item -ItemType Directory -Path (Split-Path $dest) -Force | Out-Null
    Copy-Item -Recurse -LiteralPath $dep.Value -Destination $dest
  }
  @{sid=$sid;nodeDir=(Split-Path $node)} | ConvertTo-Json | Set-Content -Encoding UTF8 -LiteralPath "$fixture/fixture.json"
  New-Item -ItemType Directory -Path "$fixture/.cache" | Out-Null
  & icacls.exe $fixture /grant "*${sid}:(OI)(CI)(RX)" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Fixture read ACL failed.' }
  & icacls.exe "$fixture/.cache" /grant "*${sid}:(OI)(CI)(M)" | Out-Null
  if ($LASTEXITCODE -ne 0) { throw 'Private scratch ACL failed.' }
  # Use Windows' normal batch logon/profile creation for the standard account. A
  # credentialed CreateProcessWithLogon + UseNewEnvironment failed before PowerShell
  # startup (NTE_PROVIDER_DLL_FAIL) on Server 2025. No process token is borrowed.
  $taskName = "Patriki-NSIS-$nonce"
  $upgradeArg = if ($Upgrade) { ' -Upgrade' } else { '' }
  $cmd = '@echo off' + "`r`n" + '"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -NonInteractive -File "tools\release\qualify-nsis-standard-user.ps1" -Worker' + $upgradeArg + ' > ".cache\worker.log" 2>&1' + "`r`nexit /b %ERRORLEVEL%`r`n"
  Set-Content -LiteralPath "$fixture/run-worker.cmd" -Value $cmd -Encoding ASCII
  $action = New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\cmd.exe" -Argument '/d /c run-worker.cmd' -WorkingDirectory $fixture
  $settings = New-ScheduledTaskSettingsSet -ExecutionTimeLimit (New-TimeSpan -Minutes 7)
  $credential = [PSCredential]::new("$env:COMPUTERNAME\$name", $secret)
  Register-ScheduledTask -TaskName $taskName -Action $action -Settings $settings -User $credential.UserName -Password $credential.GetNetworkCredential().Password -RunLevel Limited | Out-Null
  try {
    Start-ScheduledTask -TaskName $taskName
    $deadline = [DateTime]::UtcNow.AddMinutes(8)
    do {
      Start-Sleep -Seconds 2
      $task = Get-ScheduledTask -TaskName $taskName
      $info = Get-ScheduledTaskInfo -TaskName $taskName
      if ([DateTime]::UtcNow -gt $deadline) { throw 'Standard-user qualification did not complete.' }
    } while ($task.State -in @('Running','Queued') -or $info.LastRunTime.Year -lt 2000)
    if (Test-Path -LiteralPath "$fixture/.cache/worker.log") {
      Get-Content -LiteralPath "$fixture/.cache/worker.log"
    }
    if ($info.LastTaskResult -ne 0 -or !(Test-Path -LiteralPath "$fixture/.cache/verified")) {
      throw "Standard-user qualification failed (Windows task result $($info.LastTaskResult))."
    }
  } finally {
    if ((Get-ScheduledTask -TaskName $taskName).State -eq 'Running') { Stop-ScheduledTask -TaskName $taskName }
    Unregister-ScheduledTask -TaskName $taskName -Confirm:$false
  }
} finally {
  if ($account) { Remove-LocalUser -SID $account.SID }
  # This path was just created by us on the disposable runner. Never remove an existing workspace/profile.
  if (Test-Path -LiteralPath $fixture) { Remove-Item -LiteralPath $fixture -Recurse -Force }
  if ($secret) { $secret.Dispose() }
}
