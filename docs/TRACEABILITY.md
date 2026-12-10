# Phase 0 Requirements Traceability

This matrix maps every section of the Phase 0 brief to the place where it is addressed, so completeness can be checked quickly.

> **Status values:**
>
> - **Complete:** fully addressed in Phase 0.
> - **Complete — validation in Phase 1:** designed and documented, but platform behavior must be measured by a named spike or test.
> - **Open Question:** needs an owner decision.

| Brief section | Requirement | Where addressed | Status |
|---|---|---|---|
| 1. Vision | Original platform, own identity; confirmed decisions respected | [PROJECT_PLAN.md §1–2](PROJECT_PLAN.md#1-vision), [UI_GUIDELINES.md §2](UI_GUIDELINES.md#2-visual-identity--firouzeh--saffron) | Complete |
| 2. PlotaGame audit | All 20 audit topics | [REPOSITORY_AUDIT.md §2–21](REPOSITORY_AUDIT.md#2-overall-architecture-verified) | Complete |
| 2. PlotaGame audit | Separation of logic, UI, networking, AI, accounts, server | [REPOSITORY_AUDIT.md §22](REPOSITORY_AUDIT.md#22-separation-of-concerns-verified) | Complete |
| 2. PlotaGame audit | Reuse vs rewrite; C++/Qt integration options; extraction vs translation | [REPOSITORY_AUDIT.md §23](REPOSITORY_AUDIT.md#23-reuse-assessment), [ADR-0001](adr/ADR-0001-reimplement-game-rules-in-typescript.md) | Complete |
| 3. References | Open Party Lab: architecture, host/controllers, SDK, minigames, authority, reuse, licensing | [REFERENCE_PROJECTS.md §A](REFERENCE_PROJECTS.md#a-open-party-lab--httpsgithubcomhartwichopen-party-lab) | Complete |
| 3. References | Poly Arena: cross-platform, clients, backend, sync, auth, release, licensing | [REFERENCE_PROJECTS.md §B](REFERENCE_PROJECTS.md#b-poly-arena--httpsgithubcomilyes-jamoussicross-platform-multiplayer-game) | Complete |
| 3. References | Playhouse: structure, games, Socket.IO, components, rooms, licensing | [REFERENCE_PROJECTS.md §C](REFERENCE_PROJECTS.md#c-playhouse--httpsgithubcomsanjindermultiplayergames) | Complete |
| 3. References | Plato catalog: categories, social mechanics, variety, discovery, retention | [REFERENCE_PROJECTS.md §D](REFERENCE_PROJECTS.md#d-plato-catalog--product-research-verified-from-httpsplatoappcomengames-and-category-pages) | Complete |
| 4. Research rules | Source code inspected; sources recorded; verified vs assumed; inaccessible resources listed | [SOURCES.md](SOURCES.md) (59 primary sources, 4 secondary, inaccessible list) | Complete |
| 4. Research rules | Official docs for Tauri, Capacitor, React, Vite, NestJS, Socket.IO, PostgreSQL, Prisma, Redis, pnpm, Turborepo, Phaser | [SOURCES.md §3–4](SOURCES.md#3-platforms-primary-or-official-mirror) | Complete |
| 5. Stack validation | Six questions answered for every technology | [TECH_STACK_DECISIONS.md §4–10](TECH_STACK_DECISIONS.md#4-frontend) | Complete |
| 5. Stack validation | Special-attention topics (Tauri+React, Capacitor, Android native, LAN discovery, backgrounding, Phaser state, offline persistence, filesystem, secure storage, packaging) | [TECH_STACK_DECISIONS.md §11](TECH_STACK_DECISIONS.md#11-cross-platform-deep-dives) | Complete — validation in Phase 1 (SP-01 … SP-09) |
| 6. Hybrid architecture | Online requirements (12 items) | [HYBRID_NETWORKING.md §5](HYBRID_NETWORKING.md#5-online-mode) | Complete — validation in Phase 1 (SP-06, SP-07) |
| 6. Hybrid architecture | LAN requirements and platform limitations | [HYBRID_NETWORKING.md §6](HYBRID_NETWORKING.md#6-lan-mode) | Complete — validation in Phase 1 (SP-01 … SP-03); Q-04 |
| 6. Hybrid architecture | Offline requirements; separation from ranked results | [HYBRID_NETWORKING.md §4, §8](HYBRID_NETWORKING.md#4-offline-mode) | Complete |
| 6. Hybrid architecture | One engine across modes; component boundaries | [HYBRID_NETWORKING.md §1–2](HYBRID_NETWORKING.md#1-one-engine-three-authorities), [ADR-0003](adr/ADR-0003-shared-session-runtime-and-three-authorities.md) | Complete |
| 7. Game SDK | All 14 named contracts as TypeScript proposals | [GAME_SDK.md §4](GAME_SDK.md#4-typescript-interface-proposals) (type-checked with TS 6.0.3 strict) | Complete |
| 7. Game SDK | SDK vs game responsibilities, versions, serialization, validation, determinism, AI, replays, adding a game | [GAME_SDK.md §2, §5–13](GAME_SDK.md#2-concept-map-and-boundaries) | Complete |
| 8. Game catalog | Four initial games evaluated on all requested criteria | [GAME_CATALOG.md §1](GAME_CATALOG.md#1-initial-games) | Complete |
| 8. Game catalog | Eight future candidates evaluated; implementation order | [GAME_CATALOG.md §2–3](GAME_CATALOG.md#2-future-candidates) | Complete; Q-10 |
| 9. Social architecture | 23 social capabilities; MVP vs future; capabilities needed from the start | [ARCHITECTURE.md §11](ARCHITECTURE.md#11-social-platform-architecture) | Complete |
| 10. Monorepo | Evaluation of every proposed directory; responsibilities and boundaries; cycles; package timing | [ARCHITECTURE.md §7–8](ARCHITECTURE.md#7-monorepo-structure--evaluation-of-the-proposal), [ADR-0007](adr/ADR-0007-modular-monolith-and-monorepo-boundaries.md) | Complete |
| 11. Database and backend | Entities with purpose, fields, relationships, indexes, retention | [DATABASE_SCHEMA.md §3](DATABASE_SCHEMA.md#3-entities) | Complete |
| 11. Database and backend | PostgreSQL vs Redis; auth, hashing, sessions, refresh tokens, authorization, WebSocket auth, rate limits, validation, transactions | [DATABASE_SCHEMA.md §4–7](DATABASE_SCHEMA.md#4-postgresql-vs-redis-responsibilities) | Complete; Q-06 closed (email/password); Q-11 and Q-13 remain open |
| 12. UI foundation | Principles, color, typography, spacing, components, navigation, layouts, states, RTL/LTR, themes, Vazirmatn | [UI_GUIDELINES.md](UI_GUIDELINES.md), [LICENSE_AUDIT.md §4](LICENSE_AUDIT.md#4-fonts) | Complete (contrast verified by calculation) |
| 13. Security and licenses | Separate license report with all requested aspects | [LICENSE_AUDIT.md](LICENSE_AUDIT.md) | Complete; Q-01, Q-16 |
| 13. Security and licenses | Separate security report, all listed areas, classified Critical → Low with mitigations | [SECURITY.md §2](SECURITY.md#2-risk-register) | Complete |
| 14. Testing | All listed test types; engine testing independent of UI and network; release gates; platform claims | [TESTING_STRATEGY.md](TESTING_STRATEGY.md) | Complete |
| 15. Deliverables | 15 documents, Mermaid diagrams, source links, labels | `docs/` (15 required documents plus supplementary material listed in [README.md](README.md)) | Complete |
| 16. Execution plan | Steps 1–6 including the architecture review | [PHASE_0_REPORT.md §1–9](PHASE_0_REPORT.md#1-what-was-inspected) | Complete |
| 17. Scope restrictions | No application code, migrations, game engines, UIs or production assets | Repository contents: documentation, decision records, a documentation checker and presentation material only | Complete |
| 18. Definition of done | All 15 criteria and the final report | [PHASE_0_REPORT.md](PHASE_0_REPORT.md) | Complete; 18 open questions listed with decision deadlines |

## Windows release checkpoint

Windows-only qualification is tracked separately from the multi-platform roadmap: [features and platform matrix](release/WINDOWS_RELEASE_FEATURE_MATRIX.md), [tests and commands](release/RELEASE_EVIDENCE.md), [promotion decision](release/WINDOWS_RELEASE_FINAL_REPORT.md).
