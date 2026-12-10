# patriki

**English** · [فارسی](README.fa.md)

**patriki** is a planned cross-platform social gaming platform for Windows, macOS, Linux and Android (with iOS kept architecturally possible). It offers online, LAN and offline play with AI opponents, in Persian (RTL) and English (LTR).

> **Status: Phase 0 complete — documentation only.**
> This repository contains *no application code*. It holds the Phase 0 audit, research and architecture foundation. Phase 1 (implementation) starts only after explicit approval.

## Start here

| If you have… | Read |
|---|---|
| 5 minutes | [docs/EXECUTIVE_SUMMARY.md](docs/EXECUTIVE_SUMMARY.md) |
| 20 minutes | [docs/PHASE_0_REPORT.md](docs/PHASE_0_REPORT.md) |
| A presentation to give | [docs/presentation/](docs/presentation/README.md) (English and Persian decks, HTML and PDF) |
| A specific question | [docs/README.md](docs/README.md) (full document map and reading paths) |

## Phase 0 deliverables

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
- **License:** patriki's own license has not been chosen yet (Open Question Q-01 in [docs/PHASE_0_REPORT.md](docs/PHASE_0_REPORT.md)).
