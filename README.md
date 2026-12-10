# patriki

**English** · [فارسی](README.fa.md)

**patriki** is an open-source, cross-platform social gaming platform for Windows, macOS, Linux and Android (with iOS kept architecturally possible). It offers online, LAN and offline play with AI opponents, in Persian (RTL) and English (LTR).

> **Status: Phase 1 foundation — pre-release, not production-ready.**
> The monorepo, the Game SDK, the first game (connect-four, shown as "Four in a Row"), the web app, the Windows desktop build and the online server foundation work and are tested. Android, macOS and Linux builds, the native LAN host and matchmaking do not exist yet. See [docs/PHASE_1_REPORT.md](docs/PHASE_1_REPORT.md) for exactly what was built, tested and blocked.

## Windows evaluation build

The Windows installer includes Four in a Row against the computer or a second player on this device, in Persian or English. No account is required. No public account service, LAN rooms or updater is enabled. [Installation and support](docs/release/WINDOWS_INSTALLATION_GUIDE.md) · [release qualification and hashes](docs/release/WINDOWS_RELEASE_FINAL_REPORT.md).

## What works today

| Area | State |
|---|---|
| Four in a Row (connect-four) | Playable offline against a 4-level AI (in a Web Worker) or two players on one device; Persian and English, light and dark, keyboard and touch |
| Online play | NestJS server with Socket.IO, PostgreSQL 18 (Prisma 7.10.1) and Redis 8: private rooms with codes, server-authoritative games, durable action log, verified results, restart recovery. Email/password accounts and rotating sessions run in the opt-in web sandbox; guests are development-only. [Setup and production gates](docs/phase-1/EMAIL_ACCOUNTS.md) |
| LAN play | Host authority and join protocol implemented and tested in memory; the native host in the desktop and Android shells is not built yet |
| Desktop | Tauri 2 build verified on Windows (unsigned MSI and NSIS installers); macOS and Linux only configured in CI |
| Android | Capacitor 9 project configured; **not built** (no JDK or Android SDK was available) |

## Quick start

```bash
corepack enable                 # pnpm 12.28.0 from package.json (see docs/SETUP.md without admin rights)
pnpm install
pnpm --filter @patriki/web dev  # http://127.0.0.1:5317
pnpm verify                     # all quality gates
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
| `games/connect-four` | Rules engine, AI, SVG renderer and strings of the first game |
| `infrastructure/docker` | PostgreSQL and Redis for development and tests |
| `tools/` | Registry generator, license policy, translation parity, documentation QA |

## Start here

| If you have… | Read |
|---|---|
| 5 minutes | This page and [docs/PHASE_1_REPORT.md](docs/PHASE_1_REPORT.md) (section 1) |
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
