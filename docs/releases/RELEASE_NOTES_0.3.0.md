# Patriki 0.3.0 — Windows release candidate

Patriki is an open-source game collection in Persian and English. This Windows release candidate contains **30 games** that you can play offline against the computer or with other people on the same PC. It is unsigned, and no game server is hosted with it.

## What is new since 0.2.0

- **15 new games**, bringing the total to 30. The new games are Hex, Quoridor, Go, Crazy Eights, Hearts, Klondike, FreeCell, Snake, Light Cycles, Breakout, 2048, Minesweeper, Sudoku, Mastermind and Memory Match.
- **Computer opponents in 23 games.** Each has four levels (easy, medium, hard and expert) that use different strategies, such as search depth, Monte-Carlo sampling, card counting or memory.
- **Local play in 24 games.** These include Hearts for four players, Crazy Eights, Ludo and Memory Match for two to four players, and Snake and Light Cycles for two players on one keyboard.
- **Online play in 17 games**, through the self-hosted server in the browser build. The Windows build stays offline, as described below.
- **Favorites, per-game records and recent results**, stored only on your PC.
- The packaged app no longer ships JavaScript source maps, so the installers are about 1 MB smaller.

## Full game list

**Board and strategy (14):** Four in a Row, Tic-Tac-Toe, Gomoku, Reversi, Checkers, Chess, Backgammon, Ludo, Mancala, Dominoes, Battleship, Hex, Quoridor, Go. **Cards (4):** Crazy Eights, Hearts, Klondike Solitaire, FreeCell. **Puzzle and party (9):** Dots and Boxes, Nim, Hangman, Rock Paper Scissors, Mastermind, Memory Match, 2048, Minesweeper, Sudoku. **Arcade (3):** Snake, Light Cycles, Breakout.

## Windows requirements

- Windows 11 x64. Tested on Windows 11 Pro build 26300. Windows 10 x64 is expected to work but was **not tested**.
- The Microsoft Edge WebView2 Runtime. Current Windows 11 already includes it; version 158 was used in testing.
- No account, internet connection or server is needed for any of the 30 games.

## Download and install

| File | Size (bytes) | SHA-256 |
|---|---|---|
| `patriki_0.3.0_x64-setup.exe` (recommended; installs for the current user, no administrator rights needed) | 1,647,655 | `cc0ce6031986dc1f99fce600b993bcbe97d5d874c68e9757301b58da2efd0931` |
| `patriki_0.3.0_x64_en-US.msi` (installs for all users; needs administrator rights) | 2,183,168 | `954c9b569cff63249339c89cadf055456114bf5aaf0c31816cee40bf72d03e20` |

1. Download the installer and `SHA256SUMS.txt`.
2. Check the hash in PowerShell: `Get-FileHash .\patriki_0.3.0_x64-setup.exe -Algorithm SHA256`. It must match the table exactly.
3. Run the installer. **The installers are not signed**, so Windows SmartScreen warns about an "unknown publisher". Choose "More info", then "Run anyway", but only for a file whose hash matches.
4. Start **patriki** from the Start menu.

**Upgrading from 0.2.0:** run the new NSIS installer over the old one. Your language setting is kept; this was tested. Do not mix the NSIS and MSI packages on the same PC.

**Uninstalling:** go to Settings → Apps → Installed apps → patriki → Uninstall.

## Known issues

- The installers are unsigned, so SmartScreen warns about them.
- The Windows build has no online play or accounts, because no public game server exists yet.
- The MSI package was built and inspected, but installing it was not tested.
- Rooms start only when every seat is filled, so four-player games are not available online. Real-time arcade games are offline only.
- Go has no step for agreeing which stones are dead; capture them before you pass.
- There are no sound effects, daily challenges or achievements.

The [final release report](PATRIKI_0.3.0_FINAL_RELEASE_REPORT.md) lists everything that was verified, not tested or blocked.
