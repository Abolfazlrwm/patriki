# Reference Projects Research

| | |
|---|---|
| **Audit date** | 2026-12-09 (UTC) |
| **Method** | Partial clones (`--filter=blob:none`) pinned to the commits below, source reading, GitHub REST API, and direct HTTP retrieval of the Plato catalog pages |
| **Purpose** | Extract patterns, anti-patterns and product insights. **No code is copied** ([LICENSE_AUDIT.md](LICENSE_AUDIT.md)). |

> **Labels:** **Verified** · **Recommended** · **Assumption** · **Open Question** · **Risk** (see [PROJECT_PLAN.md](PROJECT_PLAN.md#label-conventions)).

| Reference | Commit audited | License (Verified) | Commits / files |
|---|---|---|---|
| A — Open Party Lab | `94c4d32751bb61507cd78975209ec9e1ec07e5b1` (main, 2026-12-09) | Apache-2.0 (platform). 18 of 22 external game repos Apache-2.0, 4 with no license detected | 123 / 414 |
| B — Poly Arena | `18cad045b466b9cb0fad6f68fdff6fbf8b26075b` (main, 2026-07-13) | MIT, with a provenance caveat ([§B.7](#b7-licensing)) | 14 / 895 |
| C — Playhouse | `ec97e91f19e5e437c4e5f9c06b882d57a4d624ca` (main, 2026-08-12) | **None** (all rights reserved) | 5 / 30 |
| D — Plato catalog | <https://platoapp.com/en/games> retrieved 2026-12-09 | Proprietary; product research only | — |

---

## A. Open Party Lab — <https://github.com/Hartwich/Open-Party-Lab>

### A.1 Party-game architecture (Verified)

Source: `README.md`, `docs/architecture.md`, `package.json`.

- An npm-workspaces TypeScript monorepo:
  - `apps/server`: authoritative Socket.IO server on Node with `tsx`; `socket.io ^4.8.1`.
  - `apps/host`: shared screen built with Vite, **Phaser ^3.90** and three.js.
  - `apps/controller`: phone controller built with **React 19** and Vite.
  - `packages/protocol`: event names and DTOs.
  - `packages/game-core`: manifests, phases and the `ServerGame` contract.
  - `packages/ui-kit` and `packages/utils`.
- **Games live in 22 separate repositories** listed in `config/known-games.json`. They are cloned into an ignored `local-games/` folder, and `scripts/local-games.mjs` generates the app registries.
- Core rules (`docs/architecture.md`):
  - the server is the single source of truth;
  - controllers send intent;
  - host scenes render only;
  - the platform must not name a game, so everything game-specific lives in its manifest.

### A.2 Shared host screen and player controllers (Verified)

- The host creates a room (`room:create`), shows a 4-character room code and a QR join URL. Phones join through the controller web app and send `game:input`. The server broadcasts `game:state` or `game:patch`.
- **Round lifecycle:** `lobby → game_selected → round_intro → countdown → playing → locked → result → scoreboard → finished`.
- **Host-control handover with a 30 s deadline:** a phone in someone's pocket cannot block the room.
- **Pause-aware room clock:** `RoomRecord.clock` = wall time minus paused time. Games receive `now` from the room, so deadlines survive pauses.

### A.3 Game SDK and minigame architecture (Verified)

Source: `docs/minigame-sdk.md`, `packages/game-core/src/types/ServerGame.ts`.

```ts
// Abridged from ServerGame.ts (Apache-2.0) for analysis — not copied into patriki
interface ServerGame<TState, TInput, TPublicState> {
  manifest: GameManifest;
  createInitialState(context): TState;
  startRound(state, context): TState;
  handleInput(state, input, context): TState;       // reducer-style
  tick?(state, deltaMs, context): TState;           // real-time games
  onPause?(state, context): TState;
  isRoundFinished(state, context): boolean;
  buildScore(state, context): ScoreEntry[];
  toPublicState?(state, context): TPublicState;
  toControllerStateForPlayer?(state, context, playerId): TPublicState; // secrets per player
  buildHostPatch?(state, previous, context): unknown | null;           // bandwidth
}
```

- Games expose **subpath entrypoints** (`/manifest`, `/protocol`, `/server`, `/host`, `/controller`), and the platform must not import private files.
- **Manifest-driven platform behavior:** chrome suppression, catalog visuals, music profile, broadcast cadence (`hostStateIntervalMs`, `reliableState`).
- **Delivery strategy:** live streams are volatile and throttled. After a burst, one coalesced **reliable** snapshot is sent so the last dropped update cannot leave a stale screen.
- **Bots:** the platform "has no notion of AI players". A game mints its own bot seats and drives them from `tick()` through the same rule functions.

### A.4 Server-authoritative multiplayer (Verified, with findings)

| Aspect | Implementation | Assessment |
|---|---|---|
| Reconnect | `reconnectToken = "reconnect_" + crypto.randomUUID()`, in-memory `SocketSessionStore` | Good token entropy; lost on restart |
| Socket.IO recovery | `connectionStateRecovery { maxDisconnectionDuration, skipMiddlewares: true }` (`createIo.ts` L21) | **Risk:** the Socket.IO docs warn that `skipMiddlewares` can let users blocked during the disconnection reconnect without middleware checks |
| CORS | `cors: { origin: true, credentials: true }` (`createIo.ts` L16), i.e. any origin is reflected | Acceptable for a LAN party tool; unacceptable for patriki online |
| Room codes | 4 characters from a 32-symbol alphabet using `Math.random()` (`roomCode.ts` L7–8), about 10^6 codes | Fine for a living-room party; too guessable for private online rooms |
| Handler robustness | `createGuardedOn` wraps every client event: it normalizes missing payloads and acks and catches exceptions so one client cannot crash the process (`guardClientEvents.ts`) | **Pattern adopted** in patriki's gateway layer |
| Input validation | Manual `typeof` checks, no schema library, no rate limiting | patriki uses zod schemas plus rate limits |
| Drawing input | Normalized coordinates in [0,1], color whitelist, max 250 strokes and 1,500 points per stroke (`drawing.ts` L29, L36); the drawer must be authenticated first | **Pattern adopted** for Draw & Guess |

### A.5 Reusable components and lessons

**Recommended (patterns, no code):**

1. Reducer-style server game contract plus per-player projections (`toControllerStateForPlayer`). This maps to `rules.apply` and `rules.view` in [GAME_SDK.md](GAME_SDK.md).
2. Subpath entrypoints per game (`/engine`, `/ai`, `/renderer`, `/manifest`), so the server never imports renderer code.
3. A guarded event-handler wrapper.
4. Bounded drawing state.
5. Volatile streams plus a reliable coalesced snapshot for real-time games.
6. A **boundary check** in CI (`scripts/check-game-boundaries.mjs`: core must not import game packages).
7. Virtual controllers (`scripts/virtual-controllers.mjs`) for automated multiplayer smoke tests.

**Not adopted:**

- separate repositories per game (patriki keeps games in the monorepo for atomic SDK changes);
- German-default localization without RTL;
- in-memory-only persistence.

### A.6 Testing and delivery (Verified)

- **CI** (`.github/workflows/ci.yml`): Node 20 typecheck, game-catalog localization contract tests and build. Workflow permissions are `contents: read`, which is least privilege.
- **Smoke scripts** (`smoke:round`, `smoke:robustness`, `host-e2e.mjs` with headless Chromium) need a running stack and are not part of CI.
- **Releases:** a Windows portable ZIP bundling Node. The README notes that builds are not code-signed and that SmartScreen warns.

### A.7 Licensing (Verified)

- Apache-2.0 for the platform code (`LICENSE`, `package.json`).
- `NOTICE.md`: "Assets, names, generated media and third-party references have separate rights considerations". Assets must not be assumed cleared.
- External game repos via the GitHub API: 18 Apache-2.0. **No license detected** for `schattenjagd`, `flatterfluff`, `dungeon-party` and `dungeon-guild`; these are treated as all rights reserved.

---

## B. Poly Arena — <https://github.com/Ilyes-Jamoussi/cross-platform-multiplayer-game>

### B.1 Cross-platform architecture (Verified)

| Client | Technology | How it shares contracts |
|---|---|---|
| Web | Angular 20 | Imports `common/` TS contracts via path alias |
| Desktop | Electron wrapping the Angular production build (`desktop_electron/main.js`) | Same as web |
| Android | **Flutter** (`mobile_client/`, 102 Dart files) | **Cannot import TS**, so contracts are re-implemented in Dart |

**Lesson (Recommended):** Poly Arena maintains two UI codebases and two copies of the wire contracts (TS and Dart), which risks drift. patriki's confirmed choice of **one React application wrapped by Tauri and Capacitor** avoids this; it is one of the strongest arguments for the confirmed stack.

### B.2 Backend architecture (Verified)

- NestJS **11.1** (`@nestjs/*` ^11.1.27), Socket.IO 4.8, Mongoose 8 (MongoDB), `firebase-admin` 13, `class-validator`, Swagger.
- Domain-oriented gateways: `game-room`, `game-logic`, `items`, `timer`, `game-mode`, chat channels, `friends`, `virtual-currency`. Each gateway delegates to services such as `combat-logic`, `movement-logic`, `turn-service`, `virtual-player`, `end-game` and `board-generator`.
- Shared `common/gateway-events.ts` holds event names used by client and server.

### B.3 Multiplayer synchronization (Verified, with findings)

- The server owns game state; services mutate room state and gateways broadcast to Socket.IO rooms.
- **Risk — actor spoofing (Verified):** `game-logic.gateway.ts` L51–99 handlers such as `handlePlayerAction(@MessageBody() data)` act on `data.playerId` and `data.roomId` **from the client payload**. They never bind the acting socket to the player or check room membership. A modified client could act on behalf of another player.
  - **patriki rule:** actor identity always comes from the authenticated socket session; payloads never carry trusted identity ([SECURITY.md](SECURITY.md) S-C1).
- Room IDs are numeric strings from `Math.random()` (`game-room.service.ts` L567): guessable.
- **Reconnection:** `reconnectObserver` restores observers; disconnected players can be preserved (`shouldPreserveDisconnectedPlayer`). There is no general sequence-based resync.
- **Concurrency:** no locking around room mutations (`async-mutex` is a devDependency only). Safe on a single Node event loop; would break across instances.

### B.4 Authentication (Verified)

- Firebase ID-token verification plus a custom `x-session-token` header checked against the user record (single active session) in `guards/auth.guard.ts`.
- WebSocket: the token is sent inside the `join` payload and verified per join (`game-room.gateway.ts` L49–55), not at the handshake. The gateway uses `@WebSocketGateway({ cors: true })` (L24).
- **Recommended for patriki:** authenticate at the Socket.IO **handshake** (`auth` payload) and bind `socket.data.userId`. Re-validate on recovery (`skipMiddlewares: false`).

### B.5 Release strategy (Verified)

- Tag-triggered `release.yml`: electron-builder per OS runner (NSIS, dmg+zip, AppImage) and Flutter APK.
- **Risk (Verified):** the Android release build is signed with **debug keys** (`mobile_client/android/app/build.gradle.kts` L40, "TODO: Add your own signing config"). The macOS build is unsigned.
- **Deployment:** Render (`render.yaml`) plus MongoDB Atlas, with a scheduled keep-alive workflow pinging `/api/health` to prevent free-tier sleep.

### B.6 Testing (Verified by static count; not executed)

- 77 `*.spec.ts` files with **984 `it(` blocks**, consistent with the README claim of "980+". Server tests use Jest; client tests use Karma/Jasmine.
- CI runs server Jest and build, plus client lint, Karma (ChromeHeadless) and production build. There is one minimal e2e spec.

### B.7 Licensing

- **Verified:** MIT, "© 2026 Ilyes Jamoussi and the Poly Arena contributors".
- **Assumption / Risk:** the README states this is a curated re-publication of a six-person university capstone; the original GitLab history had 545 commits by 6 authors. Whether every contributor agreed to the MIT grant cannot be verified.
- The 173 files in `mobile_client/assets` have no separate license information.
- **Recommended:** no code reuse. The stack differs anyway (Angular/Flutter/Mongo).

---

## C. Playhouse — <https://github.com/sanjinder/MultiplayerGames>

### C.1 Structure and Socket.IO usage (Verified)

- **Backend:** Python FastAPI plus **python-socketio 5.11.4** under uvicorn (`requirements.txt`). All Socket.IO handlers are in `main.py` (14 `@sio.event` handlers) with `cors_allowed_origins="*"` (L30).
- **Frontend:** plain HTML/CSS/JS. The Socket.IO client 4.7.5 is loaded from cdnjs **without Subresource Integrity** (`templates/room.html`).
- **State:** in memory, single worker (README warns about this explicitly).

### C.2 Game implementations and reusable components (Verified)

- `games/base.py` defines `BaseGame` with `start`, `handle_event(sid, event, data)`, `handle_disconnect`, **`handle_chat` (returns True if the game consumed the message)** and `state_for(sid)`. A generic `game_event` passthrough means "a new game is a new file".
- Three games:
  - **Doodle** (draw & guess): hints revealed at 60% and 30% of the round timer; points by guess speed.
  - **Quiz Show.**
  - **Word Bomb.**
- **Lesson (Recommended):** intercept guesses **server-side in the chat pipeline**. A correct guess is never broadcast, so the word cannot leak. This is adopted for Draw & Guess ([GAME_CATALOG.md](GAME_CATALOG.md)).
- **Risk (Verified):**
  - Doodle appends every incoming stroke unvalidated and unbounded to `self.strokes` and re-broadcasts it (`games/drawing.py` L90–94), which is a memory and broadcast amplification vector.
  - A GIF upload endpoint accepts files up to 5 MB, checked only by `content_type` or extension, and writes them to disk (`main.py` L43, L59–75).

### C.3 Room management (Verified)

- 5-letter codes from 24 letters (`O` and `I` removed) using Python's non-cryptographic `random` (`room_manager.py` L16, L102). Host role, lobby/playing/ended states, `empty_since` cleanup.
- Identity is the Socket.IO `sid`, so a page refresh creates a new identity. The README lists "no reconnect-with-state-restore" as a known limitation.

### C.4 Content sources (Verified, relevant to licensing)

- Questions and words are fetched at runtime from **Open Trivia DB** (CC BY-SA 4.0), **The Trivia API** (CC BY-NC 4.0; commercial use requires a paid plan), Datamuse and `random-word-api.herokuapp.com`.
- GIFs are hotlinked from Giphy. Google Fonts used: Fredoka, Work Sans and JetBrains Mono.
- **Lesson:** Quiz Battle and Draw & Guess content needs a licensed or original **Persian and English** corpus (Open Question Q-07).

### C.5 Licensing (Verified)

No `LICENSE` file, and the GitHub API license is `null`: all rights reserved. Concepts only; no reuse.

---

## D. Plato catalog — product research (Verified from <https://platoapp.com/en/games> and category pages)

> Product research only. patriki will not copy Plato's names, artwork, copy text, visual identity or brand. The text below paraphrases observations.

### D.1 Catalog and categories (Verified)

The page title advertises "50+ Multiplayer Games". The page lists **56 games plus "Voice"** (social voice chat), with category filter pills **All · Arcade · Board · Card · Social · Sports · Word**:

| Category | Titles listed (count) |
|---|---|
| Board (19) | Match It, Ludo, Dice Party, Bingo, 4 in a Row, Dominoes, Backgammon, Bankroll, Chess, Sea Battle, Bloko, Mancala, Dots & Boxes, Checkers, Minesweepers, Reversi, Conquest, Legions, Go |
| Card (11) | Ocho ("UNO®-style"), Poker, Cribbage, Gin Rummy, Go Fish, Spades, Bullsh!t, Truco, Old Zombie, Big Two, Hearts |
| Sports (10) | Pool, Bowling, Mini Golf, Table Soccer, Carrom, Disc-O, Archery, Darts, Basketball, Cup Pong |
| Social (9) | Bingo, Voice, Werewolf, Draw Together, The Island, Rock Card, Dungeon Tales, Conspiracy, Deep Thots |
| Arcade (7) | Bubble Bay, Match Monsters, Brawlbots, Bounce, Plox, Blitz League, Skeeball |
| Word (2) | Wordbox, Literati |

Bingo appears in both Board and Social.

### D.2 Social mechanics and retention features (Verified from editorial copy, paraphrased)

- **Positioning:** games as a *social toolkit*, a reason to talk; "the connection is the point".
- **Invites by link:** drop a game link into a chat to start a rivalry.
- **Chat integrated into the game screen** for banter during play.
- **Two tempos:**
  - real-time presence for card and arcade games;
  - **asynchronous "correspondence" play** for board and word games: make a move, return hours later.
- **Large lobbies:** Bingo up to 15 players and a 16-player Werewolf village; "no one sits on the bench".
- **Co-op:** Dungeon Tales for a party of four friends.
- **Stats and a ranking system** described as a "career", plus "league night" social rituals.
- **Monetization stance:** cosmetics only ("money buys style, not skill"), no ads, no energy or daily-login grind, and a "fair shuffle" claim.
- **Cross-platform play** across Android and iPhone is presented as a core value.
- **Discovery:** category filters plus curated "moods" (low-pressure hang, ice breaker, deep dive).

### D.3 Implications for patriki (Recommended)

1. **Asynchronous turn-based play** is a major retention driver for board games. The architecture must support long-lived sessions, durable state and push notifications from the start ([HYBRID_NETWORKING.md §5](HYBRID_NETWORKING.md#5-online-mode), [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md)), even though the feature ships after the MVP.
2. **In-game chat, rematch and invite-by-link/code/QR** are MVP-level social features.
3. **Party games must scale beyond four players.** Draw & Guess targets 3–12 players (12 is an assumption pending load tests).
4. **Fairness must be visible:** server-side RNG with commit-reveal seeds for dice ([GAME_SDK.md §6](GAME_SDK.md#6-determinism-and-randomness)).
5. **patriki's own identity:**
   - culturally resonant game choices for Persian players. A future candidate is the Iranian trick-taking game *Hokm* (**Assumption:** high popularity; validate with user research);
   - its own categories and visual language ([UI_GUIDELINES.md](UI_GUIDELINES.md)).
