# Hybrid Networking — Online, LAN and Offline Execution Modes

> For current account, room, queue, database and socket behavior, see the [0.4.0 online contract](ONLINE_PLATFORM.md) and [qualification report](releases/PATRIKI_0.4.0_FINAL_RELEASE_REPORT.md). The earlier phase descriptions below are historical.

| | |
|---|---|
| **Status** | Phase 0 design; platform behavior to be validated by Phase 1 spikes SP-01, SP-02, SP-03, SP-06 and SP-07 |
| **Related** | [GAME_SDK.md](GAME_SDK.md) (runtime and contracts), [TECH_STACK_DECISIONS.md §6 and §11](TECH_STACK_DECISIONS.md#6-platforms) (D-12, D-13, D-14, D-30), [ADR-0003](adr/ADR-0003-shared-session-runtime-and-three-authorities.md), [ADR-0004](adr/ADR-0004-stateless-online-session-authority.md), [ADR-0005](adr/ADR-0005-lan-transport-and-discovery.md), [SECURITY.md](SECURITY.md), [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) |

> **Labels:** **Verified** · **Recommended** · **Assumption** · **Open Question** · **Risk**.

---

## 1. One engine, three authorities

The same `GameDefinition` (rules) and the same `game-sdk` session runtime run in all modes. Modes differ only in **who hosts the authority**, **which transport** carries messages, **how players are identified** and **where results are stored**.

```mermaid
flowchart TB
    subgraph shared["Shared code (identical in every mode)"]
        engine["Game engine: games/{game-id}/engine"]
        runtime["Session runtime: @patriki/game-sdk/runtime"]
        protocol["Session protocol: @patriki/protocol"]
        client["Session client + renderer: apps/web"]
        runtime --> engine
    end
    subgraph online["Online"]
        sa["Server authority (NestJS)"] --> runtime
        sio["Socket.IO transport (WSS)"]
    end
    subgraph lanmode["LAN"]
        ha["LAN host authority (host device JS)"] --> runtime
        ws["LAN WebSocket via native host socket"]
    end
    subgraph offline["Offline"]
        la["Local authority (same device)"] --> runtime
        lb["Loopback transport (in-process)"]
    end
    client --> sio --> sa
    client --> ws --> ha
    client --> lb --> la
```

| | Online | LAN | Offline |
|---|---|---|---|
| Authority | Server (`apps/server` `sessions` module) | Host device (`LanHostAuthority` in the host's JS runtime) | Same device (`LocalAuthority`) |
| Transport | Socket.IO 4.8 over WSS (+ REST) | patriki envelope over WebSocket (native listener on host) | In-process loopback |
| Identity | Authenticated user (JWT at handshake) | Local profile + host-issued `peerId` and resume token | Local profiles (hot-seat) |
| Internet needed | Yes | **No** | **No** |
| Account needed | Yes | No | No |
| AI opponents | Future server bots | Host-side worker (optional bot seats) | Web Worker |
| Persistence | PostgreSQL (truth) + Redis (cache) | Host LocalStore (snapshots, local history) | LocalStore |
| Results | **Verified**, may be rated | Unverified, never rated | Unverified, never rated |

## 2. Component boundaries

| Component | Definition | Owns | Must not |
|---|---|---|---|
| **Game Engine** | Pure rules (`GameRules`), serializer, schemas | Legality, state transitions, results, views | Do I/O, read time or randomness outside `ctx`/state |
| **Game State** | Immutable JSON-safe value produced by the engine | Board, turn, RNG state, scores | Contain identities beyond seat indices, or secrets in views |
| **Game Action** | Intent from a seat (`{type, …}`) wrapped in an `ActionEnvelope` | — | Carry the actor identity |
| **Game Session** | Runtime instance: seq, clocks, idempotency window, event filtering, snapshots | Ordering and lifecycle of one match | Know about sockets or databases |
| **Session Authority** | Hosts a Game Session for a mode; maps connections to seats; schedules ticks; persists | Trust decisions and persistence calls | Trust client-provided identity or results |
| **Transport Layer** | Moves protocol messages (Socket.IO, LAN WebSocket, loopback) | Connection state, heartbeats, reconnect | Interpret game rules |
| **Persistence Layer** | `ServerPersistence` (Prisma/Redis) or `LocalStore` (IndexedDB/SQLite) | Durable action logs, snapshots, history | Be required for offline play beyond local storage |
| **AI Provider** | `GameAI` executed in a worker, acting through `submit()` | Choosing actions from observations | See authority state |
| **Renderer** | React/SVG/Canvas (future Phaser) component | Presentation and input | Hold authoritative state or rules |

## 3. Session protocol (transport-agnostic)

All modes exchange the same logical messages, defined as zod schemas in `packages/protocol`. Online they travel as Socket.IO events; on LAN as JSON text frames `{ "t": <type>, "d": <payload> }`; offline as in-process calls.

| Direction | Message | Purpose |
|---|---|---|
| C → A | `hello` *(LAN only)* | `{ protocolVersion, appVersion, platform, profile: { localId, displayName }, joinToken \| roomCode, resumeToken? }` |
| A → C | `welcome` *(LAN only)* | `{ peerId, resumeToken, hostName, sessionInfo }` |
| C → A | `session.join` | `{ sessionId, lastSeq? }` |
| A → C | `session.snapshot` | `{ sessionId, seq, view, players, clocks, status }` (per-viewer) |
| C → A | `session.action` | `ActionEnvelope` (`sessionId`, `actionId`, `baseSeq`, `action`) |
| A → C | `session.ack` / `session.reject` | `{ actionId, seq }` / `{ actionId, code, params }` |
| A → C | `session.events` | `{ sessionId, batches: SequencedEvents[] }`, ordered and gap-free |
| C → A | `session.resync` | `{ sessionId, lastSeq }` → `session.events` or `session.snapshot` |
| A → C | `session.presence` | `{ seat, status: connected \| disconnected \| left, graceEndsAt? }` |
| A → C | `session.clock` | `{ remainingMs[], activeSeat, serverNow }` (display only) |
| A → C | `session.ended` | `{ result, verified, ratingChanges? }` |
| C ↔ A | `chat.send` / `chat.message` | Room or session chat (length-limited, rate-limited) |
| C ↔ A | `ping` / `pong` *(LAN only)* | Application heartbeat; online uses Socket.IO's built-in heartbeat |
| A → C | `error` | `{ code, retryable }` |

**Ordering and delivery rules**

1. Every accepted action produces exactly one `seq` increment. Events carry the `seq` at which they occurred.
2. Clients apply batches strictly in order:
   - batches with `seq ≤ lastSeq` are dropped as duplicates;
   - a gap (`seq > lastSeq + 1`) triggers `session.resync`.
3. **Verified:** Socket.IO guarantees ordering per connection but only **at-most-once** delivery ([delivery guarantees](https://socket.io/docs/v4/delivery-guarantees)). patriki adds at-least-once semantics through `actionId` retries with acknowledgements and `seq`-based resync.
4. Clients retry an unacknowledged action **with the same `actionId`** (ack timeout 5 s, 3 retries). The authority answers duplicates with the original `seq`.

### 3.1 Timing parameters and limits (initial values)

| Parameter | Online | LAN | Offline | Notes |
|---|---|---|---|---|
| Heartbeat | Socket.IO `pingInterval` 25 s, `pingTimeout` 20 s (defaults, S-40) | App-level `ping` every 5 s; peer considered lost after 15 s | — | Presence TTL in Redis: 60 s |
| Action acknowledgement | Timeout 5 s, 3 retries with the same `actionId` | Same | In-process | — |
| Disconnect grace | 60 s (real-time play), configurable per queue | 90 s | — | Then `onSeatVacated` |
| Connection state recovery | `maxDisconnectionDuration` 120 s | — | — | `skipMiddlewares: false` |
| Retained event window for resync | Last 256 batches or 30 minutes | Host memory (whole session) | — | Older gaps receive a snapshot |
| Idempotency window | Last 256 `actionId`s in the snapshot + database unique key | Last 256 in the host snapshot | Same | — |
| Maximum frame size | `maxHttpBufferSize` ≈ 32 KiB (default 1 MB lowered) | 16 KiB | — | Draw & Guess stroke batch ≤ 8 KiB |
| Room code | 6 characters, 31-symbol alphabet, CSPRNG | 6 characters (displayed on the host) | — | Join attempts rate-limited |
| Invitation and join token lifetime | Invitation 10 minutes | QR join token until rotated or the session ends | — | — |
| Reconnect backoff | Exponential with jitter, up to 30 s between attempts | Exponential, up to 2 minutes total | — | Forced check on app `resume` |

These values are starting points, tuned by spikes SP-06/SP-07 and the Phase 3 load tests.

---

## 4. Offline mode

```mermaid
sequenceDiagram
    participant UI as Renderer and session client
    participant LA as Local authority
    participant AI as AI worker
    participant DB as LocalStore
    UI->>LA: session.action (actionId, move)
    LA->>LA: runtime.submit validates and applies
    LA->>DB: save snapshot and action (crash recovery)
    LA-->>UI: session.events seq n
    LA->>AI: AIRequest with observation, budget, seed
    AI-->>LA: chosen action
    LA->>LA: runtime.submit for the AI seat
    LA-->>UI: session.events seq n+1
```

- **No backend and no account.** A local profile holds a display name, avatar color and local UUID. Multiple local profiles support hot-seat play.
- **AI opponents** run in a Web Worker with a time budget and cancellation (resign, undo, leaving the screen).
- **Local multiplayer:** hot-seat for turn-based games (Four in a Row, Chess, Backgammon). Draw & Guess offline is limited to an optional one-device party mode ([GAME_CATALOG.md](GAME_CATALOG.md)).
- **Persistence:** after every action the snapshot and action are written to `LocalStore`, so an interrupted game can be resumed. Finished games go to local history with `mode: 'offline'` and `verified: false`. Settings are stored locally.
- **Undo (offline vs AI, optional per game):** implemented by restoring the previous snapshot, never by reverse rules. Undo is disabled in rated contexts by construction, since online sessions have no undo.

---

## 5. Online mode

### 5.1 Authentication and connection

- REST login returns a short-lived access token (JWT, 15 min) and a refresh token stored in OS secure storage ([DATABASE_SCHEMA.md §7](DATABASE_SCHEMA.md#7-authentication-and-backend-security)).
- **Socket.IO handshake:** the client sends `auth: { token }` (never a query string). Middleware verifies the JWT and sets `socket.data = { userId, authSessionId, platform, appVersion }`, then joins personal room `user:{userId}`. Invalid or expired tokens fail the handshake with `AUTH_INVALID`; the client refreshes and reconnects.
- **Token renewal during long connections:** the client sends `auth.refresh` with a new access token before expiry. The server re-verifies and updates `socket.data`. Revoked sessions (logout, password change, ban) are pushed through Redis to every instance, which disconnects the matching sockets.
- **Recommended transport settings:**
  - native shells use `transports: ['websocket']`;
  - the browser target allows polling fallback behind sticky sessions (**Verified:** sticky sessions are required for polling with multiple nodes);
  - `maxHttpBufferSize` ≈ 32 KiB;
  - `connectionStateRecovery: { maxDisconnectionDuration: 120000, skipMiddlewares: false }` (**Verified** semantics; `skipMiddlewares: false` keeps auth re-validation).

### 5.2 Rooms, invitations and matchmaking

- **Rooms** are lobbies with a host, game, config, visibility (public, friends or private) and seats. Live room state is in Redis; a durable row exists in PostgreSQL for invitations, moderation and audit.
- **Room codes:**
  - 6 characters from the 31-symbol alphabet `ABCDEFGHJKMNPQRSTUVWXYZ23456789` (no `I`, `L`, `O`, `0` or `1`), generated with a CSPRNG (31^6 ≈ 8.9 × 10^8);
  - unique among active rooms and expiring with the room;
  - private rooms additionally require membership or an invitation. Join attempts by code are rate-limited (S-H4).
- **Invitations:** to friends (`user:{id}` notification) or by **share link / QR** (`patriki://join/<code>` plus an https fallback link).
- **Quick match:**
  - Redis sorted-set queues per `(gameId, pool)`, with rating-window widening over time;
  - a matchmaker tick creates a session atomically (Lua script pops both players).
  - Blocked users are never matched together.
- **Rematch:** after `session.ended`, both players can request a rematch; a new session is created with seats swapped.

### 5.3 Server session authority — action flow

```mermaid
sequenceDiagram
    participant C as Client
    participant G as Gateway (any instance)
    participant R as Redis
    participant P as PostgreSQL
    C->>G: session.action (actionId, baseSeq, action)
    G->>G: schema check, rate limit, actor = socket.data.userId to seat
    G->>R: acquire lock session:id (SET NX PX 3000)
    G->>R: load snapshot (seq n) and dedupe window
    G->>G: runtime.submit validate and apply (pure)
    G->>P: INSERT GameAction (sessionId, seq n+1, actionId) unique
    alt insert ok
        G->>R: store snapshot seq n+1, append recent events
        G->>R: release lock
        G-->>C: session.ack (actionId, seq n+1)
        G-->>C: session.events to seat rooms and spectator room (filtered)
    else unique violation (race or duplicate)
        G->>R: release lock, reload, retry or answer duplicate
    end
```

- **Server-side validation:** steps 1–10 of the SDK pipeline ([GAME_SDK.md §5](GAME_SDK.md#5-action-validation-pipeline)). **Actor identity always comes from `socket.data`**; payloads containing `playerId` or `seat` are rejected by schema (S-C1).
- **Ordered events:** per-viewer filtering means events are emitted to `session:{id}:seat:{n}` and `session:{id}:spectators` rooms. The Socket.IO Redis Streams adapter fans out across instances.
- **Duplicate-action prevention:** idempotency window in the snapshot (`recentActionIds`) plus the PostgreSQL unique constraint `(session_id, action_id)`.
- **Timeouts:**
  - turn clocks and rule deadlines are scheduled as delayed jobs keyed by `(sessionId, seq)`. A job only acts if the session is still at that `seq`, so stale timers are ignored;
  - the **disconnect grace** (default 60 s, configurable) starts on socket disconnect and leads to `onSeatVacated` (forfeit in 1v1);
  - idle rooms expire through Redis TTLs.
- **Heartbeats:**
  - Socket.IO ping/pong (**Verified** defaults: `pingInterval` 25 s, `pingTimeout` 20 s);
  - presence keys in Redis have a 60 s TTL, refreshed on pong and activity;
  - the clock display is corrected with `serverNow` samples.
- **Match persistence:**
  - session start inserts a `GameSession` row (engine version, config, players, `seedCommitment`);
  - each turn-based action inserts a `GameAction` row;
  - snapshots are cached in Redis and checkpointed to PostgreSQL every 20 actions and on pause;
  - session end writes `MatchResult` together with rating updates **in one transaction** (§8).
- **Correspondence (asynchronous) play (future, Phase 5):** the same flow with `clock.mode = 'correspondence'`, deadlines in hours or days, push notifications on "your turn", and sessions loaded from PostgreSQL when Redis has evicted them.

### 5.4 Horizontal scaling without sticky authority

- **Recommended:** a *stateless authority*. Any instance can process any session action because:
  - the authoritative order is enforced by the PostgreSQL unique key `(session_id, seq)` plus a short Redis lock;
  - the current state is a Redis-cached snapshot that can be rebuilt from PostgreSQL (last checkpoint plus subsequent actions);
  - the runtime is pure, so retries after conflicts are safe.
- **Optimization:** an instance may keep hot sessions in memory, verifying `seq` against Redis before use.
- **Real-time streams** (Draw & Guess strokes) bypass the action log:
  - the gateway checks that the sender is the current drawer for the current round, plus bounds, rate and size;
  - strokes are appended to a capped Redis list for late joiners and broadcast as volatile messages;
  - guesses remain logged actions.

### 5.5 Reconnection (online)

```mermaid
sequenceDiagram
    participant C as Client
    participant S as Server
    Note over C: Network drop or app backgrounded
    C->>S: reconnect (WSS, auth token, backoff with jitter)
    alt Socket.IO recovery succeeded (socket.recovered)
        S-->>C: missed packets replayed by Socket.IO
        C->>C: verify seq continuity
    else not recovered
        C->>S: session.resync (sessionId, lastSeq)
        alt within retained event window
            S-->>C: session.events since lastSeq
        else too old
            S-->>C: session.snapshot (current view)
        end
    end
    S-->>C: session.presence seat connected (grace timer cancelled)
```

- On the Capacitor `resume` event (S-18) the client immediately checks the connection and resyncs. **Assumption (X-02):** WebView JavaScript is paused or throttled in the background, so sockets usually drop; SP-06 measures this, and the design above does not depend on the outcome.
- The retained event window is the last 256 event batches or 30 minutes, whichever is smaller, kept in Redis.

---

## 6. LAN mode

### 6.1 Overview

```mermaid
sequenceDiagram
    participant H as Host app (JS authority)
    participant N as Host native layer
    participant JN as Joiner native layer
    participant J as Joining app
    H->>N: startHost(port, mDNS record)
    N-->>H: listening on port 47820 (or ephemeral)
    N->>N: advertise _patriki._tcp + TXT
    Note over H: Shows room code and QR (IPs, port, joinToken)
    J->>JN: browse mDNS, scan QR or enter address
    JN-->>J: host candidates
    J->>JN: connect ws://host:port
    JN->>N: WebSocket connect
    J->>H: hello (protocolVersion, profile, joinToken or roomCode)
    H-->>J: welcome (peerId, resumeToken), then session.snapshot
    J->>H: session.action ...
    H-->>J: session.events ...
```

The host listens on all local interfaces (`0.0.0.0`) so other devices can connect; on Windows, accepting incoming connections triggers the firewall prompt described in §6.4. The mDNS TXT record carries `v` (LAN protocol version), `game`, `engineMajor`, `seats` and `codeRequired`, so joiners can hide incompatible hosts before connecting.

### 6.2 Hosting

- **The host's JavaScript runs the authority** (`LanHostAuthority` wrapping the same runtime). The native layer only accepts sockets and relays text frames:
  - **Tauri:** a Rust command starts an `axum`/`tokio-tungstenite` listener and emits frames to the webview through a Tauri channel;
  - **Android:** a Kotlin plugin (candidates Java-WebSocket or Ktor CIO) uses `notifyListeners`.
- **The host player uses the loopback transport**, with no network hop.
- **Port:** default 47820 with an ephemeral fallback; the actual port is advertised in mDNS and in the QR. Frame cap 16 KiB, per-peer rate limits, maximum peers = seats + spectator cap.
- **Room code:** 6 characters shown on the host screen; required for discovery-based joins.
- **Join token:** a one-time 128-bit token included in the QR and rotated when the host presses "New invite".
- **Host controls:** kick, ban (for the session, by peer and device id), lock room, start game, end session.
- **Host resilience:**
  - the snapshot is persisted locally after each action;
  - if the host app restarts, it can re-advertise the same session and joiners auto-reconnect with their resume tokens (best effort);
  - **host migration is not supported** in the MVP: if the host leaves, the session ends and is saved as abandoned and unverified.
- **Backgrounded host (Android):** the WebView pauses and the authority stops. The MVP keeps the screen awake while hosting and shows "Keep patriki open while hosting". A foreground-service host is a later option (TR-02, Play policy review).

### 6.3 Discovery and joining

| Method | How | Works without | Notes |
|---|---|---|---|
| mDNS / DNS-SD | Service `_patriki._tcp`; desktop `mdns-sd` crate, Android `NsdManager` | Typing addresses | Fails on networks with client isolation or multicast filtering (TR-03) |
| QR invitation | `patriki://lan/join?h=<ip1,ip2>&p=<port>&r=<code>&t=<token>&v=<protocol>` | Discovery | Best path for phone-to-desktop; needs a camera |
| Room code + manual address | User types `IP:port` and code | Discovery and camera | Fallback for restrictive networks |
| UDP beacon (optional) | Broadcast on a fixed port (PlotaGame-style) | mDNS | Requires `MulticastLock` on Android; often filtered; lowest priority |

### 6.4 Platform-specific LAN behavior

| | Windows | macOS | Linux | Android |
|---|---|---|---|---|
| Host socket | Rust listener | Rust listener | Rust listener | Kotlin listener |
| Discovery | `mdns-sd`; **Assumption:** coexists with the Windows mDNS responder on UDP 5353 (SP-01) | `mdns-sd` or Bonjour | `mdns-sd`; Avahi coexistence | `NsdManager`; on Android 17 a system device picker can replace the permission (**Verified**, S-19; exact API name X-01) |
| Permission and firewall | **Verified (S-22, legacy page):** the firewall prompts when the app accepts incoming connections and unblocking needs administrator rights; per-user installs cannot pre-add rules; Windows 11 behavior re-tested in SP-01 | **Verified (TN3179, S-21):** since macOS 15, outgoing TCP to local addresses and sending multicast/broadcast need Local Network permission; **accepting incoming TCP does not**. A host can accept joiners without the prompt, but its mDNS advertising and every joiner trigger it. Declare `NSLocalNetworkUsageDescription` + `NSBonjourServices` | ufw/firewalld may block the port and 5353/udp; documented troubleshooting | **Verified (S-14, S-19):** `ACCESS_LOCAL_NETWORK` runtime permission (in the `NEARBY_DEVICES` group) when targeting API 37; without it connections fail silently (`ERR_LOCAL_NETWORK_PERMISSION_MISSING`, S-15). **Assumption:** hosting (accepting connections) may not need it; SP-02 tests this |
| Joiner socket path | Native bridge (`tauri-plugin-websocket`); WebView `ws://` probably works from `http://tauri.localhost` | Native bridge (mixed-content behavior of `tauri://` unverified) | Native bridge | Native bridge (WebView `ws://` from `https://localhost` is blocked as mixed content by default — **Verified**, S-17) |
| Background | Not an issue | App Nap may throttle; hold an activity assertion while hosting (**Assumption**, SP-01) | Not an issue | JavaScript likely paused (**Assumption** X-02, SP-06); keep-awake while hosting |

**Recommended UX:** a pre-flight "LAN check" screen that requests permissions with an explanation, then shows the host's addresses, discovery status and a "Can't find the game?" helper with QR and manual options.

### 6.5 LAN trust and security model

- LAN mode assumes a **trusted local network** and a **trusted host**: the host runs the authority and could cheat. Therefore LAN results are **never rated** and are labeled "LAN — unrated".
- **No account credentials or online tokens are ever sent over LAN.** Identity is a local profile plus a host-issued `peerId` and resume token.
- **Joining requires the room code or the QR join token.** Discovery alone does not admit a peer, which prevents drive-by joins. Code attempts are limited to 5 per minute per source address, after which there is a temporary lockout.
- **MVP transport is plaintext WebSocket.** The UI states that LAN chat is not encrypted.
- **Future hardening:** TLS with a host-generated self-signed certificate whose fingerprint travels in the QR (pinned by the native client bridge, which is one reason for D-13).
- Inputs are validated with the same schemas and limits as online (S-M1).

### 6.6 Connection recovery (LAN)

- App-level `ping` every 5 s; a peer is considered disconnected after 15 s of silence.
- Joiners reconnect automatically with exponential backoff (up to 2 minutes), presenting `resumeToken` and `lastSeq`. The host replays missed events from memory or sends a snapshot.
- The disconnect grace and `onSeatVacated` behave as online, with LAN defaults (90 s).

---

## 7. Identity and profiles across modes

| Mode | Player identity | Display name uniqueness | Stored where |
|---|---|---|---|
| Online | `userId` (server) | Usernames unique; display names not unique | PostgreSQL |
| LAN | `localProfileId` + `peerId` per session | Host de-duplicates ("Sara (2)") | Host LocalStore (session), each device's local history |
| Offline | Local profiles (hot-seat guests) | Per device | LocalStore |

A signed-in user can play LAN and offline. Those results still stay unverified and local. **Recommended:** the MVP does not upload offline or LAN history; a later opt-in "personal stats sync" must keep such results marked unverified.

## 8. Result verification and ranking separation

1. **Only the server creates verified results.** No REST or socket endpoint accepts a client-reported result.
2. **A result is rateable only if:**
   - the session was created by the server in a rated queue or room;
   - all seats were authenticated humans (no bots, no guests);
   - the session completed under server authority;
   - it was not aborted before the minimum number of moves (game-defined, e.g. 2 plies in chess).
3. **Finalization transaction** (idempotent on `MatchResult.sessionId`):
   - insert `MatchResult`;
   - update `GamePlayer` placements;
   - lock both players' `Rating` rows in a deterministic order (`SELECT … FOR UPDATE` ordered by `userId`);
   - apply Glicko-2;
   - insert `RatingHistory`;
   - commit;
   - then emit `session.ended` with the rating changes.
4. **The UI labels results:** "Rated", "Casual (online)", "LAN — unrated", "Offline — unrated". Leaderboards read only rated results.
5. **Anti-abuse (Phase 3+):** detection of win-trading between the same pairs, abnormal rating swings, and abandon-to-avoid-loss patterns (abandon = loss after grace).

## 9. Failure handling matrix

| Failure | Online behavior | LAN behavior | Offline behavior |
|---|---|---|---|
| Client network drop | Recovery or resync; grace timer; forfeit after grace in 1v1 | Same with LAN timings | n/a |
| App backgrounded (Android) | Socket drops; resync on resume; server clocks keep running | Joiner: same. Host: match pauses (screen kept awake) | Game paused, snapshot saved |
| Authority crash | Another instance loads the snapshot and replays the PostgreSQL tail; clients resync | Host restart resumes from local snapshot (best effort) | Resume prompt from local snapshot |
| Version mismatch | Handshake rejects with an `UPDATE_REQUIRED` code | `hello` rejected; joiner told to update | n/a |
| Duplicate or replayed action | `duplicate` answer, no state change | Same | Same |
| Malformed or abusive input | Reject, count strike, disconnect on threshold | Same; host may kick | n/a |

## 10. Phase 1 spikes for networking

| ID | Spike | Success criteria |
|---|---|---|
| SP-01 | Tauri LAN host + mDNS on Windows, macOS, Linux | Two desktops discover each other and exchange 1,000 ordered messages; firewall and Local Network prompts documented with screenshots |
| SP-02 | Android LAN host + NSD on API 26 and API 37 (+ one physical device) | Desktop ↔ Android in both directions; `ACCESS_LOCAL_NETWORK` flow verified; behavior when the permission is denied documented |
| SP-03 | Joiner socket path: WebView `ws://` vs native bridge on each shell | Decision recorded (D-13 confirmed or revised) |
| SP-06 | Socket.IO reconnection under Android background/Doze | Median reconnect after resume < 2 s on Wi-Fi; zero lost or duplicated actions over 50 cycles |
| SP-07 | Two server instances + Redis Streams adapter + lock/unique-key flow | 10,000 actions over 100 concurrent sessions with zero seq gaps or duplicates |

Spikes SP-04 (secure storage) and SP-05 (local persistence) are described in [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md).

## Phase 1 implementation status

- **Offline** (`LocalAuthority`) and **LAN** (`LanHostAuthority`, `joinLanSession`) authorities are implemented in `@patriki/net` and tested; the LAN transport runs over an in-memory network only, because the native hosts in the shells do not exist yet ([SP-01](spikes/SP-01.md), [SP-02](spikes/SP-02.md)).
- **Online**: `apps/server` runs the same `SessionHost` behind a Socket.IO gateway (namespace `/play`, WebSocket transport only, token in the handshake). Each accepted action is committed to PostgreSQL in one statement before it is acknowledged; sessions reload from Redis or from the PostgreSQL checkpoint and action log after a restart.
- **Messages**: `session.snapshot` and `session.events` also carry `activeSeats` (P1-14). Display names are NFC-normalized and reject direction-changing and invisible characters (P1-27).
- **Verified**: authority parity across offline, LAN and the real online server; reconnection; restart recovery; 10,010 actions over two instances without gaps or duplicates ([SP-07](spikes/SP-07.md)).
- **Not built**: matchmaking (P1-29), disconnect grace timers and forfeits, spectators, and cross-instance session ownership (P1-25).
