# Glossary

Definitions of terms used across the Phase 0 documents. Persian equivalents are given for terms that appear in the product UI; they are proposals for native review (Q-17).

| Term | Definition | Persian (UI terms) |
|---|---|---|
| Action (game action) | A player's intent, such as "drop a disc in column 3", validated by the authority before it changes state | حرکت |
| Action envelope | The wire wrapper around an action: `sessionId`, `actionId`, `baseSeq`, `action` ([GAME_SDK.md §4.6](GAME_SDK.md#46-gamesession-runtime-provided-by-the-sdk)) | — |
| `actionId` | A client-generated unique ID that makes retries idempotent | — |
| ADR | Architecture decision record ([adr/](adr/README.md)) | — |
| Authority (session authority) | The single component allowed to validate and apply actions for a session: the server (online), the host device (LAN) or the local device (offline) | — |
| `baseSeq` | The last sequence number a client had applied when it sent an action | — |
| Bidi | Bidirectional text: mixing right-to-left (Persian) and left-to-right (English, numbers) in one line | — |
| Casual | An online game that does not change ratings | دوستانه |
| Commit–reveal | Publishing a hash of a secret seed at the start and revealing the seed at the end, so randomness can be verified afterwards | — |
| Conformance kit | The SDK's generic test suite that every game must pass ([GAME_SDK.md §14](GAME_SDK.md#14-conformance-test-kit-patrikigame-sdktesting)) | — |
| Connection state recovery | A Socket.IO feature that restores a socket's rooms and missed packets after a short disconnection | — |
| Correspondence (asynchronous) play | Turn-based play with long per-move deadlines (hours or days) | بازی نوبتی طولانی |
| CSPRNG | Cryptographically secure random number generator | — |
| Determinism | The same inputs always produce the same outputs, so state can be replayed and compared | — |
| DNS-SD / mDNS | Service discovery on a local network without a server (used to find LAN games) | — |
| Engine (game engine) | A game's pure rules implementation: setup, validation, transitions, views, results | — |
| Event (game event) | A description of what happened after an accepted action, used for animation, logs and replays | — |
| Glicko-2 | A public-domain rating system that tracks rating, rating deviation (uncertainty) and volatility | — |
| Grace period | Time a disconnected player has to reconnect before the game treats the seat as vacated | مهلت اتصال مجدد |
| Hot-seat (pass-and-play) | Several people playing on one device, taking turns | بازی دونفره روی یک دستگاه |
| Idempotency | Repeating the same request has the same effect as sending it once | — |
| Keyframe | A stored full state at a sequence number, used for fast replay and recovery | — |
| LAN host | The device that runs the authority for a local-network game | میزبان |
| Leak test | A test proving that no player receives another player's secret information | — |
| `LocalStore` | The client storage port for settings, local history and snapshots | — |
| Logical CSS properties | Direction-relative CSS (`margin-inline-start` instead of `margin-left`), which supports RTL automatically | — |
| Loopback transport | An in-process transport used by offline play and by the LAN host's own player | — |
| Modular monolith | One deployable server divided into strictly separated modules | — |
| Perft | A chess test that counts all positions reachable at a given depth and compares them with known values | — |
| `PlatformServices` | The interface that hides differences between browser, Tauri and Capacitor | — |
| Pool (rating pool) | A separate rating ladder, for example `chess:blitz` | — |
| Rated | An online game whose result changes ratings | رتبه‌ای |
| Replay | A recording of a game's actions that can be played back | بازپخش |
| Resync | Recovering missed events (or a fresh snapshot) after a gap in sequence numbers | — |
| Room | A lobby where players gather before and between games | اتاق |
| Room code | A short code that lets players join a room | کد اتاق |
| RTL / LTR | Right-to-left (Persian) and left-to-right (English) layout directions | راست‌به‌چپ / چپ‌به‌راست |
| Seat | A player position in a game, identified by a number | جایگاه |
| `seq` (sequence number) | A strictly increasing counter per session; every accepted action increases it by one | — |
| Session (game session) | One match from setup to result, managed by the SDK runtime | — |
| Snapshot | A serialized copy of a session's state used for recovery and resync | — |
| Spectator | A user watching a game without a seat | تماشاگر |
| Stateless authority | The online design in which any server instance can process any session because order and state live in PostgreSQL and Redis ([ADR-0004](adr/ADR-0004-stateless-online-session-authority.md)) | — |
| Sticky session | Routing all requests of one client to the same server instance (needed for Socket.IO long-polling) | — |
| Transport | The channel that carries session messages: Socket.IO, LAN WebSocket or loopback | — |
| Verified result | A result finalized by the server under its own authority; the only kind that affects ratings | نتیجهٔ تأییدشده |
| View (projection) | The part of the game state a given viewer is allowed to see | — |
| ZWNJ | Zero-width non-joiner (نیم‌فاصله), required for correct Persian spelling | نیم‌فاصله |
