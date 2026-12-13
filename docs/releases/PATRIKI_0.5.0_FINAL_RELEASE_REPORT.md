# Patriki 0.5.0 qualification report

RELEASE_DECISION: READY_FOR_PRERELEASE

## Scope of this release

0.5.0 adds private chat (direct messages between accepted friends and lobby chat inside a room), publishes the Android debug APK as a release asset for the first time, and carries the version to 0.5.0 across all 47 declarations. No engine rule, protocol, rating or LAN transport change is included.

## What changed

| Area | Change |
|---|---|
| Database | Additive migration `20261213000000_chat`: append-only `direct_messages` (sender, recipient, body ≤480 chars, read marker) and `room_messages` (room, sender, body) with CHECK sender ≠ recipient and descending id indexes. Runtime API role grants follow from the existing default privileges; the migration owner role is unchanged. |
| Server | New `chat` module: DM send/history/read, conversation list with unread counts, room send/history. DM writes serialize against friendship changes and bilateral blocks with the same row-lock pattern as the social module; room writes lock the room row against membership changes. Per-account limits: 30 direct messages/min, 60 room messages/min. 30-day retention cleanup extends the existing hourly task. |
| Export | New `messages` export section (own direct messages in both directions, own room messages). |
| Web | `ChatPanel` (conversation list, thread, composer, unread badges) embedded in the social area; `RoomChat` in every room lobby and under the in-game board for room-based matches. Persian and English text for all new surfaces; polling refreshes lists every 8 s, threads 4 s, room chat 3 s, paused while the tab is hidden. |
| Release workflow | The `publish` job downloads the Android build artifact, requires exactly one `.apk`, renames it to `patriki_<version>_android_debug.apk` and appends its SHA-256 to `SHA256SUMS.txt` before the existing publication and independent download verification. |
| Android | Same Capacitor debug APK that CI has built since 0.3.x (debug key, WebView-based, browser-tab online flow); nothing in `apps/mobile` changed except the version metadata. |

## Verification performed before tagging

| Check | Result |
|---|---|
| Workspace tests | `pnpm run test`: 39/39 packages pass locally; PostgreSQL/Redis integration suites (including the new `test/chat.test.ts`) run in the tag workflow's CI job with real services. |
| Strict types | `pnpm run typecheck`: 39/39 packages pass. |
| Lint and format | `eslint` (max-warnings 0) and `prettier --check` pass on the full tree. |
| Version consistency | `node tools/release/check-version.mjs v0.5.0`: all 47 declarations agree. |
| Localization parity | `node tools/i18n/check-parity.mjs`: 1121 keys, identical fa/en key sets, Persian typography rules pass. |

New server tests in `test/chat.test.ts` cover: friendship gating (404 before accept), guest denial for direct messages, ordering and bidirectional history, input validation (empty, 481 chars, control and bidi characters), unread counts and read marking, both-way block cutoffs, the 30-per-minute direct-message limit, room membership gating for registered members and guests, message freeze after the room empties and closes, and the `messages` export section.

## What the tag workflow must still prove before publication

The tag workflow is the only publisher. For `v0.5.0` it runs every CI check with services (including the new chat integration tests), builds the Windows NSIS/MSI installers and the Linux/macOS bundles, builds and uploads the Android debug APK, verifies every asset name and checksum, publishes the pre-release with `SHA256SUMS.txt`, and then re-downloads every asset unauthenticated and re-verifies the checksums. A release page for `v0.5.0` exists only if all of those jobs passed.

## Known limits (unchanged decisions)

- No hosted public operator; chat requires a self-hosted operator with verified accounts.
- The Android APK is a debug build for real-device testing: it is not a store release and is signed with the debug key. Physical phone installation was not performed by this repository's automation.
- Chat history is not delivered through the game-session socket; clients poll the chat API on short intervals. There is no typing indicator, delivery receipt beyond the read marker, or attachment support.
- External mail delivery, store distribution, code signing and iOS remain out of scope.
