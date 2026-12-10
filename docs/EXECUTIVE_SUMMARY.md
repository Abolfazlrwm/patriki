# patriki — Phase 0 Executive Summary

**Date:** 2026-12-10 · **Status:** Phase 0 complete (documentation only) · **Next step:** approval to start Phase 1

---

## What patriki is

A cross-platform social gaming platform for **Windows, macOS, Linux and Android** (iOS kept possible). Friends play board and party games **online, on the same local network, or offline against AI**, in **Persian (right-to-left) and English**. The product is inspired by the social play of apps such as Plato but has its own identity, architecture and catalog.

## What Phase 0 did

- **Audited** the primary repository (PlotaGame) and three reference projects at pinned commits, and researched the Plato catalog.
- **Verified** the confirmed technology stack against **59 primary sources**: official releases, documentation and package registries ([SOURCES.md](SOURCES.md)).
- **Designed** the architecture, Game SDK, hybrid online/LAN/offline networking, data model, security model, UI foundation, testing strategy and roadmap.
- **Tested the documentation:**
  - links, identifiers and diagrams are machine-checked;
  - the SDK interface proposals compile under TypeScript strict mode;
  - every color token pairing meets WCAG contrast.

## Five findings that shaped the plan

1. **PlotaGame cannot be reused as code.** It has no license, and its engines depend on Qt. Its rules and AI ideas remain valuable as a reference, so **all game rules are rewritten in TypeScript** ([ADR-0001](adr/ADR-0001-reimplement-game-rules-in-typescript.md)).
2. **The reference projects share three weaknesses patriki must avoid:**
   - trusting player identity sent by the client (Poly Arena);
   - guessable room codes;
   - in-memory servers that lose matches on restart.
3. **Android 17 changes LAN play.** Apps need a new local-network permission, and connections otherwise fail silently. macOS 15 and Windows have their own prompts. LAN therefore gets dedicated permission flows and fallbacks (QR, manual entry).
4. **The ecosystem moved in 2026.** TypeScript 7, NestJS 12, Capacitor 9, pnpm 12 (Rust), Phaser 4, PostgreSQL 19 and a Prisma 8 release candidate all changed recently. The plan pins proven versions and lists fallbacks ([ADR-0008](adr/ADR-0008-toolchain-baseline-and-version-pins.md)).
5. **Service availability is a business risk.** Google's Android developer site refused connections from the audit network. Hosting, app stores and push providers must be chosen with the target audience's location in mind (Q-08).

## Key decisions

| # | Decision | Why it matters |
|---|---|---|
| 1 | One React application wrapped by Tauri (desktop) and Capacitor (Android) | One UI to build, test and localize |
| 2 | One rules engine and session runtime for online, LAN and offline | Rules are written once; a test proves identical results in every mode |
| 3 | A server that any instance can serve (state in Redis, order in PostgreSQL) | Matches survive crashes; scaling needs no code changes |
| 4 | LAN over plain WebSocket hosted by the device itself; never rated | Works without internet; integrity is protected |
| 5 | Ratings (Glicko-2) only from server-verified games | Cheating offline or on LAN cannot inflate rankings |
| 6 | Cryptographic, verifiable randomness for dice and shuffles | Fair dice that players can check after the game |
| 7 | A modular monolith with enforced package boundaries | Simple operations now; can split later |
| 8 | Game order: Four in a Row → Chess → Backgammon → Draw & Guess | Risk is retired early; social play arrives with the online core |

## Top risks

| Risk | Mitigation |
|---|---|
| Android 17 permission and mixed-content rules break LAN joins | Spikes SP-02/SP-03; native socket bridge; permission screens |
| Local networks that block discovery | QR invitations and manual join |
| Availability of US-based services in Iran | Decide geography and providers early (Q-08) |
| Abuse in chat and drawings | Reporting, blocking and moderation ship together with chat |
| Code-signing cost | Budget decision before beta (Q-09) |

## Decisions needed from the owner

| Needed by | Question |
|---|---|
| Before Phase 1 | Q-05 package name for Four in a Row<br>Q-18 team size and timeline |
| By the end of Phase 1 | Q-04 confirm plain WebSocket (not Socket.IO) for LAN only |
| Before Phase 2 | Q-17 native Persian copy reviewer<br>Q-02 license from the PlotaGame authors (optional) |
| Before Phase 3 | Q-06 login method<br>Q-08 audience geography, hosting, stores<br>Q-11 password policy<br>Q-12 username rules<br>Q-13 data retention<br>Q-14 minimum age<br>Q-16 Redis or Valkey |
| Before Phase 4 | Q-03 future card games<br>Q-07 word and question content<br>Q-10 order of the party game |
| Before public release | Q-01 patriki's license<br>Q-09 code-signing budget<br>Q-15 GPL chess engine |

The deadlines match [DEVELOPMENT_ROADMAP.md §10](DEVELOPMENT_ROADMAP.md#10-decision-deadlines); the full list is in [PHASE_0_REPORT.md §6](PHASE_0_REPORT.md#6-questions-that-require-user-input).

## Next step: Phase 1 (about 4–6 weeks, estimate)

Build the foundation: the monorepo, CI on Windows/macOS/Linux/Android, the Game SDK, and the first game (Four in a Row against the AI, offline) running in the browser, desktop and Android shells. In parallel, nine time-boxed spikes answer the riskiest platform questions (LAN on Android 17, secure storage, reconnection, Persian rendering). The detailed checklist is in [PHASE_0_REPORT.md §7](PHASE_0_REPORT.md#7-phase-1-implementation-checklist).
