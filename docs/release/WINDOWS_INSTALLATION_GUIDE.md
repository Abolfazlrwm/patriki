# Install and demonstrate patriki 0.1.0

> Archived guide for 0.1.0 only. For current Windows instructions use [0.7.0 English](../releases/RELEASE_NOTES_0.7.0.md) or [فارسی](../releases/RELEASE_NOTES_0.7.0.fa.md).

Use the per-user **NSIS x64 setup** from the handoff, not the account-lab executable. No public download URL exists. The MSI is an alternate packaging artifact; separate lifecycle qualification is required before recommending it. The ordinary build needs a compatible 64-bit Windows environment and Microsoft's Evergreen WebView2 runtime. No Node, Rust, Docker, database, Vite or account is needed for games.

1. Obtain the installer and checksum manifest from a trusted handoff. Run `Get-FileHash -Algorithm SHA256` on the installer and compare **every digit** with `SHA256SUMS.txt`. A checksum detects byte changes; it does not authenticate a publisher.
2. Check Properties → Digital Signatures. These artifacts are unsigned. If SmartScreen or organization policy blocks the installer, stop and obtain approval from the administrator. Do not turn protection off.
3. Run the per-user setup. Launch patriki from the installed application. On the welcome catalog, use the language button or Settings to select English or Persian, then choose Four in a Row. Select computer difficulty or two players on this device.
4. You can play without a connection. A round is not saved when you leave. For support, open **About patriki** and copy the diagnostic field; describe what you clicked. Do not share sign-in details, codes, databases or browser profiles.
5. To remove the product, close it and choose patriki in Windows Settings → Apps → Installed apps → Uninstall. Local preferences may remain. Uninstalling is not equivalent to deleting a server account. The account lab is not a distributed build.

If the window does not appear or stays blank, check that Microsoft Edge WebView2 Runtime is installed and supported by your OS; obtain or repair it through Microsoft or your administrator, then relaunch. The default Tauri runtime installer can need internet access on a machine without the runtime. Offline **play with the runtime installed** does not establish offline first-time runtime installation. [Microsoft runtime distribution guidance](https://learn.microsoft.com/en-us/microsoft-edge/webview2/concepts/distribution). Do not install NSIS and MSI over each other. No automatic updater, feed or update signing key is configured.
