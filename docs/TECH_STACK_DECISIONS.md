# Technology Stack Validation and Decisions

| | |
|---|---|
| **Status** | Phase 0: decisions recorded; validation tests scheduled for Phase 1 |
| **Verified on** | 2026-12-09/10 against primary sources listed in [SOURCES.md](SOURCES.md). `S-xx` identifiers below refer to that register |
| **Rule** | The confirmed product stack is **not** replaced. Conflicts and risks are documented with mitigations. Additions are labeled as additions |

> **Labels:** **Verified** · **Recommended** · **Assumption** · **Open Question** · **Risk** ([conventions](PROJECT_PLAN.md#label-conventions)).

---

## 1. Version baseline (Verified 2026-12-09)

| Component | Pin for Phase 1 | Evidence | Notes |
|---|---|---|---|
| Node.js | **24 LTS (≥ 24.15.0)**; Node 26 as a non-blocking CI canary | Node 24: maintenance since 2026-10-20, end-of-life 2028-04-30. Node 26: LTS since 2026-10-28, end-of-life 2029-04-30 (S-31). The audit machine has v24.16.0 | Capacitor CLI 9 requires Node ≥ 24 (S-07). Corepack is not distributed from Node 25 (S-32), so pnpm is pinned through `packageManager` and installed by `pnpm/action-setup` in CI |
| pnpm | **12.28.0** via `packageManager` | npm `latest` (S-07); pnpm 12 is a Rust rewrite (S-30) | Fallback 11.29.0 if the young Rust CLI blocks a tool |
| Turborepo | 2.11.x | S-07 | `turbo boundaries` is experimental (S-33) |
| TypeScript | **6.0.3** | S-07 | TS 7.0 ships no compiler API (S-25); `typescript-eslint` accepts `<6.1.0` (S-26); `@nestjs/schematics` v12 requires TS 6 (S-28) |
| React | 19.3.1 | S-07 | — |
| Vite | 8.4.x + `@vitejs/plugin-react` 6.3.x | S-07, S-24 | Node `^20.19 \|\| >=22.12` |
| Tailwind CSS | 4.3.x | S-07, S-35 | Logical-property utilities |
| shadcn/ui | CLI-generated source with `rtl: true` | S-36 | Components are copied into `packages/ui` (MIT) |
| Zustand | 5.1.x | S-07, S-47 | — |
| TanStack Query | 5.108.x | S-07, S-48 | — |
| Router *(addition)* | TanStack Router 1.171.x | S-07 | §4.8 |
| i18n *(addition)* | i18next 27 + react-i18next 18 + i18next-icu 2.7 | S-07 | §4.9 |
| Tauri | **2.13.0** (CLI, API) | S-10 | Plugins: sql 2.7.0, store 2.5.1, websocket 2.5.1, updater 2.14.1, stronghold 2.4.0 (S-08) |
| Capacitor | **9.1.x** (fallback 8.6.x) | S-07, S-14 | minSdk 26, compile/target SDK 37, Android Studio 2026.1.4+, AGP 9 |
| Phaser | 4.2.1 (deferred) | S-07, S-34 | Added with the first arcade game (D-21) |
| NestJS | 12.6.x | S-07, S-27 | Express platform adapter (default) |
| Socket.IO | 4.8.4 (server and client) | S-07 | `@socket.io/redis-streams-adapter` 0.3.x |
| Prisma | **7.10.1, pinned exactly** (`prisma`, `@prisma/client`, `@prisma/adapter-pg`) | S-07, S-41 | **Risk TR-06:** `prisma@latest` currently resolves to `8.0.0-rc.42` |
| PostgreSQL | **18.x** (≥ 18.7) | S-42 | 19.0 released 2026-11-19; re-evaluated at the Phase 3 gate |
| Redis | 8.x (unmodified upstream) | S-45 | License note in [LICENSE_AUDIT.md §5](LICENSE_AUDIT.md#5-infrastructure-software) |
| Zod | 4.6.x | S-07 | Implements Standard Schema (supported by NestJS 12, S-27) |
| `@noble/ciphers` *(addition)* | 2.5.x | S-07, S-49 | Deterministic game randomness (D-31) |
| Vitest | 5.1.x | S-07 | Engines `^22.12 \|\| ^24 \|\| >=26` |
| Playwright | 1.65.x | S-07 | — |
| WebdriverIO Tauri service | `@wdio/tauri-service` 1.5.x | S-07, S-12 | Embedded driver on Windows, Linux and macOS |

All JavaScript dependencies are locked by the lockfile, with `minimumReleaseAge` delaying brand-new releases (§9.1).

---

## 2. Decision records

Architecture-level decisions D-28 to D-31 are also written up as architecture decision records in [adr/](adr/README.md).

| ID | Decision | Status | ADR |
|---|---|---|---|
| D-01 | pnpm workspaces + Turborepo monorepo; pnpm 12.28.0 pinned via `packageManager` | Recommended | [ADR-0007](adr/ADR-0007-modular-monolith-and-monorepo-boundaries.md) |
| D-02 | Node.js 24 LTS baseline (≥ 24.15); Node 26 CI canary; revisit at Phase 3 | Recommended | [ADR-0008](adr/ADR-0008-toolchain-baseline-and-version-pins.md) |
| D-03 | TypeScript 6.0.x for build and lint; TS 7 only as an optional fast type-check once its API ships | Recommended | [ADR-0008](adr/ADR-0008-toolchain-baseline-and-version-pins.md) |
| D-04 | **One** React application (`apps/web`) shared by the browser target, the Tauri desktop shell and the Capacitor Android shell | Confirmed stack + Recommended structure | [ADR-0002](adr/ADR-0002-single-react-application-for-all-platforms.md) |
| D-05 | React 19 + Vite 8 + TypeScript strict mode | Confirmed | — |
| D-06 | Tailwind CSS 4 + shadcn/ui with `rtl: true`; **logical CSS properties only** | Confirmed + Recommended rule | — |
| D-07 | Zustand for client and session state; TanStack Query for REST server state; live game state is owned by the session client, never by the Query cache | Confirmed + Recommended boundary | — |
| D-08 | TanStack Router for type-safe routes (addition) | Recommended (validate in Phase 1) | — |
| D-09 | i18next + react-i18next + ICU messages; locales `fa` and `en`; per-locale direction | Recommended (addition) | — |
| D-10 | Tauri 2.13 desktop shell. The Rust side owns the LAN host socket, mDNS and OS keychain access; capabilities follow least privilege | Confirmed + Recommended scope | — |
| D-11 | Capacitor 9.1 Android shell (fallback 8.6.x if plugin compatibility blocks); local Kotlin plugin for LAN and, if needed, secure storage | Confirmed + Recommended | [ADR-0008](adr/ADR-0008-toolchain-baseline-and-version-pins.md) |
| D-12 | **LAN uses the patriki protocol envelope over a plain WebSocket served natively by the host device; online uses Socket.IO.** Rules run in the host's TypeScript runtime | Recommended (documented LAN-only deviation, Open Question Q-04) | [ADR-0005](adr/ADR-0005-lan-transport-and-discovery.md) |
| D-13 | LAN discovery: mDNS/DNS-SD `_patriki._tcp` + QR invitation + manual address; optional UDP beacon fallback | Recommended | [ADR-0005](adr/ADR-0005-lan-transport-and-discovery.md) |
| D-14 | Socket.IO 4.8 + Redis Streams adapter; WebSocket transport first; `connectionStateRecovery` with `skipMiddlewares: false`; application-level sequence numbers and resync | Recommended | [ADR-0004](adr/ADR-0004-stateless-online-session-authority.md) |
| D-15 | NestJS 12 **modular monolith** (single deployable); no separate microservices until measurements justify them | Recommended | [ADR-0007](adr/ADR-0007-modular-monolith-and-monorepo-boundaries.md) |
| D-16 | Zod schemas in `packages/protocol` validate every REST body and socket event, on client and server | Recommended | — |
| D-17 | PostgreSQL 18 + Prisma 7.10.1 (driver adapter `@prisma/adapter-pg`) + Prisma Migrate; hand-written SQL in migrations for partial indexes and check constraints | Confirmed + Recommended pins | [ADR-0008](adr/ADR-0008-toolchain-baseline-and-version-pins.md) |
| D-18 | Redis 8 for ephemeral and coordination data only; PostgreSQL is the source of truth | Confirmed + Recommended boundary | [ADR-0004](adr/ADR-0004-stateless-online-session-authority.md) |
| D-19 | Auth: Argon2id passwords; 15-minute signed JWT access tokens; rotating opaque refresh tokens hashed in PostgreSQL with reuse detection; Socket.IO handshake authentication | Recommended | — |
| D-20 | Ratings: Glicko-2 for 1v1 rated queues, **computed only from server-finalized sessions**; party games unrated in the MVP; OpenSkill evaluated later for multiplayer; TrueSkill avoided (patented until 2029, S-55) | Recommended | [ADR-0006](adr/ADR-0006-verified-competition-and-glicko-2.md) |
| D-21 | Rendering: React + SVG for board games, Canvas 2D for drawing; **Phaser deferred** until an arcade game is scheduled | Confirmed (scoped timing) | — |
| D-22 | AI in TypeScript running in Web Workers; no GPL engines (Stockfish, GNU Backgammon) in the MVP | Recommended | — |
| D-23 | `LocalStore` port with an IndexedDB (Dexie) adapter + `navigator.storage.persist()`; SQLite adapters evaluated in spike SP-05 | Recommended | — |
| D-24 | Refresh tokens only in OS secure storage (Keychain, Credential Manager, Secret Service, Android Keystore); never in `localStorage` or Capacitor Preferences | Recommended | — |
| D-25 | Testing: Vitest + fast-check, Playwright (web), WebdriverIO + Tauri service (desktop), Android instrumentation via WebdriverIO/Appium from Phase 2 | Confirmed + Recommended additions | — |
| D-26 | GitHub Actions with least-privilege `permissions`, SHA-pinned actions, per-OS runners; Docker for local services and server images | Confirmed + Recommended hardening | — |
| D-27 | Package boundaries enforced by `dependency-cruiser` rules in CI (`turbo boundaries` tracked but not a gate while experimental) | Recommended | [ADR-0007](adr/ADR-0007-modular-monolith-and-monorepo-boundaries.md) |
| D-28 | **Re-implement all game rules in TypeScript**; PlotaGame is a behavioral reference only (no C++/Qt/WASM reuse) | Recommended | [ADR-0001](adr/ADR-0001-reimplement-game-rules-in-typescript.md) |
| D-29 | **One deterministic engine and one shared session runtime** with a transport-agnostic protocol for online, LAN and offline (three authorities) | Recommended | [ADR-0003](adr/ADR-0003-shared-session-runtime-and-three-authorities.md) |
| D-30 | **Stateless online authority**: Redis snapshot cache + PostgreSQL ordered action log + short per-session lock; any instance can process any session | Recommended | [ADR-0004](adr/ADR-0004-stateless-online-session-authority.md) |
| D-31 | **Outcome-affecting randomness** (dice, shuffles, word picks) uses a deterministic ChaCha20 stream (`@noble/ciphers`) keyed by an authority secret, with commit–reveal online. Non-cryptographic PRNGs are allowed only for AI noise and tests | Recommended | [ADR-0009](adr/ADR-0009-deterministic-cryptographic-randomness.md) |

---

## 3. Evaluation method

Every technology below answers the six questions required by the Phase 0 brief:

1. why it is suitable;
2. its responsibilities;
3. its limitations;
4. integration risks;
5. whether an alternative deserves consideration;
6. what Phase 1 must test.

Cross-platform topics that span several technologies are analyzed in depth in §11.

---

## 4. Frontend

### 4.1 React 19.3 (confirmed)

| Question | Assessment |
|---|---|
| Why suitable | Largest ecosystem of accessible primitives (Radix, shadcn/ui). Runs unchanged in WebView2, WKWebView, WebKitGTK and the Android System WebView. One component model for app chrome and board renderers |
| Responsibilities | App shell and screens; social UI; SVG board renderers; the host component for the Draw & Guess canvas |
| Limitations | No native widgets. Performance is bounded by the weakest WebView (WebKitGTK on Linux, low-end Android). Bursts of state updates can cause re-render storms |
| Integration risks | **Verified (S-23):** StrictMode re-runs Effects in development, so sockets, workers and (later) Phaser games must be created idempotently with cleanup. High-frequency game events must be batched into store updates |
| Alternative worth considering? | No. Solid or Svelte would be faster but are outside the confirmed stack and lose the shadcn/Radix ecosystem |
| Phase 1 tests | SVG board benchmark on a low-end Android device (≥ 30 fps during animations; 60 fps on mid-range); StrictMode lifecycle test for socket and worker creation |

### 4.2 TypeScript 6.0 (confirmed language; version pinned)

| Question | Assessment |
|---|---|
| Why suitable | One language for engines, server, LAN host and UI: the foundation of "rules written once" (D-28, D-29) |
| Responsibilities | Strict typing across all packages (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) |
| Limitations | **Verified:** TS 7.0 has no compiler API (S-25); `typescript-eslint` requires `<6.1.0` (S-26); `@nestjs/schematics` v12 requires TS 6 (S-28). The project therefore stays on 6.0 |
| Integration risks | TS 7 removes `baseUrl`, `moduleResolution: node/node10/classic`, `target: es5` and AMD/UMD/SystemJS output (S-25), so these settings are banned from day one. NestJS needs decorator metadata (supported by TS 6) |
| Alternative worth considering? | TS 7 (`tsgo`) as an optional fast type-check once 7.1 ships its new API (S-25) |
| Phase 1 tests | `tsc -b` with project references; ESM output; decorators compile in `apps/server`; a config check rejects TS-7-removed options |

### 4.3 Vite 8 (confirmed)

| Question | Assessment |
|---|---|
| Why suitable | Fast dev server and HMR. Static output consumable by Tauri (`frontendDist`) and Capacitor (`webDir`). **Verified (S-24):** Vite 8 uses Rolldown as its single Rust bundler plus Oxc |
| Responsibilities | Build `apps/web` per platform; share configuration with Vitest; bundle AI Web Workers |
| Limitations | Node 20.19+/22.12+ (S-24); `build.rollupOptions` is renamed `build.rolldownOptions`; some older plugins may be incompatible |
| Integration risks | Workers and WASM under custom schemes (`tauri://localhost`, `https://localhost`); per-platform aliases must not leak other platform adapters into a bundle |
| Alternative worth considering? | No |
| Phase 1 tests | A worker-based AI runs in all three shells; bundle analysis confirms one platform adapter per build |

### 4.4 Tailwind CSS 4.3 (expected stack)

| Question | Assessment |
|---|---|
| Why suitable | Utility CSS driven by design tokens (CSS variables). **Verified (S-35):** `ms-*`/`me-*` map to `margin-inline-start/end`, giving RTL by construction. `rtl:`/`ltr:` variants exist |
| Responsibilities | Styling, tokens, light and dark themes, responsive breakpoints |
| Limitations | Verbose markup; physical utilities (`ml-*`, `left-*`) still exist |
| Integration risks | Physical utilities slipping in; portals and third-party components without `dir` |
| Alternative worth considering? | No (CSS Modules or vanilla-extract would lose shadcn integration) |
| Phase 1 tests | A lint rule that bans physical utilities; `fa`/`en` visual snapshots |

### 4.5 shadcn/ui (expected stack)

| Question | Assessment |
|---|---|
| Why suitable | Accessible Radix-based components owned in the repository. **Verified (S-36):** first-class RTL; with `rtl: true` the CLI converts physical classes to logical ones; `DirectionProvider` for Radix |
| Responsibilities | Primitives in `packages/ui` (dialog, sheet, tabs, toast, menus, tooltip, select) |
| Limitations | Copied code, so upstream fixes are merged manually |
| Integration risks | Drift from upstream; direction inheritance in portals |
| Alternative worth considering? | No (Radix Themes or Mantine are not needed) |
| Phase 1 tests | Keyboard and screen-reader checks of dialog, sheet and menu in `fa`/`en`; RTL snapshots |

### 4.6 Zustand 5 (expected stack)

| Question | Assessment |
|---|---|
| Why suitable | Minimal global state; **Verified (S-47):** vanilla stores work without React, which suits transport callbacks and future Phaser scenes |
| Responsibilities | Settings, connection status and the active session view (written by the session client, read by the UI) |
| Limitations | No built-in safety for persisted state; persistence goes through `LocalStore` |
| Integration risks | Large immutable game states with naive selectors cause re-render churn, so selectors with shallow comparison are required |
| Alternative worth considering? | No (Jotai or Redux Toolkit are not needed) |
| Phase 1 tests | Session-store reducer tests driven by recorded event streams; render-count tests for selectors |

### 4.7 TanStack Query 5 (expected stack)

| Question | Assessment |
|---|---|
| Why suitable | Caching, request deduplication, retries and background refetch for REST data. **Verified (S-48):** `onlineManager` can be wired to platform network status |
| Responsibilities | REST server state only: profiles, friends, history, leaderboards, catalog |
| Limitations | Not designed for ordered event streams |
| Integration risks | Putting socket game events into the Query cache would break ordering. **Rule:** sockets update the session store; socket *notifications* may only invalidate query keys |
| Alternative worth considering? | No (SWR or RTK Query are not needed) |
| Phase 1 tests | `onlineManager` wired to `@capacitor/network` and browser events; invalidation on a socket notification |

### 4.8 Routing — TanStack Router (recommended addition)

| Question | Assessment |
|---|---|
| Why suitable | Type-safe routes and search parameters; integrates with TanStack Query; supports browser, hash and memory history |
| Responsibilities | Screen routing. Deep links (`patriki://…`, https app links) are handled by platform code and translated into navigation |
| Limitations | Smaller ecosystem than React Router |
| Integration risks | Reload and deep-link behavior differs per shell (custom schemes) |
| Alternative worth considering? | Yes: React Router (npm `react-router` 8.5.x) is equally viable. Choose one in Phase 1 and keep it |
| Phase 1 tests | Reload and deep-link behavior in each shell; browser history on web, hash or memory history in shells |

### 4.9 Localization — i18next + ICU (recommended addition)

| Question | Assessment |
|---|---|
| Why suitable | Mature on client and server; ICU MessageFormat (via `i18next-icu`) for plurals and selects; lazy-loaded namespaces per game |
| Responsibilities | `packages/i18n`: `fa` and `en` resources, number and date formatters (Persian digits, Solar Hijri), Persian text normalization |
| Limitations | Runtime message parsing (small cost); translation extraction needs tooling |
| Integration risks | **Assumption:** every WebView ships full ICU data for `fa-IR` and the Persian calendar (WebKitGTK depends on system ICU). `Intl.PluralRules('fa')` categories must be checked |
| Alternative worth considering? | Lingui (compile-time catalogs) or FormatJS. i18next was chosen for client and server reuse |
| Phase 1 tests | Spike SP-08: digits, Solar Hijri dates, plural categories and bidi isolation render identically in all four WebViews |

## 5. Game rendering

### 5.1 React + SVG and Canvas 2D (expected stack for board games)

| Question | Assessment |
|---|---|
| Why suitable | SVG is crisp at any DPI, accessible (focusable cells, ARIA) and easy to hit-test. Boards stay direction-neutral. Canvas 2D suits freehand drawing |
| Responsibilities | Board renderers per game (`games/<id>/renderer`); the Draw & Guess canvas |
| Limitations | SVG slows down with thousands of nodes (boards up to 15×15 are fine); Canvas needs a separate accessibility layer |
| Integration risks | Animation jank on low-end Android; pointer-event differences (pen, touch, mouse) across WebViews |
| Alternative worth considering? | Pixi.js for heavy 2D effects; not needed for board games |
| Phase 1 tests | 15×15 grid render performance; pointer-to-stroke latency on Android |

### 5.2 Phaser 4 (expected stack for arcade games; deferred, D-21)

| Question | Assessment |
|---|---|
| Why suitable | Mature 2D game framework (MIT). **Verified (S-34):** Phaser 4 (2026-04-10) rebuilt its WebGL renderer around render nodes |
| Responsibilities | Future arcade games only |
| Limitations | **Verified (S-34):** the Canvas renderer is deprecated, so WebGL is effectively required. Large bundle; not suited to text-heavy UI |
| Integration risks | WebGL availability on WebKitGTK and low-end Android; double instantiation under StrictMode; synchronizing with React state (§11.6) |
| Alternative worth considering? | Pixi.js (rendering only) or Kaplay; evaluate when the first arcade game is chosen |
| Phase 1 tests | None for Phaser itself. The desktop and Android smoke tests record WebGL availability to inform the later decision |

## 6. Platforms

### 6.1 Tauri 2 (confirmed — desktop)

| Question | Assessment |
|---|---|
| Why suitable | Small installers using system WebViews; a Rust side for privileged native features; capability-based security. **Verified:** 2.13.0 released 2026-11-28 (S-10) |
| Responsibilities | Windowing, packaging, signed auto-updates, deep links. Rust: LAN host socket, mDNS, OS keychain, optional SQLite |
| Limitations | Three web engines (WebView2, WKWebView, WebKitGTK 4.1). No cross-compilation, so each OS builds on its own runner. **Verified (S-11):** the origin is `http://tauri.localhost` on Windows/Android and `tauri://localhost` on macOS/Linux; switching `useHttpsScheme` later resets web storage |
| Integration risks | Capability misconfiguration; mixed-content behavior of `ws://` from `tauri://localhost` (unverified); code-signing cost (Q-09) |
| Alternative worth considering? | Electron (used by Poly Arena) is heavier; not recommended. Tauri's own mobile support is not used because Capacitor is confirmed |
| Phase 1 tests | Builds on three OS runners; IPC and capability-denial tests; SP-01 (LAN socket + mDNS); SP-04 (keychain); WebdriverIO smoke (S-12) |

### 6.2 Capacitor 9 (confirmed — Android)

| Question | Assessment |
|---|---|
| Why suitable | Wraps the same web build; official plugins for lifecycle, network and preferences; Kotlin plugins for native gaps; keeps iOS possible |
| Responsibilities | Android shell; `@capacitor/app` lifecycle (`pause`/`resume`, S-18); network status; haptics; preferences; keep-awake while hosting; QR scanning; the local LAN plugin; the secure-storage plugin |
| Limitations | **Verified (S-14):** Node ≥ 24, minSdk 26, compile/target SDK 37, Android Studio 2026.1.4+. **Verified (S-16):** `localStorage` is transient. **Verified (S-17):** `https://localhost` origin; mixed content and cleartext are off by default. Community plugins still target Capacitor 8 (`@capacitor-community/sqlite` 8.1.1, `@aparajita/capacitor-secure-storage` 8.0.1, `keep-awake` 8.0.1 — S-07) |
| Integration risks | **Verified (S-14, S-19):** targeting API 37 requires `ACCESS_LOCAL_NETWORK` (TR-02). WebView behavior in the background (X-02). R8 shrinking of plugin code |
| Alternative worth considering? | Capacitor 8.6.x is the fallback if plugins block. It targets API 36, which meets the Play requirement in force since 2026-08-31 (S-20) |
| Phase 1 tests | Debug and release builds in CI; API 26 and 37 emulators plus one device; plugin matrix (SP-09); background and resume (SP-06) |

## 7. Backend

### 7.1 NestJS 12 (confirmed)

| Question | Assessment |
|---|---|
| Why suitable | Modular dependency injection, WebSocket gateways with the Socket.IO adapter, guards and pipes. **Verified (S-27):** ESM packages and Standard Schema validation (zod works directly) |
| Responsibilities | REST API, Socket.IO gateways, the session authority, schedulers, Prisma access |
| Limitations | **Verified (S-27, S-28):** ESM packages consumed from CommonJS need `require(esm)`, available from Node 20.19/22.12; the CLI tooling requires TypeScript 6 |
| Integration risks | ESM + Prisma 7 generated client + Vitest configuration. Gateway handlers trusting payload identity are mitigated by a mandatory guard and an `@Actor()` decorator |
| Alternative worth considering? | No |
| Phase 1 tests | ESM skeleton boots with Prisma 7 and the Redis Streams adapter; gateway tests under Vitest (Nest 12's default for new projects, S-27) |

### 7.2 Socket.IO 4.8 (confirmed — online realtime)

| Question | Assessment |
|---|---|
| Why suitable | Rooms, acknowledgements, automatic reconnection, multi-node adapters. **Verified (S-39):** per-connection ordering |
| Responsibilities | Online realtime transport only (LAN uses plain WebSocket, D-12) |
| Limitations | **Verified:** at-most-once delivery (S-39); the classic Redis adapter has no connection state recovery (S-37, S-38); sticky sessions are needed with long-polling (S-38); `maxHttpBufferSize` defaults to 1 MB (S-40) |
| Integration risks | **Verified (S-37):** `skipMiddlewares: true` can let blocked users resume without auth checks, so it stays `false`. Identity must never be read from payloads |
| Alternative worth considering? | No (confirmed). Application-level `seq`/`actionId` provide at-least-once semantics |
| Phase 1 tests | SP-07 (two instances + Redis Streams adapter); SP-06 (reconnection under Android background); heartbeat defaults verified (`pingInterval` 25 s, `pingTimeout` 20 s, S-40) |

### 7.3 REST APIs (expected stack)

| Question | Assessment |
|---|---|
| Why suitable | Cacheable request/response for non-realtime data; simple to secure, rate-limit and document |
| Responsibilities | Auth, profiles, settings, friends, history, leaderboards, reports, catalog; versioned under `/v1` |
| Limitations | Chatty for realtime use; needs pagination and error conventions |
| Integration risks | Contract drift between client and server; mitigated by zod schemas in `packages/protocol` (D-16) and a generated OpenAPI document |
| Alternative worth considering? | No (GraphQL or tRPC add complexity without a current need) |
| Phase 1 tests | Schema-driven contract tests for `/health` and one sample endpoint |

## 8. Data

### 8.1 PostgreSQL 18 (confirmed)

| Question | Assessment |
|---|---|
| Why suitable | Relational integrity for the social graph, ratings and audit trails; JSONB; partial indexes. **Verified (S-43):** native `uuidv7()` |
| Responsibilities | The single source of truth |
| Limitations | Write scaling is vertical first; JSON payloads need size discipline |
| Integration risks | **Verified (S-42):** 19.0 is three weeks old, so managed-provider support is uncertain. Partial indexes need hand-written migration SQL with Prisma |
| Alternative worth considering? | PostgreSQL 19 at the Phase 3 gate (18 is supported until 2030-11-14, S-42) |
| Phase 1 tests | Migrations on 18; `uuidv7()` defaults; a row-lock transaction through `$queryRaw` |

### 8.2 Prisma 7.10.1 (confirmed)

| Question | Assessment |
|---|---|
| Why suitable | Type-safe client, migrations, and a readable schema |
| Responsibilities | Data access and migrations for `apps/server` |
| Limitations | **Verified (S-41):** a driver adapter (`@prisma/adapter-pg`) is mandatory. Partial indexes and check constraints live in SQL migrations; `SELECT … FOR UPDATE` needs `$queryRaw`; interactive transactions have timeouts |
| Integration risks | **Verified (S-07):** `prisma@latest` points to `8.0.0-rc.42`, so exact pins and a "no pre-release" update rule are required. ESM interop with NestJS |
| Alternative worth considering? | No (confirmed). Drizzle or Kysely would be options in a different stack |
| Phase 1 tests | Generate, migrate and run a locking transaction in CI |

### 8.3 Redis 8 (confirmed)

| Question | Assessment |
|---|---|
| Why suitable | Low-latency ephemeral data and coordination; Socket.IO Redis Streams adapter; BullMQ queues |
| Responsibilities | Presence, session snapshot cache, dedupe windows, matchmaking queues, rate limits, adapter streams, timers, leaderboard caches |
| Limitations | Memory-bound; its persistence is not relied upon. **Verified (S-45):** licensed RSALv2 / SSPLv1 / AGPLv3 from version 8 |
| Integration risks | License interpretation for the chosen deployment (Q-16); lock expiry races, mitigated by the PostgreSQL unique key (D-30) |
| Alternative worth considering? | Valkey (BSD-3, S-46) as a documented fallback; not substituted |
| Phase 1 tests | Redis Streams adapter; Lua compare-and-set; rate limiter |

## 9. Development infrastructure

### 9.1 pnpm 12

| Question | Assessment |
|---|---|
| Why suitable | Strict `node_modules` (no phantom dependencies), workspace protocol, catalogs. **Verified (S-29):** supply-chain protection on by default (`minimumReleaseAge` 1440 minutes, `blockExoticSubdeps: true`, explicit `allowBuilds`) |
| Responsibilities | Dependency installation and workspace linking |
| Limitations | **Verified (S-30):** pnpm 12 is a recent Rust rewrite (August 2026); pnpm 11 requires Node 22+ (S-29); settings live in `pnpm-workspace.yaml` and `.npmrc` holds only auth and registry |
| Integration risks | Tauri and Capacitor CLIs and native packages (Argon2 prebuilds) must work under the strict layout; `allowBuilds` must list them |
| Alternative worth considering? | npm workspaces (used by OPL) or Yarn; not needed. Fallback: pnpm 11.29 |
| Phase 1 tests | Tauri and Capacitor CLIs run from the workspace; frozen-lockfile installs on three OSes; `minimumReleaseAge: 4320` (3 days) applied |

### 9.2 Turborepo 2

| Question | Assessment |
|---|---|
| Why suitable | Task-graph caching and affected-only runs across ~15 packages |
| Responsibilities | Orchestrating `build`, `typecheck`, `lint`, `test`, `test:e2e` |
| Limitations | **Verified (S-33):** `turbo boundaries` is experimental; remote caching needs Vercel or a self-hosted implementation |
| Integration risks | Incorrectly declared outputs produce stale caches |
| Alternative worth considering? | Nx (more features, heavier); not needed |
| Phase 1 tests | Local and CI cache hits; `--affected` on pull requests |

### 9.3 Docker

| Question | Assessment |
|---|---|
| Why suitable | Reproducible PostgreSQL and Redis for development and CI; server images |
| Responsibilities | `infrastructure/docker/compose.dev.yml`; a multi-stage, non-root server image |
| Limitations | **Verified (S-59):** Docker Desktop needs a paid subscription for organizations with 250 or more employees or US $10 million or more annual revenue (and for government entities); Docker Engine on Linux CI is unaffected |
| Integration risks | Image tags must be pinned by digest; the Docker Hub API was unreachable from the audit network |
| Alternative worth considering? | Podman, if Docker Desktop licensing is a concern |
| Phase 1 tests | `compose up` in CI; image build; digest pins |

### 9.4 GitHub Actions

| Question | Assessment |
|---|---|
| Why suitable | Hosted Windows, macOS and Linux runners, which Tauri needs because it cannot cross-compile (§6.1) |
| Responsibilities | CI, releases, CodeQL, dependency and secret scanning |
| Limitations | macOS runner cost; secrets management |
| Integration risks | Supply chain: unpinned actions and over-broad tokens (both observed in PlotaGame, [REPOSITORY_AUDIT.md §17](REPOSITORY_AUDIT.md#17-build-and-release-pipelines-verified)); service availability is part of Q-08 |
| Alternative worth considering? | GitLab CI if hosting or availability requires it |
| Phase 1 tests | Matrix workflow green; `contents: read` default; SHA-pinned actions |

## 10. Testing tools

### 10.1 Vitest 5

| Question | Assessment |
|---|---|
| Why suitable | Vite-native, fast, ESM-first. **Verified (S-27):** NestJS 12 defaults new projects to Vitest, so one runner covers client and server |
| Responsibilities | Unit, property (fast-check), integration and component tests |
| Limitations | Node `^22.12 \|\| ^24 \|\| >=26` (S-07) |
| Integration risks | ESM mocking with Nest dependency injection; fake timers combined with sockets |
| Alternative worth considering? | Jest (used by Poly Arena); not needed |
| Phase 1 tests | Workspace configuration; the conformance kit running against the reference game |

### 10.2 Playwright 1.65

| Question | Assessment |
|---|---|
| Why suitable | Chromium and WebKit engines, multiple browser contexts per test (multiplayer), screenshots for RTL/LTR regression |
| Responsibilities | Web e2e and visual regression |
| Limitations | Does not drive Tauri WebViews (the WebdriverIO Tauri service does, S-12) or the Android WebView (Appium) |
| Integration risks | Playwright's WebKit only approximates WKWebView; multi-context tests can be flaky |
| Alternative worth considering? | Cypress; not needed |
| Phase 1 tests | Web smoke in `fa`/`en` × light/dark |

---

## 11. Cross-platform deep dives

### 11.1 Tauri and React integration

- The React build is served from `frontendDist`. The origin differs per OS (S-11), so code never hard-codes origins; CORS allowlists include all of them ([SECURITY.md](SECURITY.md) S-M6).
- **IPC:** Rust commands are exposed only through capabilities scoped per window. JavaScript calls them through `packages/platform-tauri`; components never call `invoke` directly.
- **Events from Rust** (LAN frames, mDNS results) arrive through Tauri channels and are converted into `net` driver callbacks.
- **CSP:** no remote scripts, no `unsafe-eval`; devtools disabled in release builds.

### 11.2 Capacitor and the shared React application

- The same `apps/web/dist` build is copied into the Android project (`webDir`). The platform adapter is selected at build time (`VITE_PLATFORM=android`), so the Android bundle contains no Tauri code.
- **Lifecycle:** `@capacitor/app` `pause`/`resume`/`appStateChange` (S-18) drive connection checks and resync.
- **Storage:** the Capacitor guide (S-16) warns that `localStorage` is transient; IndexedDB can be marked persisted on Android; Preferences is for small data only (D-23).
- **Edge-to-edge** is on by default in Capacitor 9 (S-14), so layouts respect safe areas.

### 11.3 Native Android capabilities required

| Capability | API / permission | Phase |
|---|---|---|
| LAN host server socket | Kotlin WebSocket server (candidates Java-WebSocket, MIT; Ktor CIO, Apache-2.0 — suitability X-03) | Spike SP-02 |
| LAN discovery | `NsdManager` (DNS-SD); system device picker on Android 17 (S-19; exact API X-01) | SP-02 |
| Local network access | **Verified (S-19):** `ACCESS_LOCAL_NETWORK` runtime permission in the `NEARBY_DEVICES` group, required when targeting API 37 | SP-02 |
| Multicast receive (UDP fallback only) | `CHANGE_WIFI_MULTICAST_STATE` + `WifiManager.MulticastLock` | Optional |
| Keep screen on while hosting | Keep-awake plugin / `FLAG_KEEP_SCREEN_ON` | Phase 2 |
| Background hosting | Foreground service (type to be chosen; Play Console declaration needed) | Future |
| Secure token storage | Android Keystore-backed plugin | SP-04 |
| QR scanning | Camera permission + scanner plugin | Phase 2 |
| Push notifications | FCM or an alternative provider (Q-08) | Phase 5 |

### 11.4 LAN discovery and hosting on desktop and Android

- **Android 17** (S-14, S-15, S-19):
  - apps targeting API 37 need `ACCESS_LOCAL_NETWORK` to discover and connect to LAN devices, or must use system pickers;
  - without the permission the WebView fails with `net::ERR_LOCAL_NETWORK_PERMISSION_MISSING` and no system dialog appears;
  - users who already granted another `NEARBY_DEVICES` permission are not prompted again.
  - **Assumption:** whether *accepting* inbound connections as a host also needs the permission is not documented in reachable sources; SP-02 tests it.
- **macOS 15+** (S-21, primary):
  - local network privacy covers outgoing TCP to local addresses and sending multicast/broadcast;
  - listening for and accepting incoming TCP does **not** require it;
  - so a macOS **host** can accept joiners without the prompt, while its **mDNS advertising** and every **joiner** trigger it;
  - declare `NSLocalNetworkUsageDescription` and `NSBonjourServices` (`_patriki._tcp`).
- **Windows** (S-22, legacy page): the firewall prompts when an app accepts incoming connections, and unblocking requires administrator rights. Per-user installs cannot pre-register rules. Windows 11 behavior is re-tested in SP-01.
- **Linux:** ufw/firewalld may block the game port and UDP 5353 (mDNS).
- **Why not Socket.IO on LAN (D-12):**
  - no maintained, verified Socket.IO v4 server exists for Android (socketio4j's claim is unverified, X-03);
  - `socketioxide` (Rust, MIT, 0.19.1) covers desktop only and is pre-1.0;
  - plain WebSocket servers are mature on both platforms;
  - the patriki envelope already supplies ordering, acks and resync, which Socket.IO does not guarantee anyway (S-39).
  - **Open Question Q-04** asks the owner to confirm this LAN-only deviation.
- **Joiner path (D-13 note):** Capacitor blocks `ws://` from `https://localhost` unless mixed content and cleartext are enabled globally (S-17). **Recommended:** LAN client sockets go through a native bridge (`tauri-plugin-websocket` on desktop, OkHttp WebSocket in the Kotlin plugin), which avoids weakening WebView security and enables future certificate pinning. SP-03 decides.

### 11.5 WebSocket behavior across mobile backgrounding and reconnection

- **Facts:**
  - `@capacitor/app` exposes `pause` and `resume` (S-18);
  - Socket.IO detects dead connections through `pingInterval` + `pingTimeout` (25 s + 20 s by default, S-40).
- **Assumptions (X-02, X-04):** the WebView's JavaScript and timers are throttled or paused when the app is backgrounded, and Doze defers network access, so open sockets usually drop. SP-06 measures this.
- **Design consequences** (valid whatever SP-06 measures):
  1. Every online session survives disconnects through **resume-by-sequence**: the client sends `lastSeq` and receives missed events or a snapshot. Connection state recovery (about 2 minutes) covers short gaps.
  2. On `resume` the client force-checks the connection and resyncs.
  3. Turn clocks are server-side. A backgrounded player times out according to the game rules and the disconnect grace period.
  4. A backgrounded LAN **host** pauses the match. The MVP keeps the screen awake and warns the host; a foreground service is a later option.

### 11.6 Phaser integration with shared application state (future)

- **Recommended pattern:**
  - Phaser scenes **read** the session store through Zustand's vanilla API (`subscribe`/`getState`, S-47) and **write** only by calling the same `dispatch(action)` used by React renderers;
  - React renders HUD, menus and chat around the canvas.
- The Phaser game is created in an Effect with idempotent cleanup (S-23) and destroyed on unmount. An `EventBus` (as in Phaser's React template) is used only for scene readiness and UI events, never as a second source of game state.

### 11.7 Offline persistence

- **Verified (S-16):** see §11.2.
- **D-23:**
  - a `LocalStore` port (settings, local profiles, local history, replays, crash-recovery snapshots);
  - default adapter: IndexedDB through Dexie 4 (Apache-2.0) plus `navigator.storage.persist()`;
  - critical small values mirrored in Capacitor Preferences or Tauri `plugin-store`;
  - SQLite adapters (`tauri-plugin-sql`, `@capacitor-community/sqlite`) evaluated in SP-05;
  - iOS will likely need the SQLite adapter.
- **Phase 1 tests:** persistence across app updates; Android storage pressure; schema migration of stored data.

### 11.8 Cross-platform filesystem access

- File access is limited to exporting and importing replays (`.patriki-replay.json`), logs and optional avatar images.
- **Desktop:** `tauri-plugin-fs`/`dialog` with **scoped** paths (`$APPDATA/patriki/**` and user-picked files). **Android:** Capacitor Filesystem or Share plus the system picker. **Web:** download/upload APIs.
- **Risk:** broad Tauri filesystem scopes, mitigated by a capability review in CI.

### 11.9 Secure local storage (D-24)

- **Desktop:**
  - a small Rust command using the `keyring` crate (Windows Credential Manager, macOS Keychain, Linux Secret Service);
  - if Secret Service is unavailable on Linux, the refresh token is not persisted (session-only login) and the user is told why;
  - `tauri-plugin-stronghold` 2.4.0 (no deprecation notice, S-13) is heavier than needed for one token.
- **Android:** a Keystore-backed plugin. The candidate `@aparajita/capacitor-secure-storage` (MIT) needs Capacitor 9 verification; the fallback is a small in-house Kotlin plugin (AES-GCM key in Android Keystore, ciphertext in app-private storage).
- **Never:** `localStorage`, IndexedDB or Capacitor Preferences for refresh tokens ([SECURITY.md](SECURITY.md) S-C3).

### 11.10 Packaging and distribution

| Target | Format | Signing | Status |
|---|---|---|---|
| Windows | NSIS (per-user) and/or MSI | Authenticode (certificate or Azure Trusted Signing); unsigned builds trigger SmartScreen | Q-09 |
| macOS | DMG / `.app` | Developer ID + notarization for a normal Gatekeeper experience | Q-09 |
| Linux | AppImage + `.deb` (+ `.rpm`; Flatpak later) | Optional GPG | — |
| Android | AAB (Play) and/or APK (other stores, direct) | Release keystore in CI secrets; Play App Signing | Q-08 |
| Updates | `tauri-plugin-updater` with signed manifests (desktop); store updates (Android) | Updater key held offline and in CI secrets | — |

**Verified (S-20):** Google Play requires target API 36 from 2026-08-31 (extension possible to 2026-11-01).

**Risk:** Poly Arena shipped an APK signed with debug keys, and PlotaGame ships unsigned or ad-hoc binaries. patriki's release gate forbids both ([TESTING_STRATEGY.md §8](TESTING_STRATEGY.md#8-release-quality-gates)).

---

## 12. Technical risk register

| ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| TR-01 | Community Capacitor plugins not yet compatible with Capacitor 9 | Medium | Medium | SP-04, SP-05, SP-09; fallback Capacitor 8.6.x or in-house plugins |
| TR-02 | Android 17 local-network permission breaks LAN silently | High | High | Request `ACCESS_LOCAL_NETWORK` with a rationale screen; test on API 37; picker flow |
| TR-03 | mDNS blocked (client isolation, guest Wi-Fi, firewalls) | High | Medium | QR and manual fallbacks; troubleshooting UI; optional UDP beacon |
| TR-04 | `ws://` from secure WebView origins blocked (mixed content) | High | High | Native LAN client bridge; SP-03 |
| TR-05 | WebKitGTK performance and compatibility on Linux | Medium | Medium | Linux smoke and performance tests; SVG-first rendering |
| TR-06 | `prisma@latest` points to a release candidate | Verified | Medium | Exact pins; update bot ignores pre-releases |
| TR-07 | TypeScript 7 ecosystem transition | Medium | Low | Stay on TS 6.0 until `typescript-eslint` and NestJS tooling support TS 7 |
| TR-08 | Mobile backgrounding drops sockets | High (X-02) | Medium | Sequence resume, recovery and server clocks; SP-06 |
| TR-09 | Code-signing cost and process (Windows, macOS) | High | Medium | Budget decision Q-09; unsigned builds only in a preview channel |
| TR-10 | Availability of US-based services for users and developers in Iran (Google Play, FCM, cloud providers, developer portals) and international connectivity. **Evidence:** `developer.android.com` returned HTTP 403 even to a real browser engine from the audit network | High | High | **Open Question Q-08** (target geography, hosting region, store and push providers); mirrors of required SDKs and docs for the team |
| TR-11 | Redis license interpretation for some deployment models | Low | Medium | Unmodified self-hosted use; legal review (Q-16); Valkey fallback |
