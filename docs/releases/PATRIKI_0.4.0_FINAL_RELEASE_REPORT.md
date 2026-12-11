# Patriki 0.4.0 qualification report

RELEASE_DECISION: HOLD

No 0.4.0 tag, merge or public release is asserted by this report. Review branch: `release/0.4.0-online-platform`, [PR 6](https://github.com/Abolfazlrwm/patriki/pull/6). Starting main: `0fedfacf373b5e0785b4dcff03a5a2ba49ceb353`. The verified 0.3.1 pre-release tag points to `af8e95777cc6ad1e261317f2a22e536322170cdb`. Historical releases remain untouched.

## Scope

See [English notes](RELEASE_NOTES_0.4.0.md), [Persian notes](RELEASE_NOTES_0.4.0.fa.md), [security](../security/SECURITY.md) and [deployment](../deployment/PRODUCTION_DEPLOYMENT.md). No paid deployment or signing operation was requested or performed. 0.4.0 is self-hostable, not publicly hosted.

| Game ID | Offline AI | Same-device multiplayer | Online |
|---|---|---|---|
| backgammon | Yes | Yes | Yes |
| battleship | Yes | Yes | Yes |
| breakout | No | No | No |
| checkers | Yes | Yes | Yes |
| chess | Yes | Yes | Yes |
| connect-four | Yes | Yes | Yes |
| crazy-eights | Yes | Yes | No |
| dominoes | Yes | Yes | Yes |
| dots-and-boxes | Yes | Yes | Yes |
| freecell | No | No | No |
| go | Yes | Yes | Yes |
| gomoku | Yes | Yes | Yes |
| hangman | No | Yes | No |
| hearts | Yes | Yes | No |
| hex | Yes | Yes | Yes |
| klondike | No | No | No |
| ludo | Yes | Yes | No |
| mancala | Yes | Yes | Yes |
| mastermind | Yes | Yes | Yes |
| memory-match | Yes | Yes | No |
| merge-2048 | No | No | No |
| minesweeper | No | No | No |
| nim | Yes | Yes | Yes |
| quoridor | Yes | Yes | Yes |
| reversi | Yes | Yes | Yes |
| rock-paper-scissors | Yes | Yes | Yes |
| snake | Yes | Yes | No |
| sudoku | No | No | No |
| tic-tac-toe | Yes | Yes | Yes |
| tron | Yes | Yes | No |

30 games, 23 AI, 24 local multiplayer, 17 online. Ranked matchmaking and consensual spectators are limited independently to Four in a Row. No changes to engine rules or AI packages other than package version metadata.

## Qualification history

- Verified the GitHub baseline and clean worktree before branching. Baseline main CI, desktop and Android checks succeeded. These are **not** 0.4.0 results.
- New account, social, room, rated-match, account deletion, deadline and cross-node regression suites used real HTTP, PostgreSQL and Redis. The multigame suite exercises two independent sockets for each online game. A successful game-server test is not an installed desktop or Android device test.
- Fixed failures found during qualification: queue foreign-key drift, Redis ACL file ownership after privilege drop, a room-browser effect lint error, a type-only controller dependency cycle, a locale-selection race in browser QA and a missing clean-runner profile directory in the Windows smoke driver.
- Unverified until separately evidenced: live delivery to an operator-owned mailbox, native online play on the final Windows build against a trusted TLS operator, physical Android device, installed macOS/Linux runtime, Windows 10, mixed DPI and absent WebView2. No throughput or public availability guarantee.

## Release evidence

The workflow builds with the frozen pnpm lock, tests database upgrades, builds all desktop targets and the Android debug APK, qualifies Windows upgrades and stages SHA-256 manifests. The only publisher is the tag workflow. It must not publish from a held report. A reviewer must verify the actual final source, runtime tests, signing state, CI results, installer bytes and independent public download before calling a release delivered.
