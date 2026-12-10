# Install patriki 0.3.0 on Windows

This guide covers the 0.3.0 Windows release candidate. It is unsigned, and it plays all 30 games offline. It has no online play or accounts.

## Requirements

| Item | Requirement |
|---|---|
| Operating system | Windows 11 x64. It was tested on Windows 11 Pro build 26300. Windows 10 x64 was **not tested**. |
| Runtime | Microsoft Edge WebView2 Runtime. It is included with current Windows 11; version 158 was used in testing. |
| Rights | NSIS installer: none (it installs for the current user). MSI: administrator rights (it installs for all users). |
| Disk and network | About 4 MB. No internet connection, account or server is needed to play. |

## 1. Check the download

The release has `patriki_0.3.0_x64-setup.exe`, `patriki_0.3.0_x64_en-US.msi` and `SHA256SUMS.txt`. In PowerShell, in the download folder:

```powershell
Get-FileHash .\patriki_0.3.0_x64-setup.exe -Algorithm SHA256
Get-Content .\SHA256SUMS.txt
```

The two hashes must match exactly:

- NSIS: `cc0ce6031986dc1f99fce600b993bcbe97d5d874c68e9757301b58da2efd0931`
- MSI: `954c9b569cff63249339c89cadf055456114bf5aaf0c31816cee40bf72d03e20`

A matching hash shows that the file is the one that was built and tested. It does not prove who published it, because the files are not signed.

## 2. Install

**Recommended: the NSIS installer.**

1. Run `patriki_0.3.0_x64-setup.exe`.
2. Windows SmartScreen says the publisher is unknown, because the file is unsigned. If the hash matched, choose **More info**, then **Run anyway**. If your organization blocks unsigned software, ask your administrator; do not turn the protection off.
3. Accept the default folder, which is in your user profile, and finish. A **patriki** entry appears in the Start menu.

**MSI (administrators, all users):** run `msiexec /i patriki_0.3.0_x64_en-US.msi` from an elevated prompt. The MSI was built and its contents were inspected, but installing it was **not tested** in this release. Use one package type per PC; do not install both.

## 3. First start

patriki starts in Persian or English, depending on Windows. Use the language button in the header to switch; your choice is remembered. All 30 games are on the **Games** page. Each game can be played against the computer (four levels), with other people on this PC, or alone for the puzzles, solitaires and arcade games.

## 4. Upgrade from 0.2.0

Run the 0.3.0 NSIS installer while 0.2.0 is installed, and close patriki first. The new version replaces the old one in the same folder. Your settings, such as the language, are kept; this was tested by upgrading 0.2.0 to 0.3.0. Upgrading an MSI installation with the 0.3.0 MSI uses the same upgrade code, but it was not tested.

## 5. Uninstall

Close patriki, then go to Settings → Apps → Installed apps → **patriki** → Uninstall. This removes the program, its Start menu entry and its uninstall registration; this was tested. Your settings, favorites and statistics are stored separately, in `%LOCALAPPDATA%\io.github.abolfazlrwm.patriki`. To remove them too, delete that folder after uninstalling.

## Troubleshooting

| Problem | What to do |
|---|---|
| SmartScreen blocks the installer | This is expected for an unsigned file. Check the hash, then choose More info → Run anyway, or ask your administrator. |
| The hash does not match | Do not run the file. Download it again from the release page. |
| The window stays blank or does not open | Install or repair the Microsoft Edge WebView2 Runtime (Evergreen) from Microsoft, then start patriki again. A PC without WebView2 may need internet access to install it. |
| Installing or uninstalling fails | Close patriki completely, wait a few seconds and try again. |
| You need help | Open **About patriki** and copy the diagnostic line, which contains no personal data. Describe what you clicked. |
| You see no online play | This is expected. The Windows build has no game server configured (decision Q-08). |
