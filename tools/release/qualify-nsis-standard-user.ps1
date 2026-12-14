# NSIS is a per-user installer. WebView2 150+ deliberately ignores user-supplied browser
# switch overrides in a high-integrity host. Run the real UI tests at ordinary user
# integrity instead of setting HKLM policies, disabling the sandbox or changing the app.
[CmdletBinding()]
param(
  [switch]$Upgrade, [switch]$Worker, [switch]$MsiProfile,
  [ValidateSet('0.3.1','0.5.0')][string]$OldVersion = '0.3.1',
  [ValidateSet('before','after')][string]$Probe
)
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
  $env:PATRIKI_QA_PS = (Get-Process -Id $PID).Path
  New-Item -ItemType Directory -Path $env:TEMP -Force | Out-Null
  if ($MsiProfile) {
    if (!$Probe -or $Upgrade) { throw 'Specify the MSI upgrade phase.' }
    $env:PATRIKI_OLD_VERSION = $OldVersion
    $env:PATRIKI_INSTALL_DIR = Join-Path $env:ProgramFiles 'patriki'
    $env:PATRIKI_UPGRADE_PROFILE = Join-Path $fixture '.cache\msi-user'
    if ($Probe -eq 'before') { New-Item -ItemType Directory -Path $env:PATRIKI_UPGRADE_PROFILE | Out-Null }
    if (!(Test-Path -LiteralPath $env:PATRIKI_UPGRADE_PROFILE)) { throw 'Missing original MSI profile.' }
    & node apps/desktop/scripts/windows-release.mjs "upgrade-$Probe"
    if ($LASTEXITCODE -ne 0) { throw "MSI upgrade-$Probe UI checks failed." }
    Set-Content -LiteralPath "$fixture/.cache/verified-$Probe" -Value 'MSI profile assertions completed.'
    exit 0
  }
  $params = @{ Installer = (Join-Path $fixture 'new.exe'); Reinstall = $true; Shortcuts = $true }
  if ($Upgrade) {
    $unicode = -join ([char[]](0x0622, 0x0632, 0x0645, 0x0648, 0x0646))
    $params.Target = Join-Path $fixture ".cache\upgrade $unicode"
    $params.Upgrade = $true
    $params.OldVersion = $OldVersion
    $params.OldInstaller = Join-Path $fixture 'old.exe'
  } else {
    $params.Target = Join-Path $fixture '.cache\fresh install'
    $params.LanPair = $true
    # Both installed processes use a private address local to this disposable hosted machine.
    # Enumerate interface metadata only. No subnet scan or firewall rule modification.
    $address = Get-NetIPAddress -AddressFamily IPv4 -AddressState Preferred | Where-Object {
      $_.IPAddress -match '^(10\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)'
    } | Sort-Object InterfaceIndex | Select-Object -First 1 -ExpandProperty IPAddress
    if (!$address) { throw 'Installed LAN qualification needs a local private IPv4 interface.' }
    $env:PATRIKI_LAN_HOST_IP = $address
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
if (!$Upgrade -and !$MsiProfile) {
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
    'apps/desktop/src-tauri/tauri.conf.json','apps/desktop/scripts/windows-release.mjs','apps/desktop/scripts/lan-windows.mjs',
    'apps/desktop/scripts/webview2-readiness.mjs','apps/desktop/scripts/webview2-observation.ps1')
  foreach ($relative in $files) {
    $dest = Join-Path $fixture $relative
    New-Item -ItemType Directory -Force -Path (Split-Path $dest) | Out-Null
    Copy-Item -LiteralPath (Join-Path $root $relative) -Destination $dest
  }
  Copy-Item -LiteralPath $setup -Destination (Join-Path $fixture 'new.exe')
  if ((Get-FileHash $setup).Hash -ne (Get-FileHash (Join-Path $fixture 'new.exe')).Hash) { throw 'NSIS copy differs from build.' }
  if ($Upgrade) {
    $old = (Resolve-Path "release/$OldVersion/patriki_${OldVersion}_x64-setup.exe").Path
    $expected = if ($OldVersion -eq '0.5.0') {
      '93cc200e62ab2d823bf2ec46ae0cb6e6922237f7abbc10f368ce84000332ff96'
    } else { '934bbc7f724022728fdc886d5a96a910c97f15175d6e009ce08298242173b9e7' }
    Copy-Item -LiteralPath $old -Destination (Join-Path $fixture 'old.exe')
    if ((Get-FileHash (Join-Path $fixture 'old.exe')).Hash -ne $expected) { throw "Unexpected $OldVersion installer." }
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
  # A fresh user does not inherit CI tokens or the elevated user's home. Use the
  # supported secondary logon API with its profile and an explicit minimal *valid*
  # Windows environment. In particular SystemRoot is a dynamic OS variable which
  # Start-Process -UseNewEnvironment can omit. Never run a task as SYSTEM/elevated.
  $workerExe = (Get-Command pwsh.exe -CommandType Application | Select-Object -First 1).Source
  $upgradeArg = if ($Upgrade) { " -Upgrade -OldVersion $OldVersion" } else { '' }
  $start = [Diagnostics.ProcessStartInfo]::new()
  $start.FileName = $workerExe
  $start.Arguments = '-NoLogo -NoProfile -NonInteractive -File "' + (Join-Path $fixture $files[0]) + '" -Worker' + $upgradeArg
  $start.WorkingDirectory = $fixture
  $start.UseShellExecute = $false
  $start.UserName = $name
  $start.Domain = $env:COMPUTERNAME
  $start.Password = $secret
  $start.LoadUserProfile = $true
  $start.EnvironmentVariables.Clear()
  foreach ($key in @('SystemRoot','SystemDrive','windir','ComSpec','ProgramFiles','ProgramFiles(x86)','ProgramW6432','CommonProgramFiles','CommonProgramFiles(x86)','CommonProgramW6432','ProgramData','ALLUSERSPROFILE','PUBLIC','OS','COMPUTERNAME','PROCESSOR_ARCHITECTURE','NUMBER_OF_PROCESSORS','PATHEXT')) {
    $value = [Environment]::GetEnvironmentVariable($key)
    if ($value) { $start.EnvironmentVariables[$key] = $value }
  }
  $start.EnvironmentVariables['PATH'] = "$(Split-Path $node);$env:SystemRoot\System32;$env:SystemRoot;$env:SystemRoot\System32\WindowsPowerShell\v1.0"
  $start.EnvironmentVariables['TEMP'] = "$fixture\.cache"
  $start.EnvironmentVariables['TMP'] = "$fixture\.cache"
  $start.EnvironmentVariables['POWERSHELL_TELEMETRY_OPTOUT'] = '1'
  $start.EnvironmentVariables['DOTNET_CLI_HOME'] = "$fixture\.cache"
  $start.RedirectStandardOutput = $true
  $start.RedirectStandardError = $true
  function Invoke-Checks([string]$phase) {
    $marker = 'verified'
    if ($phase) {
      $start.Arguments = $workerArgs + " -MsiProfile -OldVersion $OldVersion -Probe $phase"
      $marker = "verified-$phase"
    }
    $child = [Diagnostics.Process]::Start($start)
    $stdout = $child.StandardOutput.ReadToEndAsync()
    $stderr = $child.StandardError.ReadToEndAsync()
    try {
      if (!$child.WaitForExit(420000)) { throw 'The real standard-user installer suite did not finish.' }
      Write-Output $stdout.GetAwaiter().GetResult()
      Write-Output $stderr.GetAwaiter().GetResult()
      if ($child.ExitCode -ne 0 -or !(Test-Path -LiteralPath "$fixture/.cache/$marker")) {
        throw "Standard-user installer suite failed (exit $($child.ExitCode))."
      }
    } finally { $child.Dispose() }
  }
  $workerArgs = $start.Arguments
  if (!$MsiProfile) {
    Invoke-Checks ''
  } else {
    if ($Upgrade -or $OldVersion -ne '0.5.0') { throw 'Invalid MSI profile test parameters.' }
    # Only this hosted controller ever installs an MSI. All input paths are in the original checkout,
    # never in the standard user's scratch directory. Do not run over another install.
    if ((Test-Path "$env:ProgramFiles/patriki") -or
        (Get-ItemProperty 'HKLM:/Software/Microsoft/Windows/CurrentVersion/Uninstall/*' -ErrorAction SilentlyContinue | Where-Object DisplayName -eq 'patriki')) {
      throw 'MSI state is not clean.'
    }
    $oldMsi = (Resolve-Path "release/$OldVersion/patriki_${OldVersion}_x64_en-US.msi").Path
    $newMsi = (Resolve-Path "apps/desktop/src-tauri/target/release/bundle/msi/patriki_${version}_x64_en-US.msi").Path
    if ((Get-FileHash $oldMsi).Hash -ne '8b4917c02bb23a1dcce0eb254129414b454389b85f94f4442ca7d41ec45c5f20') {
      throw 'Unexpected 0.5.0 MSI.'
    }
    function Invoke-MachineMsi([string]$verb, [string]$file) {
      $p = Start-Process msiexec.exe -Wait -PassThru -ArgumentList "$verb `"$file`" /qn /norestart"
      if ($p.ExitCode -ne 0) { throw "MSI $verb failed: $($p.ExitCode)" }
    }
    $installed = $null
    try {
      Invoke-MachineMsi '/i' $oldMsi
      $installed = $oldMsi
      Invoke-Checks 'before'
      Invoke-MachineMsi '/i' $newMsi
      $installed = $newMsi
      Invoke-Checks 'after'
    } finally {
      if ($installed) { Invoke-MachineMsi '/x' $installed }
    }
    if (Test-Path "$env:ProgramFiles/patriki/patriki-desktop.exe") { throw 'MSI was not removed.' }
    Write-Host 'PASS 0.5.0 MSI upgrade and uninstall with standard-user WebView data'
  }

} finally {
  if ($account) { Remove-LocalUser -SID $account.SID }
  # This path was just created by us on the disposable runner. Never remove an existing workspace/profile.
  if (Test-Path -LiteralPath $fixture) { Remove-Item -LiteralPath $fixture -Recurse -Force }
  if ($secret) { $secret.Dispose() }
}
