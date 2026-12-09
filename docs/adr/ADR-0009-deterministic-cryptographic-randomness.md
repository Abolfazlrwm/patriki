# ADR-0009: Deterministic cryptographic randomness for game outcomes

| | |
|---|---|
| **Status** | Proposed (Phase 0); awaiting owner approval with the Phase 0 sign-off |
| **Date** | 2026-12-10 |
| **Decision IDs** | D-31 |
| **Supersedes** | — |

## Context

Backgammon dice, card shuffles and Draw & Guess word choices must be **deterministic** (replays, resync, conformance tests, identical results across authorities) yet **unpredictable** to players during online play. A non-cryptographic PRNG such as sfc32, proposed in the first draft, could in principle allow state recovery from observed outputs and prediction of future dice. Engines must also stay pure and synchronous, which rules out the asynchronous WebCrypto API inside engines.

## Decision

Outcome-affecting randomness uses a ChaCha20 keystream from `@noble/ciphers` (MIT, independently audited, synchronous — S-49). The authority generates a 256-bit secret and publishes `SHA-256(sessionId ‖ secret)` as a commitment when the session starts. The stream key is derived from the secret, and the stream position is stored in the game state, which is never included in any player view. The secret is revealed when the session ends so anyone can verify every roll. Non-cryptographic PRNGs are allowed only for AI noise and tests.

## Alternatives considered

| Option | Advantages | Drawbacks | Verdict |
|---|---|---|---|
| Non-cryptographic PRNG (sfc32) in state | Fast; tiny | Outputs may reveal state and allow prediction | Rejected for outcomes; allowed for AI noise |
| Server-side `crypto.randomInt` per roll | Unpredictable | Not deterministic, so no replay or cross-authority verification | Rejected |
| ChaCha20 keystream + commit–reveal | Deterministic, unpredictable, verifiable | Slightly more code; key must never leak into views | **Accepted** |

## Consequences

**Positive**

- Fair, verifiable dice and shuffles; replays remain exact.
- Same mechanism for online, LAN and offline (LAN and offline hosts are trusted for unranked play).

**Negative / costs**

- The RNG state is a secret field that every `view()` must exclude, enforced by the leak test.
- One small cryptographic dependency in engines.

## Validation

- Conformance leak test proves the RNG state never appears in views or events.
- Statistical test of dice fairness; commit–reveal verification test.

## References

- [GAME_SDK.md §6](../GAME_SDK.md#6-determinism-and-randomness)
- [SECURITY.md](../SECURITY.md) S-H12
- Source S-49
