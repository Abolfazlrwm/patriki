# Game Catalog — Evaluation and Implementation Order

| | |
|---|---|
| **Status** | Phase 0 evaluation. **No games are built in Phase 0.** |
| **Related** | [GAME_SDK.md](GAME_SDK.md), [HYBRID_NETWORKING.md](HYBRID_NETWORKING.md), [REFERENCE_PROJECTS.md §D](REFERENCE_PROJECTS.md#d-plato-catalog--product-research-verified-from-httpsplatoappcomengames-and-category-pages) |

> **Labels:** **Verified** · **Recommended** · **Assumption** · **Open Question** · **Risk**.
> Ratings: complexity on a 1 (trivial) to 5 (very hard) scale; suitability ★ (poor) to ★★★ (excellent). These are engineering estimates (**Assumption**) to be refined after Phase 1.

---

## 1. Initial games

### 1.1 Four in a Row (internally `connect-four`)

> **Naming — Assumption / Risk:** "Connect Four" is believed to be a Hasbro trademark (not legally verified). Plato markets its version as "4 in a Row". **Recommended:** the public name "Four in a Row" (Persian «چهار در یک ردیف»). Open Question Q-05 asks whether to also rename the package id to `four-in-a-row`.

| Aspect | Evaluation |
|---|---|
| Implementation complexity | **1–2.** About 250 lines of engine in comparable projects (PlotaGame's C++ engine has 245 lines, **Verified**) |
| Rules complexity | **1.** 7×6 grid, gravity drop, four in a line; draw on full board. Optional variants later (e.g. 8×7, PopOut) |
| AI requirements | Alpha-beta with bitboards (BigInt or two 32-bit halves in TS); expert level can search deep or use an opening book. The game is solved (first player wins with perfect play), so "expert" must still be beatable or clearly labeled |
| Multiplayer requirements | 1v1 turn-based; small actions (column index); ideal for async play |
| UI requirements | SVG grid, drop animation, win-line highlight; color-blind-safe discs (shape/pattern markers); keyboard column selection |
| Desktop / Mobile | ★★★ / ★★★ (portrait-friendly) |
| LAN / Offline | ★★★ / ★★★ (AI + hot-seat) |
| Rated online | Yes (Glicko-2); colors alternate in rematches to offset first-move advantage |
| Testing | Win detection in all four directions; full-board draw; illegal column; property tests (random playouts); AI returns a legal move within budget; perfect-play regression positions |
| Role | **SDK reference game.** Smallest end-to-end proof of engine → runtime → authority → renderer → AI in all three modes |

### 1.2 Chess

| Aspect | Evaluation |
|---|---|
| Implementation complexity | **4.** Full FIDE rules plus clocks, notation and UI details (PlotaGame: 958 lines of C++ for rules + search glue) |
| Rules complexity | **4.** Castling rights, en passant, promotion, check/mate/stalemate, threefold repetition (needs position history), fifty-move rule, insufficient material, draw offers, resignation, flag fall (timeout vs insufficient material = draw) |
| AI requirements | Own TypeScript engine: negamax alpha-beta, iterative deepening, transposition table, quiescence, piece-square tables, 4 levels (depth, time, noise, blunder). **No Stockfish** in the MVP (GPL-3.0; [LICENSE_AUDIT.md](LICENSE_AUDIT.md)). Optional open-licensed opening book later |
| Multiplayer requirements | 1v1; clocks (bullet, blitz and rapid presets; correspondence later); draw offers; rematch; spectators |
| UI requirements | SVG board, drag-and-drop and tap-tap move input, legal-move hints, promotion picker, move list (SAN), captured material, board flip, coordinates. **The board is never mirrored in RTL** (files a–h stay left-to-right from White's view) |
| Desktop / Mobile | ★★★ / ★★★ (needs a large tap target; board ≥ 320 dp wide) |
| LAN / Offline | ★★★ / ★★★ |
| Rated online | Yes (Glicko-2 pools per time-control family, e.g. `chess:blitz`, `chess:rapid`) |
| Testing | **Perft** on standard public reference positions (start position, "Kiwipete", positions 3–5 from the Chess Programming Wiki); FEN round-trip; SAN generation and parsing; draw-rule unit tests; golden game logs; AI legal-move and mate-in-N puzzles; fuzzing with random legal playouts |
| Libraries | `chess.js` (BSD-2-Clause, 1.4.0 — **Verified**) is *license-compatible* and could serve as a cross-check oracle in tests. **Recommended:** own engine implementing the SDK contract (immutability, serializer, events); `chess.js` only in tests as an oracle. **Avoid `chessground` (GPL-3.0-or-later — Verified)** |

### 1.3 Backgammon

| Aspect | Evaluation |
|---|---|
| Implementation complexity | **3.** Move generation with dice combinations is the hard part |
| Rules complexity | **3–4.** Entering from the bar, hitting blots, bearing off, the "must use both dice / larger die" rules, doubles (four moves), gammons and backgammons. Doubling cube and Crawford rule for match play are **future** (MVP: single games with gammon scoring, cube off) |
| AI requirements | Expectiminimax (1–2 ply over the 21 dice outcomes) with a heuristic evaluation (pip count, blots, points made, primes, home-board strength). A neural evaluator (TD-learning) is a future option. **No GNU Backgammon code or weights** (GPL) |
| Multiplayer requirements | 1v1; **dice from a deterministic ChaCha20 stream with commit–reveal seeds** (D-31, [GAME_SDK.md §6](GAME_SDK.md#6-determinism-and-randomness)), unpredictable during play and verifiable afterwards; clocks; async play suits it well |
| UI requirements | SVG board (24 points, bar, home); dice animation; drag or tap-to-move with legal-destination hints; undo **within the current turn before confirming**; auto-bear-off option. Direction of play is a *rule-level* orientation (board flip option), not RTL mirroring |
| Desktop / Mobile | ★★★ / ★★ (landscape preferred on phones; portrait layout needs design work) |
| LAN / Offline | ★★★ / ★★★ |
| Rated online | Yes (Glicko-2); luck is accepted (pool `backgammon:single`) |
| Testing | Exhaustive move-generation tests for all dice combinations from curated positions; "must use maximum dice" rule cases; bear-off edge cases; RNG determinism, unpredictability by construction (ChaCha20) and commit–reveal verification; AI legality; statistical dice fairness test (chi-square on 10^6 seeded rolls) |
| Cultural note | Backgammon (*Takhte Nard*) is widely played in Iran (**Assumption:** high appeal for the Persian audience; validate in user research) |

### 1.4 Draw & Guess

| Aspect | Evaluation |
|---|---|
| Implementation complexity | **4.** Real-time streams, rounds, scoring, content, moderation |
| Rules complexity | **2.** Drawer picks 1 of 3 words; others guess in chat; points by speed; drawer earns per correct guesser; progressive letter hints (e.g. at 60% and 30% of the timer, a pattern observed in Playhouse); rotation until every player has drawn N times |
| AI requirements | **No AI opponents** (would need sketch recognition and generation; out of scope). Offline AI is **not applicable** |
| Multiplayer requirements | 3–12 players (upper bound **Assumption**, to be load-tested), spectators, late join between rounds; real-time stroke streaming; guesses intercepted server-side so correct answers never leak to others (pattern from Playhouse `handle_chat`) |
| Stroke protocol | Normalized coordinates in [0,1]; color and width whitelist; caps (e.g. 300 strokes per round, 2,000 points per stroke, batched points every 50 ms); only the current drawer may draw; volatile broadcast plus a capped stroke log for late joiners (OPL bounds pattern) |
| UI requirements | Canvas 2D with pointer events (pen, touch, mouse); smoothing; undo-last-stroke and clear; color and size palette; responsive canvas keeping the aspect ratio; chat with guess feedback ("close!"); word hint display in **both scripts** (Persian words shown RTL, with letter-count hints adapted to Persian letters — see content notes) |
| Content | Separate curated word lists for `fa` and `en` with difficulty tiers and a family-safe default set. **Must be original or licensed** (Open Question Q-07). Persian specifics: normalize Arabic/Persian letter variants (ي/ی, ك/ک), ignore ZWNJ and diacritics when matching guesses, and accept common spelling variants |
| Moderation | Report drawing or user; host can kick; profanity filter for chat (fa/en lists); no replay storage by default (privacy) |
| Desktop / Mobile | ★★★ / ★★★ (drawing on phones is natural) |
| LAN / Offline | ★★★ (ideal party mode) / ★ (optional one-device party mode with verbal guessing, no AI) |
| Rated online | **No** (unrated; XP only in later phases) |
| Testing | Round state machine; scoring; guess normalization (Persian/English test tables); stroke validation bounds; leak test (the word never reaches non-drawers before reveal); load test with 12 clients streaming strokes; chaos tests for drawer disconnect (skip turn) |

## 2. Future candidates

| Game | Impl. | Rules | AI | Multiplayer | UI | Desktop | Mobile | LAN | Offline | Key testing | Notes |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Quiz Battle | 3 | 2 | n/a (bots possible with answer accuracy) | 2–8, simultaneous answers, timers | Question cards, timers, results | ★★★ | ★★★ | ★★★ | ★★ (solo practice) | Timer fairness (server time), simultaneous-answer locking, content validation | **Content is the hard part:** needs original fa/en question banks. Open Trivia DB is CC BY-SA 4.0 (share-alike) and The Trivia API is CC BY-NC (**Verified via search synthesis**) — Q-07 |
| Mafia / Werewolf | 4 | 3 | Bots impractical | 6–16, hidden roles, day/night phases, voting, private channels | Role cards, timers, voting UI, chat | ★★★ | ★★★ | ★★★ (party) | ★ | Role-secrecy leak tests, phase machine, vote tallies, disconnect handling | Needs strong moderation and private-channel security. Plato advertises 16-player villages (**Verified**) |
| Othello (Reversi) | 2 | 2 | Easy (alpha-beta, mobility and corners) | 1v1 | SVG 8×8, flip animation | ★★★ | ★★★ | ★★★ | ★★★ | Flip rules, pass and end conditions | Reuses grid primitives |
| Checkers | 2 | 2–3 | Easy–medium (multi-jump search) | 1v1 | SVG 8×8 | ★★★ | ★★★ | ★★★ | ★★★ | Mandatory capture, multi-jump, crowning, draw rules | **Variant choice** (English draughts vs international vs local variants) is an Open Question for later |
| Gomoku | 2 | 1–2 | Medium (threat-space search) | 1v1 | SVG 15×15 (zoom on mobile) | ★★★ | ★★ | ★★★ | ★★★ | Five-in-a-row detection, overline rules | First-player advantage, so consider swap/Renju rules for rated play |
| Dots & Boxes | 2 | 1–2 | Medium (chain analysis endgame) | 1v1 to 4 | SVG grid, edge selection | ★★★ | ★★★ | ★★★ | ★★★ | Extra-turn logic, scoring | Small tap targets on phones; needs edge hit areas ≥ 44 px |
| Minesweeper | 3 | 2 | n/a (no-guess generator + solver for hints) | Solo; competitive "same board" race variant | Grid, flags, long-press | ★★★ | ★★ | ★★ | ★★★ | Generator fairness (no-guess), seed reproducibility, timer integrity | Competitive mode must share a seed and validate clears server-side |
| Spades | 4 | 3 | Monte Carlo over consistent deals | 4 players in partnerships, hidden hands | Card table, bidding UI | ★★★ | ★★ (landscape) | ★★★ | ★★★ (3 bots) | Hidden-hand leak tests, bidding and scoring, trick rules | Builds a reusable card engine. **Suggestion:** the Iranian trick-taking game *Hokm* could be a stronger card title for the Persian audience (**Assumption**, validate with users) |

## 3. Recommended implementation order

```mermaid
flowchart LR
    p1["Phase 1: Four in a Row engine + offline AI (SDK reference)"] --> p2["Phase 2: Chess + LAN for both"]
    p2 --> p3["Phase 3: Online rated Four in a Row and Chess"]
    p3 --> p4["Phase 4: Backgammon (fair dice) + Draw and Guess (party, online and LAN)"]
    p4 --> p5["Phase 5+: Othello, Checkers, Dots and Boxes, Gomoku, then Quiz Battle, Mafia, card games"]
```

| Order | Game | Why this position |
|---|---|---|
| 1 | **Four in a Row** | Lowest rules risk; exercises every SDK seam (engine, runtime, AI worker, renderer, offline, LAN, online) so contract mistakes surface cheaply |
| 2 | **Chess** | Flagship strategy title; complex rules validate the SDK at scale; perft gives objective correctness; strong rated-play demand |
| 3 | **Backgammon** | Introduces seeded randomness and commit–reveal fairness plus expectiminimax AI, building on the rated 1v1 infrastructure |
| 4 | **Draw & Guess** | Requires online rooms, chat interception, moderation and curated fa/en content, so it is best built once the online core and moderation basics exist; it is the first large party game |

- **Balance check (product priority "balanced"):** the social layer (rooms, invites, chat, friends) lands in Phase 3 alongside the first online games, so games and social features grow together ([DEVELOPMENT_ROADMAP.md](DEVELOPMENT_ROADMAP.md)).
- **Open Question Q-10:** should Draw & Guess be pulled earlier, before Backgammon, if social and party play is the launch differentiator? The cost is moving moderation and content work earlier.

## 4. Shared building blocks identified

| Building block | Used by | Package |
|---|---|---|
| SVG grid board primitives (cells, highlights, coordinates, focus ring) | Four in a Row, Chess, Othello, Checkers, Gomoku, Dots & Boxes, Minesweeper | `packages/ui` (board primitives) |
| Alpha-beta / negamax with TT and iterative deepening | Four in a Row, Chess, Othello, Checkers, Gomoku, Dots & Boxes | `game-sdk/ai` (from Phase 2) |
| Expectiminimax | Backgammon (and future dice games) | `game-sdk/ai` |
| Deterministic cryptographic RNG (ChaCha20) and commit–reveal | Backgammon, Draw & Guess word selection, card shuffles | `game-sdk/rng` |
| Clocks (real-time and correspondence) | All turn-based games | `game-sdk/runtime` |
| Hidden-information views and event visibility | Draw & Guess, card games, Mafia | `game-sdk` contracts |
| Chat with interception hooks | Draw & Guess, Mafia, all rooms | `apps/server` chat module + session hook |
| Persian text normalization (ی/ي, ک/ك, ZWNJ, diacritics, digits) | Draw & Guess, Quiz Battle, usernames, search | `packages/i18n` |
