# ADR-0004: Stateless online session authority

| | |
|---|---|
| **Status** | Proposed (Phase 0); awaiting owner approval with the Phase 0 sign-off |
| **Date** | 2026-12-10 |
| **Decision IDs** | D-30, D-14, D-18 |
| **Supersedes** | — |

## Context

All three reference projects keep authoritative game state in one process's memory, which blocks horizontal scaling and loses matches on restart. Socket.IO provides ordering per connection but only at-most-once delivery, and its classic Redis adapter does not support connection state recovery (S-37, S-38, S-39).

## Decision

Any server instance can process any session action. A short per-session Redis lock reduces contention; the authoritative order is enforced by the PostgreSQL primary key `(session_id, seq)` on the append-only `GameAction` log, with idempotency through the unique key `(session_id, action_id)`. The current state is a Redis-cached snapshot that can always be rebuilt from the last PostgreSQL checkpoint plus later actions. Fan-out uses the Socket.IO Redis Streams adapter (which supports connection state recovery). PostgreSQL is written first, Redis second.

## Alternatives considered

| Option | Advantages | Drawbacks | Verdict |
|---|---|---|---|
| Sticky in-memory authority per session | Lowest latency; simple code | Lost on crash; requires session-aware routing; hard to scale | Rejected |
| Leased session ownership across instances | In-memory speed with failover | Lease management, forwarding, split-brain handling | Deferred (optimization only) |
| Stateless authority with Redis cache + PostgreSQL ordering | Crash-safe; any instance; simple scaling | One database write per turn-based action | **Accepted** |

## Consequences

**Positive**

- Crash recovery and multi-instance scaling without code changes.
- Ordering and idempotency guaranteed by database constraints.

**Negative / costs**

- Write latency per action (acceptable for turn-based games; real-time strokes bypass the log).
- Redis and PostgreSQL are not transactional together, so the cache is rebuildable by design.

## Validation

- Spike SP-07: two instances, 10,000 actions, zero sequence gaps or duplicates.
- Chaos test: kill an instance mid-session; clients resync and the session continues.

## References

- [HYBRID_NETWORKING.md §5.4](../HYBRID_NETWORKING.md#54-horizontal-scaling-without-sticky-authority)
- [DATABASE_SCHEMA.md §6](../DATABASE_SCHEMA.md#6-transaction-boundaries)
- Sources S-37 – S-40
