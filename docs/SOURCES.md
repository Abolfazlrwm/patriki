# Sources and Evidence Register

| | |
|---|---|
| **Purpose** | One place that lists every source used in Phase 0, what it verified and how reliable it is |
| **Access dates** | 2026-12-09 (initial research) and 2026-12-09/10 (review and re-verification pass) |
| **Method** | Source code (pinned commits), package registries, official documentation retrieved directly, through official source repositories, or rendered in a headless browser when scripts were blocked |

> **Source types:**
>
> - **Primary:** the official repository, registry, standard or vendor page itself.
> - **Official mirror:** an official repository containing the vendor's own documentation source.
> - **Secondary:** a search-engine synthesis citing official pages that could not be opened directly. Claims resting only on secondary sources are labeled **Assumption** or explicitly qualified in the documents.

---

## 1. Audited repositories (primary — source code)

| ID | Source | Pinned evidence | Verified | Used in |
|---|---|---|---|---|
| S-01 | [PlotaGame](https://github.com/AMiR-Mofateh/PlotaGame) | `259395da766bb49d1a25b2c7fe181aa568d02c17` (`ui-development`) | Architecture, engines, AI, protocol, accounts, CI, tests, translations | [REPOSITORY_AUDIT.md](REPOSITORY_AUDIT.md) |
| S-02 | GitHub REST API for PlotaGame | Repository, releases and workflow-run endpoints | `license: null`; releases v2.0.0–v2.1.1; CI success on the audited SHA | [REPOSITORY_AUDIT.md](REPOSITORY_AUDIT.md), [LICENSE_AUDIT.md](LICENSE_AUDIT.md) |
| S-03 | [Open Party Lab](https://github.com/Hartwich/Open-Party-Lab) + 22 game repositories | `94c4d32751bb61507cd78975209ec9e1ec07e5b1` | SDK contract, socket handling, licenses of all game repos | [REFERENCE_PROJECTS.md](REFERENCE_PROJECTS.md) |
| S-04 | [Poly Arena](https://github.com/Ilyes-Jamoussi/cross-platform-multiplayer-game) | `18cad045b466b9cb0fad6f68fdff6fbf8b26075b` | Gateways, auth guard, release workflow, Android signing | [REFERENCE_PROJECTS.md](REFERENCE_PROJECTS.md) |
| S-05 | [Playhouse](https://github.com/sanjinder/MultiplayerGames) | `ec97e91f19e5e437c4e5f9c06b882d57a4d624ca` | Room manager, games, Socket.IO usage, content sources | [REFERENCE_PROJECTS.md](REFERENCE_PROJECTS.md) |
| S-06 | [Plato games catalog](https://platoapp.com/en/games) + six category pages | Retrieved 2026-12-09 | 56 games + Voice; categories; social and retention themes | [REFERENCE_PROJECTS.md](REFERENCE_PROJECTS.md) |

## 2. Registries and repository metadata (primary)

| ID | Source | Verified | Used in |
|---|---|---|---|
| S-07 | npm registry (`npm view <pkg> version license dist-tags engines`) | Every JavaScript version, license, dist-tag and engine range cited, including `prisma@latest` = `8.0.0-rc.42` | [TECH_STACK_DECISIONS.md](TECH_STACK_DECISIONS.md), [LICENSE_AUDIT.md](LICENSE_AUDIT.md) |
| S-08 | crates.io API | Rust crate versions and licenses (axum, tokio-tungstenite, mdns-sd, keyring, rcgen, socketioxide, Tauri plugins) | Same |
| S-09 | GitHub repository license API | Licenses of shadcn/ui, Valkey, Java-WebSocket, Ktor, OkHttp, Vazirmatn, Roboto Classic, chessground, chess.js, Stockfish, netty-socketio (socketio4j), socketioxide, mdns-sd, Capacitor community plugins, `@noble/*` | [LICENSE_AUDIT.md](LICENSE_AUDIT.md) |

## 3. Platforms (primary or official mirror)

| ID | Source | Verified |
|---|---|---|
| S-10 | [Tauri v2.13.0 release](https://github.com/tauri-apps/tauri/releases/tag/tauri-v2.13.0) | Published 2026-11-28 |
| S-11 | [Tauri configuration reference](https://v2.tauri.app/reference/config/) | `useHttpsScheme` (default `http://<scheme>.localhost` on Windows and Android); `tauri://localhost` app URLs |
| S-12 | [Tauri WebDriver testing](https://v2.tauri.app/develop/tests/webdriver/) | WebdriverIO service with an embedded driver supports Windows, Linux and macOS; `tauri-driver` for Windows and Linux |
| S-13 | [Tauri Stronghold plugin](https://v2.tauri.app/plugin/stronghold/) | No deprecation notice on the page at access time |
| S-14 | [Capacitor "Updating to 9.0"](https://github.com/ionic-team/capacitor-docs/blob/main/docs/main/updating/9-0.md) (official docs source) | Node 24+; minSdk 26; compile/target SDK 37; Android Studio 2026.1.4+; AGP 9; edge-to-edge; R8; `ACCESS_LOCAL_NETWORK` requirement; iOS 16 and Xcode 27 |
| S-15 | [Capacitor live-reload guide](https://github.com/ionic-team/capacitor-docs/blob/main/docs/main/guides/live-reload.md) (official docs source) | `net::ERR_LOCAL_NETWORK_PERMISSION_MISSING` in the WebView without the permission |
| S-16 | [Capacitor storage guide](https://github.com/ionic-team/capacitor-docs/blob/main/docs/main/guides/storage.md) (official docs source) | `localStorage` is transient; IndexedDB eviction (iOS) and the Android persisted-storage option; Preferences for small data; SQLite recommended |
| S-17 | [Capacitor configuration reference](https://github.com/ionic-team/capacitor-docs/blob/main/docs/main/reference/config.md) (official docs source) | `androidScheme` defaults to `https`; `allowMixedContent`; cleartext disabled by default since API 28 |
| S-18 | [`@capacitor/app` README](https://github.com/ionic-team/capacitor-plugins/blob/main/app/README.md) | `pause`, `resume`, `appStateChange` events |
| S-19 | [Android 17 behavior changes](https://github.com/android/skills/blob/main/system/glance-appwidget-updates-and-memory/references/android/about/versions/17/behavior-changes-17.md) (copy in Google's official `android/skills` repository) | `ACCESS_LOCAL_NETWORK` runtime permission for apps targeting API 37, in the `NEARBY_DEVICES` group; system pickers as an alternative; opt-in on Android 16 |
| S-20 | [Google Play target API requirements](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en) | From 2026-08-31 new apps and updates must target API 36; extension available to 2026-11-01 |
| S-21 | [Apple TN3179 — Understanding local network privacy](https://developer.apple.com/documentation/technotes/tn3179-understanding-local-network-privacy) (rendered in headless Edge) | Introduced in macOS 15. Outgoing TCP to local addresses and sending multicast/broadcast **require** access. Listening for and accepting incoming TCP **does not**. Bonjour needs `NSBonjourServices` |
| S-22 | [Microsoft Learn — Windows Firewall for game developers](https://learn.microsoft.com/en-us/windows/win32/dxtecharts/games-and-firewalls) | A firewall dialog appears when an app accepts incoming connections; unblocking requires administrator rights. **This page is legacy**, so Windows 11 behavior is re-tested in SP-01 |

## 4. Frameworks and tooling (primary)

| ID | Source | Verified |
|---|---|---|
| S-23 | [React `<StrictMode>`](https://react.dev/reference/react/StrictMode) | Development-only double render and Effect re-run |
| S-24 | [Vite 8 announcement](https://vite.dev/blog/announcing-vite8) | Rolldown as the single Rust bundler; Oxc; Node 20.19+/22.12+ |
| S-25 | [TypeScript 7.0 announcement](https://devblogs.microsoft.com/typescript/announcing-typescript-7-0/) | No compiler API in 7.0 (expected in 7.1); runs side-by-side with 6.0; removed `target: es5`, `baseUrl`, `moduleResolution: node/node10/classic`, AMD/UMD/SystemJS |
| S-26 | npm `typescript-eslint` peer dependencies | `typescript: >=4.8.4 <6.1.0` |
| S-27 | [NestJS v12.0.0 release](https://github.com/nestjs/nest/releases/tag/v12.0.0) | ESM packages; Standard Schema; Node 20.19+/22.12+; new projects default to Vitest |
| S-28 | [NestJS migration guide](https://docs.nestjs.com/migration-guide) | `@nestjs/schematics` v12 requires TypeScript 6 as a peer dependency |
| S-29 | [pnpm v11.0.0 release](https://github.com/pnpm/pnpm/releases/tag/v11.0.0) | Node 22+; `minimumReleaseAge` default 1440 min; `blockExoticSubdeps` default `true`; `allowBuilds`; `.npmrc` limited to auth and registry |
| S-30 | [pnpm 12.0 release post](https://pnpm.io/blog/releases/12.0) | pnpm 12 is a rewrite of pnpm in Rust |
| S-31 | [Node.js release schedule](https://github.com/nodejs/Release/blob/main/schedule.json) | v24 LTS 2025-10-28, maintenance 2026-10-20, end-of-life 2028-04-30; v26 LTS 2026-10-28, end-of-life 2029-04-30 |
| S-32 | [Node.js distribution doc — nodejs/node#61207](https://github.com/nodejs/node/pull/61207) | Corepack "is no longer distributed as of Node.js v25.0.0" |
| S-33 | [Turborepo `boundaries` reference](https://turborepo.dev/docs/reference/boundaries) | Experimental |
| S-34 | [Phaser v4.0.0 release](https://github.com/phaserjs/phaser/releases/tag/v4.0.0) and v4 changelog | Released 2026-04-10; new render-node WebGL architecture; Canvas renderer deprecated |
| S-35 | [Tailwind CSS margin docs](https://tailwindcss.com/docs/margin) | `ms-*`/`me-*` map to `margin-inline-start/end` |
| S-36 | [shadcn/ui RTL](https://ui.shadcn.com/docs/rtl) | First-class RTL; `rtl: true`; `DirectionProvider` |
| S-37 | [Socket.IO connection state recovery](https://socket.io/docs/v4/connection-state-recovery) | Adapter compatibility (Redis adapter: no; Redis Streams: yes); `skipMiddlewares` caution |
| S-38 | [Socket.IO Redis adapter](https://socket.io/docs/v4/redis-adapter/) | Sticky sessions still required; no connection state recovery |
| S-39 | [Socket.IO delivery guarantees](https://socket.io/docs/v4/delivery-guarantees) | Ordering guaranteed; at-most-once by default |
| S-40 | [Socket.IO server options](https://socket.io/docs/v4/server-options/) | `pingInterval` 25000; `pingTimeout` 20000 (since v4.0.0); `maxHttpBufferSize` 1e6 |
| S-41 | [Prisma 7.0.0 release](https://github.com/prisma/prisma/releases/tag/7.0.0) | Driver adapter (or Accelerate URL) required; ESM client by default |
| S-42 | [PostgreSQL versioning policy](https://www.postgresql.org/support/versioning/) | 19.0 (2026-11-19 → 2031-11-19); 18.7 current minor (2025-09-25 → 2030-11-14) |
| S-43 | [PostgreSQL 18 UUID functions](https://www.postgresql.org/docs/18/functions-uuid.html) | Native `uuidv7()` |
| S-44 | [PostgreSQL License page](https://www.postgresql.org/about/licence/) | PostgreSQL License, "similar to the BSD or MIT licenses" |
| S-45 | [Redis `LICENSE.txt`](https://github.com/redis/redis/blob/unstable/LICENSE.txt) | From Redis 8: RSALv2 / SSPLv1 / AGPLv3 at the licensee's choice; ≤ 7.2 BSD-3 |
| S-46 | [Valkey repository](https://github.com/valkey-io/valkey) | BSD-3-Clause |
| S-47 | [Zustand README](https://github.com/pmndrs/zustand) | Vanilla stores usable without React (`zustand/vanilla`) |
| S-48 | [TanStack Query `onlineManager`](https://github.com/TanStack/query/tree/main/docs/framework/react/reference) | `onlineManager` API exists for wiring custom network status |
| S-49 | [`@noble/ciphers`](https://github.com/paulmillr/noble-ciphers) | Audited, synchronous, minimal ChaCha20 implementation (MIT) |

## 5. Standards, security and content (primary)

| ID | Source | Verified |
|---|---|---|
| S-50 | [OWASP Password Storage Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html) | Argon2id minimum 19 MiB / t=2 / p=1 (with equivalent alternatives); PBKDF2-HMAC-SHA256 600,000 |
| S-51 | [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html) | Single-factor passwords at least 15 characters (8 when used only within MFA); allow at least 64; blocklist check required |
| S-52 | [WCAG 2.2 SC 2.5.8 Target Size (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html) | 24 × 24 CSS px at level AA |
| S-53 | [Open Trivia DB API page](https://opentdb.com/api_config.php) | Data under CC BY-SA 4.0 |
| S-54 | [The Trivia API](https://the-trivia-api.com/) | CC BY-NC 4.0; commercial use requires a paid plan |
| S-55 | [Google Patents US8538910B2 (TrueSkill)](https://patents.google.com/patent/US8538910B2/en) | Active; adjusted expiration 2029-04-09; assignee Microsoft Technology Licensing (Google's legal-status caveat applies) |
| S-56 | [glicko.net](https://www.glicko.net/glicko.html) | Glicko and Glicko-2 "are in the public domain" |
| S-57 | [Vazirmatn repository](https://github.com/rastikerdar/vazirmatn) | OFL-1.1; release v33.003 (2022-06-22); Latin glyphs merged from Roboto |
| S-58 | [WCAG 2.2 SC 1.4.3 Contrast (Minimum)](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) and [SC 1.4.11 Non-text Contrast](https://www.w3.org/WAI/WCAG22/Understanding/non-text-contrast.html) | 4.5:1 for text (3:1 for large text) and 3:1 for UI components; relative-luminance contrast formula used to compute the token table in [UI_GUIDELINES.md](UI_GUIDELINES.md) |
| S-59 | [Docker Plans FAQ](https://www.docker.com/pricing/faq/) (quotes the Docker Subscription Service Agreement) | Docker Desktop without a paid subscription is limited to non-commercial open-source projects and commercial undertakings with fewer than 250 employees and less than US $10,000,000 annual revenue (personal and educational use are also free); government entities must subscribe |

## 6. Secondary sources (search syntheses) still relied upon

| ID | Topic | Status in the documents |
|---|---|---|
| X-01 | `NsdManager` system picker flag name (`DiscoveryRequest.FLAG_SHOW_PICKER`) | The picker concept is primary (S-19); the exact API name is **Assumption** until SP-02 |
| X-02 | WebView JavaScript pausing while the Android app is backgrounded | **Assumption** (community reports); measured in SP-06 |
| X-03 | Maintenance status of Java-WebSocket, Ktor CIO on Android and socketio4j's Socket.IO v4 support | Licenses are primary (S-09); suitability is **Assumption** until SP-02 |
| X-04 | Doze and App Standby network deferral | Widely documented by Android, but the official page was unreachable (see §7); treated as **Assumption** and measured in SP-06 |

## 7. Inaccessible resources (recorded)

| Resource | Result | Mitigation |
|---|---|---|
| `developer.android.com` (all pages tried) | HTTP 403 for scripts **and** for headless Edge from the audit network | Official mirror S-19; noted as evidence for TR-10 (geo-restricted developer resources) |
| `capacitorjs.com` docs | HTTP 403 for scripts | Official docs source repository (S-14 – S-17) |
| `redis.io/legal/licenses` | Bot-check page | Redis's own `LICENSE.txt` (S-45) |
| Docker Hub API | HTTP 403 | Image digests pinned in Phase 1 |
| Poly Arena's original GitLab history | Not public | Provenance caveat in [LICENSE_AUDIT.md](LICENSE_AUDIT.md) |
| PlotaGame local build | No Qt toolchain on the audit machine | GitHub Actions results (S-02) |
