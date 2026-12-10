# patriki MVP 0.2.0: overview

**Status: Windows release candidate for controlled evaluation (classification C in the
[Windows release gates](../release/WINDOWS_RELEASE_FINAL_REPORT.md)). Not ready for public release.**

This milestone turns patriki from a single-game foundation into a multi-game platform. Everything
below was built and tested in this repository on Windows 11 (x64); see
[TEST_EVIDENCE.md](TEST_EVIDENCE.md) for the exact commands and results.

## What the MVP contains

| Area | Result |
|---|---|
| Games | **15 playable games** with pure TypeScript rules engines, renderers and Persian/English strings ([catalog](GAME_CATALOG.md)) |
| AI opponents | 14 games, four levels each (easy, medium, hard, expert), run in a Web Worker; Hangman has no AI because it needs a word list (Q-07) |
| Local play | All 15 games on one device; Ludo for 2–4 players; hidden-information games (Battleship, Dominoes, Rock Paper Scissors, Hangman) use a hand-over privacy screen |
| Online play | 8 games through the real NestJS + Socket.IO server with rooms joined by code, lobby, presence, reconnect, resign and leave ([status](MULTIPLAYER_STATUS.md)) |
| Platform | Game catalog with search and five categories, home screen with featured and recently played games, consistent game shell, result screen, Persian (RTL) and English (LTR) |
| Windows | New 0.2.0 NSIS and MSI installers built from the final source and verified installed (install, launch, play, close and reopen, offline, reinstall, uninstall) |

## What it does not contain

- **No public online service.** Online play works in the browser build against a server you run
  (development guests or test accounts). The Windows desktop build has no game server configured
  because hosting (Q-08) is undecided, so it shows no online entry.
- **No real LAN play.** The LAN host authority is tested in memory only; the option is hidden.
- **No ranked play.** Online results are server-verified and stored, but ratings stay off.
- **No signing.** The installers are unsigned (Q-09).

## Architecture in one paragraph

Each game is a package under `games/<id>/` that implements the shared Game SDK contract: metadata,
configuration schema, action schema, pure `validate`/`apply` rules, per-viewer views (hidden
information never leaves the authority), deterministic seeded randomness, and serialization as an
action log that is re-validated on restore. The same engine runs under the offline authority on
the device, the in-memory LAN authority and the online server authority. The web app reaches games
only through a generated registry, so engines, renderers and AI load on demand (the start-up
bundle contains no game engine).

## Read next

- [GAME_CATALOG.md](GAME_CATALOG.md): rules variants and AI strategy per game.
- [GAME_IMPLEMENTATION_MATRIX.md](GAME_IMPLEMENTATION_MATRIX.md): per-game status and tests.
- [MULTIPLAYER_STATUS.md](MULTIPLAYER_STATUS.md): online, local and LAN in detail.
- [WINDOWS_MVP_INSTALLATION.md](WINDOWS_MVP_INSTALLATION.md): installing and verifying 0.2.0.
- [KNOWN_ISSUES.md](KNOWN_ISSUES.md), [SECURITY_STATUS.md](SECURITY_STATUS.md),
  [POST_MVP_ROADMAP.md](POST_MVP_ROADMAP.md) and [MVP_FINAL_REPORT.md](MVP_FINAL_REPORT.md).
