# Game implementation matrix

Every game has: a pure rules engine (`src/engine/`), a Zod action schema, explicit state, invalid
action rejection with a translated reason, turn handling, win and draw detection, log-based
serialization that re-validates every action on restore, deterministic seeded randomness where the
game has chance, restart (new game), resignation in two-player games, an accessible renderer,
Persian and English strings with automatic parity checks, and unit tests including the SDK
conformance kit (random playouts, rejection probes, view-leak checks and serialization round trips).

| Game | Players | AI | Local play | Online (two real clients) | Unit tests |
|---|---|---|---|---|---|
| Four in a Row (`connect-four`) | 2 | Yes (alpha-beta, 4 levels) | Yes | Yes | 22 |
| Tic-Tac-Toe (`tic-tac-toe`) | 2 | Yes (perfect play at hard/expert) | Yes | Yes | 13 |
| Gomoku (`gomoku`) | 2 | Yes (pattern score + alpha-beta) | Yes | Yes | 11 |
| Reversi (`reversi`) | 2 | Yes (alpha-beta, positional) | Yes | Yes | 7 |
| Checkers (`checkers`) | 2 | Yes (alpha-beta) | Yes | Yes | 9 |
| Chess (`chess`) | 2 | Yes (alpha-beta + quiescence) | Yes | Yes | 14 |
| Backgammon (`backgammon`) | 2 | Yes (full-turn evaluation; expert 1-ply look-ahead) | Yes | No | 13 |
| Ludo (`ludo`) | 2–4 | Yes (risk-weighted evaluation) | Yes (2–4 players) | No | 11 |
| Mancala (`mancala`) | 2 | Yes (alpha-beta) | Yes | No | 9 |
| Dots and Boxes (`dots-and-boxes`) | 2 | Yes (rule-based: safe lines, minimal give-away) | Yes | No | 8 |
| Battleship (`battleship`) | 2 | Yes (probability density at hard/expert) | Yes (hand-over screen) | Yes | 8 |
| Dominoes (`dominoes`) | 2 | Yes (heuristic; expert Monte-Carlo) | Yes (hand-over screen) | No | 11 |
| Rock Paper Scissors (`rock-paper-scissors`) | 2 | Yes (frequency and Markov predictors) | Yes (hand-over screen) | Yes | 9 |
| Nim (`nim`) | 2 | Yes (nim-sum strategy; easy random) | Yes | No | 7 |
| Hangman (`hangman`) | 2 | No (needs a word list, Q-07) | Yes (hand-over screen) | No | 6 |

Totals: 15 games, 158 game unit tests. Online play was verified for the eight games marked "Yes" by
`apps/server/test/multigame.test.ts`, which connects two independent Socket.IO clients to the real
server and plays each game to a stored result.

## How each row was verified

- **Rules and AI:** `pnpm verify` (Vitest per game package, uncached, run on 2026-12-10).
- **Launch, play, result and exit in the UI:** Playwright `apps/web/e2e/mvp.spec.ts` opens and
  starts all 15 games, plays Tic-Tac-Toe against the AI to a result and restarts it, checks the
  Battleship hand-over screen and the four-player Ludo setup.
- **Installed Windows app:** `tools/release/verify-windows-installer.ps1` launched six games
  (Backgammon, Chess, Ludo, Battleship, Dominoes, Hangman) plus Four in a Row play inside the
  installed WebView2 application.

## Limits that apply to all games

- Local and AI games are offline and unrated; they are not saved when the app closes.
- Renderers keep the board orientation fixed in both languages (board positions are not text).
- Persian game text has not had native editorial review yet (Q-17).
