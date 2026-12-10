# Phase 1 Report

Phase 1 turned the Phase 0 architecture into working, tested code. This report separates what was **built and tested**, what was **built but not tested on a real target**, and what is **blocked**. Every number below comes from a command that was run; the commands are listed in §8.

**Verdict: the Phase 1 foundation is in place, but Phase 1 is not complete** under its own acceptance criteria (§13): GitHub Actions has never run (the repository has no remote), the Android build could not be attempted (no JDK or Android SDK), three spikes (SP-01, SP-02, SP-06) are blocked by missing hardware or operating systems, SP-04 still needs native credential-store experiments (Q-06 is now closed), and four more are only partially verified.

## 1. Executive summary

**Implemented and tested**

- A pnpm 12.28.0 and Turborepo monorepo with TypeScript 6.0.3 (strict), ESLint, Prettier, dependency-boundary rules, a dependency license policy with generated notices, translation parity and generated game registries, all behind one command: `pnpm verify`.
- The Game SDK (contracts, session runtime, ChaCha20 RNG, replays, conformance kit), the validated protocol, and the networking package with one authority core shared by the offline device, the LAN host and the online server.
- **connect-four** (public name "Four in a Row"): pure rules, a four-level AI in a Web Worker, an accessible SVG renderer, Persian and English strings.
- The web app: home, game setup, play against the AI or two players on one device, settings, Persian (RTL) and English (LTR), light and dark themes, loading, error and offline states. Nothing game-specific is hard-coded in the app.
- The NestJS 12 server: validated configuration, health and readiness, development-only guest tokens, registered email/password accounts in an opt-in sandbox, users, a game catalog, private rooms with codes, a Socket.IO gateway running the shared authority, PostgreSQL 18 through Prisma 7.10.1, Redis 8 for snapshots and the Socket.IO adapter, verified results and an audit log.
- **Authority parity**: the same 22-move game reaches the same final state hash under the offline authority, the LAN host and the real online server.
- The Tauri 2 desktop app, **built on Windows** (unsigned MSI and NSIS installers) and smoke-tested in its real WebView2.
- CI workflows (quality, tests with PostgreSQL and Redis services, build, licenses and audit, Playwright, documentation, desktop on three systems, Android), linted with actionlint.
- Spike SP-07 (two server instances) **passed** after fixing two defects it found; SP-03, SP-05, SP-08 and SP-09 are partially verified on Windows.
- Fourteen defects found during Phase 1 were fixed, most with an automated guard that was seen to fail against the old code (§8.1). Two of them were in the test infrastructure itself: CI would have skipped the integration tests while staying green, and cached server results survived changes to the game rules (P1-40).

**Not working yet or not built**

- Android: the Capacitor project exists but has never been built or run.
- macOS and Linux desktop builds: configured in CI only.
- LAN between real devices: the protocol and host authority run over an in-memory network only; no native host or mDNS exists.
- Production account activation, native account storage, matchmaking, rated games, spectators, disconnect timers and multi-instance session ownership.

**Decisions still required:** Q-02, Q-03, Q-04 and Q-07 to Q-18 (§11). Q-01 (Apache-2.0), Q-05 (`connect-four`) and Q-06 (email/password) are closed. Email verification policy is a separate open decision.

**Architectural changes during Phase 1** (all recorded in [DECISION_LOG.md](phase-1/DECISION_LOG.md)): the server imports the shared authority core (P1-10); session messages carry `activeSeats` (P1-14); the generated registries split UI and AI loading (P1-15); actions are stored with one atomic SQL statement (P1-37); platform adapters are chosen at runtime (P1-13).

## 2. Repository structure and responsibilities

| Path | Responsibility |
|---|---|
| `apps/web` | The React 19 application (Vite 8, Tailwind 4, Zustand, i18next); also the UI of both shells |
| `apps/desktop` | Tauri 2.13 shell: configuration, capability, icons, Windows smoke and spike scripts |
| `apps/mobile` | Capacitor 9.1 Android project |
| `apps/server` | NestJS 12 server, Prisma schema and migrations, integration tests, SP-07 harness |
| `packages/game-sdk` | Contracts, session runtime, deterministic RNG and seed commitments, replays, conformance kit |
| `packages/protocol` | zod schemas for every message, limits, error codes, room codes, display-name rules |
| `packages/net` | `SessionHost` (shared authority core), session client, offline and LAN authorities, token buckets |
| `packages/i18n` | ICU messages in Persian and English, Persian digits, Solar Hijri dates, normalization |
| `packages/ui` | Design tokens and accessible primitives (no tests yet) |
| `packages/platform` | Storage, secure storage, network, lifecycle and LAN capability interfaces with browser, Tauri and Capacitor adapters |
| `packages/config` | Shared TypeScript and Vitest configuration |
| `games/connect-four` | Engine, schema, manifest, AI, renderer, strings |
| `infrastructure/docker` | PostgreSQL 18.7 and Redis 8.12.2, pinned by digest |
| `tools` | Registry generator, license policy, translation parity, documentation QA |

Boundaries are enforced by `.dependency-cruiser.cjs`: 147 modules and 328 dependencies, no violations.

## 3. Architecture as built

```mermaid
flowchart LR
    subgraph device["Device (web, desktop, Android)"]
        ui["apps/web screens"] --> registry["Generated registry"]
        registry --> game["games/connect-four"]
        ui --> client["SessionClient"]
        client --> offline["LocalAuthority"]
        worker["AI Web Worker"] --> offline
    end
    subgraph lan["LAN host device"]
        lanhost["LanHostAuthority"]
    end
    subgraph server["apps/server"]
        gateway["Socket.IO /play"] --> authority["AuthorityService"]
        authority --> store["SessionStore"]
    end
    client -. "LAN (in-memory today)" .-> lanhost
    client -- "Socket.IO, token in handshake" --> gateway
    offline --> core["SessionHost + game-sdk session"]
    lanhost --> core
    authority --> core
    store --> pg[("PostgreSQL 18")]
    store --> redis[("Redis 8")]
```

- **One rules engine, three authorities.** `SessionHost` takes the acting seat from the connection's membership, validates every action with the game's schema and rules, and produces the messages to send. The offline device, the LAN host and the server wrap the same class.
- **Durable before acknowledged.** The online authority serializes work per session; an accepted action is stored with one SQL statement that advances `last_seq` only from `seq − 1` before anyone is told. On a failed write the session is rebuilt from the database.
- **Recovery.** Sessions reload from the Redis snapshot when it matches `last_seq`, otherwise from the PostgreSQL checkpoint plus the action log.
- **Games are plugged in by generation.** `tools/gen-registry` writes the web, AI-worker and server registries from each game package; the app has no game-specific imports (enforced by a boundary rule).

## 4. Dependencies and exact versions

Every dependency is pinned exactly and was at least three days old when installed (pnpm `minimumReleaseAge`). Main versions:

| Area | Packages |
|---|---|
| Toolchain | Node.js 24.16.0 (engines `>=24.15.0`), pnpm 12.28.0, TypeScript 6.0.3, Turborepo 2.11.14, ESLint 10.16.0 with typescript-eslint 8.74.0, Prettier 3.10.2, dependency-cruiser 18.9.0, Vitest 5.1.2, Playwright 1.65.2 |
| Web | React 19.3.1, Vite 8.4.1, Tailwind CSS 4.3.5, Zustand 5.1.0, i18next 27.2.11, react-i18next 18.0.3, i18next-icu 2.7.1, Vazirmatn 5.3.0 (Fontsource) |
| Shared | zod 4.6.7, @noble/ciphers 2.4.0, @noble/hashes 2.5.0 |
| Server | NestJS 12.6.3, @nestjs/throttler 6.8.0, Socket.IO 4.8.4, @socket.io/redis-streams-adapter 0.3.1, redis 6.4.0, Prisma, @prisma/client and @prisma/adapter-pg 7.10.1, pg 8.23.1, helmet 8.3.0, jose 6.3.0 |
| Shells | Tauri 2.13.0 (crate; CLI and API 2.13.0), tauri-build 2.8.0, Capacitor 9.1.0, @capacitor/app 9.0.2 |
| Services | PostgreSQL 18.7, Redis 8.12.2 (Docker images pinned by digest) |

Security overrides for development tools: `effect` 3.22.6, `ws` 8.23.1, `tar` 8.1.4 (P1-39).

## 5. Database

Prisma schema `apps/server/prisma/schema.prisma`; migrations `20261210063927_init` and `20261210064101_catalog_connect_four` (adds the `connect-four` catalog row). Tables: `users`, `user_profiles`, `games`, `rooms`, `room_members`, `game_sessions`, `game_players`, `game_actions`, `match_results`, `ratings`, `rating_history`, `audit_log`. UUIDv7 primary keys come from PostgreSQL 18's `uuidv7()`. Ordering is `PRIMARY KEY (session_id, seq)`; idempotency is `UNIQUE (session_id, action_id)`; finalization is idempotent through the `match_results` primary key. Users have no credential columns until the login method is decided. Migrations were applied to the development, test and spike databases.

## 6. API and protocol contracts

| HTTP endpoint | Access | Purpose |
|---|---|---|
| `GET /health`, `GET /health/ready` | Public, not rate-limited | Liveness; readiness checks PostgreSQL and Redis |
| `POST /auth/register`, `/auth/login`, `/auth/session/*`, `/auth/password/*` | Sandbox; cookie or bearer for session operations | [Email account contract](phase-1/EMAIL_ACCOUNTS.md): credentials, renewal, revocation and recovery |
| `POST /auth/guest` | Public, development only | Guest account and access token (404 unless enabled) |
| `GET /users/me` | Bearer token | The caller's profile |
| `GET /games` | Public | Games playable online |
| `POST /rooms`, `POST /rooms/join`, `GET /rooms/:roomId` | Bearer token | Private rooms; the last join starts the session |
| `GET /leaderboards/:pool` | Public | Rated players (empty: no rated games yet) |

Real-time play uses Socket.IO namespace `/play`, WebSocket transport only, with the token in the handshake. Every message is a protocol v1 envelope on the `message` event: the client sends `hello`, `ping`, `session.join`, `session.action` and `session.resync`; the server sends `session.snapshot`, `session.ack`, `session.reject`, `session.events`, `session.presence`, `session.ended`, `pong` and `error`. Errors always have the shape `{ error, message? }` over HTTP and `{ code, retryable }` over sockets.

## 7. Platform integration

| Platform | State |
|---|---|
| Web | Built (`vite build`), served by `vite preview`, 17 Playwright tests pass in Microsoft Edge |
| Windows desktop | **Built**: first release compile 11 min 28 s; rebuilt from the pre-Q-06 tree at 09:16 UTC (1 min 33 s incremental); `patriki_0.1.0_x64_en-US.msi` (2.37 MiB) and `patriki_0.1.0_x64-setup.exe` (1.86 MiB), unsigned. Smoke test in the running app: 6 of 6 checks, including a refused non-granted command; the page fits the 1100×800 window without scrolling (screenshot below) |
| macOS, Linux desktop | Configured in `.github/workflows/desktop.yml`; **not built** |
| Android | Project configured (min SDK 26, target 37, INTERNET only, backups off); **not built**: no JDK or Android SDK on this machine |
| iOS | Not started; the Tauri library target and the shared web app keep it possible |

![The Windows desktop app in its WebView2, 1100×800 window (smoke test)](phase-1/evidence/desktop-windows-webview2.png)

Secure storage, durable native storage, notifications, haptics and LAN capabilities report "unavailable" with a reason in every adapter; nothing pretends to work.

## 8. Test evidence

Pre-Q-06 baseline (for current auth results see §17). Environment: Windows 11 x64 (12 logical CPUs), Node.js 24.16.0, pnpm 12.28.0, Docker Desktop 29.6.2 with PostgreSQL 18.7 and Redis 8.12.2, Microsoft Edge 158.0.4370.61.

| Category | Command | Result |
|---|---|---|
| Formatting | `pnpm format:check` | All files formatted |
| Lint | `pnpm lint` | 0 problems (`--max-warnings 0`) |
| Types | `pnpm typecheck` | 10 packages, 0 errors |
| Unit and integration | `pnpm test` inside `TEST_REQUIRE_SERVICES=true pnpm verify` (final run at 09:25 UTC, uncached after the `turbo.json` change, exit 0 in 93 s) | **112 tests passed, 0 failed, 0 skipped**: game-sdk 18, connect-four 22, protocol 17, net 12, i18n 8, platform 3, web 3, server 29 (ui has no tests) |
| Server integration (PostgreSQL + Redis) | part of `pnpm test` | 22 of the server's 29 tests use the real services: HTTP security, rooms, limits, the full online game, online parity, reconnection, restart recovery, socket security |
| Authority parity | `packages/net` and `apps/server/test/online.test.ts` | Offline, LAN (in memory) and the real server reach the same final state hash |
| End-to-end | `PLAYWRIGHT_CHANNEL=msedge pnpm test:e2e` (builds the web app first) | **17 passed** in 30 s (screenshots below) |
| Dependency boundaries | `pnpm deps:check` | 0 violations |
| Licenses | `pnpm licenses:check` | 610 packages scanned, 164 in the production closure, 0 violations, notices up to date |
| Known vulnerabilities | `pnpm audit --registry https://registry.npmjs.org/` | No known vulnerabilities (after P1-39) |
| Translations | `pnpm i18n:check` | 2 message pairs, 73 keys, no problems |
| Registries | `pnpm registry:check` | Up to date |
| Workflows | `docker run rhysd/actionlint:latest` (1.7.12) | No problems |
| Desktop build | `pnpm build:desktop` | MSI and NSIS bundles produced |
| Desktop smoke | `node apps/desktop/scripts/smoke-windows.mjs` | 6 of 6 checks passed |
| Server start | `node dist/main.js` with `.env` values | Starts; `/health` 200, `/health/ready` 200 with database and Redis up |
| Documentation | `pnpm docs:qa` | Links, markdownlint, cspell, Mermaid and SDK snippets pass |

![The game in Persian, dark theme (Playwright, Edge 158)](phase-1/evidence/web-game-fa-dark.png)

Not run: GitHub Actions (no remote), WebdriverIO, Android builds and tests, macOS and Linux builds, LAN tests between devices, load tests beyond SP-07.

### 8.1 Defects found and fixed

| Defect | Found by | Fix | Guard |
|---|---|---|---|
| Playwright reused an unrelated local server on its port and tested another application | First end-to-end run | Own ports (5317, 4317) and no server reuse | A busy port fails the run |
| A Tailwind `@source` wildcard matched no files, so the board's column buttons were unstyled | Looking at the running app | File globs instead of a directory wildcard | End-to-end "column buttons cover the board columns" (fails against the old glob) |
| The AI end-to-end test waited for a transient "thinking" status | Intermittent failure | Poll for the settled state | The test itself |
| A heavy AI unit test exceeded its time limit | Test timeout | Search time and node budgets | AI budget tests |
| Import cycles between the app shell and its screens | dependency-cruiser | Modules split | `no-circular` rule |
| Game-specific imports in the app | Review | Generated registries | `web-reaches-games-through-the-registry` rule, `pnpm registry:check` |
| "You wins!" in English results | Reviewing the strings | A separate "You win!" message | End-to-end AI game accepts only the corrected texts |
| An AI crash stalled offline games | Fault-injection test | Legal fallback move and an `ai.failed` event | `net` test for the fallback |
| `env()` in the Prisma config broke `prisma generate` without a database | Build without `DATABASE_URL` | Datasource only when the URL is set | CI build job has no database |
| The game page scrolled in the 1100×800 desktop window (first the buttons, later the footer) | Desktop smoke screenshots | Height-aware board size | End-to-end no-scroll test in Persian and English (fails with the old sizes) |
| Connection-pool exhaustion under load | SP-07 | One-statement action append (P1-37) | SP-07 harness |
| Connection-pool self-deadlock in the room join | SP-07 | Transaction client only (P1-38) | Server regression test (12 × HTTP 500 before the fix) |
| Turborepo dropped the CI database settings, so CI would have skipped 22 integration tests and stayed green | SP-09 experiment | Declared task variables and `TEST_REQUIRE_SERVICES` (P1-40) | Experiment rerun: invalid settings now skip with a warning, or fail with the switch |
| Cached server tests survived changes to the game rules | Reviewing cache hits | `transit` task (P1-40) | A probe edit changes the server's test hash |

## 9. Security

Implemented and tested: token verification (forged, expired, wrong-audience and unsigned tokens refused); seats derived from membership; strict message schemas (a `seat` field in an action is rejected); idempotent retries; per-address HTTP limits and per-connection socket limits; 16 KiB HTTP bodies and 32 KiB socket frames; WebSocket transport only; exact CORS allowlist; helmet headers with `default-src 'none'`; errors without internals; configuration that refuses the guest sign-in in production and never echoes secrets; an append-only audit log; display names without control, direction-changing or invisible characters; a desktop capability that allows one command; strict CSPs in the web build and the desktop shell; reviewed install scripts; exact pins with a three-day age rule; a license policy; and a clean `pnpm audit`.

Open security work (not known vulnerabilities in the built code, but missing protections): production account policies and operational mail delivery, secure token storage on devices (SP-04), TLS and deployment hardening, shared rate-limit storage and session ownership for multiple instances, code signing (Q-09), LAN trust on real networks, and an independent security review.

## 10. License audit

Apache-2.0 is in force (`LICENSE`, `NOTICE`). The license policy passes with no exceptions; development tools use MPL-2.0 (lightningcss), CC-BY-4.0 (caniuse-lite) and EPL-2.0 (elkjs, through Prisma Studio), allowed for development only by P1-30, which awaits the owner's review. `THIRD_PARTY_NOTICES.txt` covers all 164 production packages and is bundled with the desktop app. Assets: the Vazirmatn font (OFL-1.1) and original project artwork ([ASSET_REGISTER.md](ASSET_REGISTER.md)). Nothing was copied from PlotaGame, Plato or other references. "Four in a Row" is not a trademark clearance.

## 11. Open decisions

| Question | Blocks |
|---|---|
| Q-02 Relationship with the PlotaGame authors | Nothing in Phase 1 (no code was reused) |
| Q-03 UNO-like card game | The card-game catalog |
| Q-04 LAN WebSocket approval | Formal sign-off of the LAN transport used by `@patriki/net` (P1-04) |
| Q-07 Persian and English content sources | Word lists and quiz content |
| Q-08 Audience, hosting region and stores | Final app identifier (P1-33), hosting, store listings |
| Q-09 Code-signing budget | Signed desktop installers and Android release builds |
| Q-10 Draw & Guess priority | The order of the next games |
| Q-11 Minimum password length | Approved production password policy; sandbox only until then |
| Q-12 Username rules | User names and search |
| Q-13 Data retention | Cleanup jobs for sessions, actions and audit entries |
| Q-14 Minimum user age | Registration, chat and moderation |
| Q-15 Stockfish usage | The chess AI |
| Q-16 Redis or Valkey | Production cache choice (Redis 8 used by default) |
| Q-17 Persian editorial review | Final Persian wording, including long-date style (SP-08) |
| Q-18 Team size | The schedule of later phases |

## 12. Remaining improvements

**Critical before any release**

- Run every CI workflow on GitHub and fix what fails; build and test Android, macOS and Linux.
- Approve verification requirements, Q-11, Q-13 and Q-14. Configure and verify actual email delivery. Review the account production gate and complete native secure storage (SP-04). Keep development guest access disabled in production.
- Session ownership and sticky routing for more than one server instance, and shared rate-limit storage.
- Deployment hardening: TLS, secrets management, backups, monitoring, and data-retention jobs (Q-13).
- Code signing (Q-09) and an independent security review.

**Required before a public beta**

- Native LAN hosts with discovery on desktop and Android (SP-01, SP-02) and the joiner path on Android (SP-03).
- Android reconnection behavior (SP-06); disconnect grace timers and forfeits.
- Durable native storage in the shells (SP-05) and offline game history.
- Matchmaking, rematch and rated queues with Glicko-2 updates from verified results only.
- An automated accessibility audit (for example axe) and screen-reader testing in Persian and English; Persian editorial review (Q-17).
- Online play in the web app (the client UI for rooms and the Socket.IO transport; the server side exists).

**Recommended**

- Tests for `packages/ui`; WebdriverIO or a CDP smoke test in CI for the desktop app.
- Reduce the main web bundle (about 464 KB before compression) by splitting vendor chunks.
- A shared session-client transport package for Socket.IO so the web app and the tests use the same code.
- Faster server tests (one app instance per file instead of per test).

**Future**

- iOS shell, more games from the catalog, social features (friends, chat, invitations), tournaments, spectators and replays in the UI.

## 13. Acceptance criteria (Phase 1 brief §11)

| Criterion | Status | Evidence |
|---|---|---|
| Clean, reproducible workspace setup | Met | Frozen lockfile, pinned toolchain, [SETUP.md](SETUP.md); needs pnpm 12.28.0 on `PATH` (P1-19) |
| Correct package boundaries | Met | `pnpm deps:check`, 0 violations |
| Pinned approved toolchain | Met | §4 |
| Working CI | **Not met** | Workflows written and linted, never executed (no remote) |
| License scanning | Met | `pnpm licenses:check` |
| Documentation QA | Met | `pnpm docs:qa` |
| Documented SDK contracts, tested protocol, deterministic engines | Met | [GAME_SDK.md](GAME_SDK.md), 18 SDK and 17 protocol tests, conformance kit |
| Authority parity | Met | Offline, LAN (in memory) and the real server |
| Playable web connect-four with valid rules, win and draw detection | Met | 22 game tests, 17 end-to-end tests |
| Working AI opponent | Met | AI tests, end-to-end game against the AI |
| Responsive, accessible renderer | Met, without a formal audit | Keyboard, touch, labels, live announcements, layout tests |
| Persian and English support | Met | Parity check, RTL and LTR end-to-end tests |
| Web build passes | Met | `pnpm build` |
| Desktop build passes on the available host | Met (Windows) | §7 |
| Android build passes if the toolchain is available | **Blocked** | No JDK or Android SDK |
| Unsupported targets identified | Met | §7 |
| NestJS server starts; Prisma schema validates; migrations work; health endpoint works | Met | §8 |
| Security foundations tested | Met | §9 |
| Lint, typecheck, unit, integration and Playwright tests pass | Met | §8 |
| No known critical or high security issue unresolved | Met for known vulnerabilities | `pnpm audit` clean; the missing protections in §9 are tracked as work, not as accepted risks |
| Dependency license checks pass | Met | §10 |
| No unexplained failing tests | Met | §8 |

## 14. Git report

- Branch: `main`. Remote: **none configured**; nothing was pushed.
- Phase 1 commits, oldest first: `a7b0512` license and baseline; `881ac5e` workspace foundation; `2782f3e` Game SDK; `1386591` connect-four; `6eb50f1` protocol; `65bb2f6` net; `6832d68` i18n, ui and platform; `0205242` active seats and AI fallback; `e215b73` web app, renderer and registry; `1706f05` server; `f280b8b` boundaries and license policy; `eacb79e` desktop, Android, CI and security policy; `229c548` SP-07 fixes; `4151fdd` patched development dependencies and an all-dependency audit in CI; `9503d47` this report, the spike reports and the guides; `abab850` report hashes; `dd99255` desktop-window layout fix and two regression tests; `03dd972` Turborepo test settings and the CI integration requirement (P1-40); followed by documentation-only commits; `git log 60f5e07..HEAD` lists every Phase 1 commit.
- History was not rewritten. Generated and local files (`node_modules`, `dist`, `src/generated`, `.cache`, `.env`, test results, Rust `target`) are ignored.

## 15. Handoff commands

```bash
corepack enable && pnpm install                         # install (see SETUP.md without admin rights)
pnpm --filter @patriki/web dev                          # start the web app
pnpm services:up                                        # PostgreSQL 18 and Redis 8
pnpm --filter @patriki/server run db:migrate            # migrations (DATABASE_URL from apps/server/.env)
pnpm build && pnpm --filter @patriki/server start       # build, then start the server
pnpm test                                               # unit and integration tests
pnpm lint && pnpm typecheck                             # lint and types
PLAYWRIGHT_CHANNEL=msedge pnpm test:e2e                 # builds the web app, then end-to-end tests in Edge
pnpm --filter @patriki/web build                        # web build
pnpm build:desktop                                      # desktop bundles (Rust required)
pnpm mobile:sync && (cd apps/mobile/android && ./gradlew assembleDebug)   # Android (JDK 21 + SDK)
pnpm docs:qa                                            # documentation QA
pnpm verify                                             # every gate
```

## 16. Time

The Phase 1 session ran from about 02:26 to 09:35 UTC on 2026-12-10, about 7 hours 10 minutes of wall-clock time. That span includes a pause of about two hours (04:25 to 06:31 UTC) in which no work was done, so the active working time was at most about five hours. Long steps included the first Rust release build (11.5 minutes), the SP-07 load runs and the full `pnpm verify` runs (5 minutes uncached). The work that remains is listed in §12 and §13.

## 17. Q-06 implementation checkpoint

The owner selected **email and password**. The registered account path is implemented for the web sandbox. It does not require a phone, invent a mail provider, choose a minimum password length for production, or mark unverified email as verified. See the [API, architecture and remaining release gates](phase-1/EMAIL_ACCOUNTS.md), the [decision log](phase-1/DECISION_LOG.md) and the [test guide](TESTING.md). The earlier test counts and platform builds above are the pre-Q-06 baseline, not new evidence for native accounts.

On Windows 11, Node 24.16.0, pnpm 12.28.0, Prisma 7.10.1, PostgreSQL 18 and Redis 8:

| Check | Evidence |
|---|---|
| Focused backend run | `TEST_REQUIRE_SERVICES=true pnpm --filter @patriki/server exec vitest run test/accounts.test.ts`: first ten cases passed. Added a regression for guest/anonymous revocation before the full gate. |
| Build | `pnpm exec turbo run build --filter @patriki/web --filter @patriki/server`: successful. No new package dependency or copied asset. |
| Full workspace gate | `TEST_REQUIRE_SERVICES=true pnpm verify`: exit 0. 123 passing tests across the workspace (40 server, including 11 account cases; unchanged package tasks used local cache). Format, lint and strict types passed; 157 modules and 370 dependencies checked with no boundary violations. License scan: 610 installed, 164 production, notices current. Translation parity: 101 keys. Registry current. |
| Database | `pnpm --filter @patriki/server prisma:validate` passed; `pnpm --filter @patriki/server exec prisma migrate status` on `patriki_test`: three migrations, up to date. The integration setup ran migration deployment. |
| Review gates | `pnpm audit --registry https://registry.npmjs.org/ --audit-level high`: no known vulnerabilities reported. Local actionlint container: exit 0 for the workflow changes. `pnpm docs:qa`: all five checks passed after fixing an identifier, a block quote and spelling. |
| Real browser | `TEST_AUTH_E2E=true PLAYWRIGHT_CHANNEL=msedge pnpm test:e2e`: 19 passed, including Persian/English forms and a real browser → NestJS → database registration, sign-in, cookie rotation after reload, and sign-out. |
| Delivery | Reset-code consumption, failed handoff, expiry and concurrent reuse exercised with a test mail adapter. No actual message was sent to a real inbox; the Unix transport and public deliverability remain unverified. |
| Windows desktop | `pnpm build:desktop`: unsigned MSI and NSIS rebuilt successfully. `node apps/desktop/scripts/smoke-windows.mjs`: seven of seven checks passed in the running WebView2, including refusal of native account entry without secure credential storage, and offline play. |
| Native and hosted checks | No new native account claim. No GitHub workflow run. Native secure storage and production account activation remain blocked. |

The Q-06 work was an additional session after §16; there is no claim that ten active hours were spent. `git log f60c9e9..HEAD` and `git diff --stat f60c9e9..HEAD` give the account update history and file manifest. No remote was configured or pushed.

## Windows release checkpoint

The subsequent Windows-first qualification does not certify other platforms. See the [Windows release report](release/WINDOWS_RELEASE_FINAL_REPORT.md) for the exact installer bytes and actual installed, browser and separate account-lab evidence.
