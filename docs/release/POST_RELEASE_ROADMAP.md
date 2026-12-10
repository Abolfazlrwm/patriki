# Deferred environments and follow-up work

| Target | Required environment / build | Qualification and security gates |
|---|---|---|
| Windows 10 x64 and clean Windows 11 | Supported OS images, standard user, installed and absent WebView2, offline network, signed build when authorized; `pnpm build:desktop` | Install from trusted media, runtime recovery, text scaling, Narrator, upgrade from a prior version, uninstall, key protection and rollback. |
| macOS | Real supported macOS/Apple Silicon and any Intel target that will be advertised, Xcode CLT, Rust; `pnpm build:desktop` | WebKit tests, Keychain, local network permissions/firewall, .app/DMG lifecycle; Developer ID and notarization if distributed outside a store. |
| Linux | Named supported distributions/desktops, Rust, WebKitGTK 4.1 development packages; `pnpm build:desktop` | Package installs, DPI, Secret Service present/absent and locked, networking; package signing per distribution. |
| Android | Real devices and emulator, JDK 21, Android SDK/Gradle; `pnpm mobile:sync`, then Gradle `assembleDebug` in the Android project | Keystore, local-network permissions and discovery, WebView and background/resume, upgrade and data survival. Release keystore/store decision outstanding. |
| iOS | No iOS app target committed. Need an owner decision, macOS/Xcode, devices and a separately approved Capacitor target before there is a build command. | Keychain, permissions, safe areas, suspended sockets, Apple signing and store privacy review. |

Keep game rules and protocol independent of OS APIs. Prioritize the Windows installer matrix and operational policies before native LAN/discovery, public account workflows or catalog expansion. No non-Windows build is certified by this review.
