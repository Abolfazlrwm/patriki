# ADR-0007: Modular monolith and enforced monorepo boundaries

| | |
|---|---|
| **Status** | Proposed (Phase 0); awaiting owner approval with the Phase 0 sign-off |
| **Date** | 2026-12-10 |
| **Decision IDs** | D-01, D-15, D-27 |
| **Supersedes** | — |

## Context

The proposed structure included separate `services/*` deployables and several speculative packages (`design-system`, `game-engines`, `game-renderers`, `shared-types`, `shared-utils`, `api-client`, `auth`). There is no current scaling need for microservices, and speculative packages invite dependency cycles.

## Decision

One NestJS deployable (`apps/server`) with strict domain modules that communicate through public services and in-process domain events. One pnpm + Turborepo monorepo with a small set of packages, each introduced only when it has two consumers or isolates a platform difference. Dependency rules are enforced by `dependency-cruiser` in CI.

## Alternatives considered

| Option | Advantages | Drawbacks | Verdict |
|---|---|---|---|
| Microservices from day one | Independent scaling and deployment | Network calls, distributed consistency, operational cost without need | Rejected |
| Many fine-grained packages up front | Looks modular | Cycles, churn, unclear ownership | Rejected |
| Modular monolith + minimal packages + enforced rules | Simple operations; clear boundaries; can split later | Discipline needed to keep modules decoupled | **Accepted** |

## Consequences

**Positive**

- Simple deployment and debugging.
- Extraction of a module into a service remains possible because boundaries are enforced.

**Negative / costs**

- One deployable scales as a unit (acceptable for the MVP).
- Boundary rules must be maintained.

## Validation

- `dependency-cruiser` rules fail CI on violations ([ARCHITECTURE.md §8.1](../ARCHITECTURE.md#81-rules-enforced-by-dependency-cruiser-in-ci--d-27)).
- A lint rule bans `forwardRef` between NestJS modules.

## References

- [ARCHITECTURE.md §7–8](../ARCHITECTURE.md#7-monorepo-structure--evaluation-of-the-proposal)
