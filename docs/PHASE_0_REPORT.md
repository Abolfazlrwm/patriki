# Phase 0 Report — Repository Audit, Technical Research and Architecture Foundation

| | |
|---|---|
| **Date** | 2026-12-09 (Phase 0) · 2026-12-10 (review and hardening pass, §9) |
| **Result** | Phase 0 complete and reviewed. **Phase 1 has not been started and requires explicit approval.** |
| **Workspace** | `D:\new Github\patriki` (git repository on `main`; documentation, decision records, a documentation checker and presentation material only) |

> **Labels:** **Verified** · **Recommended** · **Assumption** · **Open Question** · **Risk** ([conventions](PROJECT_PLAN.md#label-conventions)). `S-xx` and `X-xx` refer to [SOURCES.md](SOURCES.md).

---

## 1. What was inspected

| Subject | How | Pinned evidence |
|---|---|---|
| **PlotaGame** (primary) | Full source reading of core, networking, accounts, AI, tests, CI, translations; GitHub API (metadata, releases, workflow runs); static counts | `ui-development` @ `259395da766bb49d1a25b2c7fe181aa568d02c17`; all 5 branches and 4 tags listed |
| **Open Party Lab** | Source (server, protocol, game-core, SDK docs, CI); licenses of all 22 external game repositories through the API | `main` @ `94c4d32751bb61507cd78975209ec9e1ec07e5b1` |
| **Poly Arena** | Source (NestJS gateways, guards, services, Electron main, Android Gradle, CI and release workflows); test counts | `main` @ `18cad045b466b9cb0fad6f68fdff6fbf8b26075b` |
| **Playhouse** | Full source (FastAPI + python-socketio, games, room manager, templates) | `main` @ `ec97e91f19e5e437c4e5f9c06b882d57a4d624ca` |
| **Plato catalog** | HTTP retrieval of `/en/games` and the six category pages (product research only) | Retrieved 2026-12-09 |
| **Technology stack** | npm registry and crates.io; GitHub releases and official source repositories; official documentation retrieved directly or rendered in headless Edge when scripts were blocked | 59 primary sources and 4 secondary ones in [SOURCES.md](SOURCES.md) |
| **Local environment** | Tool inventory | git 2.56.1, Node 24.16.0 (with Corepack 0.35.0), pnpm 11.24.0, Rust 1.100.1, Docker 29.6.2, GitHub CLI 2.97.0 (authenticated), Edge 158. **No Android SDK or JDK installed** |

**Inaccessible or partially accessible resources:**

- `developer.android.com` returned HTTP 403 to scripts **and** to headless Edge from the audit network. The Android 17 facts were verified through Google's official `android/skills` mirror (S-19). The refusal itself is evidence for TR-10.
- `capacitorjs.com` (403 to scripts) was replaced by the Capacitor docs source repository (S-14 – S-17).
- `redis.io/legal/licenses` (bot check) was replaced by Redis's own `LICENSE.txt` (S-45).
- The Docker Hub API returned 403; image digests will be pinned in Phase 1.
- PlotaGame was not built locally (no Qt toolchain); its build health comes from GitHub Actions.
- Poly Arena's original GitLab history is not public.

## 2. What was verified (highlights)

| Finding | Source |
|---|---|
| PlotaGame has **no license**; its engines depend on Qt; its protocol is unauthenticated plaintext TCP; ratings are self-reported; PBKDF2 uses 60,000 iterations. Good practices: server-side move validation, a `ply` duplicate guard, hidden-hand tests | [REPOSITORY_AUDIT.md](REPOSITORY_AUDIT.md), S-01, S-02 |
| Open Party Lab: Apache-2.0; reducer-style `ServerGame` contract with per-player projections; guarded socket handlers; bounded drawing state. Risky configurations: `skipMiddlewares: true`, `origin: true` | [REFERENCE_PROJECTS.md §A](REFERENCE_PROJECTS.md#a-open-party-lab--httpsgithubcomhartwichopen-party-lab) |
| Poly Arena: MIT; three UI stacks force contract duplication in Dart; **actor spoofing** through the payload `playerId`; release APK signed with **debug keys** | [REFERENCE_PROJECTS.md §B](REFERENCE_PROJECTS.md#b-poly-arena--httpsgithubcomilyes-jamoussicross-platform-multiplayer-game) |
| Playhouse: no license; server-side guess interception (good); unbounded stroke relay (bad); runtime content from CC BY-SA and CC BY-NC sources (S-53, S-54) | [REFERENCE_PROJECTS.md §C](REFERENCE_PROJECTS.md#c-playhouse--httpsgithubcomsanjindermultiplayergames) |
| Plato lists 56 games plus Voice in six categories. Retention themes: asynchronous turns, link invites, in-game chat, cosmetics-only monetization | [REFERENCE_PROJECTS.md §D](REFERENCE_PROJECTS.md#d-plato-catalog--product-research-verified-from-httpsplatoappcomengames-and-category-pages) |
| Current versions: Tauri 2.13.0 (2026-11-28); Capacitor 9.1 (Node ≥ 24, minSdk 26, target 37); React 19.3; Vite 8 (Rolldown + Oxc); NestJS 12 (its schematics require TS 6); TypeScript 7.0 without a compiler API; `typescript-eslint` limited to `<6.1.0`; `prisma@latest` = `8.0.0-rc.42` while 7.10.1 is stable; PostgreSQL 19.0 GA (18.7 mature); Phaser 4 (Canvas renderer deprecated); pnpm 12 (a Rust rewrite) | [TECH_STACK_DECISIONS.md §1](TECH_STACK_DECISIONS.md#1-version-baseline-verified-2026-12-09) |
| **Android 17** (target API 37): `ACCESS_LOCAL_NETWORK` runtime permission (in the `NEARBY_DEVICES` group) or system pickers; WebView loads fail silently without it | S-14, S-15, S-19 |
| **macOS 15** local network privacy: outgoing TCP and multicast need permission; **accepting incoming TCP does not** | S-21 (Apple TN3179) |
| Google Play requires target API 36 from 2026-08-31 | S-20 |
| Socket.IO: classic Redis adapter has no connection state recovery (Redis Streams does); delivery is at-most-once; `pingInterval` 25 s / `pingTimeout` 20 s; default max buffer 1 MB | S-37 – S-40 |
| Corepack is no longer distributed from Node 25 (Node's own distribution doc) | S-32 |
| PostgreSQL 18 provides native `uuidv7()` | S-43 |
| OWASP: Argon2id ≥ 19 MiB / t=2 / p=1. NIST SP 800-63B-4: 15-character minimum for single-factor passwords | S-50, S-51 |
| TrueSkill is patented (adjusted expiration 2029-04-09); Glicko and Glicko-2 are in the public domain | S-55, S-56 |
| Vazirmatn: OFL-1.1, v33.003 (2022), Latin glyphs from Roboto (OFL-1.1). chessground and Stockfish are GPL-3.0. Redis 8 is RSALv2/SSPLv1/AGPLv3 | [LICENSE_AUDIT.md](LICENSE_AUDIT.md), S-45, S-57 |

## 3. Decisions finalized

The full list (D-01 … D-31) is in [TECH_STACK_DECISIONS.md §2](TECH_STACK_DECISIONS.md#2-decision-records); the most consequential decisions also have decision records in [adr/](adr/README.md).

1. **Rewrite all game rules in TypeScript.** There is no C++/Qt or WASM reuse; PlotaGame is a behavioral reference only (D-28, [ADR-0001](adr/ADR-0001-reimplement-game-rules-in-typescript.md)).
2. **One React app** (`apps/web`) wrapped by Tauri and Capacitor. Platform adapters are chosen at build time (D-04, [ADR-0002](adr/ADR-0002-single-react-application-for-all-platforms.md)).
3. **One engine and one session runtime for all three modes**, with three authorities (server, LAN host, local) and one transport-agnostic protocol (`seq` ordering, `actionId` idempotency, resync) (D-29, [ADR-0003](adr/ADR-0003-shared-session-runtime-and-three-authorities.md)).
4. **A stateless online authority:**
   - a Redis snapshot cache plus a PostgreSQL ordered action log with unique keys;
   - Socket.IO 4.8 with the Redis Streams adapter;
   - handshake authentication with `skipMiddlewares: false`.

   (D-30, D-14, [ADR-0004](adr/ADR-0004-stateless-online-session-authority.md))
5. **LAN:**
   - native host sockets (Rust/Kotlin) relaying to the host's TypeScript authority;
   - mDNS, QR and manual discovery; joiners through a native bridge;
   - never rated.

   (D-12/D-13, [ADR-0005](adr/ADR-0005-lan-transport-and-discovery.md), pending Q-04)
6. **Verified competition:** Glicko-2 ratings come only from server-finalized sessions (D-20, [ADR-0006](adr/ADR-0006-verified-competition-and-glicko-2.md)).
7. **Cryptographic, verifiable randomness:**
   - a ChaCha20 stream (`@noble/ciphers`) with commit–reveal;
   - the RNG state never appears in a view.

   (D-31, [ADR-0009](adr/ADR-0009-deterministic-cryptographic-randomness.md), new in the review)
8. **Monorepo:**
   - `apps/{web,desktop,mobile,server}`;
   - `packages/{game-sdk,protocol,net,ui,i18n,platform,platform-tauri,platform-capacitor,config}`;
   - `games/*`, with proposed `services/*` becoming NestJS modules;
   - boundaries enforced in CI.

   (D-15, D-27, [ADR-0007](adr/ADR-0007-modular-monolith-and-monorepo-boundaries.md))
9. **Pins:**
   - Node 24 LTS (≥ 24.15), pnpm 12.28.0, TypeScript 6.0.3;
   - Prisma 7.10.1 (exact), PostgreSQL 18;
   - Capacitor 9.1 (fallback 8.6), Tauri 2.13;
   - Phaser deferred until an arcade game.

   ([ADR-0008](adr/ADR-0008-toolchain-baseline-and-version-pins.md))
10. **Security baseline:**
    - Argon2id passwords;
    - 15-minute JWTs plus rotating hashed refresh tokens with reuse detection;
    - OS secure storage;
    - zod validation at every boundary;
    - the acting player taken only from the authenticated connection;
    - least-privilege CI.
11. **Game order:** Four in a Row → Chess → Backgammon → Draw & Guess.

## 4. Remaining risks

| ID | Risk | Severity | Mitigation / next step |
|---|---|---|---|
| TR-02 | Android 17 local-network permission breaks LAN silently | High | SP-02; permission UX; system picker |
| TR-04 | Mixed-content and cleartext policies block `ws://` LAN joins from WebViews | High | SP-03; native client bridge |
| TR-10 | Availability of US-based services and developer resources for Iran-based users and developers (evidence: `developer.android.com` 403) | High | **Q-08** before Phase 3 infrastructure work |
| TR-03 | mDNS blocked on many networks | Medium | QR and manual fallbacks; troubleshooting UI |
| TR-01 | Capacitor 9 community-plugin lag | Medium | SP-04/SP-05/SP-09; fallback 8.6 or in-house plugins |
| TR-09 | Code-signing cost and process | Medium | **Q-09** |
| TR-05 | WebKitGTK and low-end Android rendering performance | Medium | SVG-first; performance budgets; device testing |
| S-C1 … S-C4 | Actor spoofing, ranking manipulation, token theft, secret leakage | Critical (design-time) | Controls specified; verified by tests in Phases 1–3 |
| S-H9 | Chat and drawing abuse | High | Reporting, blocking and moderation ship with chat |
| S-H12 | Predictable randomness | High → mitigated by design | ChaCha20 + commit–reveal + leak test (D-31) |
| Content | Licensed Persian and English word lists and quiz content | Medium | **Q-07** |

## 5. Documents created

Paths are relative to the repository root.

**Required deliverables (15):**

1. [docs/PROJECT_PLAN.md](PROJECT_PLAN.md)
2. [docs/REPOSITORY_AUDIT.md](REPOSITORY_AUDIT.md)
3. [docs/REFERENCE_PROJECTS.md](REFERENCE_PROJECTS.md)
4. [docs/TECH_STACK_DECISIONS.md](TECH_STACK_DECISIONS.md)
5. [docs/ARCHITECTURE.md](ARCHITECTURE.md)
6. [docs/GAME_SDK.md](GAME_SDK.md)
7. [docs/HYBRID_NETWORKING.md](HYBRID_NETWORKING.md)
8. [docs/GAME_CATALOG.md](GAME_CATALOG.md)
9. [docs/DATABASE_SCHEMA.md](DATABASE_SCHEMA.md)
10. [docs/SECURITY.md](SECURITY.md)
11. [docs/LICENSE_AUDIT.md](LICENSE_AUDIT.md)
12. [docs/UI_GUIDELINES.md](UI_GUIDELINES.md)
13. [docs/TESTING_STRATEGY.md](TESTING_STRATEGY.md)
14. [docs/DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md)
15. [docs/PHASE_0_REPORT.md](PHASE_0_REPORT.md)

**Supplementary material (review pass):**

- [README.md](../README.md) and [README.fa.md](../README.fa.md): English and Persian entry points;
- [docs/README.md](README.md): documentation index and reading paths;
- [docs/EXECUTIVE_SUMMARY.md](EXECUTIVE_SUMMARY.md): two-page summary;
- [docs/SOURCES.md](SOURCES.md): evidence register;
- [docs/TRACEABILITY.md](TRACEABILITY.md): requirement-to-document matrix;
- [docs/GLOSSARY.md](GLOSSARY.md): terms with Persian UI equivalents;
- [docs/adr/README.md](adr/README.md): index of the nine architecture decision records;
- [docs/presentation/README.md](presentation/README.md): English and Persian slide decks (Markdown sources, HTML with speaker notes, PDF);
- [tools/docs-qa/check-docs.mjs](../tools/docs-qa/check-docs.mjs): documentation checker;
- [tools/presentation/build-decks.mjs](../tools/presentation/build-decks.mjs): reproducible deck build.

`.gitignore` excludes `.research/` (read-only reference clones, raw notes and QA tooling).

## 6. Questions that require user input

| ID | Question | Why it matters | Default if unanswered | Needed by |
|---|---|---|---|---|
| Q-01 | Should patriki be proprietary or open source (and under which license)? | Contributor terms, dependency policy, asset licensing | Treat as proprietary; keep the permissive-only dependency policy | Before public release or external contributors |
| Q-02 | Do you have a relationship with the PlotaGame authors, and could they grant a license? | Line-level porting of engines and AI | Independent implementation only | Optional, before Phase 2 |
| Q-03 | Is a shedding-type card game ("UNO-like") wanted later? | Needs an original name and design (trademark) | Not planned | Before Phase 4 |
| Q-04 | Do you accept that **LAN uses plain WebSocket** with the patriki protocol (online stays Socket.IO)? | Embedded Socket.IO servers are unverified on Android | Proceed with D-12 | End of Phase 1 |
| Q-05 | Public name "Four in a Row": also rename the package id from `connect-four` to `four-in-a-row`? | Trademark caution; consistency | Keep the folder name; use the public name only | Start of Phase 1 |
| Q-06 | **Closed in Phase 1.** Owner selected email and password; no SMS. Delivery provider not selected. | Expectations of the Iranian audience; cost; deliverability | Email + password in the MVP | Start of Phase 3 |
| Q-07 | Who authors or licenses the Persian and English word lists (and later quiz content)? | Draw & Guess cannot ship without content | Original authoring by the team | Start of Phase 4 |
| Q-08 | Target audience geography (Iran, diaspora, global); hosting region and provider; Android distribution (Google Play / Cafe Bazaar / Myket / direct APK); push and crash-reporting providers | Service availability and sanctions exposure; latency; store policies | Decide before Phase 3; the architecture stays provider-neutral | Start of Phase 3 |
| Q-09 | Budget and accounts for code signing (Windows certificate or Azure Trusted Signing; Apple Developer Program) | Install experience; notarization | Unsigned previews only; signing before beta | Before public release |
| Q-10 | Pull Draw & Guess ahead of Backgammon? | Launch differentiator vs. moderation readiness | Keep the order (Backgammon first) | Start of Phase 4 |
| Q-11 | Password policy: NIST's 15-character minimum, or 12 + blocklist? | Security vs sign-up friction | 12 + blocklist | Start of Phase 3 |
| Q-12 | Username rules (Persian letters allowed? reserved names?) | Search, impersonation, moderation | Persian and Latin letters, digits, `_`; 3–20 characters | Start of Phase 3 |
| Q-13 | Data retention periods and legal jurisdictions | Privacy compliance | Proposals in [DATABASE_SCHEMA.md §5](DATABASE_SCHEMA.md#5-data-retention) | Start of Phase 3 |
| Q-14 | Minimum user age and child-safety policy | Chat and drawing features; store ratings | 13+ (**Assumption**), pending legal review | Start of Phase 3 |
| Q-15 | Any desire for Stockfish-level chess analysis later? | GPL obligations | No GPL components | Before public release |
| Q-16 | Redis licensing: accept Redis 8 after counsel review, or prefer Valkey? | License clarity | Redis 8 unmodified, reviewed before launch | Start of Phase 3 |
| Q-17 | Is a native Persian copywriter or reviewer available? | Quality of the Persian UX | Team members review; budget a professional before beta | Start of Phase 2 |
| Q-18 | Team size and timeline expectations | Roadmap estimates | 2 engineers + part-time design and QA | Start of Phase 1 |

## 7. Phase 1 implementation checklist

> To be executed **only after approval**. Items A–B unblock everything else; spikes (E) run in parallel with C–D.

**A. Repository and tooling**

- [ ] A1. Root `package.json`:
  - `private`;
  - `packageManager: "pnpm@12.28.0"`;
  - `engines.node: ">=24.15"`.

  Plus `.nvmrc` (`24`) and `pnpm-workspace.yaml`:
  - packages `apps/*`, `packages/*`, `games/*`;
  - `minimumReleaseAge: 4320`;
  - `blockExoticSubdeps: true`;
  - an explicit `allowBuilds`;
  - catalogs for React, TypeScript and Vitest.
- [ ] A2. `turbo.json` tasks: `build`, `typecheck`, `lint`, `test`, `test:e2e`, with outputs and caching.
- [ ] A3. `packages/config`:
  - `tsconfig.base.json` (TS 6.0.3, `strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, ESM, none of the TS-7-removed options);
  - an ESLint flat config (typescript-eslint, logical-CSS rule, engine-purity rules);
  - Prettier and Vitest presets.
- [ ] A4. `dependency-cruiser` rules from [ARCHITECTURE.md §8.1](ARCHITECTURE.md#81-rules-enforced-by-dependency-cruiser-in-ci--d-27) and a CI job.
- [ ] A5. A license policy check (JavaScript and Rust), a `THIRD_PARTY_NOTICES` generator stub and an `assets/ASSETS.md` register.
- [ ] A6. An i18n key-parity check script.
- [ ] A7. GitHub Actions:
  - `permissions: contents: read` by default and SHA-pinned actions;
  - a matrix (`ubuntu`, `windows`, `macos`);
  - CodeQL, OSV-Scanner and secret-scanning push protection;
  - a **docs job** running `node tools/docs-qa/run-all.mjs` (links, identifiers, Persian text, markdownlint, cspell, Mermaid parsing, SDK type-check);
  - Renovate or Dependabot set to ignore pre-releases (no Prisma 8 RC);
  - CODEOWNERS and a PR template with the security checklist.

**B. Shared packages (v0)**

- [ ] B1. `packages/game-sdk`:
  - contracts ([GAME_SDK.md §4](GAME_SDK.md#4-typescript-interface-proposals));
  - the runtime (`createSession`/`restoreSession`, seq, idempotency window, event filtering, basic clocks);
  - the **ChaCha20 RNG** through `@noble/ciphers` with seed-commitment helpers (D-31);
  - canonical JSON + `stateHash`;
  - conformance kit v0.
- [ ] B2. `packages/protocol`: zod schemas for the session envelope (`session.join/action/ack/reject/events/resync/snapshot/presence/ended`), error codes and `protocolVersion`.
- [ ] B3. `packages/net`: the `Transport` interface, `LoopbackTransport`, `SessionClient` (ordering, gap detection, resync) and `LocalAuthority`.
- [ ] B4. `packages/i18n`:
  - i18next + ICU setup;
  - `fa`/`en` resource skeletons;
  - digit and Solar Hijri formatters;
  - Persian normalization utilities (ی/ي, ک/ك, ZWNJ, diacritics, digits).
- [ ] B5. `packages/ui`:
  - tokens with the verified contrast pairs ([UI_GUIDELINES.md §2](UI_GUIDELINES.md#2-visual-identity--firouzeh--saffron)) and a Tailwind 4 preset;
  - shadcn init with `rtl: true` + `DirectionProvider`;
  - primitives (Button, Dialog, Sheet, Tabs, Toast, Skeleton, Avatar, Badge);
  - an SVG board-grid primitive with keyboard focus.
- [ ] B6. `packages/platform` (+ `platform-tauri`, `platform-capacitor`):
  - interfaces (`SecureStorage`, `LocalStore`, `Lifecycle`, `NetworkStatus`, `LanDriver`, `Discovery`);
  - a browser adapter plus minimal Tauri and Capacitor adapters;
  - build-time alias wiring.

**C. Reference game**

- [ ] C1. `games/connect-four` (public name "Four in a Row"; package id per Q-05): engine, serializer, action and config schemas, golden logs, conformance kit passing.
- [ ] C2. AI (alpha-beta, four difficulty levels) running in a Web Worker through the SDK worker host; AI contract tests.
- [ ] C3. React/SVG renderer (drop animation, win highlight, color-blind markers and disc outlines, keyboard play) with `fa`/`en` strings.
- [ ] C4. `tools/gen-registry` generating the web and server game registries.

**D. Applications (skeletons)**

- [ ] D1. `apps/web`:
  - Vite 8 + React 19 + TanStack Router + Query + Zustand;
  - screens: Home (minimal), Four in a Row (vs AI and pass-and-play), Settings (language, theme, digits);
  - live RTL/LTR switching and an offline banner.
- [ ] D2. `apps/desktop`: a Tauri 2.13 shell (strict CSP, minimal capabilities, `frontendDist` → `apps/web/dist`) with a `--smoke-test` command; CI builds on all three OSes.
- [ ] D3. `apps/mobile`: a Capacitor 9.1 shell (minSdk 26, target 37) with lifecycle wiring; a debug APK built in CI.
- [ ] D4. `apps/server`:
  - a NestJS 12 (ESM) skeleton with config validation and `/health`;
  - Prisma 7.10.1 + PostgreSQL 18 with a first minimal migration (`uuidv7()` defaults);
  - a Socket.IO gateway with a handshake-auth stub and a session-protocol echo for spikes;
  - the Redis Streams adapter;
  - `infrastructure/docker/compose.dev.yml` (PostgreSQL 18 and Redis 8 pinned by digest).

**E. Spikes (reports in `docs/spikes/`)**

- [ ] E1. SP-01 Tauri LAN host + mDNS (three OSes)
- [ ] E2. SP-02 Android LAN host + NSD + `ACCESS_LOCAL_NETWORK` (API 26 and 37 + a device)
- [ ] E3. SP-03 LAN joiner socket path
- [ ] E4. SP-04 Secure token storage
- [ ] E5. SP-05 Local persistence
- [ ] E6. SP-06 Socket.IO reconnection under Android background and Doze
- [ ] E7. SP-07 Multi-instance authority
- [ ] E8. SP-08 Persian rendering parity across WebViews
- [ ] E9. SP-09 Test tooling + Capacitor 9 plugin matrix

**F. Testing and CI**

- [ ] F1. Vitest workspace; conformance kit; **authority-independence test** (local vs loopback vs server harness).
- [ ] F2. Playwright web smoke with `fa`/`en` × light/dark screenshots.
- [ ] F3. WebdriverIO Tauri smoke on Windows, macOS and Linux runners.
- [ ] F4. Android debug build + emulator launch smoke in CI.

**G. Documentation**

- [ ] G1. Update decision records with spike outcomes; a developer setup guide (Windows, macOS, Linux; Android Studio 2026.1.4+, JDK 21, Android SDK 37; Rust; WebView2 on Windows; WebKitGTK 4.1 on Linux).
- [ ] G2. `CONTRIBUTING.md`, a security-policy stub, and a Phase 1 report against the exit criteria in [DEVELOPMENT_ROADMAP.md §2](DEVELOPMENT_ROADMAP.md#2-phase-1--foundation-and-spikes).

**Local environment prerequisites (Verified missing on the audit machine):** the Android SDK and a JDK. They are needed for local Android builds; CI can build without them. pnpm 12 is fetched automatically through the `packageManager` field.

## 8. Architecture review (Step 6)

| Review area | Finding | Resolution |
|---|---|---|
| Unnecessary complexity | The proposed `services/*` microservices and several speculative packages added deployables and cycles without a current need | Modular monolith; packages merged or dropped; introduction schedule per phase ([ARCHITECTURE.md §7.2](ARCHITECTURE.md#72-package-introduction-schedule), [ADR-0007](adr/ADR-0007-modular-monolith-and-monorepo-boundaries.md)) |
| Circular dependencies | Risks: protocol ↔ sdk, net ↔ platform, ui ↔ i18n, NestJS module cycles | Leaf packages, driver interfaces in `net`, domain events, a `dependency-cruiser` gate, a per-directory boundary table ([ARCHITECTURE.md §7.3, §8.2](ARCHITECTURE.md#73-responsibilities-and-dependency-boundaries-per-directory)) |
| Security | References show actor spoofing, guessable codes, permissive CORS, recovery bypass and debug-signed APKs. The review also found predictable randomness in this plan's own first draft | Controls S-C1 … S-L5 with tests and phase ownership; S-H12 resolved by D-31 |
| Cross-platform limitations | Android 17 permission, mixed content, mDNS filtering, WebView backgrounding, WebKitGTK variance, no cross-compilation | Spikes SP-01 … SP-09; fallbacks; support-status vocabulary |
| Scalability | Sticky in-memory authority (as in all references) would block horizontal scaling | Stateless authority (D-30, [ADR-0004](adr/ADR-0004-stateless-online-session-authority.md)) |
| Licensing | PlotaGame and Playhouse are unlicensed; GPL chess UI and engine; content licenses; patented rating system | No reuse; GPL denied; Q-07 for content; TrueSkill avoided |
| Missing requirements | Async play, account recovery, data retention, age policy, distribution channels | Reserved in the schema and roadmap; Q-06, Q-08, Q-13, Q-14 with deadlines |
| Consistency | Identifiers, versions, anchors and terminology across 37 Markdown files (documents, ADRs, tool notes and the two slide-deck sources) | Machine-checked (§9) |

## 9. Review and hardening pass (2026-12-10)

After Phase 0 was first delivered, every document was re-read and every important claim re-checked, preferring primary sources. The documentation itself was then tested.

### 9.1 Corrections made

| # | Issue found | Correction |
|---|---|---|
| 1 | The SDK proposals used an undefined type (`RngSeed`) and did not compile | Defined, and an RNG API was added; all 12 TypeScript blocks now compile under TS 6.0.3 strict mode |
| 2 | **Design flaw:** the first draft proposed a non-cryptographic PRNG (sfc32) for dice and shuffles, whose outputs could reveal future rolls | ChaCha20 stream + commit–reveal (D-31, ADR-0009); new security risk S-H12 recorded as mitigated |
| 3 | A color-token pairing failed WCAG (saffron indicator on white, 2.07:1) and input borders were too faint to identify controls (1.17:1) | Saffron used as a fill with dark text (8.76:1) or as Zafaran 700 (4.95:1); new `--input` token (Ink 400, ≥ 3.27:1); 25 pairings verified |
| 4 | "WebView JavaScript pauses in the background" was labeled Verified but rested on community reports | Downgraded to Assumption X-02; measured in SP-06 |
| 5 | The Corepack-removal claim cited a pull request that was never merged (nodejs/node#57617) | Re-verified through Node's distribution doc (nodejs/node#61207, merged) |
| 6 | "NestJS 12 requires TypeScript 6" was imprecise | Corrected: `@nestjs/schematics` v12 requires TS 6 as a peer dependency (migration guide) |
| 7 | The audit said PlotaGame's client uses `ping` | Corrected: only the server answers `ping`; no client use or heartbeat timeout was found |
| 8 | macOS local-network behavior was taken from a search summary | Verified in Apple TN3179, with a new nuance: accepting incoming TCP needs no permission |
| 9 | Node LTS wording conflated "Active LTS" with end-of-life dates | Rewritten from Node's `schedule.json` |
| 10 | Several facts relied on search summaries (Play target API, OWASP, NIST, Redis license, OpenTDB, Trivia API, TrueSkill, Glicko, Tauri, Phaser, Vite, TS 7, pnpm, PostgreSQL `uuidv7()`) | Re-verified at primary sources; the register now lists 59 primary sources |
| 11 | The stack document did not answer all six required questions for every technology | Rewritten: all 25 technologies use one six-question template with source IDs |
| 12 | Several database entities lacked explicit relationships | Every one of the 26 entities now has purpose, fields, relationships, indexes, retention and personal-data class |
| 13 | Inconsistent spelling (British and US) and 169 Markdown structure findings | US English throughout; markdownlint clean |
| 14 | Section renumbering broke three cross-document anchors | Found by the new checker and fixed |
| 15 | Some summaries said Q-02 and Q-17 "can be answered at any time", contradicting the decision deadlines (start of Phase 2) | [EXECUTIVE_SUMMARY.md](EXECUTIVE_SUMMARY.md), [README.fa.md](../README.fa.md) and both decks aligned with [DEVELOPMENT_ROADMAP.md §10](DEVELOPMENT_ROADMAP.md#10-decision-deadlines) |
| 16 | In the Persian README and deck, the bidirectional-text algorithm reordered lists of IDs (for example "Q-03 · Q-07"), attaching descriptions to the wrong question | IDs isolated as left-to-right runs; one README row rephrased; checked visually |
| 17 | The PDF of the first deck build showed an empty code block on the Game SDK slide (Marp auto-scaling wraps code in a nested SVG that Chromium does not print) | Auto-scaling turned off in the theme; every PDF page rendered with pdf.js and checked |
| 18 | Code highlighting on the dark code slide used the light palette (contrast 1.41–3.38:1) | Dark palette; lowest contrast 6.21:1 |
| 19 | The font notes claimed the bundled Vazirmatn files were upstream release v33.003 | Corrected: they come unchanged from Fontsource 5.3.1 (a Google Fonts build); the matching upstream release is unverified |
| 20 | This report listed local absolute Windows paths, which do not work for other readers | Replaced with repository-relative links (§5) |
| 21 | Six diagrams were 1,500–2,900 px wide, so GitHub shrank their text below a readable size; the entity-relationship diagram also omitted three entities | Re-laid out; the entity-relationship diagram split into three areas that show all 25 tables ([DATABASE_SCHEMA.md §2](DATABASE_SCHEMA.md#2-entity-relationship-overview)); the widest diagram is now about 1,280 px |
| 22 | Five claims were still labeled Assumption although they could be checked | Settled during the pass: PlotaGame configures no sanitizer, coverage or static-analysis builds (repository search); Toxiproxy is MIT and axe-core is MPL-2.0 (registries); Docker Desktop's free-use limits (S-59); Vazirmatn's `tnum` feature makes Persian digits equal-width (measured, [UI_GUIDELINES.md §2.3](UI_GUIDELINES.md#23-typography)) |

### 9.2 Additions

- **Planning and governance:** an executive summary; nine ADRs; an evidence register; a requirements traceability matrix; a glossary with Persian UI terms; decision deadlines for every open question.
- **Architecture:** a per-directory boundary table; quality-attribute targets; a timing and limits table for networking; a session lifecycle state diagram.
- **Security and licensing:** a standards-alignment section; an algorithms and patents section.
- **Presentation:** a Persian README; English and Persian slide decks with speaker notes (HTML with presenter view, and PDF). Diagrams on the slides are HTML components of the deck theme, so they are sharp in the PDF and translated in the Persian deck.
- **Tooling:** a dependency-free documentation checker, a one-command QA suite with pinned tool versions (`tools/docs-qa/run-all.mjs`) and a reproducible deck build script.

### 9.3 Final test results

| Check | Result |
|---|---|
| Internal links and anchors (`tools/docs-qa/check-docs.mjs`) | 37 Markdown files, 412 relative links: 0 problems |
| External links (`check-docs.mjs --external`) | 54 unique external links: all reachable |
| Identifier consistency (D, Q, SP, TR, S risks, S/X sources), including the slides | All referenced IDs defined (31 decisions, 18 questions, 9 spikes, 11 technical risks, 32 security risks, 59 + 4 sources) |
| markdownlint-cli2 (35 files; slide sources excluded because they contain Marp directives and HTML) | 0 findings |
| cspell (US English) | 41 files, 0 issues; product names, game titles and technical terms are listed in `tools/docs-qa/cspell.json` |
| Mermaid 11 parser | 22 diagrams, 0 failures; every diagram also rendered and checked for readability at GitHub's content width |
| TypeScript 6.0.3 strict on the SDK proposals | 12 code blocks, 0 diagnostics |
| WCAG contrast | All 25 design-token pairings and all 25 text/background pairs of the deck theme pass AA |
| Persian text (code points and zero-width non-joiners) | Pass (Arabic forms appear only in normalization examples) |
| Slide decks | 36 slides reviewed in HTML at 1280 × 720 and 36 PDF pages rendered with pdf.js; 18 speaker notes per deck |
