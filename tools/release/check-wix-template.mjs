#!/usr/bin/env node
// Guards the patriki WiX (MSI) template, apps/desktop/src-tauri/wix/main.wxs.
//
// Regression (0.3.1, K-1): Tauri's stock template also takes INSTALLDIR from the default value of
// HKCU\Software\<publisher>\<product>, which only the NSIS installer writes and a normal NSIS
// uninstall leaves behind. A per-machine MSI then installed into a per-user NSIS folder, or into
// the folder of a side-by-side NSIS installation. This check fails if that search returns, if the
// MSI's own InstallDir search (needed by MSI upgrades) or the upgrade logic disappears, or if the
// template was derived from a different Tauri CLI version than the one in apps/desktop.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..', '..');
const read = (path) => readFileSync(join(root, path), 'utf8');
const template = read('apps/desktop/src-tauri/wix/main.wxs');
const config = JSON.parse(read('apps/desktop/src-tauri/tauri.conf.json'));
const cli = JSON.parse(read('apps/desktop/package.json')).devDependencies['@tauri-apps/cli'];
const problems = [];

if (config.bundle?.windows?.wix?.template !== 'wix/main.wxs')
  problems.push('tauri.conf.json must set bundle.windows.wix.template to "wix/main.wxs"');

const derived = /Derived from tauri-apps\/tauri tauri-cli-v(\d+\.\d+\.\d+)/.exec(template)?.[1];
if (derived !== cli)
  problems.push(
    `template derived from Tauri CLI ${derived ?? 'unknown'} but @tauri-apps/cli is ${cli}: re-copy the upstream template and re-apply the change`,
  );

const installDir = /<Property Id="INSTALLDIR">([\s\S]*?)<\/Property>/.exec(template)?.[1] ?? '';
const searches = [...installDir.matchAll(/<RegistrySearch\b[^>]*>/g)].map((match) => match[0]);
if (searches.some((search) => !/\bName="InstallDir"/.test(search)))
  problems.push('INSTALLDIR must not read the NSIS location (a RegistrySearch without Name="InstallDir")');
if (!searches.some((search) => /Id="PrevInstallDirWithName"/.test(search) && /Root="HKCU"/.test(search)))
  problems.push('INSTALLDIR must keep the HKCU InstallDir search used by MSI upgrades from 0.7.0 and older');
if (!/Root="HKLM"/.test(searches.at(-1) ?? ''))
  problems.push('INSTALLDIR must end with the HKLM InstallDir search, where the MSI records its folder');
if (!/<RegistryValue Name="InstallDir" Type="string" Value="\[INSTALLDIR\]"/.test(template))
  problems.push('the MSI must keep recording its InstallDir value');
for (const required of ['UpgradeCode="{{upgrade_code}}"', '<MajorUpgrade', 'InstallScope="perMachine"'])
  if (!template.includes(required)) problems.push(`upgrade or scope element missing: ${required}`);

if (problems.length > 0) {
  console.error(`WiX template check failed:\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`WiX template OK (derived from Tauri CLI ${derived}; MSI ignores the NSIS install location).`);
