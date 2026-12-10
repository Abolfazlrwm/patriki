# Known issues and operating limits

- Shipping scope is local AI and two players sharing a device. Internet rooms, native LAN, public accounts and rankings are not menu options. No backend failure prevents offline play.
- An active game is in memory. Exit/restart/navigation discards it; there is no resume or history screen. Player settings, unlike the board, persist. The game warns on the home screen but does not intercept all window-close or navigation paths.
- Credential Manager is scoped to the Windows user, not a defense against malware running as that user. The test edition is loopback-only. Lost responses during refresh can force a new login. Offline logout clears the local credential, but cannot confirm server revocation.
- Windows 10, fresh consumer VMs without development tools, missing-runtime repair, upgrading from a lower release version and enterprise policies have not been certified. Same-version reinstall is not an update-channel test.
- Unsigned artifacts have no verified publisher identity or SmartScreen reputation. No public host, email provider, support inbox, updater or store registration exists.
- UI tests cover labels, focus and responsive dimensions, not all Windows display scaling levels, Narrator speech, high contrast or editorial quality. Long translated text may require vertical scrolling on small windows; do not equate scrolling with clipping.
