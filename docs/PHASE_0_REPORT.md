# Phase 0 Report — Repository Audit, Technical Research and Architecture Foundation

| | |
|---|---|
| **Date** | 2026-12-09 (UTC) |
| **Result** | Phase 0 complete. **Phase 1 has not been started and requires explicit approval.** |
| **Workspace** | `D:\new Github\patriki` (git repository initialized on `main`; documentation only) |

> **Labels:** **Verified** · **Recommended** · **Assumption** · **Open Question** · **Risk** ([conventions](PROJECT_PLAN.md#label-conventions)).

---

## 1. What was inspected

| Subject | How | Pinned evidence |
|---|---|---|
| **PlotaGame** (primary) | Full source reading of core, networking, accounts, AI, tests, CI, translations; GitHub API (metadata, releases, workflow runs); static counts | `ui-development` @ `259395da766bb49d1a25b2c7fe181aa568d02c17`; all 5 branches and 4 tags listed |
| **Open Party Lab** | Source (server, protocol, game-core, SDK docs, CI); licenses of all 22 external game repos via the API | `main` @ `94c4d32751bb61507cd78975209ec9e1ec07e5b1` |
| **Poly Arena** | Source (NestJS gateways, guards, services, Electron main, Android Gradle, CI and release workflows); test counts | `main` @ `18cad045b466b9cb0fad6f68fdff6fbf8b26075b` |
| **Playhouse** | Full source (FastAPI + python-socketio, games, room manager, templates) | `main` @ `ec97e91f19e5e437c4e5f9c06b882d57a4d624ca` |
| **Plato catalog** | HTTP retrieval of `/en/games` and the six category pages (product research only) | Retrieved 2026-12-09 |
| **Technology stack** | npm registry (`npm view`: versions, licenses, dist-tags, engines), crates.io API, the Capacitor docs source repository, official pages (Tauri, Socket.IO, shadcn/ui, PostgreSQL), web searches with cited official sources | Raw notes in `.research/notes/` (git-ignored) |
| **Local environment** | Tool inventory | git 2.56.1, Node 24.16.0, pnpm 11.24.0, Rust 1.100.1, Docker 29.6.2, GitHub CLI 2.97.0 (authenticated). **No Android SDK or JDK installed** |

**Inaccessible or partially accessible resources (recorded explicitly):**
- `developer.android.com` and `capacitorjs.com` pages returned HTTP 403 to direct retrieval. They were verified through the Capacitor docs **source repository** on GitHub and through search syntheses citing the official pages.
- Apple TN3179 (Local Network privacy) could not be retrieved directly (JavaScript-rendered); its content was taken from a search synthesis.
- The Docker Hub API returned 403, so image tags will be pinned by digest in Phase 1.
- PlotaGame was **not built or tested locally** (no Qt toolchain); its build health comes from GitHub Actions results.
- Poly Arena's original GitLab history (cited by its README) is not public.

## 2. What was verified (highlights)

| Finding | Source |
|---|---|
| PlotaGame has **no license** (API `null`, no file); its engines depend on Qt types; its protocol is unauthenticated plaintext TCP; ratings are self-reported; PBKDF2 at 60,000 iterations; good server-side move validation, a `ply` duplicate guard and hidden-hand tests | [REPOSITORY_AUDIT.md](REPOSITORY_AUDIT.md) |
| Open Party Lab: Apache-2.0; reducer-style `ServerGame` contract with per-player projections; guarded socket handlers; bounded drawing state; `skipMiddlewares: true` and `origin: true` configurations (risks) | [REFERENCE_PROJECTS.md §A](REFERENCE_PROJECTS.md#a-open-party-lab--httpsgithubcomhartwichopen-party-lab) |
| Poly Arena: MIT; Angular + Flutter + Electron cause contract duplication in Dart; **actor spoofing** through payload `playerId`; release APK signed with **debug keys** | [REFERENCE_PROJECTS.md §B](REFERENCE_PROJECTS.md#b-poly-arena--httpsgithubcomilyes-jamoussicross-platform-multiplayer-game) |
| Playhouse: no license; server-side guess interception (good); unbounded stroke relay (bad); runtime content from CC BY-SA and CC BY-NC sources | [REFERENCE_PROJECTS.md §C](REFERENCE_PROJECTS.md#c-playhouse--httpsgithubcomsanjindermultiplayergames) |
| Plato lists 56 games plus Voice across six categories; asynchronous correspondence play, link invites, in-game chat and cosmetics-only monetization as retention themes | [REFERENCE_PROJECTS.md §D](REFERENCE_PROJECTS.md#d-plato-catalog--product-research-verified-from-httpsplatoappcomengames-and-category-pages) |
| Current versions: Tauri 2.13.0, Capacitor 9.1.1 (minSdk 26, target 37, Node ≥ 24), React 19.3.1, Vite 8.4, NestJS 12.6 (requires TS 6), TypeScript 7.0 lacks a JS API (typescript-eslint requires < 6.1), Prisma stable 7.10.1 while **`prisma@latest` = 8.0.0-rc.42**, Socket.IO 4.8.4, PostgreSQL 19 GA but 18.7 mature, Phaser 4.2.1, pnpm 12.28.0 | [TECH_STACK_DECISIONS.md §1](TECH_STACK_DECISIONS.md#1-version-baseline-verified-2026-12-09) |
| **Android 17** (target API 37): local-network connections need the `ACCESS_LOCAL_NETWORK` runtime permission and fail silently without it, including WebView loads | Capacitor docs source (`updating/9-0.md`, `guides/live-reload.md`) |
| Capacitor's default `https://localhost` origin blocks mixed content and cleartext by default; Tauri's origin is `http://tauri.localhost` (Windows, Android) or `tauri://localhost` (macOS, Linux) | Capacitor config docs; Tauri config reference |
| Socket.IO: connection-state recovery is **not** supported by the classic Redis adapter (Redis Streams adapter yes); delivery is at-most-once; sticky sessions are needed for polling | socket.io docs (retrieved) |
| shadcn/ui has first-class RTL (`rtl: true`); the Tauri WebdriverIO service supports macOS through an embedded driver | ui.shadcn.com/docs/rtl; v2.tauri.app WebDriver page |
| Vazirmatn: OFL-1.1, latest v33.003 (2022), Latin glyphs from Roboto (OFL-1.1); chessground and Stockfish are GPL-3.0; PostgreSQL License is permissive; Redis 8 is RSALv2/SSPLv1/AGPLv3 | [LICENSE_AUDIT.md](LICENSE_AUDIT.md) |

## 3. Decisions finalized

The full list is in [TECH_STACK_DECISIONS.md §2](TECH_STACK_DECISIONS.md#2-decision-records). The most consequential decisions:

1. **Rewrite all game rules in TypeScript** (no C++/Qt or WASM reuse; PlotaGame is a behavioral reference only).
2. **One React app** (`apps/web`) wrapped by Tauri (desktop) and Capacitor (Android); platform differences behind `PlatformServices` adapters chosen at build time.
3. **The same engine and session runtime in all three modes**, with three authorities (server, LAN host, local) and one transport-agnostic session protocol with `seq` ordering, `actionId` idempotency and resync.
4. **Online:** Socket.IO 4.8 with the Redis Streams adapter, handshake authentication, `skipMiddlewares: false`, and a **stateless authority** using a Redis snapshot cache plus a PostgreSQL action log with unique keys, so multiple instances work without sticky authority.
5. **LAN:** native host sockets (Rust / Kotlin) relaying to the host's TypeScript authority; mDNS + QR + manual discovery; joiners through a native bridge; never rated (D-12/D-13, pending Q-04).
6. **Verified competition only from server-finalized sessions** (Glicko-2); LAN and offline results are permanently unverified.
7. **Monorepo:** `apps/{web,desktop,mobile,server}`, `packages/{game-sdk,protocol,net,ui,i18n,platform,platform-tauri,platform-capacitor,config}`, `games/*`; proposed `services/*` become NestJS modules; `design-system` merges into `ui`; `game-engines`, `game-renderers`, `shared-types`, `shared-utils`, `api-client` and `auth` packages are dropped or folded ([ARCHITECTURE.md §7](ARCHITECTURE.md#7-monorepo-structure--evaluation-of-the-proposal)).
8. **Pins:** Node 24 LTS (≥ 24.15), pnpm 12.28.0, TypeScript 6.0.3, Prisma 7.10.1 (exact), PostgreSQL 18, Capacitor 9.1 (fallback 8.6), Tauri 2.13. Phaser is deferred until an arcade game.
9. **Security baseline:** Argon2id; 15-minute JWTs plus rotating hashed refresh tokens with reuse detection; OS secure storage; zod validation on every boundary; actor from the authenticated connection only; least-privilege CI.
10. **Game order:** Four in a Row → Chess → Backgammon → Draw & Guess.

## 4. Remaining risks

| ID | Risk | Severity | Mitigation / next step |
|---|---|---|---|
| TR-02 | Android 17 local-network permission breaks LAN silently | High | SP-02; permission UX; NSD picker |
| TR-04 | Mixed-content and cleartext policies block `ws://` LAN joins from WebViews | High | SP-03; native client bridge |
| TR-03 | mDNS blocked on many networks | Medium | QR + manual fallbacks; troubleshooting UI |
| TR-01 | Capacitor 9 community plugin lag | Medium | SP-04/SP-05/SP-09; fallback 8.6 or in-house plugins |
| TR-10 | Availability of US-based services and stores for users in Iran; hosting region | High (unknown) | **Q-08** decision before Phase 3 infrastructure work |
| TR-09 | Code-signing cost and process | Medium | **Q-09** |
| S-C1…S-C4 | Actor spoofing, ranking manipulation, token theft, secret leakage | Critical (design-time) | Controls specified; verified by tests in Phases 1–3 |
| S-H9 | Chat and drawing abuse | High | Reporting, blocking and moderation ship with chat |
| Content | Licensed fa/en word lists and quiz content | Medium | **Q-07** |
| TR-05 | WebKitGTK and low-end Android rendering performance | Medium | SVG-first; performance budgets; device testing |

## 5. Documents created

All documents are in the new repository at `D:\new Github\patriki`:

| Document | Path |
|---|---|
| Repository README | `D:\new Github\patriki\README.md` |
| Project plan | `D:\new Github\patriki\docs\PROJECT_PLAN.md` |
| Repository audit | `D:\new Github\patriki\docs\REPOSITORY_AUDIT.md` |
| Reference projects | `D:\new Github\patriki\docs\REFERENCE_PROJECTS.md` |
| Stack decisions | `D:\new Github\patriki\docs\TECH_STACK_DECISIONS.md` |
| Architecture | `D:\new Github\patriki\docs\ARCHITECTURE.md` |
| Game SDK | `D:\new Github\patriki\docs\GAME_SDK.md` |
| Hybrid networking | `D:\new Github\patriki\docs\HYBRID_NETWORKING.md` |
| Game catalog | `D:\new Github\patriki\docs\GAME_CATALOG.md` |
| Database schema | `D:\new Github\patriki\docs\DATABASE_SCHEMA.md` |
| Security | `D:\new Github\patriki\docs\SECURITY.md` |
| License audit | `D:\new Github\patriki\docs\LICENSE_AUDIT.md` |
| UI guidelines | `D:\new Github\patriki\docs\UI_GUIDELINES.md` |
| Testing strategy | `D:\new Github\patriki\docs\TESTING_STRATEGY.md` |
| Development roadmap | `D:\new Github\patriki\docs\DEVELOPMENT_ROADMAP.md` |
| Phase 0 report | `D:\new Github\patriki\docs\PHASE_0_REPORT.md` |

`.gitignore` excludes `.research/`, which contains the read-only reference clones and raw research notes.

## 6. Questions that require user input

| ID | Question | Why it matters | Default if unanswered |
|---|---|---|---|
| Q-01 | Should patriki be proprietary or open source (and under which license)? | Contributor terms, dependency policy, asset licensing | Treat as proprietary; keep the permissive-only dependency policy |
| Q-02 | Do you have a relationship with the PlotaGame authors, and could they grant a license? | Line-level porting of engines and AI | Independent implementation only |
| Q-03 | Is a shedding-type card game ("UNO-like") wanted later? | Needs an original name and design (trademark) | Not planned |
| Q-04 | Do you accept that **LAN uses plain WebSocket** with the patriki protocol (online stays Socket.IO)? | Embedded Socket.IO servers are unverified on Android | Proceed with D-12 |
| Q-05 | Public name "Four in a Row" — also rename the package id from `connect-four` to `four-in-a-row`? | Trademark caution; consistency | Keep the folder name, use the public name only |
| Q-06 | Primary account identifier: email, phone/SMS OTP or both? Which provider? | Iranian-audience expectations, cost, deliverability | Email + password in the MVP |
| Q-07 | Who authors or licenses the Persian and English word lists (and later quiz content)? | Draw & Guess cannot ship without content | Original authoring by the team |
| Q-08 | Target audience geography (Iran, diaspora, global), hosting region and provider, Android distribution (Google Play / Cafe Bazaar / Myket / direct APK), push and crash-reporting providers | Service availability and sanctions exposure, latency, store policies | Decide before Phase 3; the architecture stays provider-neutral |
| Q-09 | Budget and accounts for code signing (Windows certificate or Azure Trusted Signing; Apple Developer Program) | Install experience; notarization | Unsigned previews only; signing before beta |
| Q-10 | Pull Draw & Guess ahead of Backgammon? | Launch differentiator vs. moderation readiness | Keep the order (Backgammon first) |
| Q-11 | Password policy: NIST minimum of 15 characters, or 12 + blocklist? | Security vs sign-up friction | 12 + blocklist |
| Q-12 | Username rules (Persian letters allowed? reserved names?) | Search, impersonation, moderation | Persian and Latin letters, digits, `_`; 3–20 characters |
| Q-13 | Data retention periods and legal jurisdictions | Privacy compliance | Proposals in [DATABASE_SCHEMA.md §5](DATABASE_SCHEMA.md#5-data-retention) |
| Q-14 | Minimum user age and child-safety policy | Chat and drawing features, store ratings | 13+ (**Assumption**), pending legal review |
| Q-15 | Any desire for Stockfish-level chess analysis later? | GPL obligations | No GPL components |
| Q-16 | Redis licensing: accept Redis 8 after counsel review, or prefer Valkey? | License clarity | Redis 8 unmodified, with review before launch |
| Q-17 | Is a native Persian copywriter or reviewer available? | Quality of the Persian UX | Team members review; budget a professional before beta |
| Q-18 | Team size and timeline expectations | Roadmap estimates | 2 engineers + part-time design and QA |

## 7. Phase 1 implementation checklist

> To be executed **only after approval**. Order matters: items A–B unblock everything else; spikes (E) run in parallel with C–D.

**A. Repository and tooling**
- [ ] A1. Root `package.json` (`private`, `packageManager: "pnpm@12.28.0"`, `engines.node: ">=24.15"`), `.nvmrc` (`24`), `pnpm-workspace.yaml` (`apps/*`, `packages/*`, `games/*`; `minimumReleaseAge: 4320`; `blockExoticSubdeps: true`; explicit `allowBuilds`; catalogs for React, TypeScript and Vitest).
- [ ] A2. `turbo.json` tasks: `build`, `typecheck`, `lint`, `test`, `test:e2e`, with outputs and caching.
- [ ] A3. `packages/config`: `tsconfig.base.json` (TS 6.0.3, `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, ESM, no `baseUrl`), ESLint flat config (typescript-eslint; logical-CSS rule; engine-purity rules), Prettier, Vitest presets.
- [ ] A4. `dependency-cruiser` rules from [ARCHITECTURE.md §8.1](ARCHITECTURE.md#81-rules-enforced-by-dependency-cruiser-in-ci--d-27) + CI job.
- [ ] A5. License policy check (JavaScript and Rust) + `THIRD_PARTY_NOTICES` generator stub + `assets/ASSETS.md` register.
- [ ] A6. i18n key-parity check script.
- [ ] A7. GitHub Actions: `permissions: contents: read` default, SHA-pinned actions, a matrix (`ubuntu`, `windows`, `macos`), CodeQL, OSV-Scanner, secret-scanning push protection; Renovate or Dependabot (ignore pre-releases, so no Prisma 8 RC); CODEOWNERS; PR template with the security checklist.

**B. Shared packages (v0)**
- [ ] B1. `packages/game-sdk`: contracts ([GAME_SDK.md §4](GAME_SDK.md#4-typescript-interface-proposals)), runtime (`createSession`/`restoreSession`, seq, idempotency window, event filtering, basic clocks), RNG (`sfc32` + commitment helpers), canonical JSON + `stateHash`, conformance kit v0.
- [ ] B2. `packages/protocol`: zod schemas for the session envelope (`session.join/action/ack/reject/events/resync/snapshot/presence/ended`), error codes, `protocolVersion`.
- [ ] B3. `packages/net`: `Transport` interface, `LoopbackTransport`, `SessionClient` (ordering, gap detection, resync), `LocalAuthority`.
- [ ] B4. `packages/i18n`: i18next + ICU setup; `fa`/`en` resource skeletons; digit and Solar Hijri formatters; Persian normalization utilities (ی/ي, ک/ك, ZWNJ, diacritics, digits).
- [ ] B5. `packages/ui`: tokens ([UI_GUIDELINES.md §2](UI_GUIDELINES.md#2-visual-identity--firouzeh--saffron)), Tailwind 4 preset, shadcn init with `rtl: true` + `DirectionProvider`, primitives (Button, Dialog, Sheet, Tabs, Toast, Skeleton, Avatar, Badge), SVG board-grid primitive with keyboard focus.
- [ ] B6. `packages/platform` (+ `platform-tauri`, `platform-capacitor`): interfaces (`SecureStorage`, `LocalStore`, `Lifecycle`, `NetworkStatus`, `LanDriver`, `Discovery`); browser adapter; minimal Tauri and Capacitor adapters; build-time alias wiring.

**C. Reference game**
- [ ] C1. `games/connect-four` (public name "Four in a Row"; id per Q-05): engine, serializer, action and config schemas, golden logs, conformance kit passing.
- [ ] C2. AI (alpha-beta, 4 difficulty levels) running in a Web Worker through the SDK worker host; AI contract tests.
- [ ] C3. React/SVG renderer (drop animation, win highlight, colour-blind markers, keyboard play), `fa`/`en` strings.
- [ ] C4. `tools/gen-registry` generating the web and server game registries.

**D. Applications (skeletons)**
- [ ] D1. `apps/web`: Vite 8 + React 19 + TanStack Router + Query + Zustand; Home (minimal), Four in a Row screen (vs AI and pass-and-play), Settings (language, theme, digits); live RTL/LTR switching; offline banner.
- [ ] D2. `apps/desktop`: Tauri 2.13 shell (strict CSP, minimal capabilities, `frontendDist` → `apps/web/dist`), `--smoke-test` command, CI builds on all three OSes.
- [ ] D3. `apps/mobile`: Capacitor 9.1 shell (minSdk 26, target 37), lifecycle wiring, debug APK built in CI.
- [ ] D4. `apps/server`: NestJS 12 (ESM) skeleton; config validation; `/health`; Prisma 7.10.1 + PostgreSQL 18 with a first minimal migration; Socket.IO gateway with handshake-auth stub and a session-protocol echo for spikes; Redis Streams adapter; `infrastructure/docker/compose.dev.yml` (PostgreSQL 18, Redis 8, pinned by digest).

**E. Spikes (reports in `docs/spikes/`)**
- [ ] E1. SP-01 Tauri LAN host + mDNS (3 OS)
- [ ] E2. SP-02 Android LAN host + NSD + `ACCESS_LOCAL_NETWORK` (API 26 and 37 + device)
- [ ] E3. SP-03 LAN joiner socket path
- [ ] E4. SP-04 Secure token storage
- [ ] E5. SP-05 Local persistence
- [ ] E6. SP-06 Socket.IO reconnect under Android background and Doze
- [ ] E7. SP-07 Multi-instance authority
- [ ] E8. SP-08 Persian rendering parity across WebViews
- [ ] E9. SP-09 Test tooling + Capacitor 9 plugin matrix

**F. Testing and CI**
- [ ] F1. Vitest workspace; conformance kit; **authority-independence test** (local vs loopback vs server harness).
- [ ] F2. Playwright web smoke with `fa`/`en` × light/dark screenshots.
- [ ] F3. WebdriverIO Tauri smoke on Windows, macOS and Linux runners.
- [ ] F4. Android debug build + emulator launch smoke in CI.

**G. Documentation**
- [ ] G1. Update decision records with spike outcomes; developer setup guide (Windows, macOS, Linux; Android Studio 2026.1.4+, JDK 21, Android SDK 37; Rust; WebView2 on Windows; WebKitGTK 4.1 on Linux).
- [ ] G2. `CONTRIBUTING.md`, security-policy stub, Phase 1 report against the exit criteria in [DEVELOPMENT_ROADMAP.md §2](DEVELOPMENT_ROADMAP.md#2-phase-1--foundation-and-spikes).

**Local environment prerequisites (Verified missing on the audit machine):** the Android SDK and a JDK (needed for local Android builds; CI can build without them). pnpm 12 is fetched automatically through the `packageManager` field.

## 8. Architecture review (Step 6)

| Review area | Finding | Resolution |
|---|---|---|
| Unnecessary complexity | The proposed `services/*` microservices, separate `design-system`, `game-engines`, `game-renderers`, `shared-types`, `shared-utils`, `api-client` and `auth` packages added deployables and cycles without current need | Modular monolith; packages merged or dropped; introduction schedule per phase ([ARCHITECTURE.md §7.2](ARCHITECTURE.md#72-package-introduction-schedule)) |
| Circular dependencies | Risks identified: protocol ↔ sdk, net ↔ platform, ui ↔ i18n, NestJS module cycles | Leaf packages, driver interfaces in `net`, domain events, `dependency-cruiser` gate ([ARCHITECTURE.md §8.2](ARCHITECTURE.md#82-circular-dependency-risks-and-their-resolution)) |
| Security | Reference projects show actor spoofing, guessable codes, permissive CORS, recovery bypass, debug-signed APKs | Controls S-C1…S-L5 with tests and phase ownership ([SECURITY.md](SECURITY.md)) |
| Cross-platform limitations | Android 17 permission, mixed content, mDNS filtering, WebView backgrounding, WebKitGTK variance, no cross-compilation | Spikes SP-01…SP-09; fallbacks; platform status vocabulary |
| Scalability | Sticky in-memory authority (as in all references) would block horizontal scaling | Stateless authority with Redis cache + PostgreSQL ordering ([HYBRID_NETWORKING.md §5.4](HYBRID_NETWORKING.md#54-horizontal-scaling-without-sticky-authority)) |
| Licensing | PlotaGame and Playhouse are unlicensed; GPL chess UI and engine; content licenses | No reuse; GPL denied; content Q-07; policy gate |
| Missing requirements | Async play, account recovery, data retention, age policy, distribution channels | Reserved in schema and roadmap; Q-06, Q-08, Q-13, Q-14 |
| Consistency | Cross-document identifiers (D-, Q-, SP-, TR-, S-), versions and anchors | Checked by script after writing; all 15 documents aligned |
