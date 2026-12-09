# patriki

**patriki** is a planned cross-platform social gaming platform (Windows, macOS, Linux and Android, with iOS kept architecturally possible) offering online, LAN and offline play with AI opponents, in Persian (RTL) and English (LTR).

> **Status: Phase 0 complete — documentation only.**
> This repository currently contains *no application code*. It holds the Phase 0 audit, research and architecture foundation. Phase 1 (implementation) starts only after explicit approval.

## Phase 0 documents

| Document | Purpose |
|---|---|
| [docs/PHASE_0_REPORT.md](docs/PHASE_0_REPORT.md) | **Start here.** Summary of what was inspected, verified and decided; open questions; Phase 1 checklist |
| [docs/PROJECT_PLAN.md](docs/PROJECT_PLAN.md) | Vision, scope, principles, governance and label conventions |
| [docs/REPOSITORY_AUDIT.md](docs/REPOSITORY_AUDIT.md) | In-depth audit of the primary repository (PlotaGame) |
| [docs/REFERENCE_PROJECTS.md](docs/REFERENCE_PROJECTS.md) | Open Party Lab, Poly Arena, Playhouse and Plato catalog research |
| [docs/TECH_STACK_DECISIONS.md](docs/TECH_STACK_DECISIONS.md) | Stack validation, version pins and decision records |
| [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) | System architecture, monorepo structure and dependency boundaries |
| [docs/GAME_SDK.md](docs/GAME_SDK.md) | Game SDK contracts (TypeScript proposals) |
| [docs/HYBRID_NETWORKING.md](docs/HYBRID_NETWORKING.md) | Online / LAN / offline execution modes |
| [docs/GAME_CATALOG.md](docs/GAME_CATALOG.md) | Initial games, future candidates and implementation order |
| [docs/DATABASE_SCHEMA.md](docs/DATABASE_SCHEMA.md) | Conceptual data model and backend security design |
| [docs/SECURITY.md](docs/SECURITY.md) | Classified security risk register and mitigations |
| [docs/LICENSE_AUDIT.md](docs/LICENSE_AUDIT.md) | License findings for references, dependencies, fonts and content |
| [docs/UI_GUIDELINES.md](docs/UI_GUIDELINES.md) | Visual direction, design tokens, RTL/LTR and accessibility |
| [docs/TESTING_STRATEGY.md](docs/TESTING_STRATEGY.md) | Test pyramid, multiplayer/LAN testing and release gates |
| [docs/DEVELOPMENT_ROADMAP.md](docs/DEVELOPMENT_ROADMAP.md) | Phased roadmap with exit criteria |

## Repository notes

- `.research/` (git-ignored) holds read-only clones of the audited third-party repositories and raw research notes. It is evidence for Phase 0 only; nothing in it may be copied into patriki without a license review (see [docs/LICENSE_AUDIT.md](docs/LICENSE_AUDIT.md)).
- patriki's own license has not been chosen yet (see Open Question Q-01 in [docs/PHASE_0_REPORT.md](docs/PHASE_0_REPORT.md)).
