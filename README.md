# patriki

**English** · [فارسی](README.fa.md)

Patriki is an Apache-2.0 social gaming platform in Persian and English. Offline games work without an account. Internet multiplayer requires a running Patriki server; LAN play does not; there is **no hosted public service**.

[Download the latest release](https://github.com/Abolfazlrwm/patriki/releases/latest) · [Compare releases](https://github.com/Abolfazlrwm/patriki/releases)

> **0.7.1 qualification only — not released.** [Changes](docs/releases/RELEASE_NOTES_0.7.1.md) · [Device evidence and blockers](docs/releases/PATRIKI_0.7.1_FINAL_QUALIFICATION_REPORT.md). The Android build is unsigned and cannot be installed. Physical Windows ↔ Android LAN and human listening are not verified.
>
> **Stable 0.7.0 — Play Pavilion:** [Installation and release notes](docs/releases/RELEASE_NOTES_0.7.0.md) · [Build evidence and limitations](docs/releases/PATRIKI_0.7.0_FINAL_RELEASE_REPORT.md) · [GitHub downloads](https://github.com/Abolfazlrwm/patriki/releases/tag/v0.7.0).
>
> The 30 games now share a new visual identity, original music, motion controls and Nari stickers. [Local Network](docs/LAN.md) adds 24 host-authoritative games without a public server. Testing on a physical Windows and Android hotspot is **not verified**. Desktop packages lack trusted publisher signatures. Android is an **unsigned build for inspection**, not an installable app or a store release.
>
> **Published 0.5.0 pre-release:** [Chat, online platform and Android test build](docs/releases/RELEASE_NOTES_0.5.0.md) · [Self-host](docs/deployment/PRODUCTION_DEPLOYMENT.md).

<details>
<summary>Previous Windows pre-release (0.3.1)</summary>

The Windows installer includes all 30 games: against the computer (four levels), with other players on the same device, or alone for the puzzles, solitaires and arcade games. It works in Persian or English with no account or internet connection. Online play, accounts, LAN rooms and updates are not enabled in the desktop build. 0.3.1 adds no features: it hardens installation, upgrades from 0.3.0, release automation and data safety. See the [release notes](docs/releases/RELEASE_NOTES_0.3.1.md) (installation, upgrade and uninstall steps), the [code-signing status](docs/releases/CODE_SIGNING_SETUP.md) and the [final release report](docs/releases/PATRIKI_0.3.1_FINAL_RELEASE_REPORT.md). Hosting requirements for online play: [docs/deployment/PRODUCTION_HOSTING.md](docs/deployment/PRODUCTION_HOSTING.md).

</details>

## What works today

| Area | State |
|---|---|
| Games | 30 playable games ([full list](docs/releases/PATRIKI_0.3.0_REPORT.md#game-list)). **Board and strategy:** Four in a Row, Tic-Tac-Toe, Gomoku, Reversi, Checkers, Chess, Backgammon, Ludo, Mancala, Dominoes, Battleship, Hex, Quoridor and Go. **Cards:** Crazy Eights, Hearts, Klondike and FreeCell. **Puzzle and party:** Dots and Boxes, Nim, Hangman, Rock Paper Scissors, Mastermind, Memory Match, 2048, Minesweeper and Sudoku. **Arcade:** Snake, Light Cycles and Breakout |
| AI opponents | 23 games, each with four difficulty levels that differ in strategy (search depth, Monte-Carlo sampling, card counting or memory). Turn-based AIs run in a Web Worker; Snake and Light Cycles drivers run inside the engine. Hangman needs a word list first (Q-07) |
| Local play | 24 games on one device (Hearts with 4 players; Ludo, Crazy Eights and Memory Match with 2–4), with hand-over privacy screens for games with secrets. Snake and Light Cycles share one keyboard |
| Online play | 17 games through the NestJS + Socket.IO server with room codes, lobby, presence, reconnect, resign and leave. Every one of them is tested with two independent clients. Self-hosted site, isolated desktop server window or Android browser tab |
| Progress | Offline favorites and results stay on the device. Signed-in profiles have separate server favorites and verified match history |
| Accounts | Opt-in verified email, rotating sessions, profile, friends and scoped personal-data export. [Security and operator prerequisites](docs/security/SECURITY.md) |
| Local network | Native room host/join with private IPv4, pinned WebSockets, DNS-SD, QR or manual pairing. See the [qualification matrix](docs/LAN.md). |
| Desktop | Installed NSIS and MSI tested on Windows. Installed macOS and Linux apps completed offline matches; two installed Linux clients also completed online matches and recovered from a disconnect |
| Android | Capacitor 9, release mode with R8, four native ABIs, no production key. Not tested on a phone. The debug variant is for CI regression only |
| Sound and motion | Music is off by default. Open Settings → Sound studio to adjust it. System reduced motion takes precedence over decorative animations |
| iOS | No package or verified support |

## Quick start

```bash
corepack enable                 # pnpm 12.28.0 from package.json (see docs/SETUP.md without admin rights)
pnpm install
pnpm --filter @patriki/web dev  # http://127.0.0.1:5317
pnpm verify                     # all quality gates
pnpm build:desktop              # Windows installers (NSIS and MSI)
```

Server, database, desktop and Android instructions: [docs/SETUP.md](docs/SETUP.md). Tests: [docs/TESTING.md](docs/TESTING.md). Contributing: [CONTRIBUTING.md](CONTRIBUTING.md).

## Repository layout

| Path | Contents |
|---|---|
| `apps/web` | The React application (also the UI of the desktop and Android shells) |
| `apps/desktop` | Tauri 2 shell |
| `apps/mobile` | Capacitor 9 Android shell |
| `apps/server` | NestJS online authority, Prisma schema and migrations |
| `packages/game-sdk` | Game contracts, session runtime, deterministic RNG, replays, conformance kit |
| `packages/protocol` | Validated message schemas, limits and error codes |
| `packages/net` | Shared authority core, session client, offline and LAN authorities |
| `packages/i18n`, `packages/ui`, `packages/platform`, `packages/config` | Localization, design system, platform adapters, shared configuration |
| `games/<id>` | One package per game (30): rules engine, AI, renderer and Persian/English strings |
| `infrastructure/docker` | PostgreSQL and Redis for development and tests |
| `tools/` | Registry generator, license policy, translation parity, documentation QA |

## Start here

| If you have… | Read |
|---|---|
| 5 minutes | This page and the [MVP overview](docs/mvp/MVP_OVERVIEW.md) |
| To set up the code | [docs/SETUP.md](docs/SETUP.md) |
| To understand the design | [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md), [docs/GAME_SDK.md](docs/GAME_SDK.md), [docs/HYBRID_NETWORKING.md](docs/HYBRID_NETWORKING.md) |
| Decisions and their reasons | [docs/phase-1/DECISION_LOG.md](docs/phase-1/DECISION_LOG.md) and [decision records](docs/adr/README.md) |
| Spike results | [docs/spikes/README.md](docs/spikes/README.md) |
| The Phase 0 research | [docs/EXECUTIVE_SUMMARY.md](docs/EXECUTIVE_SUMMARY.md), [docs/PHASE_0_REPORT.md](docs/PHASE_0_REPORT.md), [docs/README.md](docs/README.md) |

## Phase 0 deliverables (research and architecture)

| Document | Purpose |
|---|---|
| [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md) | Vision, scope, principles, governance and label conventions |
| [docs/REPOSITORY_AUDIT.md](docs/REPOSITORY_AUDIT.md) | In-depth audit of the primary repository (PlotaGame) |
| [docs/REFERENCE_PROJECTS.md](docs/REFERENCE_PROJECTS.md) | Open Party Lab, Poly Arena, Playhouse and Plato catalog research |
| [docs/TECH_STACK_DECISIONS.md](docs/TECH_STACK_DECISIONS.md) | Stack validation, version pins and decision records |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System architecture, monorepo structure and dependency boundaries |
| [docs/GAME_SDK.md](docs/GAME_SDK.md) | Game SDK contracts (type-checked TypeScript proposals) |
| [docs/HYBRID_NETWORKING.md](docs/HYBRID_NETWORKING.md) | Online / LAN / offline execution modes |
| [docs/GAME_CATALOG.md](docs/GAME_CATALOG.md) | Initial games, future candidates and implementation order |
| [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) | Conceptual data model and backend security design |
| [docs/SECURITY.md](docs/SECURITY.md) | Classified security risk register and mitigations |
| [docs/LICENSE_AUDIT.md](docs/LICENSE_AUDIT.md) | License findings for references, dependencies, fonts, algorithms and content |
| [docs/UI_GUIDELINES.md](docs/UI_GUIDELINES.md) | Visual direction, verified design tokens, RTL/LTR and accessibility |
| [docs/TESTING_STRATEGY.md](docs/TESTING_STRATEGY.md) | Test pyramid, multiplayer/LAN testing and release gates |
| [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md) | Phased roadmap with exit criteria and decision deadlines |
| [docs/PHASE_0_REPORT.md](docs/PHASE_0_REPORT.md) | Summary of what was inspected, verified and decided; open questions; Phase 1 checklist |

Supplementary material:

- [decision records](docs/adr/README.md);
- [evidence register](docs/SOURCES.md);
- [requirements traceability](docs/TRACEABILITY.md);
- [glossary](docs/GLOSSARY.md).

## Repository notes

- **Verifying the documentation:** `node tools/docs-qa/check-docs.mjs` checks links, anchors, cross-document identifiers and Persian text (code points and zero-width non-joiners) with no dependencies. `node tools/docs-qa/run-all.mjs` runs the full suite (adds markdownlint, cspell, Mermaid parsing and the SDK type-check) with pinned tool versions; add `--external` to also check external links ([details](tools/docs-qa/README.md)).
- **Rebuilding the slide decks:** `node tools/presentation/build-decks.mjs` ([details](docs/presentation/README.md#building)).
- **`.research/`** (git-ignored) holds read-only clones of the audited third-party repositories and raw research notes. It is evidence for Phase 0 only; nothing in it may be copied into patriki without a license review ([docs/LICENSE_AUDIT.md](docs/LICENSE_AUDIT.md)).
- **License:** patriki is licensed under the [Apache License 2.0](LICENSE) (see also [NOTICE](NOTICE)). Third-party packages keep their own licenses, listed with their texts in [THIRD_PARTY_NOTICES.txt](THIRD_PARTY_NOTICES.txt); non-code assets are recorded in the [asset register](docs/ASSET_REGISTER.md). The public name "Four in a Row" was chosen over the trademarked "Connect Four"; this is not a legal clearance.
