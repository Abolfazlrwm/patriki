# Development Roadmap

| | |
|---|---|
| **Status** | Phase 0 complete and reviewed; **Phase 1 awaits explicit approval** |
| **Estimates** | Durations assume 2 full-time engineers plus part-time design and QA (**Assumption** — team size is Open Question Q-18). They are planning ranges, not commitments. |

> **Labels:** **Verified** · **Recommended** · **Assumption** · **Open Question** · **Risk**.

---

## 1. Phase overview

```mermaid
flowchart TB
    p0["Phase 0: Audit and architecture (done)"] --> p1["Phase 1: Foundation and spikes"]
    p1 --> p2["Phase 2: Offline and LAN MVP"]
    p2 --> p3["Phase 3: Online core and social MVP"]
    p3 --> p4["Phase 4: Backgammon, Draw and Guess, moderation"]
    p4 --> p5["Phase 5: Social expansion and retention"]
    p5 --> p6["Phase 6: Release hardening and public beta"]
    p6 --> fut["Future: tournaments, new games, iOS"]
```

| Phase | Theme | Estimate (Assumption) | Key outcome |
|---|---|---|---|
| 0 | Audit, research, architecture | Done | This documentation set |
| 1 | Foundation and spikes | 4–6 weeks | Monorepo, CI on all OSes, SDK v0, offline Four in a Row vertical slice, spike decisions |
| 2 | Offline and LAN MVP | 6–8 weeks | Chess + Four in a Row offline/LAN on desktop and Android |
| 3 | Online core and social MVP | 8–10 weeks | Accounts, rooms, quick match, rated online games, chat, friends, blocking, reporting |
| 4 | Backgammon, Draw & Guess, moderation | 6–8 weeks | Four initial games complete; moderation tooling |
| 5 | Social expansion and retention | 6–8 weeks | Async play, notifications, spectators, replays, XP and achievements |
| 6 | Release hardening and public beta | 4–6 weeks | Signed builds, store presence, infrastructure, pen test |

## 2. Phase 1 — Foundation and spikes

**Goals**

1. A working monorepo with quality gates on day one.
2. The **walking skeleton**: Four in a Row played offline against the AI in the web and desktop shells, with the Android debug build launching the same app.
3. Proof that the SDK contract works end to end: engine → runtime → local authority → session client → renderer → AI worker.
4. Platform spikes that turn the riskiest assumptions into recorded decisions.

**Scope (in):**

- tooling;
- app shells;
- `game-sdk` v0;
- `protocol` v0 (envelope);
- `net` v0 (loopback + session client);
- `ui` tokens and a few primitives;
- `i18n` (fa/en, RTL);
- `platform` interfaces with browser, Tauri and Capacitor adapters (minimal);
- server skeleton (no product features);
- spikes SP-01…SP-09.

**Scope (out):** accounts, rooms, matchmaking, chat, ratings, chess, backgammon, Draw & Guess, production assets, store releases.

**Exit criteria**

- CI green on `ubuntu`, `windows` and `macos` runners: lint, typecheck, dependency rules, license policy, i18n keys, unit tests, web e2e, desktop smoke and Android debug build.
- Offline Four in a Row vs AI playable in the browser, desktop (3 OS) and Android shells. Status reaches "Smoke-tested", not "Supported" ([TESTING_STRATEGY.md §11](TESTING_STRATEGY.md#11-platform-support-status-vocabulary)).
- The authority-independence test passes (loopback vs local vs in-process server harness).
- Every spike has a written report in `docs/spikes/` with a decision; ADRs are updated in [TECH_STACK_DECISIONS.md](TECH_STACK_DECISIONS.md).
- No open Critical security findings in the skeleton.

The exact checklist is in [PHASE_0_REPORT.md §7](PHASE_0_REPORT.md#7-phase-1-implementation-checklist).

### 2.1 Spikes (time-boxed; outcome = decision + evidence)

| ID | Spike | Time-box | Decision it produces |
|---|---|---|---|
| SP-01 | Tauri LAN host (Rust WebSocket) + mDNS on Windows, macOS, Linux; firewall and Local Network prompts | 4 days | LAN host design on desktop; prompt UX copy |
| SP-02 | Android LAN host (Kotlin) + NSD + `ACCESS_LOCAL_NETWORK` on API 26 and 37 + one physical device | 5 days | Kotlin server library (Java-WebSocket vs Ktor CIO); permission flow; host vs joiner permission behavior |
| SP-03 | LAN joiner socket path: WebView `ws://` vs native bridge on each shell | 2 days | Confirms or revises D-13 |
| SP-04 | Secure token storage: `keyring` command (3 desktop OS) + Android Keystore plugin on Capacitor 9 | 3 days | Plugin choice or in-house plugin; Linux fallback behavior |
| SP-05 | Local persistence: IndexedDB (Dexie) + `persist()` vs SQLite plugins; survival across app updates | 3 days | Confirms or revises D-23 |
| SP-06 | Socket.IO reconnect under Android background and Doze (against the server skeleton) | 2 days | Reconnect parameters; resume UX |
| SP-07 | Two server instances + Redis Streams adapter + lock and unique-key action flow | 3 days | Confirms the stateless authority design |
| SP-08 | Persian rendering parity: Vazirmatn, Persian digits, Solar Hijri dates, bidi isolation, `Intl.PluralRules('fa')` in WebView2, WKWebView, WebKitGTK and Android WebView | 2 days | Formatting implementation; any polyfills |
| SP-09 | Test tooling: Playwright web, WebdriverIO Tauri service on 3 OS, Android emulator in CI; Capacitor 9 plugin compatibility matrix (sqlite, secure storage, keep-awake, barcode) | 3 days | CI topology; Capacitor 9 vs 8.6 confirmation (TR-01) |

## 3. Phase 2 — Offline and LAN MVP

- **Games:**
  - Four in a Row polished;
  - **Chess** engine with perft, conformance and AI (4 levels);
  - renderers for both.
- **Modes:**
  - offline vs AI and pass-and-play;
  - **LAN host and join** (mDNS + QR + manual) on desktop and Android, with resume tokens, host controls and a LAN pre-flight screen.
- **Platform:** local profiles; local history and replays (unverified); settings; crash recovery; keep-awake while hosting; QR scanning.
- **UI:** home, catalog, game screen, settings, LAN screens; empty, error and offline states; accessibility baseline.
- **Exit criteria:**
  - LAN manual matrix passes on reference networks;
  - chess perft suite and conformance pass;
  - Android e2e harness running in CI (emulator);
  - all four app targets "Smoke-tested".

## 4. Phase 3 — Online core and social MVP

- **Server:** auth (register, verify, login, refresh rotation, devices, password reset), users and settings sync, `catalog` with `minClientVersion`, rooms (public, friends, private, room codes, invitations, rematch), quick match (queues), the `sessions` authority (stateless, multi-instance), clocks and timeouts, reconnection and resync, history, **Glicko-2 ratings** and basic leaderboards, chat (room and session) with filters and rate limits, friends, requests, **blocking**, **reporting**, presence.
- **Clients:** sign-in flows with secure storage, an online lobby, invites by link and QR, an online game screen with presence and reconnection overlays, profile with ratings and history.
- **Ops:** structured logging, metrics and tracing baseline; Docker image; staging environment (provider per Q-08).
- **Exit criteria:**
  - rated online Four in a Row and Chess between desktop, Android and web;
  - security gate (no open Critical or High in scope);
  - multi-instance and chaos tests green;
  - load test meets targets.

## 5. Phase 4 — Backgammon, Draw & Guess, moderation

- **Backgammon:** engine, AI and commit–reveal dice; online rated, LAN and offline.
- **Draw & Guess:** online and LAN; curated fa/en word lists (Q-07); guess interception; stroke limits; host controls; drawing reports.
- **Moderation:** a minimal admin console (reports queue, user sanctions, audit log); profanity lists (fa/en); new-account restrictions.
- **Exit criteria:** the four initial games complete in all applicable modes; moderation workflow tested end to end.

## 6. Phase 5 — Social expansion and retention

- Asynchronous (correspondence) turns for board games, with push notifications (provider per Q-08).
- Spectator mode (with delay for hidden-information games); replay viewer and sharing.
- XP and progression ledger; achievements.
- Rich invitations, presence ("in a game", "looking for a game"), friends activity, rematch streaks.
- An outbox for external side effects.

## 7. Phase 6 — Release hardening and public beta

- Code signing: Windows Authenticode or Azure Trusted Signing; Apple Developer ID + notarization; Android release keystore + Play App Signing (Q-09, Q-08).
- Tauri updater with signed manifests; release channels (beta, stable).
- Store listings and policies; privacy policy and terms; data retention jobs (Q-13); age policy (Q-14).
- Infrastructure as code (`infrastructure/deployment`), backups with point-in-time recovery, disaster-recovery drill, alerting.
- External penetration test; performance tuning; accessibility audit.
- **Public beta.**

## 8. Future (post-beta)

- Tournaments (Swiss and knockout); seasonal leaderboards.
- More games, in the order of [GAME_CATALOG.md §3](GAME_CATALOG.md#3-recommended-implementation-order): Othello, Checkers, Dots & Boxes, Gomoku, Quiz Battle, Mafia/Werewolf, card games (Spades / *Hokm*), Minesweeper races.
- The first arcade game with Phaser 4 (D-21).
- iOS (Capacitor; Swift LAN plugin; [ARCHITECTURE.md §10](ARCHITECTURE.md#10-ios-compatibility-future-kept-possible)).
- Optional: voice chat, cosmetics (style, not power — product decision), public web client.

## 9. Cross-phase tracks

| Track | Ongoing work |
|---|---|
| Security | Threat-model update per phase; SDL gates ([SECURITY.md §3](SECURITY.md#3-secure-development-lifecycle-recommended)) |
| Licensing | Policy check in CI; asset register; notices screen |
| Localization | Native Persian copy review each phase; glossary maintenance |
| Accessibility | Checks in each phase's exit criteria |
| Documentation | ADR updates; spike reports; API docs generated from schemas; `tools/docs-qa` checks run in CI from Phase 1 |

## 10. Decision deadlines

Open questions block specific work. Answering them by these milestones keeps the roadmap on schedule.

| Needed by | Questions | What they unblock |
|---|---|---|
| Start of Phase 1 | Q-05 (package name), Q-18 (team and timeline) | Scaffolding `games/connect-four` or `games/four-in-a-row`; realistic estimates |
| End of Phase 1 | Q-04 (LAN transport) | LAN implementation in Phase 2 (spikes SP-01 … SP-03 inform the answer) |
| Start of Phase 2 | Q-17 (Persian copy review), Q-02 (PlotaGame authors, optional) | UI copy for the first screens; optional porting of the chess engine |
| Start of Phase 3 | Q-08 (geography, hosting, stores, push), Q-11 (password policy), Q-12 (username rules), Q-13 (retention), Q-14 (minimum age), Q-16 (Redis licensing) | Accounts, infrastructure, privacy documentation, chat |
| Start of Phase 4 | Q-03 (future card games), Q-07 (word and question content), Q-10 (party-game order) | Draw & Guess content and scheduling |
| Before public release (Phase 6) | Q-01 (patriki's license), Q-09 (code signing), Q-15 (GPL chess engine) | Distribution, signing, notices |

## Phase 1 implementation status

Phase 1 produced the foundation described in [PHASE_1_REPORT.md](PHASE_1_REPORT.md). Items of this roadmap that remain open after Phase 1: Android and macOS/Linux builds on real systems, the native LAN hosts (SP-01, SP-02), secure storage (SP-04), Android reconnection (SP-06), CI executed on GitHub, production account policies and delivery and matchmaking. Spike outcomes are in [spikes/README.md](spikes/README.md). In the decision deadlines above, Q-01 (license: Apache-2.0), Q-05 (game id: `connect-four`) and Q-06 (email/password) have been answered by the project owner; every other question keeps its deadline.

Q-06 is closed. The email/password sandbox and browser contract are implemented. [Release gates](phase-1/EMAIL_ACCOUNTS.md#release-checklist-and-decisions) replace the former login-method selection task.
