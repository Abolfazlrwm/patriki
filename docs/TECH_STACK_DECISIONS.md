# Technology Stack Validation and Decisions

| | |
|---|---|
| **Status** | Phase 0 — decisions recorded; validation tests scheduled for Phase 1 |
| **Verified on** | 2026-12-09 against the npm registry (`npm view`), crates.io API, official documentation and GitHub repositories cited inline |
| **Rule** | The confirmed product stack is **not** replaced. Where a conflict or risk exists, it is documented together with a mitigation or a scoped alternative for a sub-problem. |

> **Labels:** **Verified** · **Recommended** · **Assumption** · **Open Question** · **Risk**.

---

## 1. Version baseline (Verified 2026-12-09)

| Component | Pin for Phase 1 | Evidence | Notes |
|---|---|---|---|
| Node.js | **24 LTS (≥ 24.15.0)**; Node 26 LTS as a non-blocking CI canary | As of December 2026, Node 24 is in Maintenance LTS (end-of-life 2028-04-30) and Node 26 in Active LTS (end-of-life 2029-04-30) ([nodejs/Release](https://github.com/nodejs/release)); the audit machine has v24.16.0 | Capacitor CLI 9 requires Node ≥ 24 (`npm view @capacitor/cli engines`); NestJS 12 CLI requires ≥ 24.15 on the 24 line |
| pnpm | **12.28.0** via `packageManager` | npm `latest` = 12.28.0; the audit machine has 11.24.0 | pnpm 12 is a Rust rewrite compatible with pnpm 11 stores and lockfiles ([pnpm 12 release](https://pnpm.io/blog/releases/12.0)); fall back to 11.29.0 if blocked |
| Turborepo | 2.11.x | npm `turbo` 2.11.14 | `turbo boundaries` is experimental ([docs](https://turborepo.dev/docs/reference/boundaries)) |
| TypeScript | **6.0.3** | npm; `typescript-eslint` peer range `>=4.8.4 <6.1.0`; NestJS 12 requires TS 6 ([NestJS 12 release](https://github.com/nestjs/nest/releases/tag/v12.0.0)) | TS 7.0.2 (native compiler, July 2026) ships **no programmatic JS API** ([TS 7 announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/)), so it is deferred |
| React | 19.3.1 | npm | — |
| Vite | 8.4.x + `@vitejs/plugin-react` 6.3.x | npm; Vite 8 (2026-03-12) uses Rolldown + Oxc ([announcement](https://vite.dev/blog/announcing-vite8)) | Node `^20.19 \|\| >=22.12` |
| Tailwind CSS | 4.3.x | npm | Logical-property utilities for RTL |
| shadcn/ui | CLI-generated source with `rtl: true` | [ui.shadcn.com/docs/rtl](https://ui.shadcn.com/docs/rtl): first-class RTL since Jan 2026 | Components are copied into the repo (MIT) |
| Zustand | 5.1.x | npm | — |
| TanStack Query | 5.108.x | npm | — |
| Router (added) | TanStack Router 1.171.x | npm | **Recommended addition**; not in the confirmed list ([§3.8](#38-routing-recommended-addition)) |
| i18n (added) | i18next 27 + react-i18next 18 + i18next-icu 2.7 | npm | **Recommended addition** |
| Tauri | **2.13.0** (CLI, API) | npm/crates; [tauri 2.13.0 release](https://v2.tauri.app/release/tauri/v2.13.0/) | Plugins: sql 2.7.0, store 2.5.1, websocket 2.5.1, updater 2.14.1, stronghold 2.4.0 |
| Capacitor | **9.1.x** (fallback 8.6.x) | npm; [Updating to 9.0](https://github.com/ionic-team/capacitor-docs/blob/main/docs/main/updating/9-0.md) | minSdk 26, compile/target SDK 37, Android Studio 2026.1.4+, AGP 9 |
| Phaser | 4.2.1 (deferred) | npm; Phaser 4.0 released 2026-04-10 | Not added until the first arcade game |
| NestJS | 12.6.x | npm | Express 5 platform adapter (default) |
| Socket.IO | 4.8.4 (server and client) | npm | Plus `@socket.io/redis-streams-adapter` 0.3.x |
| Prisma | **7.10.1, pinned exactly** (`prisma`, `@prisma/client`, `@prisma/adapter-pg`) | npm dist-tags: `prisma@latest` currently points to **8.0.0-rc.42** while `@prisma/client@latest` = 7.10.1 | **Risk:** an unpinned `pnpm add prisma` installs a release candidate |
| PostgreSQL | **18.x** (≥ 18.7) | [postgresql.org](https://www.postgresql.org/support/versioning/): 18 supported to 2030-11-14; 19.0 released 2026-11-19 | Re-evaluate 19 at the Phase 3 gate |
| Redis | 8.x (unmodified upstream) | [redis.io/legal/licenses](https://redis.io/legal/licenses/) | License note in [LICENSE_AUDIT.md](LICENSE_AUDIT.md) |
| Zod | 4.6.x | npm | Implements Standard Schema; NestJS 12 supports Standard Schema |
| Vitest | 5.1.x | npm; engines `^22.12 \|\| ^24 \|\| >=26` | — |
| Playwright | 1.65.x | npm | — |
| WebdriverIO Tauri service | `@wdio/tauri-service` 1.5.x | npm; [Tauri WebDriver docs](https://v2.tauri.app/develop/tests/webdriver/) | Embedded driver supports Windows, Linux and macOS |

All JavaScript dependencies will be pinned through the lockfile, with `minimumReleaseAge` delaying brand-new releases ([§5.1](#51-pnpm)).

---

## 2. Decision records

| ID | Decision | Status |
|---|---|---|
| D-01 | pnpm workspaces + Turborepo monorepo; pnpm 12.28.0 pinned via `packageManager` | Recommended |
| D-02 | Node.js 24 LTS baseline (≥ 24.15); Node 26 CI canary; revisit at Phase 3 | Recommended |
| D-03 | TypeScript 6.0.x for build and lint; TS 7 (`tsgo`) only as an optional fast type-check once the toolchain supports it | Recommended |
| D-04 | **One** React application (`apps/web`) shared by the browser target, the Tauri desktop shell and the Capacitor Android shell | Confirmed stack + Recommended structure |
| D-05 | React 19 + Vite 8 + TypeScript strict mode | Confirmed |
| D-06 | Tailwind CSS 4 + shadcn/ui with `rtl: true`; **logical CSS properties only** | Confirmed + Recommended rule |
| D-07 | Zustand for client and session state; TanStack Query for REST server state; live game state owned by the session client, never by the Query cache | Confirmed + Recommended boundary |
| D-08 | TanStack Router for type-safe routes (added) | Recommended (validate in Phase 1) |
| D-09 | i18next + react-i18next + ICU messages; locales `fa` and `en`; per-locale direction | Recommended (added) |
| D-10 | Tauri 2.13 desktop shell. Rust side owns the LAN host socket, mDNS and OS keychain access. Capabilities follow least privilege | Confirmed + Recommended scope |
| D-11 | Capacitor 9.1 Android shell (fallback 8.6.x if plugin compatibility blocks); local Kotlin plugin for LAN and, if needed, secure storage | Confirmed + Recommended |
| D-12 | **LAN uses the patriki protocol envelope over plain WebSocket served natively by the host device; online uses Socket.IO.** Rules run in the host's TypeScript runtime | Recommended (documented deviation for LAN only; see [§4.4](#44-lan-discovery-and-hosting-on-desktop-and-android)) |
| D-13 | LAN discovery: mDNS/DNS-SD `_patriki._tcp` + QR invitation + manual address; optional UDP beacon fallback | Recommended |
| D-14 | Socket.IO 4.8 + Redis Streams adapter; WebSocket transport first; `connectionStateRecovery` with `skipMiddlewares: false`; application-level sequence numbers and resync | Recommended |
| D-15 | NestJS 12 **modular monolith** (single deployable); no separate microservices until justified by measurements | Recommended |
| D-16 | Zod schemas in `packages/protocol` validate every REST body and socket event, on both client and server | Recommended |
| D-17 | PostgreSQL 18 + Prisma 7.10.1 (driver adapter `@prisma/adapter-pg`) + Prisma Migrate; hand-written SQL in migrations for partial indexes and check constraints | Confirmed + Recommended pins |
| D-18 | Redis 8 for ephemeral and coordination data only; PostgreSQL is the source of truth | Confirmed + Recommended boundary |
| D-19 | Auth: Argon2id passwords; 15-minute signed JWT access tokens; rotating opaque refresh tokens hashed in PostgreSQL with reuse detection; Socket.IO handshake authentication | Recommended |
| D-20 | Ratings: Glicko-2 for 1v1 rated queues; party games unrated in the MVP; OpenSkill evaluated later for multiplayer; TrueSkill avoided (patented) | Recommended |
| D-21 | Rendering: React + SVG for board games, Canvas 2D for drawing; **Phaser deferred** until an arcade game is scheduled | Confirmed (scoped timing) |
| D-22 | AI in TypeScript running in Web Workers; no GPL engines (Stockfish, GNU Backgammon) in the MVP | Recommended |
| D-23 | `LocalStore` port with an IndexedDB (Dexie) adapter + `navigator.storage.persist()`; SQLite adapters evaluated in a Phase 1 spike | Recommended |
| D-24 | Refresh tokens only in OS secure storage (Keychain, Credential Manager, Secret Service, Android Keystore); never in `localStorage` or Capacitor Preferences | Recommended |
| D-25 | Testing: Vitest + fast-check, Playwright (web), WebdriverIO + Tauri service (desktop), Android instrumentation via WebdriverIO/Appium from Phase 2 | Confirmed + Recommended additions |
| D-26 | GitHub Actions with least-privilege `permissions`, SHA-pinned actions, per-OS runners; Docker for local services and server images | Confirmed + Recommended hardening |
| D-27 | Package boundaries enforced by `dependency-cruiser` rules in CI (`turbo boundaries` tracked but not a gate while experimental) | Recommended |

---

## 3. Frontend

### 3.1 React (19.3)
- **Why suitable:** the largest ecosystem for accessible UI primitives; works unchanged inside WebView2, WKWebView, WebKitGTK and the Android System WebView; and it is a confirmed stack item.
- **Responsibilities:** application shell, navigation, social screens and board-game renderers (SVG).
- **Limitations:** no native widgets; performance depends on the WebView, especially WebKitGTK on Linux and low-end Android.
- **Integration risks:**
  - StrictMode double-mounting can double-initialize sockets, workers and Phaser games, so resources must be created in effects with idempotent cleanup.
  - Concurrent rendering combined with high-frequency socket events can cause re-render storms.
- **Alternatives:** none worth reconsidering; Solid or Svelte would be faster but are outside the confirmed stack.
- **Phase 1 tests:** render benchmark of an 8×8 SVG board with animations on a low-end Android device (target 60 fps on a mid-range phone, ≥ 30 fps on the low-end reference device); StrictMode resource-lifecycle test.

### 3.2 TypeScript (6.0)
- **Why suitable:** one language for engines, server, LAN host and UI is the foundation of "write rules once".
- **Responsibilities:** strict typing (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`).
- **Limitations:**
  - **Verified:** TS 7 is not yet usable with typescript-eslint (peer `<6.1.0`) or other tools needing the compiler API.
  - **Verified:** NestJS needs `experimentalDecorators` and `emitDecoratorMetadata` (TS 6 supports both).
- **Risks:** a future migration to TS 7 removes `baseUrl`, `moduleResolution: node10` and ES5 targets. Avoid these settings from day one.
- **Phase 1 tests:** `tsc -b` project references across all packages; ESM-only output; decorators compile in `apps/server`.

### 3.3 Vite (8)
- **Why suitable:** fast dev server and HMR; static output consumable by both Tauri (`frontendDist`) and Capacitor (`webDir`). Vite 8 uses Rolldown/Oxc.
- **Responsibilities:** build `apps/web`; Vitest shares its config.
- **Limitations:** `build.rollupOptions` was renamed to `build.rolldownOptions` in Vite 8 ([migration guide](https://vite.dev/guide/migration)), so some older plugins may be incompatible.
- **Risks:**
  - Web Workers (AI) and WASM must be bundled correctly for the `tauri://` and `https://localhost` schemes.
  - Environment-specific builds (`VITE_PLATFORM=web|desktop|android`) must not leak native adapters into the wrong bundle.
- **Phase 1 tests:** a worker-based AI runs in all three shells; per-platform builds contain only their own adapter (bundle analysis).

### 3.4 Tailwind CSS (4.3) and shadcn/ui
- **Why suitable:**
  - Tailwind 4 provides logical utilities (`ms-*`, `me-*`, `ps-*`, `pe-*`, `start-*`, `end-*`, `text-start`, `border-s`, `rounded-s`) plus `rtl:` and `ltr:` variants.
  - **Verified:** shadcn/ui has first-class RTL. With `rtl: true` in `components.json` its CLI converts physical classes to logical ones, and it provides a `DirectionProvider` for Radix.
- **Responsibilities:** design tokens (CSS variables), component primitives (dialog, sheet, tabs, toast, dropdown) and theming (light/dark).
- **Limitations:** shadcn components are copied into the repo; upstream fixes must be merged manually.
- **Risks:**
  - Physical classes (`ml-*`, `left-*`) slipping in. Mitigated by a lint rule banning them outside an allowlist.
  - Portal-based components (popovers, toasts) must inherit `dir`.
- **Alternatives:** Radix Themes or Mantine are not needed.
- **Phase 1 tests:** visual snapshots in `fa`/`en` × light/dark; keyboard navigation of dialogs; a lint rule for physical properties.

### 3.5 Zustand (5.1)
- **Why suitable:** minimal global state for UI, settings, the active session view and connection status; works outside React, e.g. in transport callbacks and Phaser scenes.
- **Responsibilities:** client-only state. The **session client** owns confirmed game state and exposes it through a Zustand store slice.
- **Limitations:** no built-in persistence safety; persisted slices must go through `LocalStore`.
- **Risks:** storing large immutable game states with naive selectors can cause re-render churn.
- **Phase 1 tests:** a session-store reducer driven by recorded event streams.

### 3.6 TanStack Query (5.108)
- **Why suitable:** caching, retries, request deduplication and background refetch for REST (profiles, friends, history, leaderboards).
- **Responsibilities:** server state over REST only.
- **Limitations:** not designed for ordered event streams.
- **Risk:** putting socket game events into the Query cache would break ordering. Rule: sockets update the session store; socket *notifications* may invalidate Query keys (for example, friend request received → invalidate `['friends']`).
- **Phase 1 tests:** offline/online transitions with `onlineManager` wired to platform network status (Capacitor `@capacitor/network`, browser events).

### 3.7 Game rendering: React + SVG + Canvas, and Phaser (deferred)
- **Board games (React + SVG):**
  - crisp at any DPI and accessible (ARIA roles, focusable cells);
  - easy hit-testing; animatable with CSS transforms;
  - direction-neutral (boards are *not* mirrored in RTL; see [UI_GUIDELINES.md](UI_GUIDELINES.md)).
- **Draw & Guess (Canvas 2D):** pointer events produce normalized strokes; optional smoothing with `perfect-freehand` (MIT, 1.2.3).
- **Phaser 4.2 (MIT):**
  - **Verified:** Phaser 4 rebuilt its renderer around WebGL, and the Canvas renderer is **deprecated**.
  - The official React template bridges React and Phaser through an `EventBus`.
  - **Decision D-21:** Phaser is added only when the first arcade game is scheduled (not before Phase 5). The SDK renderer contract ([GAME_SDK.md](GAME_SDK.md)) already supports a `phaser` renderer kind.
  - **Integration risks:**
    - WebGL availability and performance on WebKitGTK/Linux and low-end Android;
    - double instantiation under StrictMode;
    - keeping Phaser out of the Zustand render loop (scene reads the store imperatively);
    - bundle size, mitigated by lazy loading per game.
- **Phase 1 tests (SVG/Canvas only):** Canvas stroke capture latency on Android; SVG board performance.

### 3.8 Routing (recommended addition)
- TanStack Router: type-safe routes and search params; integrates with TanStack Query; supports browser, hash and memory history.
- **Recommended:** browser history on web, and hash or memory history in the Tauri/Capacitor shells. Deep links (`patriki://join/...` or `https` app links) are handled by platform code and translated into router navigation.
- **Alternative:** React Router (npm `react-router` 8.5.x) is equally viable. Choose once and keep it.
- **Phase 1 test:** reload and deep-link behavior in each shell.

### 3.9 Localization (recommended addition)
- i18next + react-i18next with **ICU MessageFormat** (i18next-icu) for plurals and selects.
  - **Assumption:** `fa` uses CLDR categories `one`/`other`; verify with the `Intl.PluralRules` output.
- `packages/i18n` is shared by client and server (notifications, emails).
- Number and date formatting through `Intl`:
  - `fa-IR` uses Persian digits by default, with a user toggle;
  - Solar Hijri dates via `Intl.DateTimeFormat('fa-IR-u-ca-persian')`.
- **Phase 1 tests:** the Persian calendar and digits render identically in WebView2, WKWebView, WebKitGTK and Android WebView. **Assumption:** each engine ships full ICU data; WebKitGTK depends on the system ICU.

---

## 4. Platforms

### 4.1 Tauri 2 and React integration (desktop)
- **Verified:**
  - Tauri 2.13.0 (2026-11-28) uses WebView2 on Windows, WKWebView on macOS and WebKitGTK 4.1 on Linux (Ubuntu 22.04+ / Debian 12+ / Fedora 37+ class).
  - The default frontend origin is `http://tauri.localhost` on Windows and Android, or `https://` with `useHttpsScheme: true`, and `tauri://localhost` on macOS and Linux ([config reference](https://v2.tauri.app/reference/config/)).
  - Changing `useHttpsScheme` resets local storage and IndexedDB, so it **must be decided before first release**.
- **Responsibilities (Rust side):**
  - LAN host WebSocket server (`axum`/`tokio-tungstenite`, MIT);
  - mDNS advertise/browse (`mdns-sd`, Apache-2.0 OR MIT);
  - OS keychain (`keyring` 4.2, MIT OR Apache-2.0);
  - optional SQLite (`tauri-plugin-sql`);
  - auto-update (`tauri-plugin-updater`, signed manifests);
  - deep links.
- **Limitations:**
  - three different web engines, so CSS and JS feature parity must be tested;
  - Linux WebKitGTK GPU acceleration varies;
  - no cross-compilation, so each OS must be built on its own runner ([Tauri distribute docs](https://v2.tauri.app/distribute/)).
- **Integration risks:**
  - capability misconfiguration exposing commands to the webview;
  - mixed-content rules for `ws://` from `tauri://localhost` (unverified);
  - code-signing costs (Windows certificate or Azure Trusted Signing; Apple Developer ID + notarization).
- **Alternative:** Electron (used by Poly Arena) is heavier and is not reconsidered. Tauri's own mobile support is noted but not used because Capacitor is confirmed.
- **Phase 1 tests:**
  - build and launch on Windows, macOS and Linux runners;
  - IPC round-trip and capability denial;
  - `ws://` LAN connection from the webview on each OS;
  - keychain read/write;
  - WebdriverIO smoke test.

### 4.2 Capacitor and the shared React application (Android)
- **Verified (Capacitor 9):** Node ≥ 24; minSdk 26 (Android 8.0); compile and target SDK 37 (Android 17); Android Studio 2026.1.4+; AGP 9.4/Gradle 9; edge-to-edge by default; R8 enabled in release builds ([Updating to 9.0](https://github.com/ionic-team/capacitor-docs/blob/main/docs/main/updating/9-0.md)).
- **Verified:** Google Play requires new apps and updates to target **API 36+ from 2026-08-31**. Capacitor 9 targets 37.
- **Verified:** The Android WebView origin defaults to `https://localhost` (`androidScheme: https`). **Mixed content and cleartext are disabled by default** ([Capacitor config](https://capacitorjs.com/docs/config)).
- **Responsibilities:** wrap `apps/web/dist`; native plugins for:
  - app lifecycle (`@capacitor/app`);
  - network status (`@capacitor/network`);
  - haptics;
  - preferences;
  - keep-awake while hosting (`@capacitor-community/keep-awake`, currently v8);
  - QR scanning (candidate `@capacitor/barcode-scanner`);
  - the **local patriki LAN plugin** (Kotlin).
- **Limitations:**
  - community plugins lag behind majors. **Verified:** `@capacitor-community/sqlite` 8.1.1, `@aparajita/capacitor-secure-storage` 8.0.1 and `keep-awake` 8.0.1 are all Capacitor 8 majors;
  - the WebView pauses JS in the background.
- **Risks:**
  - **Risk TR-01:** plugin incompatibility with Capacitor 9. Mitigation: the Phase 1 spike verifies each plugin; fallback to Capacitor 8.6.x (still compliant until the Play requirement moves to API 37, expected August 2027 — **Assumption**).
  - **Risk TR-02:** Android 17 local-network permission (§4.4).
- **Phase 1 tests:**
  - debug and release builds on CI (Ubuntu);
  - launch on an API 26 emulator and an API 37 emulator plus at least one physical device;
  - plugin matrix;
  - background and resume behavior of sockets.

### 4.3 Native Android capabilities required

| Capability | API / permission | Phase |
|---|---|---|
| LAN host server socket | Kotlin WebSocket server (candidates: Java-WebSocket, MIT; Ktor CIO, Apache-2.0) | Phase 1 spike |
| LAN discovery | `NsdManager` (DNS-SD); `FLAG_SHOW_PICKER` system picker on Android 17 | Phase 1 spike |
| Local network access | `ACCESS_LOCAL_NETWORK` runtime permission when targeting API 37 | Phase 1 spike |
| Multicast receive (UDP fallback only) | `CHANGE_WIFI_MULTICAST_STATE` + `WifiManager.MulticastLock` | Optional |
| Keep screen on while hosting | Keep-awake plugin / `FLAG_KEEP_SCREEN_ON` | Phase 2 |
| Background hosting | Foreground service (type to be decided; Play Console declaration needed) | Future (not MVP) |
| Secure token storage | Android Keystore-backed plugin | Phase 1 spike |
| QR scan | Camera permission + scanner plugin | Phase 2 |
| Push notifications | FCM or an alternative provider (Open Question Q-08) | Phase 5 |

### 4.4 LAN discovery and hosting on desktop and Android
- **Verified (Capacitor docs, Android 17):** apps targeting API 37 need the `ACCESS_LOCAL_NETWORK` runtime permission to connect to local-network devices. Without it, connections **fail or time out without a clear error**; the WebView reports `net::ERR_LOCAL_NETWORK_PERMISSION_MISSING`.
- **Verified (search synthesis citing developer.android.com):** the `NsdManager` system picker (`DiscoveryRequest.FLAG_SHOW_PICKER`) grants access to a user-selected device without the broad permission.
  - **Assumption:** whether *accepting* inbound connections as a host also requires the permission is not documented in the sources retrieved; to be tested in Phase 1.
- **Verified (search synthesis citing Apple TN3179; the page itself could not be fetched):** since macOS 15, non-sandboxed apps trigger a Local Network privacy prompt on first local-network use. `NSLocalNetworkUsageDescription` and `NSBonjourServices` (`_patriki._tcp`) must be declared.
- **Verified (Microsoft Learn via search):** Windows Defender Firewall prompts when an app listens for inbound connections. Installers can pre-register rules, but this needs elevation; Tauri's default per-user NSIS install is not elevated.
- **Linux:** ufw/firewalld may block the game port and UDP 5353 (mDNS).
- **Why not Socket.IO on LAN (D-12):**
  - no maintained, verified Socket.IO v4 *server* exists for Android. `socketio4j/netty-socketio` claims v4 support but is unverified, and Netty on Android adds size and quirks;
  - `socketioxide` (Rust, MIT, 0.19.1) exists for desktop only and is pre-1.0;
  - a plain WebSocket server is mature on both platforms, and the patriki envelope already provides sequencing, acks and resync, which Socket.IO does not guarantee anyway (at-most-once delivery).
  - Socket.IO **remains the online transport**.
  - **Open Question Q-04** asks the user to confirm this LAN-only deviation.
- **LAN client path (D-13 note):**
  - Capacitor blocks `ws://` from `https://localhost` unless `allowMixedContent` and cleartext are enabled globally.
  - **Recommended:** route LAN client sockets through a native bridge (`tauri-plugin-websocket` on desktop; OkHttp WebSocket in the Kotlin plugin on Android). This avoids weakening WebView security settings and enables future certificate pinning.
  - The Phase 1 spike compares this with the plain WebView socket.

### 4.5 WebSocket behavior across mobile backgrounding and reconnection
- **Verified (search synthesis citing developer.android.com and the Capacitor App API):** when the app is backgrounded, the WebView's JavaScript is paused and Doze throttles the network, so open sockets typically drop. `@capacitor/background-runner` is for short periodic tasks, not persistent sockets.
- **Design consequences:**
  1. Every online session survives disconnects through **resume-by-sequence**: the client sends `lastSeq` and receives missed events or a snapshot. Socket.IO connection-state recovery covers short gaps (`maxDisconnectionDuration` of about 2 minutes).
  2. On the `@capacitor/app` `resume` event the client force-checks the connection and resyncs.
  3. Turn clocks are server-side. A backgrounded player times out according to game rules and the disconnect grace period.
  4. A LAN **host** that goes to the background pauses the match for everyone. The MVP keeps the screen awake and warns the host; a foreground service is a later option.
- **Phase 1 tests:** scripted background/resume cycles (`adb shell input keyevent`, Doze `dumpsys deviceidle force-idle`) measuring reconnect time and event loss.

### 4.6 Offline persistence
- **Verified (Capacitor storage guide):** `localStorage` is transient. IndexedDB may be evicted (on iOS especially); on Android the *persisted storage API* can mark IndexedDB as persisted. Capacitor Preferences avoids eviction but is for small data. SQLite plugins are recommended for larger data.
- **Decision D-23:**
  - a `LocalStore` port (repositories for settings, local profile, local match history, replays and crash-recovery snapshots);
  - default adapter: IndexedDB via Dexie 4 (Apache-2.0) with `navigator.storage.persist()`;
  - critical small values (device ID, language, theme) mirrored in Capacitor Preferences or Tauri `plugin-store`;
  - SQLite adapters (`tauri-plugin-sql`, `@capacitor-community/sqlite`) evaluated in spike SP-05;
  - the iOS future likely needs the SQLite adapter.
- **Phase 1 tests:** persistence across app updates and reinstall-without-clear; storage-pressure behavior on Android; migration of a stored schema version.

### 4.7 Cross-platform filesystem access
- File access is limited to:
  - exporting and importing replays (`.patriki-replay.json`);
  - logs;
  - optional avatar images.
- Desktop uses `tauri-plugin-fs`/`dialog` with **scoped** paths (app data and user-picked files only). Android uses the Capacitor Filesystem or Share plugins and the system picker. The web target uses download/upload APIs.
- **Risk:** broad filesystem scopes in Tauri capabilities. Mitigation: allow only `$APPDATA/patriki/**` and dialog-selected paths.

### 4.8 Secure local storage
- **Decision D-24:**
  - Desktop: a small Rust command using the `keyring` crate (Windows Credential Manager, macOS Keychain, Linux Secret Service). If Secret Service is unavailable on Linux, do not persist the refresh token (session-only login) and inform the user.
  - Android: a Keystore-backed plugin. The candidate `@aparajita/capacitor-secure-storage` (MIT) needs Capacitor 9 verification; fallback is a ~150-line in-house Kotlin plugin (AES-GCM key in Android Keystore, ciphertext in app-private storage).
  - `tauri-plugin-stronghold` (2.4.0, not marked deprecated on the official page as of the audit) is heavier than needed for one token.
- **Never:** `localStorage`, IndexedDB or Capacitor Preferences for refresh tokens ([SECURITY.md](SECURITY.md) S-C3).

### 4.9 Packaging and distribution

| Target | Format | Signing | Status |
|---|---|---|---|
| Windows | NSIS (per-user) and/or MSI | Authenticode (certificate or Azure Trusted Signing); unsigned triggers SmartScreen | Open Question Q-09 (certificate budget) |
| macOS | DMG / `.app` | Developer ID + **notarization** required for a normal Gatekeeper experience | Q-09 |
| Linux | AppImage + `.deb` (+ `.rpm`; Flatpak later) | Optional GPG | — |
| Android | AAB (Play) and/or APK (direct, local stores) | Release keystore in CI secrets; Play App Signing | Q-08 (distribution channels) |
| Updates | `tauri-plugin-updater` with signed manifests (desktop); store updates (Android) | Updater private key in CI secrets | — |

**Risk:** Poly Arena shipped an APK signed with debug keys, and PlotaGame ships unsigned or ad-hoc binaries. patriki's release gate forbids both ([TESTING_STRATEGY.md §8](TESTING_STRATEGY.md#8-release-quality-gates)).

---

## 5. Development infrastructure

### 5.1 pnpm
- **Why suitable:** strict, non-flat `node_modules` prevents phantom dependencies; workspace protocol; catalogs for version alignment.
- **Verified (pnpm 11/12):**
  - settings live in `pnpm-workspace.yaml`, and `.npmrc` is restricted to auth and registry;
  - `minimumReleaseAge` (default 1 day) and `blockExoticSubdeps` (default true) are on by default;
  - `allowBuilds` replaces `onlyBuiltDependencies`;
  - Corepack is **not** bundled with Node 25+, so use the `packageManager` field with `pmOnFail` and `pnpm/action-setup` in CI.
- **Recommended:** `minimumReleaseAge: 4320` (3 days); an explicit `allowBuilds` allowlist (expected: `argon2`/`@node-rs/argon2` prebuilds, `prisma` engines if any, `esbuild` only if still required); catalogs for React, TypeScript and Vitest versions.
- **Risk:** Tauri and Capacitor CLIs expect npm-style layouts in places. **Phase 1 test:** both CLIs run from the workspace.

### 5.2 Turborepo
- **Why suitable:** task graph caching (`build`, `typecheck`, `lint`, `test`) across ~15 packages.
- **Limitations:** remote cache requires Vercel or a self-hosted implementation of the open API; `boundaries` is experimental.
- **Phase 1 tests:** cache hits locally and in CI; `turbo run test --affected` on pull requests.

### 5.3 Docker
- **Responsibilities:** `infrastructure/docker/compose.dev.yml` runs PostgreSQL 18 and Redis 8 for development and CI. A multi-stage `apps/server` image uses a distroless or slim Node 24 base, non-root, with read-only filesystem where possible.
- **Note:** Docker Desktop 29.6 is installed on the audit machine. Image tags will be pinned **by digest** in Phase 1; the Docker Hub API was not reachable during Phase 0.

### 5.4 GitHub Actions
- **Recommended hardening** (lessons from PlotaGame `build.yml`):
  - workflow-level `permissions: contents: read`, elevated per job only for releases;
  - SHA-pinned third-party actions with Dependabot updates;
  - no secrets in `pull_request` workflows from forks;
  - artifact attestations / SBOM (CycloneDX) for releases.
- **Matrix:** `ubuntu-latest` (lint, unit, server integration with service containers, Linux desktop build, Android build), `windows-latest` and `macos-latest` (desktop builds + WebdriverIO smoke).

---

## 6. Backend

### 6.1 NestJS (12.6)
- **Why suitable:** modular DI structure; first-class WebSocket gateways with the Socket.IO adapter; guards, pipes and interceptors for cross-cutting concerns; testing utilities.
- **Verified (search synthesis citing the v12 release notes and migration guide):** NestJS 12 is ESM-ready, supports Standard Schema validation, needs Node 20.19+/22.12+ at runtime, newer Node for the CLI, and **TypeScript 6**.
- **Responsibilities:** REST API; Socket.IO gateways; session authority host; schedulers; Prisma access.
- **Limitations:** decorator metadata ties it to `emitDecoratorMetadata`, which works under TS 6.
- **Risks:**
  - ESM + Prisma 7 generated client + Vitest configuration complexity;
  - gateway handlers that trust payload identity. Mitigated by a mandatory `WsAuthGuard` plus a `@Actor()` decorator sourced from `socket.data`.
- **Alternatives:** Fastify-only or Hono servers are not reconsidered.
- **Phase 1 tests:** skeleton boots under ESM with Prisma 7 and the Redis Streams adapter; Vitest runs gateway tests.

### 6.2 Socket.IO (4.8)
- **Verified ([connection state recovery](https://socket.io/docs/v4/connection-state-recovery)):**
  - recovery works with the in-memory, **Redis Streams** and MongoDB adapters. It does **not** work with the classic Redis adapter;
  - `skipMiddlewares: true` can bypass auth checks on recovery, so patriki keeps it `false`.
- **Verified ([delivery guarantees](https://socket.io/docs/v4/delivery-guarantees)):** ordering is guaranteed per connection. Delivery is **at most once**; at-least-once needs application acks or retries and offsets.
- **Verified ([Redis adapter docs](https://socket.io/docs/v4/redis-adapter/)):** sticky sessions are still required for multi-node deployments with HTTP long-polling.
- **Recommended:**
  - native shells use `transports: ['websocket']`; the web target keeps long-polling fallback behind sticky sessions;
  - `maxHttpBufferSize` around 32 KiB;
  - default heartbeat (`pingInterval` 25 s, `pingTimeout` 20 s) for presence.
- **Phase 1 tests:** two server instances behind a local proxy with the Redis Streams adapter; kill and restore a client connection mid-session; verify ordered delivery and resync.

### 6.3 REST APIs
- **Responsibilities:** auth, profiles, settings, friends, history, leaderboards, reports, catalog. Versioned under `/v1`.
- **Specification:** the contracts come from zod schemas in `packages/protocol`. An OpenAPI document is generated for documentation (generator choice is Phase 1).

---

## 7. Data

### 7.1 PostgreSQL (18)
- **Why suitable:** relational integrity for social graphs, ratings and audit trails; JSONB for game configs and action payloads; partial unique indexes.
- **Decision:** 18.x for Phase 1–2. PostgreSQL 19 (released 2026-11-19) is re-evaluated when managed providers support it.
- **Phase 1 tests:** migrations apply on 18; `uuidv7()` availability (**Assumption:** native in PG 18) versus app-generated UUIDv7.

### 7.2 Prisma (7.10.1, pinned)
- **Verified:** Prisma 7 (2025-11-19) has a Rust-free TypeScript query compiler, **mandatory driver adapters** (`@prisma/adapter-pg`), `prisma.config.ts` and an explicit client output path with ESM. Prisma 8 is a release candidate.
- **Limitations:**
  - partial indexes, check constraints and some exclusion constraints require hand-edited migration SQL;
  - `SELECT ... FOR UPDATE` row locking needs `$queryRaw`;
  - interactive transactions have timeouts.
- **Risks:** `prisma@latest` resolving to an RC (**Verified**); ESM interop with NestJS.
- **Phase 1 tests:** generate the client, run migrations and a transaction with a row lock via `$queryRaw` in CI.

### 7.3 Redis (8)
- **Responsibilities:**
  - presence;
  - live session state cache and dedupe sets;
  - matchmaking queues;
  - rate-limit buckets;
  - Socket.IO Redis Streams adapter;
  - timers (BullMQ delayed jobs or sorted sets);
  - leaderboard caches.
- **Not responsible for:** anything that cannot be rebuilt from PostgreSQL.
- **License:** see [LICENSE_AUDIT.md §5](LICENSE_AUDIT.md#5-infrastructure-software). Valkey (BSD-3) is a protocol-compatible fallback **documented, not substituted**.
- **Phase 1 tests:** Redis Streams adapter, a Lua compare-and-set script for session state, and the rate limiter.

---

## 8. Testing tools

- **Vitest 5:** unit and integration tests for engines, SDK, net, server modules and React components (jsdom/happy-dom). `fast-check` (MIT) for property-based engine tests.
- **Playwright 1.65:** web e2e (Chromium + WebKit, the latter approximating WKWebView), RTL/LTR visual regression and multi-context multiplayer tests (several browser contexts in one test).
- **WebdriverIO + `@wdio/tauri-service`:** desktop e2e. **Verified:** the embedded driver supports macOS; `tauri-driver` supports Windows and Linux only.
- **Android:** WebdriverIO + Appium UiAutomator2 with WebView context switching. Set up in Phase 2; in Phase 1 only the build and a manual smoke check.
- Details in [TESTING_STRATEGY.md](TESTING_STRATEGY.md).

---

## 9. Technical risk register (summary)

| ID | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| TR-01 | Community Capacitor plugins not yet compatible with Capacitor 9 | Medium | Medium | Spike SP-04/05; fallback Capacitor 8.6.x or in-house plugins |
| TR-02 | Android 17 local-network permission breaks LAN silently | High | High | Request `ACCESS_LOCAL_NETWORK` with rationale UI; test on API 37; NSD picker flow |
| TR-03 | mDNS blocked (client isolation, guest Wi-Fi, firewalls) | High | Medium | QR + manual IP fallback; troubleshooting UI; optional UDP beacon |
| TR-04 | `ws://` from secure WebView origins blocked (mixed content) | High | High | Native LAN client bridge (D-13 note); spike SP-03 |
| TR-05 | WebKitGTK performance and compatibility on Linux | Medium | Medium | Linux smoke and perf tests; SVG-first rendering |
| TR-06 | Prisma `latest` tag points to an RC | Verified | Medium | Exact pins; Renovate rule to ignore pre-releases |
| TR-07 | TS 7 ecosystem transition | Medium | Low | Stay on TS 6.0 until typescript-eslint and NestJS support TS 7 |
| TR-08 | Mobile backgrounding drops sockets | Verified | Medium | Sequence resume + recovery + server clocks |
| TR-09 | Code-signing cost and process (Windows/macOS) | High | Medium | Budget decision Q-09; unsigned builds only in a preview channel |
| TR-10 | Availability of US-based services (Google Play, FCM, GitHub, cloud providers) for users in Iran; international connectivity | Unknown | High | **Open Question Q-08** (target geography, hosting region, store and push providers) |
| TR-11 | Redis license ambiguity for some deployment models | Low | Medium | Unmodified self-hosted use; legal review; Valkey fallback |
