# MVP game catalog

All 15 games are original TypeScript implementations of public-domain or traditional game rules.
No code, art or text was copied from PlotaGame, Plato or any other product. Names shown in the app
avoid trademarks where a generic name exists ("Four in a Row"); this is not a legal clearance.

Categories in the app: **Board**, **Strategy**, **Classic**, **Party** and **Casual**. A game can be
in several categories. The catalog shows only facts that are true: player count, typical length
and the play modes this build can really offer.

## Board and strategy games

| Game | Rules implemented | AI strategy |
|---|---|---|
| Four in a Row (`connect-four`) | 7×6 grid, gravity drops, four in any direction, full-board draw | Iterative-deepening alpha-beta with time budget; four levels |
| Tic-Tac-Toe | 3×3, three in a row, draw on a full board | Hard and expert search the full game tree (never lose); medium looks two moves ahead; easy blocks half of the time |
| Gomoku | 15×15 free-style, five or more in a row wins, full-board draw | Pattern-scored candidates; hard and expert add alpha-beta over the best candidates; always takes a win and blocks a four |
| Reversi | 8×8, standard start, flips in eight directions, automatic pass, end when neither side can move | Alpha-beta over corner-aware square weights, mobility and late-game disc count |
| Checkers | English draughts: mandatory captures, multi-jumps, crowning ends the move, kings move both ways; loss with no legal move; draw after 40 moves each without a capture or a man's move | Alpha-beta over material, advancement, back row and center control |
| Chess | FIDE rules: castling, en passant, promotion to a chosen piece, check, checkmate, stalemate, fifty-move rule, threefold repetition, insufficient material; perft-verified move generation | Iterative-deepening alpha-beta with capture quiescence, MVV-LVA ordering and piece-square tables; a club-level opponent, not an engine |
| Backgammon | Standard setup, bar and hits, bearing off, doubles played four times, use-both-dice and larger-die rules, gammon (2) and backgammon (3) scoring, no doubling cube; dice from the session RNG | Scores every legal end-of-turn position (race, hits, blot exposure from the 36-roll shot table, made points and primes); expert looks one turn ahead over all 21 rolls |
| Ludo | 2–4 players, a 6 to leave the yard, exact entry home, captures except on safe squares, extra roll on 6, capture or reaching home, third 6 forfeits the turn | Priority rules (medium); risk-weighted whole-position evaluation (hard, expert) |
| Mancala | Kalah rules, 6 pits and 4 seeds, store, extra turn, capture, sweep at the end | Alpha-beta over store difference with extra turns |
| Dots and Boxes | 3×3 to 5×5 boxes, extra turn after completing a box | Takes boxes, avoids giving third sides; when forced, gives away the fewest boxes |

## Classic, party and casual games

| Game | Rules implemented | AI strategy |
|---|---|---|
| Battleship | 10×10, standard fleet of five ships dealt from the session RNG with re-deals before play, alternate shots, sunk ships revealed | Hunt and target (medium); probability density over all placements consistent with what it has seen (hard, expert) |
| Dominoes | Double-six draw game for two: highest double leads, draw from the boneyard when blocked, pass when it is empty, domino or blocked-game scoring | Point shedding (medium); variety and blocking (hard); determinized Monte-Carlo playouts (expert) |
| Rock Paper Scissors | Best of 1, 3 or 5 with simultaneous hidden choices; ties replayed | Random (easy, the safe strategy); frequency and Markov predictors (medium to expert) |
| Nim | Classic (3-4-5), Marienbad (1-3-5-7) or large piles; whoever takes the last object wins | Nim-sum strategy: expert always, hard 90 %, medium 60 %, easy random |
| Hangman | One player hides a 3–16 letter Persian or English word, the other guesses letters; six misses lose | None: a fair computer opponent needs curated word lists in both languages (Q-07) |

## House rules added for finite games

- **Backgammon:** a game reaching 1,500 checker moves ends; the lower pip count wins (equal counts
  draw). Found while testing: two weak players can hit each other indefinitely.
- **Ludo:** a game reaching 4,000 actions ends and players are ranked by total progress.
- Both limits are far above normal games (measured AI games: backgammon at most 218 moves, Ludo
  well below the limit) and are stated in the in-app rules text.
