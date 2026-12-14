# Patriki 0.7.0 — Play Pavilion

**30 games, no account required for offline play.** [Downloads and SHA-256](https://github.com/Abolfazlrwm/patriki/releases/tag/v0.7.0) · [فارسی](https://github.com/Abolfazlrwm/patriki/blob/v0.7.0/docs/releases/RELEASE_NOTES_0.7.0.fa.md)

## What changed

- Play Pavilion brings category artwork, light and dark themes, three table finishes and motion across all 30 games. The moves still come from the game engine, not the animation.
- In Settings → Sound studio, choose among nine original arrangements by scene, control 21 effects and adjust music, effects or master volume. Music starts off. You can mute individual games and disable decorative motion. System reduced motion takes priority.
- Share 28 original Nari stickers and 12 emoji in conversations and use quick reactions during play. Repeating the **same reaction to the same message** no longer inserts another row. Ordinary messages are still separate. Upgrade the self-hosted server as well for the persistence fix. No new database migration since 0.5.0.
- [Local Network](https://github.com/Abolfazlrwm/patriki/blob/v0.7.0/docs/LAN.md) brings the 0.6.0 branch into this release: 24 games on a shared private IPv4 network without internet or an account. Enable the hotspot in system settings. The host creates the room; guests use discovery, a QR image or the displayed address, port and full pairing code. Keep the host open. A temporary disconnect reserves a seat for 90 seconds. No ranked results or host transfer. Online play for 17 games needs a separate trusted HTTPS operator. **No public server is included.**

## Install or upgrade

Download the package for your system and `SHA256SUMS.txt`. Compare the entire digest using `Get-FileHash -Algorithm SHA256` in PowerShell, `sha256sum` on Linux or `shasum -a 256` on macOS. A match verifies the bytes, not the identity of the publisher. Do not disable OS protection if a security policy blocks installation.

- **Windows x64:** close Patriki. Keep the same installer family and account for upgrades. Use `patriki_0.7.0_x64-setup.exe` for the current user or `patriki_0.7.0_x64_en-US.msi` for all users with administrator approval. Install Microsoft Evergreen WebView2 if missing. Launch from Start. Uninstall via Settings → Apps; keep application data to retain settings and history. No trusted signing certificate was available; SmartScreen may warn.
- **Linux x86-64:** install `patriki_0.7.0_amd64.deb` with the system package manager on a compatible Debian system with WebKitGTK 4.1. The RPM and AppImage are alternatives, not independently installed in qualification. The AppImage needs execute permission and a compatible host.
- **macOS:** use the DMG for the architecture in its name (`aarch64` means Apple silicon). Mount the image, copy the application to Applications and eject it. No Developer ID signature or notarization; Gatekeeper may block launch.
- **Android:** `patriki_0.7.0_android_release_unsigned.apk` is a minified release-mode **inspection artifact only**. It is not installable, not a signed upgrade and not a Play Store package. No iOS package.

## Qualification limits

[PR 9 qualification](https://github.com/Abolfazlrwm/patriki/actions/runs/49278304515) passed 475 workspace tests and 44 browser tests. [Hosted desktop checks](https://github.com/Abolfazlrwm/patriki/actions/runs/49278304364) exercised both Windows installers including 0.5.0 upgrades, the installed Debian client and the mounted and copied macOS app. These are not consumer-device certifications. **Physical Windows ↔ Android hotspot, phone camera, Wi-Fi interruption, human listening, and Windows 10 remain unverified.** See the [release report](https://github.com/Abolfazlrwm/patriki/blob/v0.7.0/docs/releases/PATRIKI_0.7.0_FINAL_RELEASE_REPORT.md) and the exact build run and file hashes on the release page.
