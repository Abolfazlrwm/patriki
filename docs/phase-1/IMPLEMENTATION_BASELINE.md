# Phase 1 implementation baseline

| | |
|---|---|
| **Date** | 2026-12-10 |
| **Purpose** | Verified starting point for Phase 1: what exists, what is decided, what is missing, and how Phase 1 is accepted |
| **Inputs** | Phase 0 documents (README, PHASE_0_REPORT, EXECUTIVE_SUMMARY, PROJECT_PLAN, ARCHITECTURE, TECH_STACK_DECISIONS, GAME_SDK, HYBRID_NETWORKING, GAME_CATALOG, DATABASE_SCHEMA, SECURITY, LICENSE_AUDIT, UI_GUIDELINES, TESTING_STRATEGY, DEVELOPMENT_ROADMAP, TRACEABILITY, ADR-0001…0009) and the Phase 1 master prompt |

## 1. Repository state (verified)

| Item | Finding |
|---|---|
| Path | `D:\new Github\patriki` |
| Branch | `main`, working tree clean before Phase 1 |
| History | 10 commits, all Phase 0 documentation and documentation tooling (`c8247ae` … `60f5e07`) |
| Remote | None configured; nothing has ever been pushed |
| Application code | **None.** No `package.json`, no `apps/`, `packages/` or `games/` |
| Tooling present | `tools/docs-qa/` (documentation checks, `run-all.mjs`), `tools/presentation/build-decks.mjs` |
| Ignored folders | `.research/` (reference clones, notes), `.cache/` (pinned docs-QA tools) |
| Line endings | `.gitattributes` enforces LF |

The Phase 0 report matches the repository: it states that no application code exists, and none does.

## 2. Development environment (verified on the audit machine)

| Tool | Version | Phase 1 use |
|---|---|---|
| Windows | 11 (x64) | Host OS for every local build |
| Node.js | 24.16.0 | Baseline (Node 24 LTS, ≥ 24.15) |
| npm | 12.0.2 | Only for `npx`-style one-off tools |
| Corepack | 0.35.0 | Runs the pinned pnpm without a global install |
| pnpm | 12.28.0 through Corepack (`packageManager`); 11.24.0 is installed globally and is **not** used | Workspace manager |
| Git | 2.56.1 | — |
| Rust | 1.100.1, `stable-x86_64-pc-windows-msvc` | Tauri 2 desktop shell |
| MSVC | Visual Studio Community 2022 with the C++ x64 tools | Linker for Rust on Windows |
| WebView2 runtime | 158.0.4370.61 | Tauri on Windows |
| Docker | Docker Desktop 29.6.2, daemon running (12 CPUs, 8 GB) | PostgreSQL 18 and Redis 8 for development and integration tests |
| Microsoft Edge | 158 | Playwright `msedge` channel (no browser download needed) |
| GitHub CLI | 2.97.0, authenticated | Looking up action commit SHAs |
| **JDK** | **Missing** | Required for Android builds |
| **Android SDK** | **Missing** (`ANDROID_HOME` unset) | Required for Android builds |

Not available at all: macOS and Linux machines, an Android device or emulator. Builds and spikes for those targets can only be configured, not executed, in this environment.

## 3. Decisions

### 3.1 Approved by the project owner for Phase 1

| ID | Decision |
|---|---|
| Q-01 | Project license: **Apache-2.0** |
| Q-05 | Game identifier and package name: **`connect-four`**. The public display name stays "Four in a Row" / «چهار در یک ردیف» because "Connect Four" may be a trademark (not legally cleared) |
| — | Technology baseline from [TECH_STACK_DECISIONS.md §1](../TECH_STACK_DECISIONS.md#1-version-baseline-verified-2026-12-09), with TypeScript 6.0.3 strict and Prisma 7.10.1 pinned exactly |
| — | Modular monorepo; one React app wrapped by Tauri 2 and Capacitor; three authorities (server, LAN host, local device) running the same rules |

### 3.2 Still open (not decided in Phase 1)

Q-02, Q-03, Q-04, Q-06, Q-07, Q-08, Q-09, Q-10, Q-11, Q-12, Q-13, Q-14, Q-15, Q-16, Q-17, Q-18. Phase 1 uses the documented reversible defaults from [PHASE_0_REPORT.md §6](../PHASE_0_REPORT.md#6-questions-that-require-user-input) and records every use in [DECISION_LOG.md](DECISION_LOG.md).

## 4. Registry check of the pinned versions (2026-12-10)

All pins in TECH_STACK §1 still resolve. Notable registry facts:

- `typescript@latest` is **7.0.2**; Phase 1 pins **6.0.3** (`typescript-eslint` 8.75.0 requires `<6.1.0`).
- `prisma@latest` is **8.0.0-rc.42**; Phase 1 pins **7.10.1** for `prisma`, `@prisma/client` and `@prisma/adapter-pg`.
- `@types/node@latest` is 26.x; Phase 1 uses **24.19.x** to match the Node 24 runtime.
- NestJS 12.6.3 and `@vitejs/plugin-react` 6.3.1 are ESM packages; Vitest 5.1.2 requires Node `^22.12 || ^24 || >=26`.

## 5. Risks and blockers at the start

| Risk | Impact | Handling |
|---|---|---|
| No JDK or Android SDK | Android build, SP-02, SP-03 (Android), SP-05 (Android), SP-06 cannot run locally | Android project is configured and documented; build reported as **blocked**; CI job defined but not executed |
| No macOS or Linux host | Desktop builds and SP-01/SP-08 can only be verified on Windows | Windows verified; other OSes configured in CI and reported as not locally verified |
| No remote repository | CI workflows cannot be executed | Workflows are validated statically; reported as not executed |
| pnpm 12 is a young Rust rewrite (TR) | A tool may misbehave | Fallback 11.29.0 documented in ADR-0008 |
| Windows firewall prompt when a LAN host listens | Interrupts automated runs | Automated tests bind to `127.0.0.1`; real LAN listening is part of SP-01 and needs a person to answer the prompt |

## 6. Phase 1 acceptance criteria (as applied in this phase)

Phase 1 is accepted when each item below has evidence (command, environment and output) in the Phase 1 report. Items that need an unavailable environment are reported as **blocked**, never as passed.

1. **Repository:** reproducible install from the lockfile with pnpm 12.28.0; package boundaries enforced by dependency-cruiser; license policy check; documentation QA; CI workflows with least privilege and SHA-pinned actions.
2. **Game SDK:** documented contracts, session runtime, ChaCha20 RNG, canonical JSON and state hash, conformance kit; unit tests pass.
3. **Protocol and networking:** zod schemas for every session message with limits; `SessionClient` with ordering, duplicate and gap handling; local, LAN-host and server authorities; the **authority-parity test** proves equal final states for the same `connect-four` action sequence under all three.
4. **connect-four:** engine with win and draw detection, serializer, replay, conformance kit passing, AI in a Web Worker, accessible SVG renderer, Persian and English strings.
5. **Applications:** the web app builds and is playable against the AI and in pass-and-play; Playwright tests pass; the desktop shell builds on Windows; the server starts, validates its configuration, applies its migration to PostgreSQL 18 and answers `/health`.
6. **Quality and security:** lint, typecheck and unit tests pass across the workspace; security tests for authentication, identity, validation, payload limits, rate limits and duplicate actions pass; no known Critical or High issue is left open.
7. **Spikes SP-01…SP-09:** each has a report with environment, evidence and a decision, or an explicit blocked status.
