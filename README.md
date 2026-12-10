# patriki

**English** · [فارسی](README.fa.md)

**patriki** is an open-source, cross-platform social gaming platform for Windows, macOS, Linux and Android (with iOS kept architecturally possible). It offers online, LAN and offline play with AI opponents, in Persian (RTL) and English (LTR).

> **Status: MVP 0.2.0, a Windows release candidate for controlled evaluation; not ready for public release.**
> 15 playable games with AI opponents, local play and online play for eight games through the real server, in Persian and English. The installers are unsigned and no public game server or account service is running yet. See the [MVP overview](docs/mvp/MVP_OVERVIEW.md) and the [MVP final report](docs/mvp/MVP_FINAL_REPORT.md) for exactly what was built, tested and deferred.

## Windows MVP build (0.2.0)

The Windows installer includes all 15 games against the computer (four levels) or with other players on the same device, in Persian or English. No account or internet connection is required. Online play, accounts, LAN rooms and updates are not enabled in the desktop build. [Installation and hashes](docs/mvp/WINDOWS_MVP_INSTALLATION.md) · [test evidence](docs/mvp/TEST_EVIDENCE.md) · [known issues](docs/mvp/KNOWN_ISSUES.md).

## What works today

| Area | State |
|---|---|
| Games | 15 playable games: Four in a Row, Tic-Tac-Toe, Gomoku, Reversi, Checkers, Chess, Backgammon, Ludo, Mancala, Dots and Boxes, Battleship, Dominoes, Rock Paper Scissors, Nim and Hangman ([catalog](docs/mvp/GAME_CATALOG.md)) |
| AI opponents | 14 games with four difficulty levels each, run in a Web Worker; Hangman needs a word list first (Q-07) |
| Local play | All games on one device; Ludo for 2–4 players; hand-over privacy screens for games with secrets |
| Online play | Eight games (Four in a Row, Tic-Tac-Toe, Gomoku, Reversi, Checkers, Chess, Battleship, Rock Paper Scissors) through the NestJS + Socket.IO server with room codes, lobby, presence, reconnect, resign and leave; tested with two independent clients. Browser build with a self-run server only ([status](docs/mvp/MULTIPLAYER_STATUS.md)) |
| Accounts | Email and password with rotating sessions in the opt-in web sandbox; public registration stays gated ([details](docs/phase-1/EMAIL_ACCOUNTS.md)) |
| LAN play | Host authority tested in memory only; hidden in the app |
| Desktop | Tauri 2 build verified on Windows as an installed application (unsigned MSI and NSIS); macOS and Linux only configured in CI |
| Android | Capacitor 9 project configured; **not built** (no JDK or Android SDK was available) |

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
| `games/<id>` | One package per game (15): rules engine, AI, renderer and Persian/English strings |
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
