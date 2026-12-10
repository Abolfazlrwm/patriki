# Testing and Quality Strategy

| | |
|---|---|
| **Status** | Phase 0 strategy; tooling set up in Phase 1 |
| **Tools** | Vitest 5 + fast-check · Playwright 1.65 · WebdriverIO + `@wdio/tauri-service` · Testcontainers (PostgreSQL, Redis) · Artillery or k6 (load; Phase 3) · Appium/WebdriverIO (Android; Phase 2) |
| **Rule** | **No platform is called "supported" until it has been built in CI and passed its smoke and e2e suite on that platform** (see §11 for the support-status vocabulary) |

> **Labels:** **Verified** · **Recommended** · **Assumption** · **Open Question** · **Risk**.

---

## 1. Test pyramid

```mermaid
flowchart TB
    e2e["E2E and cross-platform smoke (few, slow): Playwright web, WDIO desktop, Android"]
    multi["Multiplayer, LAN and chaos tests (targeted)"]
    integ["Integration: server modules + PostgreSQL + Redis, gateways, transports"]
    unit["Unit + property tests: engines, SDK runtime, protocol, stores, components (many, fast)"]
    e2e --> multi --> integ --> unit
```

| Layer | Runs on | Typical time budget |
|---|---|---|
| Unit and property | Every PR (affected packages via Turborepo) | < 3 min |
| Integration (server, transports) | Every PR touching `apps/server`, `net`, `protocol` | < 8 min |
| Web e2e (Playwright) | Every PR to `main`; nightly full matrix | < 10 min |
| Desktop smoke (Windows, macOS, Linux) | Nightly + release candidates; PRs touching `apps/desktop` | < 20 min per OS |
| Android build + smoke | Nightly + release candidates; PRs touching `apps/mobile` | < 25 min |
| Load, soak and chaos | Weekly + before releases (from Phase 3) | 30–120 min |

## 2. Testing deterministic engines independently

Engines are pure TypeScript (`games/<id>/src/engine`) with no DOM, network or time access ([GAME_SDK.md §6](GAME_SDK.md#6-determinism-and-randomness)). They are therefore tested **in plain Node with Vitest**: no browser, no server and no sockets.

- **Same inputs, same outputs:** `(config, players, seed, actions[]) → (states[], events[], result)` is reproducible, so tests are expressed as data (golden action logs).
- **Conformance kit** (`@patriki/game-sdk/testing`) runs the generic checks for every game: determinism, purity (deep-freeze), serializer round-trip, validate/apply consistency, random playouts, leak tests and the AI contract ([GAME_SDK.md §14](GAME_SDK.md#14-conformance-test-kit-patrikigame-sdktesting)).
- **Authority-independence check:** the same golden log is executed through the `LocalAuthority`, the `LanHostAuthority` (loopback transport) and the server authority (in-process gateway test harness). All three must produce identical `stateHash` sequences. This test proves "no duplicated rules".

## 3. Test categories

### 3.1 Unit tests

- Pure functions in `game-sdk`, `protocol` (schema acceptance and rejection tables), `i18n` (formatters, Persian normalization), `net` (session client reducer: ordering, gap detection, duplicate drop) and `ui` (component logic).
- **Coverage targets (Recommended):**
  - engines and `game-sdk/runtime` ≥ 90% lines **and** mutation-tested critical paths (Stryker evaluation in Phase 2);
  - `net`/`protocol` ≥ 85%;
  - app UI ≥ 60%, with behavior over snapshots.

### 3.2 Game rule tests

- **Chess:**
  - perft on standard public positions (start position at depths 1–5, "Kiwipete", positions 3–5);
  - FEN round-trip;
  - SAN parse and format;
  - each draw rule;
  - promotions; castling through check;
  - en passant pin edge cases;
  - `chess.js` (BSD-2-Clause) used as an **oracle** in randomized differential tests.
- **Four in a Row:** all win directions, edge columns, full-board draw, illegal moves.
- **Backgammon:**
  - move generation for all 21 dice outcomes from curated positions;
  - the "use both dice or the larger one" rule;
  - doubles;
  - entering from the bar against closed boards;
  - bear-off with higher dice;
  - gammon and backgammon scoring.
- **Draw & Guess:**
  - round state machine;
  - scoring by time;
  - guess normalization tables for Persian (ی/ي, ک/ك, ZWNJ, diacritics, Persian/Arabic digits) and English (case, whitespace, simple plurals if enabled).

### 3.3 State transition tests

- Table-driven `(state, action) → expected events + next state` for every action type and every rejection code.
- Session-runtime state machine: `waiting → active → paused → finished/aborted`, clocks (increment, flag fall), disconnect grace → `onSeatVacated`, draw offers, resign at any phase.
- Property tests (fast-check):
  - `seq` is strictly increasing with no gaps;
  - rejected actions never change state;
  - duplicates are idempotent;
  - views never contain secrets of other seats;
  - views and events never contain the RNG seed or stream state (D-31).
- **Randomness tests:** chi-square fairness of 10^6 seeded dice rolls; `nextInt` rejection sampling has no modulo bias; commit–reveal verification (the revealed seed reproduces every logged roll and matches the published commitment).

### 3.4 AI tests

- Contract: always returns a legal action within `budget.timeMs` (+10% tolerance on CI); honors `AbortSignal`; deterministic for a seed.
- **Strength ladders:** expert beats medium in ≥ 80% of 100 seeded games, and medium beats easy similarly (per game; thresholds tuned in Phase 2).
- **Tactics suites:** mate-in-1 and mate-in-2 puzzles (chess), immediate win and block (Four in a Row), forced bear-off decisions (backgammon).
- **Performance:** node rate per level on reference hardware; the worker never blocks the UI thread (frame-time check in e2e).

### 3.5 Integration tests (backend)

- NestJS modules with **real PostgreSQL 18 and Redis 8** (Testcontainers or CI service containers) and Prisma migrations applied.
- Transactions: match finalization idempotency (run twice → one result); rating row-lock ordering under concurrency (parallel finalizations); refresh-token rotation and reuse detection; block cascade.
- An **architecture test** verifies that only the finalization service writes `Rating` and `RatingHistory` (S-C2).

### 3.6 WebSocket tests

- Gateway tests using real `socket.io-client` instances against an in-process server:
  - handshake auth (valid, expired, revoked);
  - **forged identity payloads are rejected** (S-C1);
  - membership checks;
  - rate limits and strike disconnects;
  - oversized frames;
  - malformed events (fuzzed from zod schemas);
  - `connectionStateRecovery` with `skipMiddlewares: false` (a revoked user cannot recover).

### 3.7 Multiplayer tests

- **Bot clients:** a headless `net` session client driven by scripts (like OPL's virtual controllers) plays full games against each other through the real server. N parallel sessions check for ordering anomalies.
- **Multi-instance:** two server instances + Redis Streams adapter + a proxy. Clients are spread across instances; assert zero seq gaps or duplicates over 10,000 actions (spike SP-07 becomes a permanent test).
- **Chaos (Phase 3+):**
  - Toxiproxy (MIT, **Verified** — [LICENSE_AUDIT.md §3.3](LICENSE_AUDIT.md#33-server-and-tooling)) injecting latency, jitter and connection resets;
  - killing a server instance mid-session, after which clients resync and the session continues from PostgreSQL;
  - a Redis restart (cache rebuild path).
- **Load (Phase 3+):** Artillery's Socket.IO engine (MPL-2.0) or k6 (AGPL-3.0, internal use only) at a target of 2× expected peak concurrent sessions with p95 action round-trip < 150 ms in-region (target is an **Assumption**, refined once hosting is chosen).

### 3.8 LAN tests

- **Automated (CI, single host):** `LanHostAuthority` + `LanClientTransport` over a localhost WebSocket in Node using the protocol schemas; resume tokens, join-code lockout, frame limits.
- **Native spikes turned into tests:** a Rust integration test for the LAN listener and mDNS registration on the Linux runner; a Kotlin instrumentation test for the NSD plugin on an emulator (API 37 with the permission granted and denied).
- **Manual device matrix (each release candidate):**

| Host ↔ Joiner | Network conditions |
|---|---|
| Windows ↔ Android | Home router; phone hotspot; guest network with client isolation (expect discovery failure → QR/manual fallback) |
| macOS ↔ Android | First-run Local Network prompt allowed or denied |
| Linux ↔ Windows | ufw enabled and disabled |
| Android ↔ Android | API 26 device and API 37 device; screen-off behavior of the host |

Results are recorded in a test report template (screenshots of OS prompts, timings).

### 3.9 Offline tests

- Airplane-mode e2e: the app launches without network; vs-AI and pass-and-play work; history persists across restarts; the offline banner appears; online features are disabled gracefully.
- Crash recovery: kill the app mid-game → resume from the snapshot. Corrupted snapshot → discarded with notice.
- Storage persistence across app updates (desktop updater, Android update install) — spike SP-05.

### 3.10 UI tests

- Component tests (Vitest + Testing Library) for behavior and accessibility queries (roles and names in both languages).
- **Visual regression** (Playwright screenshots): every key screen × {`fa`, `en`} × {light, dark} × {mobile 390 px, desktop 1280 px}.
- Automated accessibility checks (axe-core 4.14, MPL-2.0 — **Verified**, a test tool that is not distributed) on key screens. A manual screen-reader pass (NVDA/Windows, TalkBack/Android, VoiceOver/macOS) per release.
- **i18n checks:** missing-key detection (CI fails if `fa` or `en` lacks a key used in code), ICU syntax validation, pseudo-localization run (long strings, RTL) to detect clipping.

### 3.11 End-to-end tests

- **Web (Playwright, Chromium + WebKit):**
  - register → verify → play a rated Four in a Row game between two browser contexts;
  - reconnect mid-game;
  - rematch;
  - chat, block and report flows.
- **Desktop (WebdriverIO + Tauri service, embedded driver on Windows, macOS and Linux — **Verified** in the Tauri docs):** launch, language switch to Persian (RTL assertions), offline game vs AI, LAN host start (listener up), keychain round-trip.
- **Android (WebdriverIO/Appium UiAutomator2, Phase 2):** launch, permission flows, offline game, background/resume reconnection (`adb` lifecycle commands).

### 3.12 Cross-platform smoke tests

Run on every packaged artifact. This is the PlotaGame lesson of testing what is shipped.

| Artifact | Smoke steps |
|---|---|
| Windows NSIS/MSI | Silent install → launch → `--smoke-test` (app self-test: renders home, runs an engine self-check, opens the LocalStore, starts and stops the LAN listener) → uninstall |
| macOS DMG | Mount → verify signature and notarization (from Phase 6) → launch self-test |
| Linux AppImage/deb | Launch under Xvfb → self-test |
| Android APK/AAB | Install on an emulator (API 26 and 37) → launch → self-test activity |

## 4. Test data and fixtures

- **Golden logs:** `games/<id>/test/fixtures/*.log.json`, versioned with `engineVersion`. A rule change that alters a golden log requires an engine MAJOR bump ([GAME_SDK.md §8](GAME_SDK.md#8-versioning-policy)).
- **Seeds:** all randomized tests print the failing seed. CI reruns a failure once with the same seed to separate flakiness from real failure.
- **Server fixtures:** factories for users, friendships and sessions. No production data in tests.

## 5. Flaky-test policy

- A flaky test is quarantined within 24 h (tagged and excluded from gates) and a ticket is opened. The quarantine is time-boxed to 2 weeks.
- Network and multiplayer tests use deterministic fake clocks where possible (`vi.useFakeTimers`) and explicit waits on protocol events rather than sleeps.

## 6. Performance budgets (initial, Assumption)

| Metric | Budget |
|---|---|
| Cold start to interactive home (desktop) | < 2.5 s on reference hardware |
| Cold start (mid-range Android) | < 4 s |
| Board interaction latency (input → highlight) | < 50 ms |
| AI move at "medium" | < 1 s |
| Online action round-trip p95 (same region) | < 150 ms |
| Web bundle (initial route, gzip) | < 350 KB, with game renderers lazy-loaded |

## 7. CI pipeline mapping

```mermaid
flowchart TB
    pr["Pull request"] --> lint["Lint, typecheck, dependency rules, license policy, i18n keys"]
    lint --> unit["Unit + property (affected)"]
    unit --> integ["Server integration (service containers)"]
    integ --> webE2E["Web e2e (Playwright)"]
    webE2E --> gate{"Required checks green"}
    gate --> merge["Merge to main"]
    merge --> nightly["Nightly: desktop builds and smoke (3 OS), Android build and emulator smoke, full visual matrix"]
    nightly --> rc["Release candidate: packaged smoke, manual LAN matrix, accessibility pass, load test (Phase 3+)"]
```

## 8. Release quality gates

A release (any channel beyond internal) requires **all** of:

1. All required CI checks green on the release commit; no quarantined test older than 2 weeks.
2. **Security:** no open Critical or High findings ([SECURITY.md](SECURITY.md)) for the shipped scope; dependency scan clean or waived with justification; SBOM generated.
3. **License:** the policy check passes; `THIRD_PARTY_NOTICES` regenerated and shown in-app.
4. **Platform evidence:** for every platform claimed in the release notes, a packaged artifact built in CI and passing §3.12 smoke tests, plus the manual checklist for LAN (if LAN is claimed) and an accessibility spot check.
5. **Engines:** the conformance kit passes for every shipped game; golden logs unchanged, or the engine major bumped with migration notes.
6. **i18n:** zero missing keys for `fa` and `en`; visual RTL/LTR snapshots reviewed.
7. **Signing** (from Phase 6): Windows Authenticode, macOS notarization and the Android release key verified by automated checks. No debug-signed artifacts.
8. **Performance:** budgets (§6) not regressed by more than 10% without sign-off.
9. **Online releases:** migration dry-run on a production-like snapshot; rollback plan; load-test report.

## 9. Ownership

- **Engine authors:** conformance kit, golden logs, AI tests.
- **Platform owners:** desktop and Android smoke, LAN matrix.
- **Server owners:** integration, WebSocket, multi-instance and load tests.
- **QA/UX:** visual matrix, accessibility, Persian copy review.

## 10. Phase 1 testing deliverables

See the checklist in [PHASE_0_REPORT.md §7](PHASE_0_REPORT.md#7-phase-1-implementation-checklist). In short:

- Vitest workspace and the conformance-kit skeleton running against the Four in a Row engine;
- Playwright web smoke in `fa`/`en`;
- WebdriverIO Tauri smoke on three OS runners;
- an Android debug build in CI;
- CI gates for lint, typecheck, dependency rules, license policy and i18n keys.

## 11. Platform support status vocabulary

| Status | Meaning |
|---|---|
| **Planned** | Architecturally intended; nothing built |
| **Builds** | CI produces an artifact |
| **Smoke-tested** | The artifact passes automated smoke tests on that OS or device class |
| **Supported** | Passes the full e2e suite plus the manual matrix in a release gate |

At the end of Phase 0, **every platform is "Planned"**.

## 12. Documentation quality checks (in use since Phase 0)

The Phase 0 documentation itself is tested; the same checks move into CI in Phase 1.

| Check | Tool | Result at the end of the Phase 0 review |
|---|---|---|
| Internal links and anchors resolve | `tools/docs-qa/check-docs.mjs` (no dependencies) | 0 broken links (412 links in 37 files) |
| External links answer | Same script with `--external` (needs network; 401/403/429 are listed for a manual browser check) | 54 of 54 reachable |
| Identifier consistency (`D-`, `Q-`, `SP-`, `TR-`, `S-` risks, `S-` sources, `X-`) | Same script | Every referenced ID is defined |
| Markdown structure | markdownlint-cli2 with `tools/docs-qa/markdownlint.jsonc` (line length disabled) | 0 findings in 35 files |
| Spelling (US English) | cspell with the project word list in `tools/docs-qa/cspell.json` | 0 issues in 41 files; British spellings normalized |
| Diagrams | `tools/docs-qa/validate-mermaid.mjs` (Mermaid 11 parser, all `mermaid` blocks); each diagram was also rendered with mermaid-cli to check its width | All 22 diagrams parse; none wider than about 1,280 px |
| SDK interface proposals | `tools/docs-qa/check-sdk-types.mjs`: TypeScript 6.0.3 `--strict` on the extracted code blocks | 0 diagnostics (12 blocks) |
| Color tokens | WCAG contrast formula | All semantic pairings pass after two fixes ([UI_GUIDELINES.md §2.2](UI_GUIDELINES.md#22-verified-contrast)) |
| Persian text | Same script: Persian `ی`/`ک` instead of Arabic variants, and zero-width non-joiners in verb prefixes and plural or comparative suffixes (rules tested against a file with known violations) | Pass |
| Slide decks | `tools/presentation/build-decks.mjs`, then a visual review of every slide (HTML) and every PDF page (rendered with pdf.js) | Both decks build; one PDF defect and one contrast defect found and fixed ([presentation/README.md](presentation/README.md#quality-checks-done-in-phase-0)) |

Run everything with `node tools/docs-qa/run-all.mjs` (add `--external` to check external links). The first run installs the pinned tool versions into the git-ignored `.cache/docs-qa`; `node tools/docs-qa/check-docs.mjs` alone needs no installation. Details: [tools/docs-qa/README.md](../tools/docs-qa/README.md).

## Phase 1 implementation status

The suites that exist and how to run them are described in [TESTING.md](TESTING.md). Implemented from this strategy: rule and conformance tests, golden logs, AI legality tests, protocol validation, session-client ordering, offline, LAN-in-memory and online authority parity, server integration tests against PostgreSQL 18 and Redis 8, security tests, Playwright end-to-end tests in Persian and English, and a WebView2 smoke test of the desktop build. Not yet implemented: WebdriverIO tests for the desktop shells, Android tests, load tests in CI and multi-device LAN tests.
