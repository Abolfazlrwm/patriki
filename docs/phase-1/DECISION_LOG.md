# Phase 1 decision log

Every implementation decision taken during Phase 1 that is not already fixed by a Phase 0 decision (D-xx) or by the project owner. Open questions (Q-xx) are never decided here: where work depends on one, the reversible default from [PHASE_0_REPORT.md §6](../PHASE_0_REPORT.md#6-questions-that-require-user-input) is used and recorded.

| ID | Date | Decision | Reason | Reversible? | Related |
|---|---|---|---|---|---|
| P1-01 | 2026-12-10 | License **Apache-2.0** for all patriki source code and documentation; third-party assets keep their own licenses | Approved by the project owner | No (owner decision) | Q-01 |
| P1-02 | 2026-12-10 | Game id and package `connect-four` (`@patriki/game-connect-four`); public display name "Four in a Row" / «چهار در یک ردیف» | Approved id; trademark caution for the public name is unresolved and needs legal review | Name: yes | Q-05, GAME_CATALOG |
| P1-03 | 2026-12-10 | Platform adapters live in **one** package, `@patriki/platform`, with subpath exports `./browser`, `./tauri` and `./capacitor`, instead of three packages | The Phase 1 brief lists a single `packages/platform`; subpath exports keep the same boundaries with fewer packages | Yes (split later if adapters grow) | ARCHITECTURE §7.1 |
| P1-04 | 2026-12-10 | LAN transport is a plain WebSocket protocol hosted by the device (not Socket.IO) | Reversible default for Q-04 (D-12) | Yes | Q-04, D-12 |
| P1-05 | 2026-12-10 | Online authentication in Phase 1 is a **development-only guest token** (signed JWT) behind a server flag, disabled in production | Login method is open (Q-06); the server still needs an authenticated identity to test authority rules | Yes | Q-06 |
| P1-06 | 2026-12-10 | Redis 8 (unmodified upstream image) for development and tests | Default for Q-16; Valkey stays a drop-in alternative | Yes | Q-16 |
| P1-07 | 2026-12-10 | Pin every dependency to the newest release that is **at least 3 days old** (`minimumReleaseAge: 4320`). This moved a few pins below the Phase 0 table: `typescript-eslint` 8.74.0, `dependency-cruiser` 18.9.0, `vite` 8.4.1, `@capacitor/*` 9.1.0, `@noble/ciphers` 2.4.0, `jose` 6.3.0, `ws` 8.23.1 and `helmet` 8.3.0 (9.0.0 is too new) | Supply-chain policy from TECH_STACK §9.1; pnpm refuses younger releases | Yes (newer versions once they mature) | ADR-0008 |
| P1-08 | 2026-12-10 | ESLint runs once from the root (`pnpm lint`, flat config in `eslint.config.js`) instead of as a per-package Turborepo task | One config with file-pattern rules (engine purity, logical CSS) is simpler; ESLint's own cache keeps it fast | Yes | PHASE_0_REPORT §7 A2/A3 |
| P1-09 | 2026-12-10 | Workspace packages export TypeScript sources under a `source` condition (used by Vite, Vitest and `tsc --noEmit`) and compiled `dist/` files for Node | Tests and type checks need no prior build; the server still runs plain JavaScript | Yes | — |
