# Patriki 0.3.0 report

**Release state:** a Windows release candidate for controlled evaluation, the same release class as 0.2.0. Public release remains blocked by the open decisions listed under [Known issues](#known-issues). This report records what was built and verified for 0.3.0 on 2026-12-10. Every number below comes from a command that was run, and the [test results](#test-results) section lists those commands.

## Summary

| Measure | 0.2.0 | 0.3.0 |
|---|---|---|
| Playable games | 15 | **30** |
| Games with a computer opponent | 14 | **23** (all with four levels: easy, medium, hard, expert) |
| Games with local multiplayer (same device) | 15 | **24** (the 6 single-player puzzles and solitaires have no second player) |
| Games with online play through the server | 8 | **17** |
| Workspace unit and integration tests (Vitest) | 280 | **397**, all passing, PostgreSQL and Redis required |
| Browser end-to-end tests (Playwright) | 33 | **35**, all passing, including the live server and account flows |

The 0.3.0 target was 30 games, and the catalog now holds 30. Each game has its own rules engine, a validated action schema, a replayable serializer, Persian and English strings, a renderer and tests. Fifteen new games were added. The four card games are Crazy Eights, Hearts, Klondike and FreeCell. The three arcade games are Snake, Light Cycles and Breakout. The three strategy games are Hex, Quoridor and Go. The five puzzle and casual games are 2048, Minesweeper, Sudoku, Mastermind and Memory Match.

The online target was 15 games, and 17 are now enabled. The target of 25 games with local multiplayer was **not** met: 24 games have it. The other six are single-player games where a second local player has no role.

## Game list

| Game | Since | Shelf | Players | Computer opponent | Local multiplayer | Online | Tempo | Engine and AI tests |
|---|---|---|---|---|---|---|---|---|
| Backgammon | 0.2.0 | Board | 2 | 4 levels | yes | yes | turn-based | 13 |
| Battleship | 0.2.0 | Board | 2 | 4 levels | yes | yes | turn-based | 8 |
| Breakout | 0.3.0 | Arcade | 1 | — | — | — | real-time | 6 |
| Checkers | 0.2.0 | Board | 2 | 4 levels | yes | yes | turn-based | 9 |
| Chess | 0.2.0 | Board | 2 | 4 levels | yes | yes | turn-based | 14 |
| Four in a Row (connect-four) | 0.2.0 | Board | 2 | 4 levels | yes | yes | turn-based | 22 |
| Crazy Eights | 0.3.0 | Cards | 2–4 | 4 levels | yes | — | turn-based | 10 |
| Dominoes | 0.2.0 | Board | 2 | 4 levels | yes | yes | turn-based | 11 |
| Dots and Boxes | 0.2.0 | Puzzle | 2 | 4 levels | yes | yes | turn-based | 8 |
| FreeCell | 0.3.0 | Cards | 1 | — | — | — | turn-based | 5 |
| Go | 0.3.0 | Board | 2 | 4 levels | yes | yes | turn-based | 12 |
| Gomoku | 0.2.0 | Board | 2 | 4 levels | yes | yes | turn-based | 11 |
| Hangman | 0.2.0 | Word | 2 | — | yes | — | turn-based | 6 |
| Hearts | 0.3.0 | Cards | 4 | 4 levels | yes | — | turn-based | 9 |
| Hex | 0.3.0 | Board | 2 | 4 levels | yes | yes | turn-based | 7 |
| Klondike Solitaire | 0.3.0 | Cards | 1 | — | — | — | turn-based | 6 |
| Ludo | 0.2.0 | Board | 2–4 | 4 levels | yes | — | turn-based | 11 |
| Mancala | 0.2.0 | Board | 2 | 4 levels | yes | yes | turn-based | 9 |
| Mastermind | 0.3.0 | Puzzle | 1–2 | 4 levels | yes | yes | turn-based | 6 |
| Memory Match | 0.3.0 | Puzzle | 1–4 | 4 levels | yes | — | turn-based | 6 |
| 2048 | 0.3.0 | Puzzle | 1 | — | — | — | turn-based | 5 |
| Minesweeper | 0.3.0 | Puzzle | 1 | — | — | — | turn-based | 5 |
| Nim | 0.2.0 | Puzzle | 2 | 4 levels | yes | yes | turn-based | 7 |
| Quoridor | 0.3.0 | Board | 2 | 4 levels | yes | yes | turn-based | 9 |
| Reversi | 0.2.0 | Board | 2 | 4 levels | yes | yes | turn-based | 7 |
| Rock Paper Scissors | 0.2.0 | Party | 2 | 4 levels | yes | yes | simultaneous | 9 |
| Snake | 0.3.0 | Arcade | 1–2 | 4 levels (engine bots) | yes | — | real-time | 6 |
| Sudoku | 0.3.0 | Puzzle | 1 | — | — | — | turn-based | 4 |
| Tic-Tac-Toe | 0.2.0 | Board | 2 | 4 levels | yes | yes | turn-based | 13 |
| Light Cycles (tron) | 0.3.0 | Arcade | 2 | 4 levels (engine bots) | yes | — | real-time | 6 |

"Engine and AI tests" counts the Vitest tests in each game package, as recorded in the final `pnpm verify` run. In every game, the shared conformance kit also plays seeded random games and checks views, serialization and rejection of invalid actions.

## What is new in 0.3.0

### Shared foundations

- **Solo results**: single-player games report a result with a win flag and score (`soloResult`). The app has a solo mode, solo result screens, and shelves for cards, arcade, sports, party, puzzle, casual and classic games. Shelves that have no games are hidden. There are no sports games yet.
- **Cards**: the game SDK provides a shared card encoding and a seeded Fisher–Yates shuffle (`shuffle`, `shuffledDeck`). The UI provides an original, text-based `PlayingCard` component that uses Unicode suit symbols and no artwork. The core strings include card names in Persian and English.
- **Real time on the turn-based SDK**: Snake, Light Cycles and Breakout run on the same authority, serializer and replay model as the turn-based games. Each `tick` action carries the input made since the previous tick, so the games stay deterministic and replayable. Computer snakes and light cycles are driven inside the engine from the seat's difficulty. Real-time games are offline only.
- **Result details**: game-specific result messages receive the numeric result statistics. For example, Go shows the final area score.

### Computer opponents (all four levels differ in strategy, not only in labels)

| Game | Easy | Medium | Hard | Expert |
|---|---|---|---|---|
| Hex | one-move look-ahead with noise | best one-move connection distance | alpha-beta, depth 2 | alpha-beta, depth 3; swaps a central opening |
| Quoridor | one-move look-ahead with noise and few walls | best one-move look-ahead (path difference, walls in hand) | alpha-beta, depth 2 over moves and path-cutting walls | alpha-beta, depth 3 |
| Go | captures, otherwise random safe moves | tactical heuristic (captures, atari, influence) | Monte-Carlo playouts over the best 8 candidates, blended with the heuristic | two-move heuristic look-ahead plus more playouts |
| Crazy Eights | random playable card | keeps eights, plays its longest suit | also tracks missing suits of the next player | determinized Monte-Carlo |
| Hearts | lowest legal card | ducks under the winner, dumps the queen of spades | card counting, voids, flushes the queen | determinized Monte-Carlo playouts of the hand |
| Snake (engine bots) | greedy toward the apple with random turns | shortest path (BFS) | avoids spaces smaller than its body | also avoids the rival's head and contested apples |
| Light Cycles (engine bots) | rides straight until blocked | most reachable room (flood fill) | territory (Voronoi) evaluation | two-move look-ahead over the rival's replies |
| Mastermind (code-breaker) | random code, no repeats | random code consistent with all scores | minimax over consistent codes | minimax with probe codes over a larger sample |
| Memory Match | remembers 25% of seen cards | 50% | 80% | perfect recall |

The strength of each level was measured, not assumed. In Go trial games on a 9×9 board with the final AI, hard beat medium in 4 of 4 games at 400 ms per move. Expert beat hard in 2 of 4: it won both games as White and lost both as Black, so the 7.5-point komi decides as much as the level does. In earlier trials, medium beat easy in 4 of 4. In the Crazy Eights, Hearts, Snake and Light Cycles test suites, the stronger levels must outperform easy. The AI tests also check legality, termination and cancellation.

### Multiplayer

- Online play now covers **17 games**: the 8 games from 0.2.0 plus Backgammon, Mancala, Dots and Boxes, Nim, Dominoes, Hex, Quoridor, Go and Mastermind. The migration `20261210180000_catalog_more_online_games` adds them, and every game manifest now matches the server.
- Rooms start when every seat (`players.max`) is taken. Crazy Eights, Memory Match, Ludo and Hearts can seat up to four players, so they remain local and computer games for now. Hangman has no computer opponent, so the two-client server test cannot play it automatically, and it stays local.
- The server test plays **every online game** with two independent Socket.IO clients through the real NestJS server, PostgreSQL and Redis. Each game reaches a stored authoritative result. The test also checks that solo, real-time and four-player games are refused for online rooms, and that the Mastermind code never reaches the code-breaker before the end of the game.

### App experience

- **Favorites**: a star on every game card, a catalog filter and a home-screen shelf.
- **Local statistics**: each finished offline game is recorded once on the device. The records include games played, won, lost and drawn per game, the best solo score, and the recent results on the home screen. The game setup screen shows the player's record for that game. Settings can clear the statistics. Nothing leaves the device, and online games are not included.
- **US English**: the English strings now use US spelling consistently.

## Test results

All commands ran on Windows 11 with Node 24.16 and pnpm 12.28.0. PostgreSQL 18 and Redis ran in Docker. The browser tests used Microsoft Edge 158.

| Check | Command | Result |
|---|---|---|
| Format, lint, strict TypeScript, unit and integration tests, dependency rules, licenses, translation parity, registry | `TEST_REQUIRE_SERVICES=true TURBO_FORCE=true pnpm verify` | Passed. 39 of 39 Turbo tasks ran uncached. **397 tests in 37 packages passed**, including 64 server tests against PostgreSQL and Redis. No dependency violations (572 modules). License check passed (610 packages scanned). Parity: 31 message pairs, 996 keys. |
| Browser end-to-end tests | `pnpm build`, then in `apps/web`: `PATRIKI_PREVIEW_PORT=4517 PLAYWRIGHT_CHANNEL=msedge TEST_AUTH_E2E=true pnpm exec playwright test` | **35 passed**, including the live account flow and two browsers playing online through the server |
| Security audit | `pnpm audit --registry=https://registry.npmjs.org` | No known vulnerabilities |
| Prisma | `prisma validate`; `prisma migrate deploy` and `prisma migrate status` on `patriki` and `patriki_test` | Schema valid; 5 migrations applied; both databases up to date |
| Production builds | `pnpm build` | 39 of 39 tasks passed |
| Windows desktop build | `pnpm build:desktop` | NSIS and MSI installers built |
| Installed-application test | `tools/release/verify-windows-installer.ps1` | Passed. Clean per-user install, metadata and notices; installed startup, Persian, restart persistence, diagnostics, closed account gate; an 800 × 600 window without clipping; keyboard play with a worker AI reply; a catalog of 30 games with 11 games launched; offline play; install over an existing copy; clean uninstall |
| Desktop smoke test in the real WebView2 | `patriki-desktop.exe` with `--remote-debugging-port=9333`, then `node apps/desktop/scripts/smoke-windows.mjs` | Passed. Bundled build, version 0.3.0, capability lockdown and pass-and-play moves |

The web test port is configurable with `PATRIKI_PREVIEW_PORT`. Another local project occupied the default port 4317 during this work, so the tests ran on 4517.

## Builds and installation

> **Superseded:** the installers below were built before the final Go AI change and are not released. The released installers, their checksums and the installation tests are in the [final release report](PATRIKI_0.3.0_FINAL_RELEASE_REPORT.md).

| Artifact | Size (bytes) | SHA-256 | Signed |
|---|---|---|---|
| `patriki_0.3.0_x64-setup.exe` (NSIS, per-user) | 2,768,505 | `8E82D7D5CA122DD15E9BFDE27BBCEFD0E056CF3A17EE0AD41FA9C30C67CBFA00` | No |
| `patriki_0.3.0_x64_en-US.msi` | 3,293,184 | `3EE2AD6884018EE9C57617C74E305DBA929386C90D9B31A5A3499FD51F68A849` | No |

The installers are built locally under `apps/desktop/src-tauri/target/release/bundle/`. They are not committed and not published. To install, uninstall any earlier patriki version, then run the NSIS installer. Windows SmartScreen warns about unsigned installers; choose "More info", then "Run anyway", and only for a file whose SHA-256 matches the table. WebView2 is required and is already present on current Windows 10 and 11. The desktop build plays every game offline. It has no online play or accounts until a game server is hosted (Q-08). The [Windows installation guide](../release/WINDOWS_INSTALLATION_GUIDE.md) covers the remaining steps.

To build from source:

```bash
corepack enable
pnpm install
pnpm verify                 # quality gates (start PostgreSQL and Redis first: pnpm services:up)
pnpm build:desktop          # Windows installers
pnpm --filter @patriki/web dev   # browser version at http://127.0.0.1:5317
```

## Security notes

- Online games stay server-authoritative. The server takes each player's seat from the room membership, validates every action against the shared rules, rejects out-of-turn and duplicate actions, and computes and stores the result. Clients never submit results.
- Views are per seat. Hidden hands in Crazy Eights and Hearts, the Mastermind code, face-down cards in Klondike and the stock order never appear in another seat's view. Engine tests check this, and for Mastermind the online server test checks it too.
- The new games add no runtime dependencies. They use only workspace packages and the existing `zod`. `pnpm audit` reports no known vulnerabilities, and the license check passed.
- Local statistics and favorites are stored only on the device, through the platform key-value store, and parsed defensively.
- Account security is unchanged. Public registration, email delivery, minimum password length (Q-11), retention (Q-13) and age (Q-14) remain open and gated.

## Known issues

| # | Issue | Plan |
|---|---|---|
| 0.3-01 | Rooms start only when every seat is taken, so four-player games (Crazy Eights, Hearts, Ludo, Memory Match) are not online | "Start with fewer players" and ready-state in rooms |
| 0.3-02 | Real-time games (Snake, Light Cycles, Breakout) are offline only | Online play needs dedicated netcode (input delay or rollback) |
| 0.3-03 | Each real-time tick is a logged action, so long real-time games have long logs (bounded at 5,000 to 20,000 actions) | Batch several frames per action if needed |
| 0.3-04 | Go has no dead-stone agreement phase (Tromp–Taylor style): dead stones must be captured before passing | Add a marking phase |
| 0.3-05 | Hearts and Crazy Eights computer play is heuristic and sampling-based, not expert human strength | Stronger search with more time |
| 0.3-06 | No sound effects, and no in-app animation switch (the app follows the system reduced-motion setting) | Add only with real assets and settings |
| 0.3-07 | No daily challenges, achievements or replays in the UI | Planned; the engines already replay from action logs |
| 0.3-08 | The start-up JavaScript chunk is about 503 kB, just over Vite's 500 kB warning; game engines, renderers and AI stay code-split | Split vendor code |
| 0.3-09 | The Android project version is still 0.1.0, and Android, macOS, Linux and iOS remain unverified | Future platform phases |
| 0.3-10 | Poker, Spades, Rummy, Asteroids, Bomber, Pac-style Maze, Mini Golf, Pool, Air Hockey, Darts, Bowling, Reaction Race, Chinese Checkers, Mahjong Solitaire, Shogi and Othello variants from the 0.3.0 brief are **not implemented**; puzzle and casual games replaced them to reach 30 complete games | Future releases |

The 0.2.0 issues still apply: an unsigned installer (Q-09), no hosted server (Q-08), no LAN play, no turn clocks or room expiry online, no saved local games, and no Persian editorial review (Q-17). See [docs/mvp/KNOWN_ISSUES.md](../mvp/KNOWN_ISSUES.md).

## Git and delivery

All work is on `main` in `https://github.com/Abolfazlrwm/patriki`. Each group was pushed after its checks passed, without force-pushing or rewriting history. The 0.3.0 commits, oldest first:

| Commit | Change |
|---|---|
| `fb0cf6d` | feat(game-sdk): add solo results and new catalog shelves |
| `080fcdc` | feat(games): add puzzle collection |
| `12cc7e9` | feat(ui): add solo play mode and puzzle shelves to the app |
| `95d753b` | feat(games): add strategy games (Hex, Quoridor, Go) |
| `931817f` | feat(ui): register strategy games and show result details |
| `e336020` | feat(game-sdk): add shared deck helpers and playing-card components |
| `d8ea23a` | feat(games): add card game collection |
| `36b1090` | feat(ui): register card games in the app (27 games) |
| `350f735` | feat(games): add arcade collection (Snake, Light Cycles, Breakout) |
| `247196f` | feat(ui): register arcade games in the app (30 games) |
| `73d7916` | feat(multiplayer): extend online play to 17 games |
| `ba43e62` | feat(ui): add favorites, local statistics and recent results |
| `7f3ef84` | test(qa): cover 30 games, favorites and statistics in the browser |
| `5335785` | chore(release): set version 0.3.0 and align game metadata |

This report and the README updates are in `bec1e90` (docs(release): prepare Patriki 0.3.0), which also updates the desktop release check. A final `fix(ci)` commit fixes two problems that GitHub Actions exposed:

- The CI lint job had failed since the MVP commit `a8207e1`. ESLint's type-aware rules ran before the Prisma client was generated. `pnpm lint` now generates the Prisma client first.
- The Go AI capture test was flaky on the slower CI runners. With few playouts, sampling noise could outweigh a capture. Hard and expert now play clearly forcing moves without sampling. Dependabot has opened major-upgrade branches on GitHub, such as TypeScript 7 and `@types/node` 26. They were **not** merged because they fall outside the approved toolchain baseline (TypeScript 6.0.3, Node 24).
