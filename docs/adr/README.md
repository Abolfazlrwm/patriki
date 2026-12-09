# Architecture Decision Records

Architecture decision records (ADRs) capture the context, alternatives and consequences of patriki's most consequential decisions. Every ADR maps to one or more `D-xx` rows in [TECH_STACK_DECISIONS.md §2](../TECH_STACK_DECISIONS.md#2-decision-records).

| ADR | Title | Decision IDs | Status |
|---|---|---|---|
| [ADR-0001](ADR-0001-reimplement-game-rules-in-typescript.md) | Re-implement all game rules in TypeScript | D-28 | Proposed |
| [ADR-0002](ADR-0002-single-react-application-for-all-platforms.md) | One React application for browser, desktop and Android | D-04 | Proposed |
| [ADR-0003](ADR-0003-shared-session-runtime-and-three-authorities.md) | One engine and session runtime with three authorities | D-29 | Proposed |
| [ADR-0004](ADR-0004-stateless-online-session-authority.md) | Stateless online session authority | D-30, D-14, D-18 | Proposed |
| [ADR-0005](ADR-0005-lan-transport-and-discovery.md) | LAN transport and discovery | D-12, D-13 | Proposed (Q-04) |
| [ADR-0006](ADR-0006-verified-competition-and-glicko-2.md) | Verified competition and Glicko-2 ratings | D-20 | Proposed |
| [ADR-0007](ADR-0007-modular-monolith-and-monorepo-boundaries.md) | Modular monolith and enforced monorepo boundaries | D-01, D-15, D-27 | Proposed |
| [ADR-0008](ADR-0008-toolchain-baseline-and-version-pins.md) | Toolchain baseline and version pins | D-02, D-03, D-11, D-17 | Proposed |
| [ADR-0009](ADR-0009-deterministic-cryptographic-randomness.md) | Deterministic cryptographic randomness for game outcomes | D-31 | Proposed |

## Process

1. A new ADR is added when a decision is hard to reverse, affects several packages, or changes a confirmed decision (which requires owner approval).
2. Status values: `Proposed` → `Accepted` (owner sign-off) → `Superseded by ADR-xxxx` or `Deprecated`. ADRs are never deleted.
3. Spike reports (from Phase 1, `docs/spikes/`) cite the ADR they confirm or challenge.

## Template

```markdown
# ADR-NNNN: Title
| Status | Date | Decision IDs | Supersedes |
## Context
## Decision
## Alternatives considered
## Consequences
## Validation
## References
```
