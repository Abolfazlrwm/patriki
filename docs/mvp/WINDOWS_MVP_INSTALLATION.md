# Installing the Windows MVP (0.2.0)

## Artifacts

Built on 2026-12-10 with `pnpm build:desktop` from the final MVP source:

| File | Size (bytes) | SHA-256 |
|---|---|---|
| `patriki_0.2.0_x64-setup.exe` (NSIS, recommended) | 2436514 | `2ef4caef4112d953be1111e803a36f9140544ab27d8c62d0307d36836ad1c5bb` |
| `patriki_0.2.0_x64_en-US.msi` | 2965504 | `b986135aa1ffe3274d31b948d5663e1f50d85376c5ef88edc8c881606ecd93bc` |

Both are written to `apps/desktop/src-tauri/target/release/bundle/` and are not committed.
**Both are unsigned** (`Get-AuthenticodeSignature` reports `NotSigned`): Windows SmartScreen will
warn before running them. Code signing is open decision Q-09.

## Requirements

- Windows 10 or 11, x64. Verified on Windows 11 Pro build 26300.
- Microsoft Edge WebView2 Runtime (present on current Windows 11). Recovery steps for a missing
  runtime are in the [0.1.0 installation guide](../release/WINDOWS_INSTALLATION_GUIDE.md); they
  were not re-tested for 0.2.0.
- No internet connection, account or server is needed: every game works offline.

## Install

1. Check the hash: `Get-FileHash .\patriki_0.2.0_x64-setup.exe -Algorithm SHA256`.
2. Run the installer. It installs for the current user without administrator rights.
3. Start **patriki** from the Start menu. The first launch is in Persian unless the system prefers another
   language; change it with the language button in the header (the choice is remembered).

**Not tested:** installing 0.2.0 over an existing 0.1.0 copy. Reinstalling 0.2.0 over 0.2.0 was
tested and works. If in doubt, uninstall 0.1.0 first.

## Uninstall

Settings → Apps → Installed apps → patriki → Uninstall, or run `uninstall.exe` in the install
folder. The verification below confirms the uninstaller removes the binaries and the registration.

## How this build was verified

`tools/release/verify-windows-installer.ps1` (run from the repository root) installed the NSIS
build silently into a new test folder and checked:

- product name, version 0.2.0, publisher and install location in the uninstall registration, and
  the packaged `LICENSE`, `NOTICE` and `THIRD_PARTY_NOTICES.txt`;
- inside the installed app's WebView2: Persian start-up and language kept after restart,
  diagnostics showing `patriki 0.2.0 | tauri | fa`, the closed account gate, no horizontal
  clipping in an 800×600 window, keyboard play and the worker AI reply, the 15-game catalog and
  search, no online entry without a server, six more games started and exited, a win, restart,
  full-board draw, resignation and offline play;
- installing the same version over the existing copy;
- uninstalling, which removed the application and its registration.

All checks passed. The separate smoke test (`apps/desktop/scripts/smoke-windows.mjs`) also passed
against the release executable: bundled web build, granted and refused commands, version 0.2.0.
