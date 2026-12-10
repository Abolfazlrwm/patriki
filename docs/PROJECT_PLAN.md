# patriki — Project Plan

| | |
|---|---|
| **Product** | patriki — a cross-platform social gaming platform |
| **Phase** | Phase 0 (audit, research, architecture) complete; Phase 1 pending approval |
| **Document owner** | Technical lead / principal architect |
| **Last updated** | 2026-12-10 (Phase 0 review pass) |

---

## Label conventions

All Phase 0 documents use these labels:

| Label | Meaning |
|---|---|
| **Verified** | Confirmed during Phase 0 from source code, official documentation, package registries or APIs. The source is cited next to the claim |
| **Recommended** | An architectural or technical recommendation adopted by this plan (may be revised by spike results) |
| **Assumption** | Believed true but not verified; must be validated (usually in a named Phase 1 spike or test) |
| **Open Question** | Requires a product or business decision from the project owner (listed in [PHASE_0_REPORT.md §6](PHASE_0_REPORT.md#6-questions-that-require-user-input)) |
| **Risk** | An identified risk with likelihood and impact and a mitigation (technical risks `TR-xx`, security risks `S-xx`) |

Identifiers used across documents:

- `D-xx`: decisions ([TECH_STACK_DECISIONS.md](TECH_STACK_DECISIONS.md));
- `Q-xx`: open questions;
- `SP-xx`: spikes ([DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md));
- `TR-xx`: technical risks;
- `S-Cx/S-Hx/S-Mx/S-Lx`: security risks ([SECURITY.md](SECURITY.md));
- `S-xx` (two digits) and `X-xx`: primary and secondary sources ([SOURCES.md](SOURCES.md));
- `ADR-xxxx`: architecture decision records ([adr/](adr/README.md)).

---

## 1. Vision

patriki is an original, polished, modular multiplayer gaming platform where friends **play together to connect**, online, on the same local network or offline, in **Persian and English**. It is inspired by the social gaming experience of products such as Plato but has its own identity, architecture, game catalog and experience ([UI_GUIDELINES.md](UI_GUIDELINES.md)).

## 2. Confirmed product decisions (final; not reopened)

| Area | Decision |
|---|---|
| Name | patriki |
| Desktop | Windows, macOS, Linux (Tauri 2) |
| Mobile | Android (Capacitor); iOS kept architecturally possible |
| Game model | Hybrid: online + LAN + offline, with offline AI opponents |
| Priority | Balanced between games, social features and UX |
| Architecture | Modular monorepo |
| Languages | Persian (complete RTL) and English (LTR) |
| Frontend | React + TypeScript + Vite |
| Backend | NestJS, Socket.IO, PostgreSQL + Prisma, Redis |

Where Phase 0 found technical tension with a confirmed decision, it is documented with a mitigation rather than replaced. The one scoped deviation is D-12: LAN mode uses a plain WebSocket transport, while online mode keeps Socket.IO. It awaits user confirmation as Open Question Q-04.

## 3. Goals and non-goals

**Goals (first public beta)**

1. Four initial games — Four in a Row, Chess, Backgammon, Draw & Guess — playable in every mode that makes sense for each game ([GAME_CATALOG.md](GAME_CATALOG.md)).
2. Server-verified competitive play (rated 1v1) that is never mixed with unverified LAN or offline results.
3. Social MVP: accounts, profiles, friends, presence, rooms (public, private, codes, invites, QR), quick match, chat, rematch, history, ratings, leaderboards, blocking, reporting and moderation basics.
4. LAN parties without internet, including Android–desktop mixes.
5. First-class Persian RTL and English LTR, accessible by WCAG 2.2 AA standards.
6. Signed, tested builds for Windows, macOS, Linux and Android.

**Non-goals (until after the beta)**

- iOS release, tournaments, voice chat, monetization, arcade/physics games, user-generated content beyond chat and drawings, a public web client (the browser target exists for development and testing).

## 4. Guiding principles

See [ARCHITECTURE.md §1](ARCHITECTURE.md#1-architectural-principles). In short:

- rules written once;
- one UI codebase;
- explicit authority;
- identity never taken from payloads;
- PostgreSQL as the source of truth;
- a modular monolith first;
- no speculative abstractions;
- RTL as a first-class direction;
- least privilege.

## 5. Phase 0 deliverables

| # | Document | Status |
|---|---|---|
| 1 | [PROJECT_PLAN.md](PROJECT_PLAN.md) | Complete |
| 2 | [REPOSITORY_AUDIT.md](REPOSITORY_AUDIT.md) | Complete |
| 3 | [REFERENCE_PROJECTS.md](REFERENCE_PROJECTS.md) | Complete |
| 4 | [TECH_STACK_DECISIONS.md](TECH_STACK_DECISIONS.md) | Complete |
| 5 | [ARCHITECTURE.md](ARCHITECTURE.md) | Complete |
| 6 | [GAME_SDK.md](GAME_SDK.md) | Complete |
| 7 | [HYBRID_NETWORKING.md](HYBRID_NETWORKING.md) | Complete |
| 8 | [GAME_CATALOG.md](GAME_CATALOG.md) | Complete |
| 9 | [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) | Complete |
| 10 | [SECURITY.md](SECURITY.md) | Complete |
| 11 | [LICENSE_AUDIT.md](LICENSE_AUDIT.md) | Complete |
| 12 | [UI_GUIDELINES.md](UI_GUIDELINES.md) | Complete |
| 13 | [TESTING_STRATEGY.md](TESTING_STRATEGY.md) | Complete |
| 14 | [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md) | Complete |
| 15 | [PHASE_0_REPORT.md](PHASE_0_REPORT.md) | Complete |

Supplementary material produced during the Phase 0 review:

| Item | Purpose |
|---|---|
| [EXECUTIVE_SUMMARY.md](EXECUTIVE_SUMMARY.md) | Two-page summary for decision-makers |
| [adr/](adr/README.md) | Nine architecture decision records (ADR-0001 … ADR-0009) |
| [SOURCES.md](SOURCES.md) | Evidence register (59 primary sources, 4 secondary, inaccessible resources) |
| [TRACEABILITY.md](TRACEABILITY.md) | Brief-to-document requirements matrix |
| [GLOSSARY.md](GLOSSARY.md) | Terms and Persian UI vocabulary |
| [presentation/](presentation/README.md) | English and Persian slide decks (HTML and PDF) |
| [../README.fa.md](../README.fa.md) | Persian project overview |
| `tools/docs-qa/check-docs.mjs` | Dependency-free documentation checker (links, anchors, identifiers, Persian code points) |

## 6. Phases

Summary below; details and exit criteria are in [DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md).

| Phase | Theme |
|---|---|
| 0 | Audit, research, architecture *(complete)* |
| 1 | Foundation and spikes (monorepo, CI, SDK v0, offline Four in a Row slice, 9 spikes) |
| 2 | Offline and LAN MVP (Chess + Four in a Row) |
| 3 | Online core and social MVP |
| 4 | Backgammon, Draw & Guess, moderation tooling |
| 5 | Social expansion and retention (async play, spectators, replays, XP) |
| 6 | Release hardening and public beta |

## 7. Governance

- **Decision records:** decisions live in [TECH_STACK_DECISIONS.md](TECH_STACK_DECISIONS.md) (`D-xx`). Changing one requires a written rationale and an update to every referencing document.
- **Confirmed product decisions** (§2) change only with the project owner's explicit approval.
- **Spike results** become decisions only after a written report in `docs/spikes/` (from Phase 1).
- **Phase gates:** a phase is complete when its exit criteria are met and documented in a phase report; the next phase starts only with explicit approval.
- **Platform claims:** no platform is described as "supported" before it meets the definition in [TESTING_STRATEGY.md §11](TESTING_STRATEGY.md#11-platform-support-status-vocabulary).
- **Licensing:** no third-party code or asset enters the repository before its license is checked against [LICENSE_AUDIT.md §8](LICENSE_AUDIT.md#8-license-policy-for-patriki).

## 8. Definition of done (per feature, from Phase 1)

- The behavior is implemented with tests at the right layers ([TESTING_STRATEGY.md](TESTING_STRATEGY.md)).
- `fa` and `en` strings exist, and RTL/LTR visuals are reviewed.
- Accessibility: keyboard path, accessible names, contrast.
- The security checklist is completed for sensitive areas (auth, gateways, sessions, native plugins).
- Docs and decision records are updated, with no new license-policy violations.

## 9. Workspace note

This Phase 0 workspace was created at `D:\new Github\patriki`. The audited third-party repositories are cloned read-only into the git-ignored `.research/` folder; they are evidence, not part of patriki, and may be deleted after Phase 0.
