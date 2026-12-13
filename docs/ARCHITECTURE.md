# patriki Architecture

> For current account, room, queue, database and socket behavior, see the [0.4.0 online contract](ONLINE_PLATFORM.md) and [qualification report](releases/PATRIKI_0.4.0_FINAL_RELEASE_REPORT.md). The earlier phase descriptions below are historical.

| | |
|---|---|
| **Status** | Phase 0 — finalized for Phase 1 |
| **Related** | [TECH_STACK_DECISIONS.md](TECH_STACK_DECISIONS.md) (D-xx decisions), [adr/](adr/README.md) (decision records), [GAME_SDK.md](GAME_SDK.md), [HYBRID_NETWORKING.md](HYBRID_NETWORKING.md), [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) |

> **Labels:** **Verified** · **Recommended** · **Assumption** · **Open Question** · **Risk**.

---

## 1. Architectural principles

1. **Rules are written once.** Each game's deterministic TypeScript engine runs unchanged on the server (online), on the LAN host device and on the local device (offline). There are no per-mode rule copies.
2. **One UI codebase.** A single React application is wrapped by Tauri (desktop) and Capacitor (Android) and also runs in a browser. Platform differences sit behind a `PlatformServices` port.
3. **Authority is explicit.** Every session has exactly one authority (server, LAN host or local device). Clients send *intents*; authorities validate, apply and publish ordered events.
4. **Identity is never taken from payloads.** The authority derives the acting player from the authenticated connection.
5. **Verified competition is online-only.** Ratings and leaderboards accept only server-authoritative results.
6. **PostgreSQL is the source of truth; Redis is reconstructable.**
7. **A modular monolith before microservices.** One NestJS deployable with strict module boundaries.
8. **No speculative abstractions.** A package or port exists only if at least two consumers or platforms need it, or if it isolates a platform difference.
9. **RTL and LTR are both first-class.** Logical layout everywhere; direction-neutral game boards.
10. **Least privilege everywhere:** Tauri capabilities, Android permissions, CI tokens and database roles.

## 2. System context

```mermaid
flowchart TB
    player(["Player"])
    subgraph devices["Player devices"]
        desktop["patriki Desktop (Tauri 2: Windows, macOS, Linux)"]
        android["patriki Android (Capacitor)"]
        browser["patriki Web (browser, dev and optional public target)"]
    end
    server["patriki Online Platform (NestJS + Socket.IO)"]
    pg[("PostgreSQL 18")]
    redis[("Redis 8")]
    mail["Email delivery boundary (provider not selected)"]
    push["Push provider (future, Q-08)"]
    lan["Local network (LAN host device)"]

    player --> desktop
    player --> android
    player --> browser
    desktop -->|"HTTPS REST and WSS Socket.IO"| server
    android -->|"HTTPS REST and WSS Socket.IO"| server
    browser -->|"HTTPS REST and WSS Socket.IO"| server
    desktop <-->|"LAN WebSocket and mDNS"| lan
    android <-->|"LAN WebSocket and NSD"| lan
    server --> pg
    server --> redis
    server --> mail
    server -.-> push
```

## 3. Container view

```mermaid
flowchart TB
    subgraph client["Client application (apps/web inside a shell)"]
        ui["React screens and game renderers"]
        stores["Zustand stores and TanStack Query"]
        sc["Session client (packages/net)"]
        auth_local["Local authority (offline) and LAN host authority (packages/net + game-sdk)"]
        ai["AI workers (Web Workers)"]
        platform["PlatformServices port"]
        store_local[("LocalStore: IndexedDB or SQLite")]
    end
    subgraph shell["Native shell"]
        tauri["Tauri Rust: LAN socket, mDNS, keychain, updater"]
        cap["Capacitor Kotlin: LAN socket, NSD, Keystore, lifecycle"]
    end
    subgraph backend["apps/server (NestJS modular monolith)"]
        rest["REST controllers (/v1)"]
        gw["Socket.IO gateways"]
        authority["Session authority (game-sdk runtime)"]
        modules["Domain modules"]
        jobs["Timers and jobs"]
    end
    ui --> stores --> sc
    sc --> platform
    auth_local --> ai
    sc --> auth_local
    platform --> tauri
    platform --> cap
    platform --> store_local
    sc -->|"Socket.IO"| gw
    stores -->|"REST"| rest
    gw --> authority --> modules
    jobs --> authority
    modules --> pgdb[("PostgreSQL")]
    modules --> rds[("Redis")]
```

## 4. Client architecture

| Layer | Contents | May depend on |
|---|---|---|
| Screens and routes | Home, Play hub, Lobby/Room, Game screen, Friends, Profile, Settings, History | Feature hooks, `ui`, `i18n` |
| Game renderers | Per-game React/SVG/Canvas components (later Phaser) loaded lazily from `games/*/renderer` | `ui`, `game-sdk` types, the game's own view types |
| Feature state | Zustand slices (settings, connection, active session view), TanStack Query hooks (REST) | `net`, `protocol` |
| Session client | Sends intents, tracks `seq`, applies events, resync, pending-action UI state | `protocol`, `game-sdk` |
| Authorities on device | `LocalAuthority` (offline) and `LanHostAuthority` (LAN host); both wrap the `game-sdk` session runtime | `game-sdk`, `protocol`, game engines |
| Transports | `SocketIoTransport` (online), `LanClientTransport` (driver-based), `LoopbackTransport` (in-process) | `protocol` |
| Platform services | Secure storage, LocalStore, LAN driver, discovery, lifecycle, network status, haptics, share/QR, deep links | Shell APIs (Tauri/Capacitor/browser) |

**Recommended:** the platform adapter is chosen **at build time** through a Vite alias (`@patriki/platform-impl` → `platform`, `platform-tauri` or `platform-capacitor`), so each bundle contains only its own native bridge.

## 5. Server architecture (NestJS modular monolith)

| Module | Responsibility | Owns data | Emits / consumes domain events |
|---|---|---|---|
| `auth` | Registration, login, refresh rotation, logout, password reset, socket handshake verification | `User` credentials, `AuthSession` | emits `user.registered` |
| `users` | Profiles, settings, avatar metadata | `UserProfile`, `UserSettings` | — |
| `social` | Friend requests, friendships, blocks | `FriendRequest`, `Friendship`, `BlockedUser` | emits `block.created` (rooms/chat react) |
| `presence` | Online status, last seen, current activity (Redis) | Redis presence keys | consumes connect/disconnect |
| `rooms` | Public/private rooms, room codes, membership, invitations, rematch | `Room`, `RoomMember`, `Invitation` | emits `room.started` |
| `matchmaking` | Quick-match queues per game and pool | Redis queues | emits `match.found` |
| `sessions` | **Session authority**: runs the `game-sdk` runtime, validates actions, clocks, timeouts, persistence | `GameSession`, `GamePlayer`, `GameAction` | emits `session.finished` |
| `ratings` | Glicko-2 updates, leaderboards | `Rating`, `RatingHistory` | consumes `session.finished` |
| `history` | Match history queries, replay export | `MatchResult` (read), views | consumes `session.finished` |
| `chat` | Room/session chat, filters, rate limits | `ChatMessage` | consumes `block.created` |
| `moderation` | Reports, moderation actions, audit log | `Report`, `ModerationAction`, `AuditLog` | — |
| `progression` (Phase 5) | XP, achievements | `XpLedger`, `UserAchievement` | consumes `session.finished` |
| `notifications` (Phase 5) | In-app and push notifications | `Notification`, `DeviceToken` | consumes many |
| `catalog` | Enabled games, engine versions, minimum client version | `Game` | — |
| Infrastructure | `prisma`, `redis`, `config`, `logger`, `rate-limit`, `health` | — | — |

- **Recommended:** cross-module side effects use **in-process domain events** (for example the NestJS event emitter) instead of module-to-module calls in both directions. This removes the classic NestJS `forwardRef` circularity.
- **Recommended:** side effects that must survive crashes (rating updates, achievements) are written in the same database transaction as the match result. An **outbox table** is added when external side effects (push, email) appear in Phase 5.
- Proposed `services/matchmaking`, `services/room-manager`, `services/chat`, `services/ranking` and `services/notifications` become **modules** of `apps/server` (see §7).

## 6. Deployment topology (target for public launch)

```mermaid
flowchart LR
    clients["Desktop, Android, Web clients"] -->|"TLS 443"| lb["Reverse proxy or load balancer (sticky sessions for polling)"]
    lb --> s1["apps/server instance 1"]
    lb --> s2["apps/server instance N"]
    s1 <--> r[("Redis 8: adapter streams, presence, queues, session cache")]
    s2 <--> r
    s1 --> p[("PostgreSQL 18 primary + PITR backups")]
    s2 --> p
    s1 -.-> obj[("Object storage for avatars (future)")]
    cdn["Static hosting or CDN for the web build (optional)"] --> clients
```

- **MVP:** one server instance is enough. The design (stateless authority with Redis cache and PostgreSQL log; [HYBRID_NETWORKING.md §5.4](HYBRID_NETWORKING.md#54-horizontal-scaling-without-sticky-authority)) allows N instances without code changes.
- **Open Question Q-08:** hosting region and provider, which depend on the target audience geography.

---

## 7. Monorepo structure — evaluation of the proposal

| Proposed path | Verdict | Reason |
|---|---|---|
| `apps/web` | **Keep** as *the* React application (browser target included) | The single UI codebase; desktop and mobile shells consume its build |
| `apps/desktop` | **Keep** (Tauri shell: `src-tauri/`) | Native Rust code for LAN, mDNS, keychain and updater; no UI code |
| `apps/mobile` | **Keep** (Capacitor shell: `android/`, `capacitor.config.ts`) | Native Kotlin plugin code; no UI code |
| `apps/server` | **Keep** | NestJS modular monolith including `prisma/` |
| `packages/ui` + `packages/design-system` | **Merge into `packages/ui`** | Tokens and components change together; two packages would create churn and cycles |
| `packages/game-sdk` | **Keep** | Contracts + session runtime shared by server, LAN host and offline |
| `packages/game-engines` | **Drop** | Engines live inside each `games/<id>` package (cohesion; versioned with the game) |
| `packages/game-renderers` | **Drop** | Renderers live in `games/<id>/src/renderer` (lazy-loaded subpath export) |
| `packages/ai-engine` | **Defer** | Generic search helpers start in `game-sdk/ai` once two games share them (Phase 2) |
| `packages/shared-types` | **Replace with `packages/protocol`** | Wire contracts as zod schemas with inferred types; avoids a "types junk drawer" |
| `packages/shared-utils` | **Drop** (do not create up front) | Utilities belong to their owning package; extract only on proven reuse |
| `packages/api-client` | **Fold into `packages/net`** (transports, session client) + `apps/web/src/api` (Query hooks) | The socket/session client is shared with tests and bots; REST hooks are app-specific |
| `packages/auth` | **Drop** | Server auth is the `auth` module; client token handling sits in the platform/net layers; shared shapes in `protocol` |
| `packages/localization` | **Keep as `packages/i18n`** | Shared by client and server (notifications); formatters for digits and dates |
| `games/chess`, `backgammon`, `draw-and-guess` | **Keep** | — |
| `games/connect-four` | **Keep folder; public name "Four in a Row"** | Trademark caution ([GAME_CATALOG.md](GAME_CATALOG.md)); Open Question Q-05 on renaming the id |
| `games/quiz-battle` | **Defer** | Content licensing and authoring first (Q-07) |
| `services/*` | **Drop as deployables → NestJS modules** | Premature microservices add network, consistency and ops cost with no current scaling need |
| `infrastructure/docker` | **Keep** | Dev compose (PostgreSQL, Redis) and server Dockerfile |
| `infrastructure/database`, `infrastructure/redis` | **Fold into `infrastructure/docker`** (configs) and `apps/server/prisma` (schema, migrations) | No standalone content to justify directories |
| `infrastructure/deployment` | **Defer to Phase 6** | Hosting is not chosen yet (Q-08) |
| `docs/`, `scripts/`, `tests/`, `.github/` | **Keep**; `scripts/` is named `tools/` | `tests/` holds cross-app e2e and load tests; unit tests sit beside code |
| *(new)* `packages/net` | **Add** | Transports, session client, LAN host authority |
| *(new)* `packages/platform`, `platform-tauri`, `platform-capacitor` | **Add** | Isolates genuine platform differences (secure storage, LAN, storage, lifecycle) |
| *(new)* `packages/config` | **Add** (tooling only) | Shared `tsconfig`, ESLint and Vitest presets |

### 7.1 Final structure

```text
patriki/
├── apps/
│   ├── web/                    React 19 + Vite 8 application (all UI), browser target
│   ├── desktop/                Tauri 2 shell (src-tauri: Rust LAN host, mDNS, keychain, updater)
│   ├── mobile/                 Capacitor shell (android/: Kotlin LAN + secure-storage plugins)
│   └── server/                 NestJS 12 modular monolith (src/modules/*, prisma/)
├── packages/
│   ├── game-sdk/               Contracts, session runtime, RNG, serialization, AI worker host, test kit
│   ├── protocol/               Zod schemas: REST DTOs, socket events, LAN envelope, error codes, versions
│   ├── net/                    Transports (Socket.IO, LAN, loopback), session client, LAN host authority
│   ├── ui/                     Design tokens, Tailwind preset, shadcn-based components, icons
│   ├── i18n/                   fa/en resources, i18next + ICU setup, number/date formatters
│   ├── platform/               PlatformServices interface + browser adapter
│   ├── platform-tauri/         Tauri adapter (JS side of Rust commands and plugins)
│   ├── platform-capacitor/     Capacitor adapter (JS side of Kotlin plugins)
│   └── config/                 Shared tsconfig / eslint / vitest presets (tooling only)
├── games/
│   ├── connect-four/           Public name "Four in a Row" (engine, ai, renderer, i18n, manifest)
│   ├── chess/
│   ├── backgammon/
│   └── draw-and-guess/
├── infrastructure/
│   └── docker/                 compose.dev.yml, server Dockerfile, service configs
├── tests/
│   ├── e2e/                    Playwright (web), WebdriverIO (desktop), later Android
│   └── load/                   Socket.IO load scenarios (Phase 3+)
├── tools/                      Repo scripts: dependency rules, license policy, i18n key check
├── docs/
└── .github/                    Workflows, CODEOWNERS, templates
```

Each `games/<id>` package exposes subpath entrypoints, so the server never loads UI code:

```text
@patriki/game-<id>/manifest   metadata + config schema (no heavy deps)
@patriki/game-<id>/engine     rules + serializer (pure TS; server-safe)
@patriki/game-<id>/ai         AI factory (client workers; optional server bots)
@patriki/game-<id>/renderer   React/SVG/Canvas (or Phaser) renderer — client only
@patriki/game-<id>/i18n       fa/en strings for the game
```

### 7.2 Package introduction schedule

| Package | Introduced | Justification at that time |
|---|---|---|
| `config`, `game-sdk`, `protocol`, `ui`, `i18n`, `platform*`, `games/connect-four`, all four `apps/*` skeletons | Phase 1 | Needed for the walking skeleton and spikes |
| `net` (transport interface + loopback) | Phase 1 | Offline vertical slice uses the same session client as LAN and online |
| `net` LAN transports; `games/chess` | Phase 2 | LAN MVP and second engine |
| `game-sdk/ai` shared search | Phase 2 | Second AI game (chess + Four in a Row) |
| `tests/load`, server modules beyond the skeleton | Phase 3 | Online core |
| `games/backgammon`, `games/draw-and-guess` | Phase 4 | — |
| `progression`, `notifications` modules | Phase 5 | Social expansion |
| `infrastructure/deployment` | Phase 6 | Hosting chosen |
| Phaser dependency | First arcade game | D-21 |

### 7.3 Responsibilities and dependency boundaries per directory

| Directory | Responsibility | May depend on | Must not depend on | Introduced |
|---|---|---|---|---|
| `apps/web` | All UI: routes, screens, feature state, game registry, wiring of platform adapters | `ui`, `i18n`, `net`, `protocol`, `game-sdk`, `games/*` (all entries), one `platform-*` adapter (build-time alias) | `apps/server`, native shell code | Phase 1 |
| `apps/desktop` | Tauri shell; Rust commands for LAN host, mDNS, keychain, updater; capabilities and CSP | `apps/web/dist` (build artifact), Rust crates | TypeScript packages (no UI code here) | Phase 1 |
| `apps/mobile` | Capacitor shell; Kotlin plugins for LAN and secure storage; Android manifest and permissions | `apps/web/dist` (build artifact), Android libraries | TypeScript packages (no UI code here) | Phase 1 |
| `apps/server` | NestJS modular monolith: REST, gateways, session authority, persistence, jobs | `protocol`, `game-sdk`, `games/*` (`/manifest`, `/engine`, optional `/ai`), `i18n` | `ui`, `net`, `platform*`, any `/renderer` entry | Phase 1 (skeleton) |
| `packages/game-sdk` | Contracts, session runtime, RNG, serialization, conformance kit | Nothing internal (leaf); `@standard-schema/spec` types; `@noble/*` for RNG | Everything else | Phase 1 |
| `packages/protocol` | Zod schemas for REST, socket and LAN messages; error codes; protocol version | Nothing internal (leaf); zod | Everything else | Phase 1 |
| `packages/net` | Transports (Socket.IO, LAN via driver interface, loopback), session client, local and LAN-host authorities | `game-sdk`, `protocol` | `platform*`, `ui`, apps | Phase 1 (loopback), Phase 2 (LAN), Phase 3 (Socket.IO) |
| `packages/ui` | Design tokens, Tailwind preset, shadcn-based primitives, board primitives | Nothing internal (leaf); React, Radix | `i18n` resources, `net`, games, apps | Phase 1 |
| `packages/i18n` | `fa`/`en` resources, i18next + ICU setup, formatters, Persian normalization | Nothing internal (leaf) | Everything else | Phase 1 |
| `packages/platform` | `PlatformServices` interfaces + browser adapter | `net` (driver interfaces only) | `ui`, apps, games | Phase 1 |
| `packages/platform-tauri` / `platform-capacitor` | JavaScript side of native commands and plugins | `platform`, `net` (types), `@tauri-apps/*` or `@capacitor/*` | `ui`, apps, games, each other | Phase 1 |
| `packages/config` | Shared `tsconfig`, ESLint, Vitest presets | — | Runtime code | Phase 1 |
| `games/<id>` | One game: engine, AI, renderer, strings, manifest | `game-sdk`; `ui` and `i18n` from the renderer and i18n entries only | Apps, `net`, `platform*`, other games; the engine entry must not import `ui` | Per game phase |
| `infrastructure/docker` | Local services and the server image | — | — | Phase 1 |
| `tests/e2e`, `tests/load` | Cross-application end-to-end and load tests | Apps through their public interfaces; `net` and `protocol` for bot clients | Internal modules of apps | Phase 1 / Phase 3 |
| `tools/` | Repository scripts (registry generation, dependency rules, license policy, documentation checks) | Node built-ins | Runtime packages | Phase 0 (docs check), Phase 1 |

## 8. Dependency boundaries

```mermaid
flowchart BT
    sdk["packages/game-sdk"]
    protocol["packages/protocol"]
    i18n["packages/i18n"]
    ui["packages/ui"]
    net["packages/net"]
    platform["packages/platform"]
    ptauri["packages/platform-tauri"]
    pcap["packages/platform-capacitor"]
    games["games/*"]
    web["apps/web"]
    server["apps/server"]
    desktop["apps/desktop"]
    mobile["apps/mobile"]

    net --> sdk
    net --> protocol
    games --> sdk
    games -->|"renderer entry only"| ui
    games -->|"i18n entry only"| i18n
    platform --> net
    ptauri --> platform
    pcap --> platform
    web --> net
    web --> ui
    web --> i18n
    web --> games
    web --> ptauri
    web --> pcap
    server --> protocol
    server --> sdk
    server -->|"manifest and engine entries only"| games
    server --> i18n
    desktop -.->|"build artifact only"| web
    mobile -.->|"build artifact only"| web
```

Arrows point from the importing package to the imported package.

### 8.1 Rules (enforced by `dependency-cruiser` in CI — D-27)

1. `game-sdk`, `protocol`, `i18n` and `ui` are **leaves**: they import no internal package. `ui` receives direction and labels from the app and never imports `i18n` resources.
2. `games/*/src/engine/**` may import **only** `game-sdk` (and its own files). It must not use DOM, timers, `Date.now()`, `Math.random()`, `crypto.getRandomValues` or locale-dependent APIs. This is enforced additionally by ESLint `no-restricted-globals` and `no-restricted-syntax` for determinism.
3. `games/*` never import `apps/*`, `net`, `platform*`, or another game.
4. `net` never imports `platform*`. It defines driver interfaces (`LanSocketDriver`, `DiscoveryDriver`) that platform adapters implement.
5. `apps/server` imports only the `/manifest` and `/engine` (and optionally `/ai`) entries of games, never `/renderer`.
6. `apps/desktop` and `apps/mobile` contain no TypeScript UI code; they consume `apps/web/dist`.
7. Server modules communicate through public module services or domain events; there are no deep imports into another module's internals.

### 8.2 Circular dependency risks and their resolution

| Risk | Resolution |
|---|---|
| `protocol` ↔ `game-sdk` (envelope types vs. game types) | Both are leaves. Shared envelope generics live in `protocol` with `unknown` payloads; game-specific schemas come from each `GameDefinition` at runtime |
| `net` ↔ `platform` (LAN sockets are native) | Driver interfaces live in `net`; platform adapters depend on `net` one-way |
| `ui` ↔ `i18n` | `ui` is translation-agnostic (props for labels); `apps/web` wires i18n |
| `games` ↔ `ui` ↔ `apps/web` registry | The game registry is a generated file in `apps/web`; games never import the app |
| NestJS modules (`rooms` ↔ `sessions` ↔ `matchmaking` ↔ `chat`) | Domain events + one-directional service dependencies; `forwardRef` is banned by lint |
| `apps/web` ↔ platform adapters | Adapters are selected by a build-time alias; adapters never import app code |

## 9. Cross-cutting concerns

| Concern | Approach |
|---|---|
| Versioning | `protocolVersion` negotiated at handshake; `minClientVersion` per platform from `catalog`; per-game `engineVersion` (semver) stored on sessions and replays |
| Errors | Stable error codes (`AUTH_INVALID`, `ROOM_FULL`, `ACTION_REJECTED:not_your_turn`, …) defined in `protocol`; localized on the client |
| Time | Authorities provide `now`. Clients estimate server clock offset (NTP-style ping samples) only for display |
| Config | Typed environment config validated at boot (zod); no secrets in client bundles |
| Logging and observability | Structured JSON logs (pino) with redaction of tokens and PII; request/session correlation IDs; metrics and tracing (OpenTelemetry) from Phase 3; crash reporting provider pending Q-08 |
| Privacy | Analytics opt-in; data retention per [DATABASE_SCHEMA.md §5](DATABASE_SCHEMA.md#5-data-retention) |
| Feature flags | Simple server-driven flags in `catalog` (per game and feature); no third-party service in the MVP |
| Accessibility | WCAG 2.2 AA target ([UI_GUIDELINES.md](UI_GUIDELINES.md)) |

## 10. iOS compatibility (future, kept possible)

- **Already compatible:** Capacitor supports iOS (Capacitor 9 requires iOS 16+ and Xcode 27 — **Verified**), so the React app, `game-sdk`, `net` and `protocol` are platform-neutral.
- **iOS-specific work later:**
  - a Swift LAN plugin (`NWListener`/`NWBrowser` with Bonjour; the Local Network permission with `NSLocalNetworkUsageDescription`/`NSBonjourServices`);
  - Keychain storage;
  - background suspension, so LAN hosting is foreground-only;
  - Sign in with Apple if other social logins are offered (App Store rule — **Assumption**, verify against current guidelines);
  - the SQLite `LocalStore` adapter (IndexedDB eviction risk).
- **Rule:** no Android-only assumptions in `net` or `platform` interfaces.

## 11. Social platform architecture

### 11.1 MVP vs future

| Capability | Release | Server module | Persistent data | Realtime channel | Notes |
|---|---|---|---|---|---|
| Authentication | MVP (Phase 3) | `auth` | `User`, `AuthSession`, `VerificationToken` | Handshake auth; revocation fan-out | Argon2id, rotating refresh tokens ([DATABASE_SCHEMA.md §7](DATABASE_SCHEMA.md#7-authentication-and-backend-security)) |
| User profiles | MVP | `users` | `UserProfile`, `UserSettings` | — | Display name, avatar, ratings summary |
| Friend requests and lists | MVP | `social` | `FriendRequest`, `Friendship` | `user:{id}` notifications | Privacy setting controls who may send requests |
| Online status | MVP (basic) → richer in Phase 5 | `presence` | Redis keys (+ `lastSeenAt`) | Presence updates to friends only | Block-aware; hidden if the user disables it |
| Public rooms | MVP | `rooms` | `Room`, `RoomMember` | `room:{id}` | Listed by game and region |
| Private rooms and room codes | MVP | `rooms` | `Room.code` (partial unique) | `room:{id}` | 6-character CSPRNG codes; membership checks |
| Invitations | MVP (in-app, link, QR) → push in Phase 5 | `rooms` (+ `notifications`) | `Invitation` | `user:{id}` | Expire after 10 min |
| Text chat | MVP (room and session) → DMs later | `chat` | `ChatMessage` | `room:{id}`, `session:{id}` | Filters, rate limits, report; Draw & Guess interception hook |
| Quick matchmaking | MVP | `matchmaking` | Redis queues | `user:{id}` (`match.found`) | Rating windows widen over time; blocked pairs excluded |
| Game history | MVP | `history` | `MatchResult`, `GamePlayer` (view) | — | Online verified history; offline and LAN stays local |
| Rematch | MVP | `rooms` + `sessions` | New `GameSession` (`source = rematch`) | `session:{id}` | Seats swapped |
| Ratings | MVP (1v1 games) | `ratings` | `Rating`, `RatingHistory` | `session.ended` payload | Glicko-2; rated queues only |
| Leaderboards | MVP (basic, per pool) → seasonal later | `ratings` | `Rating` + Redis cache | — | Minimum games and RD thresholds |
| User blocking | MVP | `social` | `BlockedUser` | Enforced in presence, chat, invites, matchmaking | Required before chat ships |
| User reporting | MVP | `moderation` | `Report` | — | Evidence snapshot stored with the report |
| Moderation | MVP (sanctions via admin API) → console in Phase 4 | `moderation` | `ModerationAction`, `AuditLog` | Revocation and mute fan-out | Roles `moderator`/`admin` |
| Replay | Phase 5 (viewer and sharing) | `history` | `GameAction`, keyframes | — | Verified replays only for online sessions |
| Spectator mode | Phase 5 | `sessions` | — | `session:{id}:spectators` | Delay for hidden-information games |
| Achievements | Phase 5 | `progression` | `Achievement`, `UserAchievement` | `user:{id}` | Consumes `session.finished` |
| XP and progression | Phase 5 | `progression` | `XpLedger`, `UserProfile.level/xp` | — | Only from online sessions (anti-farming) |
| Asynchronous (correspondence) play | Phase 5 | `sessions` + `notifications` | `GameSession.clock` (mode `correspondence`) | Push + `user:{id}` | Plato-style retention driver ([REFERENCE_PROJECTS.md §D.3](REFERENCE_PROJECTS.md#d3-implications-for-patriki-recommended)) |
| Tournaments | Future (post-beta) | `tournaments` (new) | Tournament tables (reserved) | `tournament:{id}` | Swiss and knockout |

### 11.2 Capabilities that must exist from the start

These are cheap to include in the initial database and service design and expensive to retrofit:

1. **`AuthSession` with refresh-token families, plus `User.role` and `User.status`.** Moderation and sanctions need them from the first online release.
2. **Block relationships enforced in every social surface** (presence, chat, invites, matchmaking) from the first release that has any of these surfaces.
3. **`Report`, `ModerationAction` and `AuditLog` ship together with chat.** Chat is not released without reporting and blocking.
4. **Session records carry `engineVersion`, `stateVersion`, `seedCommitment`/`seed`, `config` and `clock`.** These enable replays, fairness proofs and later async play without schema rewrites.
5. **The append-only `GameAction` log with `(sessionId, seq)` and `(sessionId, actionId)` keys.** It provides ordering, idempotency, recovery and replays.
6. **`RatingHistory` next to `Rating`**, for audit and rollback after abuse investigations.
7. **Per-viewer event filtering and spectator channels** in the runtime and gateway, even before spectator UI exists.
8. **Domain events (`session.finished`, `block.created`, `user.registered`).** Progression, notifications and achievements plug in later without changing the `sessions` module.
9. **Privacy settings** (presence visibility, friend-request policy, spectating) and **locale** in `UserSettings`, so server-side notifications and presence respect them from the start.
10. **Idempotency keys and ledgers** (`XpLedger.sourceKey`, `MatchResult.sessionId`). Retries and replays of jobs are safe by design.

## 12. Quality attributes and targets

These targets make the architecture testable. All numeric values are **Assumptions** until Phase 1 measurements and the hosting decision (Q-08).

| Attribute | Target | How it is ensured | Verified by |
|---|---|---|---|
| Correctness of rules | Identical state hashes for the same action log under every authority | Pure engines, shared runtime (D-29) | Authority-independence test; conformance kit |
| Fairness | Unpredictable but verifiable randomness; no hidden-information leaks | ChaCha20 + commit–reveal (D-31); per-viewer projections | Leak tests; commit–reveal verification test |
| Integrity of rankings | Ratings change only through server finalization | D-20, S-C2 controls | Architecture test; idempotent finalization test |
| Responsiveness | Online action round-trip p95 < 150 ms in-region; board input feedback < 50 ms | Stateless authority, small payloads, SVG rendering | Load tests; UI performance budgets ([TESTING_STRATEGY.md §6](TESTING_STRATEGY.md#6-performance-budgets-initial-assumption)) |
| Availability | Single-instance MVP; zero lost matches on instance crash from Phase 3 | PostgreSQL log + Redis rebuild (D-30) | Chaos test (kill an instance mid-session) |
| Scalability | Horizontal scale of the server without sticky authority | D-30, Redis Streams adapter | SP-07 and Phase 3 load tests |
| Resilience to mobile networks | Resume after background or network change without lost or duplicated actions | `seq` resume, `actionId` idempotency, server clocks | SP-06; reconnection e2e tests |
| Security | No open Critical/High findings at release | [SECURITY.md](SECURITY.md) controls; SDL gates | Release gate ([TESTING_STRATEGY.md §8](TESTING_STRATEGY.md#8-release-quality-gates)) |
| Privacy | Minimal personal data; classified retention | P0–P2 classification ([DATABASE_SCHEMA.md §1](DATABASE_SCHEMA.md#1-conventions-recommended)) | Retention jobs; privacy review (Q-13) |
| Accessibility | WCAG 2.2 AA | Tokens with verified contrast, keyboard play, screen-reader labels | Automated checks + manual screen-reader pass |
| Localizability | 100% key parity `fa`/`en`; correct RTL | Logical CSS, i18n checks | CI key check; visual snapshots in both directions |
| Portability | Same UI on Windows, macOS, Linux, Android; iOS possible | D-04 single app; platform ports | Per-platform smoke tests; support-status vocabulary |
| Maintainability | No dependency-rule violations; one engine per game | D-27 rules; package introduction schedule | `dependency-cruiser` gate |

## Phase 1 implementation status

What was built differs from this design in recorded, reversible ways ([DECISION_LOG.md](phase-1/DECISION_LOG.md)):

- **Platform adapters** live in one package, `@patriki/platform`, with `./tauri` and `./capacitor` entries, and the web app picks one at runtime instead of through a build-time alias (P1-03, P1-13).
- **The server uses the shared authority core**: `apps/server` imports `@patriki/net/authority` (only that entry), so the online server, the LAN host and the offline device run the same `SessionHost` (P1-10). The §7.3 row for `apps/server` is read with this exception.
- **Boundaries are enforced** by `.dependency-cruiser.cjs` (`pnpm deps:check`): the rules of §8.1 plus "apps reach games only through the generated registries" and "the server uses only the authority entry of net".
- **One server instance per session** in Phase 1: the Redis Streams adapter is wired, but session ownership across instances is future work (P1-25, [SP-07](spikes/SP-07.md)).

## Registered identity in Phase 1

Q-06 is closed. The server auth module owns email/password credentials, recovery and device sessions. The browser UI uses the same-origin account API; room guards and the gateway consume the same registered identity, not client-supplied player IDs. Offline and LAN authority do not depend on an account. See [the implemented contract and sequence of checks](phase-1/EMAIL_ACCOUNTS.md). Production activation and native storage are distinct release gates, not an open choice of login method.

## Windows release checkpoint

The Windows-first edition keeps the same React app and rules. `PlatformServices.accounts` is optional; only the controlled Windows account build provides it. The installed offline edition does not contact a local test service. See the [release architecture boundary](adr/ADR-0002-single-react-application-for-all-platforms.md#windows-qualification-addendum).
