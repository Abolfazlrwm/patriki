# ADR-0006: Verified competition and Glicko-2 ratings

| | |
|---|---|
| **Status** | Proposed (Phase 0); awaiting owner approval with the Phase 0 sign-off |
| **Date** | 2026-12-10 |
| **Decision IDs** | D-20 |
| **Supersedes** | — |

## Context

PlotaGame accepts self-reported ratings from clients, and none of the references prevent result manipulation in non-authoritative modes. TrueSkill is patented until 2029-04-09 (S-55); Glicko and Glicko-2 are in the public domain (S-56).

## Decision

Ratings and leaderboards accept only results finalized by the server for sessions it created in rated queues or rooms between authenticated humans. No endpoint accepts client-reported results. LAN and offline results are stored locally as unverified and are never rated. 1v1 games use Glicko-2 per rating pool; party games are unrated in the MVP (XP later). OpenSkill (MIT) is evaluated later for multiplayer ranking.

## Alternatives considered

| Option | Advantages | Drawbacks | Verdict |
|---|---|---|---|
| Elo with client-reported results | Simple | Trivially manipulated (PlotaGame lesson) | Rejected |
| TrueSkill | Strong multiplayer model | Patented until 2029 (S-55) | Rejected |
| Glicko-2 from server-finalized results only | Public domain; models uncertainty (RD) | Needs tuning of pools and thresholds | **Accepted** |

## Consequences

**Positive**

- Ranking integrity by construction.
- Clear user-facing labels: Rated, Casual, LAN — unrated, Offline — unrated.

**Negative / costs**

- No rated play without the online platform.
- Anti-abuse heuristics still needed (win-trading, smurfing).

## Validation

- An architecture test asserts that only the finalization service writes `Rating`.
- Idempotent finalization test (run twice, one result).

## References

- [HYBRID_NETWORKING.md §8](../HYBRID_NETWORKING.md#8-result-verification-and-ranking-separation)
- [SECURITY.md](../SECURITY.md) S-C2
- Sources S-55, S-56
