# Patriki 0.7.1 — qualification notes, not a release

**Do not install the unsigned APK.** [PR 10](https://github.com/Abolfazlrwm/patriki/pull/10) is for review. The [0.7.0 desktop downloads](https://github.com/Abolfazlrwm/patriki/releases/tag/v0.7.0) are still the stable release. There is no 0.7.1 release or public game server. [فارسی](RELEASE_NOTES_0.7.1.fa.md)

## Changes for reviewers

- The Android LAN screen now explains local discovery before the user requests access. A denied refresh clears the old interface. A retry is explicit. The camera and saved-picture paths are separate. No broad camera or storage permission was added.
- Release builds exclude the Tauri development origin from the web bundle. Android bridge logging is off. Verification checks the production web assets, SDK metadata, system permissions, R8 output, four native architectures, QR code paths, JNI and 16 KB alignment.
- The optional [owner signing procedure](ANDROID_SIGNING_0.7.1.md) checks the public certificate against an independent fingerprint before signing and checks both APK signatures and payload afterward. **No signing key or verified signer was available.** The Android output is for internal inspection only.
- Hosted Windows tests now upgrade the original 0.7.0 NSIS and MSI packages, including language, appearance, audio, motion, favorites and results. Automated Web Audio checks cover all nine tracks and 21 effects. No new game, API, rating rule, dependency version or database migration was added.

## Device checks still required

For a future **signed** test build, use Android Settings → Apps → Patriki → Permissions to allow local network access when required. Open Local Network → Check local network and use Refresh interfaces after returning from Settings. Keep invitations private. If no camera opens, choose a saved QR image or use the host address, port and full pairing code. Only a trusted private network should be used.

Windows and Android on a real hotspot, phone installation and upgrade, camera behavior, Wi-Fi recovery and human listening remain **NOT TESTED**. Windows test packages are unsigned and may trigger SmartScreen. No Apple Developer ID signing or notarization is claimed. Do not disable system protections. No iOS build. See [LAN and recovery](../LAN.md), [Android build evidence](PATRIKI_0.7.1_ANDROID_BUILD_REPORT.md) and the [qualification report](PATRIKI_0.7.1_FINAL_QUALIFICATION_REPORT.md).
