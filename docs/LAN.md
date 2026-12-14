# Local Network — Patriki 0.7.0 and 0.7.1 qualification

[فارسی](LAN.fa.md) · [0.7.0 installation and limits](releases/RELEASE_NOTES_0.7.0.md). The LAN feature developed for 0.6.0 ships with the 0.7.0 desktop software. There is no separate 0.6.0 release. Physical hotspot acceptance: **NOT VERIFIED**.

Quick reactions are optional room events. They do not consume a turn, change scores or update ratings. Keep invitations private. The Android implementation requires an authorized signed build for device testing; the unsigned release artifact is not installable. The system image picker can offer the camera or an existing QR photo. Neither a phone camera nor a real Wi-Fi interruption was qualified.

## Android permission and photo troubleshooting in 0.7.1

Use an [approved signed build](releases/ANDROID_SIGNING_0.7.1.md), not the unsigned artifact. A physical phone has not been qualified. In Local Network choose **Check local network**. The first check can prompt on Android 17 or later. Offline solo and same-device games do not need that access. If access is denied, use Android Settings → Apps → Patriki → Permissions, allow local network access on the trusted network, return and choose **Refresh interfaces**. A failed refresh clears stale choices. After switching networks choose the current interface rather than an old address.

**Take a photo of the invitation QR** delegates to the system camera. The chooser may fall back to a file picker. No Patriki camera permission is requested. Use **Choose a saved QR image** for a separate file picker. Prefer a sharp, well-lit image of the entire code in PNG, JPEG or WebP format, at most 8 MB. The app processes images locally. System camera or file storage can retain a photo: do not publish it or include it in evidence. Rotate the invitation if exposed. On failure use the full manual code and address. See [physical test record](releases/PATRIKI_0.7.1_FINAL_QUALIFICATION_REPORT.md).

## Play without an operator

1. Connect all devices to the same private IPv4 Wi-Fi. If needed, **the user** enables a hotspot in system settings. A router does not need internet access. Client isolation on guest Wi-Fi or some phone hotspots can prevent all peer-to-peer traffic; use a different private network in that case.
2. Use the installed desktop or Android application, not an online operator window. Choose **Local Network**, a local nickname and the Wi-Fi/hotspot interface (not a VPN). On the host choose **Create LAN room**. No public server, email, account, database, Redis, STUN, DNS lookup or cloud QR service is involved.
3. On a peer, choose **Find nearby rooms**, or enter the IPv4 and port displayed by the host. Enter the complete pairing code shown on the host: the identity prefix verifies that device and the six-symbol suffix admits a player. A six-symbol value alone is **not** a worldwide room locator. Alternatively scan/choose a QR photo or paste its invitation text. A photo is decoded locally and never uploaded. Manual entry does not use multicast.
4. Guests mark themselves ready. The host may change the game before starting; that clears readiness. Games start only with the allowed number of connected, ready seats. Keep the host app in the foreground. A temporarily disconnected guest retries its own seat for 90 seconds; it cannot displace another device. The match pauses during a disconnect. If a lease expires or a player deliberately leaves a live match, the room ends; there is no host migration. Restarting the host or killing the guest process loses its in-memory credentials.
5. Room outcomes are decided by the local host and never change official online rankings. A malicious host is not a trusted tournament referee. This feature does not operate the hotspot, change firewall rules or share a Wi-Fi password.

## Design and review boundaries

- Existing `LanHostAuthority`, `SessionHost`, `SessionClient`, schemas, game definitions and seat-specific renderers are reused. Before this change only the in-memory LAN driver was qualified. New lobby/control frames are **not** accepted on the online namespace. The host app is the authority; Rust is a bounded byte transport, not a second game engine.
- Both shells use the same native Rust implementation. Desktop invokes one command available only to the bundled main window. Android's Capacitor plugin calls the same library through JNI. It is not an arbitrary URL proxy: a user-selected local interface, numeric private or link-local IPv4 address on that subnet, non-privileged port and one fixed WebSocket path are required. No wildcard listener, public bind, hostname resolution or remote native grants.
- Each room gets a new memory-only TLS 1.3 certificate. The native client checks a SHA-256 certificate pin **and** the TLS handshake signature before sending credentials. QR invitations carry the full fingerprint and a random bearer token of at least 128 bits. The typed alternative carries a 64-bit fingerprint prefix and a separate rate-limited six-symbol secret. Obtain both from the host, not an untrusted discovery announcement. This is local pairing, not publisher code signing. Neither a root certificate nor an OS trust exception is installed.
- Invitations expire after ten minutes, on rotation or when a match starts. Connected seat credentials are separate, random and held only in memory. No automatic spectators, client-supplied seat or client result. Heartbeats, handshake deadlines, peer limits, bounded frame sizes and queues, admission/action limits, sequence numbers and idempotent acknowledgements constrain the transport. A listener stops with its room/window. An abrupt host/network loss is reported after the grace period.
- DNS-SD uses only `_patriki._tcp.local.` on the selected interface. Advertisements reveal an endpoint, not a token, nickname or account. A browse is user-initiated and bounded; unavailable discovery must not disable the manual path. IPv6-only networks, direct peer links across different subnets, NAT traversal and browser hosting/joining are out of scope.
- For Snake and Tron, only the host advances the existing simulation clock. A guest sends at most a direction for its authenticated seat. Individual boards and hidden hands are produced by the existing engine projections, not by broadcasting the authority state.

## Game eligibility

Twenty four game packages declare native LAN support. Four players are required for Hearts. Crazy Eights, Ludo and Memory Match permit two to four. Backgammon, Battleship, Checkers, Chess, Four in a Row, Dominoes, Dots and Boxes, Go, Gomoku, Hangman, Hex, Mancala, Mastermind, Nim, Quoridor, Reversi, Rock Paper Scissors, Snake, Tic Tac Toe and Tron take two. Memory Match, Mastermind and Snake retain their existing offline single-player modes. Breakout, FreeCell, Klondike, 2048, Minesweeper and Sudoku remain single-player; no LAN seat is offered for them.

## Platforms and qualification

| Platform | Host and join implementation | Requirements and limits |
|---|---|---|
| Windows | Tauri, shared native transport | Use the trusted Private firewall profile if prompted. Never disable the firewall. |
| macOS | Tauri, shared native transport | Local Network privacy and Bonjour service descriptions in the bundle. Allow local access in System Settings. |
| Linux | Tauri, shared native transport | Private Wi-Fi, reachable TCP listener. Multicast UDP 5353 is optional for discovery. |
| Android | Capacitor, shared native transport via JNI | Target API 37: explicitly grant local network access on Android 17+. Multicast lock only during discovery/publication. Foreground use; background suspension and OEM hotspot policy can interrupt a room. |
| iOS or browser | Not enabled | A future native adapter needs permission and device qualification. No insecure WebView bypass. |

Android builds also require Rust stable, NDK `27.2.12479018` and the `aarch64-linux-android`, `armv7-linux-androideabi`, `x86_64-linux-android` and `i686-linux-android` Rust targets. Gradle builds the shared library for each ABI; it does not ship prebuilt external binaries. See [Android local network permission](https://developer.android.com/privacy-and-security/local-network-permission) and [Apple local network privacy](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy).

### Repeatable tests and physical acceptance

Run the workspace tests and the required **Offline LAN (four isolated network namespaces)** CI job. Its network has no default route. It builds the production Rust library and exercises four native subprocesses across separate virtual interfaces, including loss/recovery, encrypted manual admission after multicast is blocked, rejected actions, duplicate handling, private seat projections and host shutdown. This is a real TCP/TLS/WebSocket test, **not** four physical devices. The QR image codec has a separate offline round-trip test; that does not qualify a phone camera.

For physical acceptance record both exact builds, OS versions, host model, interface, player count and method; do not record a QR, token or Wi-Fi password. Test Windows–Windows, Windows–Android, Android–Android, Linux–Windows and macOS–Windows, exchanging host roles where possible. Join by QR, DNS-SD and manual IP, disconnect upstream internet without disconnecting the hotspot, finish a seven-move Four in a Row, then play again. Toggle the guest's Wi-Fi, verify the same seat, board and result, and close the host. Exercise a four-player room and verify a different private hand on each device. Until these runs have evidence, do not advertise physical device compatibility as qualified.
