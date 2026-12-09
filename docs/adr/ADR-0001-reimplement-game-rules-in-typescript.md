# ADR-0001: Re-implement all game rules in TypeScript

| | |
|---|---|
| **Status** | Proposed (Phase 0); awaiting owner approval with the Phase 0 sign-off |
| **Date** | 2026-12-10 |
| **Decision IDs** | D-28 |
| **Supersedes** | — |

## Context

PlotaGame contains strong C++20/Qt 6 rule engines and AI, but the repository has **no license** (GitHub API `license: null`), and every engine depends on Qt types (`QString`, `QChar`, `QJsonObject`, and `QObject`/`QTimer` in `UnoDirector`). patriki's confirmed stack is React/TypeScript clients and a NestJS server, and the same rules must run on the server, on a LAN host device and offline ([REPOSITORY_AUDIT.md §23](../REPOSITORY_AUDIT.md#23-reuse-assessment)).

## Decision

All game rules, serializers and AI are implemented independently in TypeScript as `games/<id>` packages that implement the [Game SDK](../GAME_SDK.md). PlotaGame is used only as a **behavioral reference** (public rules, well-known algorithms, public test vectors such as chess perft). No code, assets or translation strings are copied. Line-level porting becomes possible only if the authors grant a license (Q-02).

## Alternatives considered

| Option | Advantages | Drawbacks | Verdict |
|---|---|---|---|
| Link C++/Qt into the clients | Reuses proven code | Impossible in a WebView; desktop-only through Rust FFI; not usable by the NestJS server; license forbids it | Rejected |
| Compile engines to WebAssembly | One codebase across runtimes | Requires stripping Qt types or shipping Qt for WebAssembly; split debugging; license forbids it | Rejected |
| Run PlotaGame as a sidecar process | No rewrite | Desktop only, duplicate networking, no Android, license forbids it | Rejected |
| Independent TypeScript implementation | One language for every authority; testable in plain Node; license-clean | Rewrite effort (Four in a Row is about 250 lines of comparable C++; chess about 950) | **Accepted** |

## Consequences

**Positive**

- Identical rules on server, LAN host and offline (enables D-29).
- Engines are testable in Node without a browser or server.
- No license exposure.

**Negative / costs**

- Re-implementation cost and correctness risk, mitigated by perft vectors, golden logs and property tests.
- TypeScript search is slower than C++, so AI budgets are tuned per level.

## Validation

- Conformance kit passes for every game ([GAME_SDK.md §14](../GAME_SDK.md#14-conformance-test-kit-patrikigame-sdktesting)).
- Chess perft matches the standard reference positions.

## References

- [REPOSITORY_AUDIT.md](../REPOSITORY_AUDIT.md)
- [LICENSE_AUDIT.md §2.1](../LICENSE_AUDIT.md#21-plotagame--httpsgithubcomamir-mofatehplotagame)
- Sources S-01, S-02 in [SOURCES.md](../SOURCES.md)
