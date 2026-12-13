# Patriki 0.5.0 — chat and Android test build

**Self-hostable; not publicly hosted.** Offline play is still available without an account. See the [qualification report](PATRIKI_0.5.0_FINAL_RELEASE_REPORT.md) for the build and publication status. [فارسی](RELEASE_NOTES_0.5.0.fa.md)

## Changes

- **Direct messages between accepted friends.** A new chat panel in the social area lists conversations with unread counts, keeps a shared history and marks incoming messages read. Only accepted friendships can exchange messages; blocking either way hides the conversation immediately. Text is limited to 480 visible characters with no control or direction-changing characters, and each account may send at most 30 direct messages per minute.
- **Room chat.** Every current member of a lobby — registered or guest — can read and write the room conversation while the room is open. The server accepts messages only from seated members, freezes the chat when the room closes and keeps messages out of game state: chat is never part of the authoritative match record.
- **Retention and export.** Chat history shares the 30-day notification retention window and is deleted by the same hourly cleanup. A new `messages` section of the account data export returns your direct and room messages; existing exports are unchanged.
- **Android test build in the release.** Every release now publishes `patriki_<version>_android_debug.apk` next to the Windows, Linux and macOS installers, with its SHA-256 in the same `SHA256SUMS.txt`. It is a debug-signed build for installation on a physical phone, not a store release.
- Persian and English user interface text for every new surface; no engine, protocol or rating change.

## Install, upgrade and test

1. Use an installer only from a verified project release and compare its SHA-256 with the `SHA256SUMS.txt` attached to **that** release. Windows x64: `patriki_0.5.0_x64-setup.exe` (per user) and `patriki_0.5.0_x64_en-US.msi` (per machine, administrator required). Linux: AppImage, Debian package and RPM. macOS: disk image.
2. **Android:** download `patriki_0.5.0_android_debug.apk`, verify its checksum and install it on the phone (allow installs from unknown sources for this file). The app contains the same offline library; online play opens the trusted operator site in a browser tab. This is a debug build for device testing, not a store release.
3. For an upgrade, close Patriki and stay with the same installer family. Server operators apply the additive migration `20261213000000_chat`; it creates two append-only tables and grants follow automatically from the default privileges.
4. Chat needs an online operator with verified accounts: open the social area, add a friend, then chat from the conversation list. Room chat appears in every lobby you are seated in.

[Self-hosting and recovery](../deployment/PRODUCTION_DEPLOYMENT.md) · [Security](../security/SECURITY.md) · [Project releases](https://github.com/Abolfazlrwm/patriki/releases)

## Qualification

Workspace checks, strict types, lint, format, unit and engine tests run for every push; the tag workflow additionally runs the PostgreSQL/Redis integration suites, including new chat tests covering friendship gating, blocks, unread counts, rate limits, room membership, room close behavior and the messages export. The Android APK in this release is built by the same tagged workflow that publishes the installers. Physical phone installation, real-mail delivery and hosted operation remain operator- and device-side steps; see the [qualification report](PATRIKI_0.5.0_FINAL_RELEASE_REPORT.md).
