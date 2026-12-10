# Post-MVP roadmap

From the 0.2.0 MVP, in suggested order. Items that need a decision name its question ID.

## Next release (0.3)

1. **Host the server** for online play from the desktop app (Q-08 region and provider), with a
   configured server address in the desktop build and a reverse proxy for `/api` and `/socket.io`.
2. **Online robustness:** turn clocks, abandonment, room expiry, ready state and rematch.
3. **Save local games** so closing the app does not end them.
4. **Upgrade test** from 0.1.0 and an updater plan; code signing (Q-09).

## Then

- Online support for the remaining two-player games (Backgammon, Mancala, Dots and Boxes, Nim,
  Dominoes, Hangman) after two-client server tests for each.
- Four-player online rooms for Ludo (resignation currently needs exactly two players).
- Native LAN host in the desktop shell, then on Android (Q-04 approval).
- Ratings (Glicko-2) for verified online games once the account gates are resolved (Q-11, Q-13,
  Q-14, email ownership policy, mail provider).
- Stronger AI where it matters (chess, checkers, backgammon); Stockfish only after Q-15.
- Hangman word lists in Persian and English (Q-07) and a computer opponent.
- Persian editorial review of all strings (Q-17).
- Android, macOS and Linux builds; iOS stays architecturally possible.

## Returning to normal Git practice

After this milestone the special "ten commits at the end" rule ends: features and fixes are
committed in small logical commits, pushed when complete, and releases are tagged.
