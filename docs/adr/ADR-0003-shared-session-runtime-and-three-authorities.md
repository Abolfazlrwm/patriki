# ADR-0003: One engine and session runtime with three authorities

| | |
|---|---|
| **Status** | Proposed (Phase 0); awaiting owner approval with the Phase 0 sign-off |
| **Date** | 2026-12-10 |
| **Decision IDs** | D-29 |
| **Supersedes** | — |

## Context

patriki must offer online, LAN and offline play with AI. Duplicating rules or session logic per mode would multiply bugs and make results differ between modes.

## Decision

Every mode runs the **same** deterministic game engine (`games/<id>/engine`) inside the **same** `game-sdk` session runtime (sequence numbers, idempotency, clocks, per-viewer filtering, snapshots). Modes differ only in the **authority** hosting the runtime (server, LAN host device, local device), the **transport** (Socket.IO, LAN WebSocket, in-process loopback) and persistence. A single transport-agnostic session protocol (`packages/protocol`) is used everywhere.

## Alternatives considered

| Option | Advantages | Drawbacks | Verdict |
|---|---|---|---|
| Per-mode implementations | Each mode optimized separately | Rules and session logic duplicated three times; inconsistent results | Rejected |
| Server-only authority, LAN through a relay | Simpler trust model | Violates the 'no internet' LAN requirement | Rejected |
| Shared engine + runtime, pluggable authority and transport | Rules once; one test suite proves all modes | Requires strict engine purity (no I/O, time or randomness outside the context) | **Accepted** |

## Consequences

**Positive**

- An authority-independence test proves identical state hashes across modes.
- New games work in every mode without mode-specific code.

**Negative / costs**

- Engines must stay pure, enforced by lint rules and the conformance kit.
- The runtime must be small and dependency-free to run in WebViews and Node.

## Validation

- Authority-independence test in Phase 1 ([TESTING_STRATEGY.md §2](../TESTING_STRATEGY.md#2-testing-deterministic-engines-independently)).
- Conformance kit determinism and purity checks.

## References

- [HYBRID_NETWORKING.md](../HYBRID_NETWORKING.md)
- [GAME_SDK.md](../GAME_SDK.md)
