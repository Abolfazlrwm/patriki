# ADR-0008: Toolchain baseline and version pins

| | |
|---|---|
| **Status** | Proposed (Phase 0); awaiting owner approval with the Phase 0 sign-off |
| **Date** | 2026-12-10 |
| **Decision IDs** | D-02, D-03, D-11, D-17 |
| **Supersedes** | — |

## Context

Phase 0 verification found major ecosystem moves: TypeScript 7.0 without a compiler API (S-25), NestJS tooling requiring TypeScript 6 (S-28), `typescript-eslint` limited to `<6.1.0` (S-26), Capacitor 9 requiring Node 24 and targeting API 37 (S-14), `prisma@latest` resolving to a release candidate (S-07), Corepack no longer distributed from Node 25 (S-32), and pnpm 12 being a Rust rewrite (S-30).

## Decision

Node.js 24 LTS (≥ 24.15) baseline with a Node 26 canary; pnpm 12.28.0 through `packageManager` (fallback 11.29); TypeScript 6.0.3; Capacitor 9.1 (fallback 8.6); Prisma 7.10.1 pinned exactly; PostgreSQL 18; Tauri 2.13. Update automation ignores pre-releases.

## Alternatives considered

| Option | Advantages | Drawbacks | Verdict |
|---|---|---|---|
| Always use `latest` tags | Newest features | Would install the Prisma 8 RC and TS 7 without API support | Rejected |
| Conservative pins with fallbacks and a canary | Predictable builds; early warning of breakage | Periodic upgrade work | **Accepted** |

## Consequences

**Positive**

- Reproducible builds across Windows, macOS, Linux and Android CI.
- Known fallbacks for the riskiest moves (pnpm 12, Capacitor 9).

**Negative / costs**

- Node 24 reaches end of life on 2028-04-30, so an upgrade is planned before then.
- Pins need scheduled review (every phase gate).

## Validation

- Phase 1 CI green on all runners with these pins; spike SP-09 confirms Capacitor 9 plugin compatibility.

## References

- [TECH_STACK_DECISIONS.md §1](../TECH_STACK_DECISIONS.md#1-version-baseline-verified-2026-12-09)
- Sources S-07, S-14, S-25 – S-32
