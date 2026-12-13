# Patriki 0.4.0 — online platform candidate

**Self-hostable; not publicly hosted.** Offline play is still available without an account. See the [qualification report](PATRIKI_0.4.0_FINAL_RELEASE_REPORT.md) for the exact build and publication status. [فارسی](RELEASE_NOTES_0.4.0.fa.md)

## Changes

- An operator can enable verified email accounts with a real mail transport. Mailbox proof binds a password selected by the recipient. Access tokens expire; refresh grants rotate and reuse revokes the device session. Users can reset passwords, sign out devices, export their own data and explicitly delete an account.
- Optional usernames, avatars, biographies, server favorites, match history, friend requests and bilateral blocks. Profiles are not searchable until the player opts in. Presence is based on authenticated heartbeats and shared with accepted friends only by consent.
- Public, code-only and invitation-only lobbies. Browse by game, accept invitations, resume a room, mark ready, transfer host, remove a player and start. The old code-room flow still starts automatically unless manual start is selected.
- Casual matchmaking for two-player online games. Only verified Four in a Row queue matches can change Glicko-2 ratings; no offline result, submitted score or private-room outcome is ranked. Both seats must have played a move.
- Two minutes of reconnect grace for newly started matches. One expired seat forfeits; two expired seats abandon the match without changing ratings. Nodes announce only sequence changes through Redis. The authority reconstructs a player's permitted view from committed state.
- Spectating is read-only and limited to live, public Four in a Row boards where **both players consent**. Blocks are checked on every refresh. No spectator access to hidden information, invitations or ranked matches.
- Desktop opens an isolated, origin-pinned server window; Android opens the operator site in a browser tab. The online service does not receive the offline library, and the remote desktop window has no native capability.

## Catalog and scope

30 games; 23 with offline AI and 24 with same-device multiplayer. The 17 online game IDs are `backgammon`, `battleship`, `checkers`, `chess`, `connect-four`, `dominoes`, `dots-and-boxes`, `go`, `gomoku`, `hex`, `mancala`, `mastermind`, `nim`, `quoridor`, `reversi`, `rock-paper-scissors`, `tic-tac-toe`.

The other 13 remain offline/local as appropriate: `breakout`, `crazy-eights`, `freecell`, `hangman`, `hearts`, `klondike`, `ludo`, `memory-match`, `merge-2048`, `minesweeper`, `snake`, `sudoku`, `tron`. No additional game, LAN transport, hosted account service or iOS release is claimed.

## Install, upgrade and test

1. Use an installer only from a verified project release or a specifically identified review build. Compare its SHA-256 with the manifest for **that build**. The Windows x64 filenames are `patriki_0.4.0_x64-setup.exe` (per user) and `patriki_0.4.0_x64_en-US.msi` (per machine, administrator required).
2. For an upgrade, close Patriki and use the same installer family as before. The stable application identifier, MSI upgrade relationship and offline storage keys are preserved. Do not manually remove application data. Remove the installation through Windows **Installed apps** when needed.
3. Windows requires the Edge WebView2 runtime. An **unsigned** installer can show an unknown-publisher or SmartScreen warning; a checksum is not a publisher signature. Do not disable SmartScreen. Check the report for signing status and untested Windows configurations.
4. Open a local game without signing in. For online play, use the HTTPS address of an operator you trust. Create an account, check its mailbox, verify, sign in and create or join a room. The server must be reachable and configured for accounts. There is no default public endpoint.

[Self-hosting and recovery](../deployment/PRODUCTION_DEPLOYMENT.md) · [Security](../security/SECURITY.md) · [Project releases](https://github.com/Abolfazlrwm/patriki/releases)

## Qualification and downloads

Two **installed Linux clients** opened the trusted operator, signed in with independently verified mailboxes and completed two Four in a Row matches. Both rendered boards matched after every move. During match two the peer quit and recovered the same seat and board after signing in again. The database stored just one result per match. Separate browser tests covered invalid moves, duplicate commands and server-only ranked changes. Installed Windows NSIS/MSI and the installed macOS offline match also passed.

Use the [0.4.0 pre-release page](https://github.com/Abolfazlrwm/patriki/releases/tag/v0.4.0) and the `SHA256SUMS.txt` attached there for the exact Windows, Linux and macOS downloads. Windows installers are **unsigned**; SmartScreen may warn. There is no hosted public game server. Physical Android, Windows 10, mixed/high DPI, recovery without WebView2 and external Internet mail delivery were not verified. Linux AppImage and RPM were built but not separately installed. See the [qualification and publication report](PATRIKI_0.4.0_FINAL_RELEASE_REPORT.md).

The public pre-release was published on 2026-12-13. The independently downloaded checksum manifest has SHA-256 `9ba56900512379242ca1cc05051e70a146eb9a73013c21cdeee9c9ad4fcf9ec9`. The tagged build source is `af97a632745a61e4c43917e8714b779cea6e336b`.
