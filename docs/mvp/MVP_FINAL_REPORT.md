# MVP final report (patriki 0.2.0)

## Executive summary

patriki now offers **15 genuinely playable games** on one platform: a catalog with search and
categories, a shared game shell, AI opponents in 14 games (four levels each), local play for all
15 games (with hand-over privacy screens for the four hidden-information games), and **online play
for eight games** through the real NestJS and Socket.IO server, each verified with two independent
clients. Persian (RTL) and English (LTR) are complete and checked automatically. A new Windows 0.2.0
installer was built from the final source and verified as an installed application.

**Classification: C, Windows release candidate for controlled evaluation.** It is not public-release
ready: the installers are unsigned (Q-09), there is no hosted game server (Q-08), so the desktop
build is offline-only, and the public account service remains gated by open decisions (email
ownership policy, Q-11, Q-13, Q-14, mail provider).

## Per-game status

| Game | Engine and UI | AI | Local play | Online | Unit tests |
|---|---|---|---|---|---|
| Four in a Row | Complete | Yes | Yes | Yes, two-client tested | 22 |
| Tic-Tac-Toe | Complete | Yes | Yes | Yes, two-client tested | 13 |
| Gomoku | Complete | Yes | Yes | Yes, two-client tested | 11 |
| Reversi | Complete | Yes | Yes | Yes, two-client tested | 7 |
| Checkers | Complete | Yes | Yes | Yes, two-client tested | 9 |
| Chess | Complete | Yes | Yes | Yes, two-client tested | 14 |
| Backgammon | Complete | Yes | Yes | No (local only) | 13 |
| Ludo | Complete | Yes | Yes | No (local only) | 11 |
| Mancala | Complete | Yes | Yes | No (local only) | 9 |
| Dots and Boxes | Complete | Yes | Yes | No (local only) | 8 |
| Battleship | Complete | Yes | Yes | Yes, two-client tested | 8 |
| Dominoes | Complete | Yes | Yes | No (local only) | 11 |
| Rock Paper Scissors | Complete | Yes | Yes | Yes, two-client tested | 9 |
| Nim | Complete | Yes | Yes | No (local only) | 7 |
| Hangman | Complete | No | Yes | No (local only) | 6 |

Details: [GAME_IMPLEMENTATION_MATRIX.md](GAME_IMPLEMENTATION_MATRIX.md) and
[GAME_CATALOG.md](GAME_CATALOG.md). Multiplayer: [MULTIPLAYER_STATUS.md](MULTIPLAYER_STATUS.md).

## Test evidence (summary)

- `TEST_REQUIRE_SERVICES=true TURBO_FORCE=true pnpm verify`: exit 0; 280 tests passed, none failed
  or skipped, in 22 packages; boundaries, licenses, parity and registry checks passed.
- Playwright in Edge with the live server: 33 passed, including a two-browser online game.
- Prisma schema valid and both databases migrated; `pnpm audit` (npmjs): no known vulnerabilities;
  actionlint: clean.
- Installed Windows app: every check of `tools/release/verify-windows-installer.ps1` passed;
  desktop smoke test passed.

Full commands and results: [TEST_EVIDENCE.md](TEST_EVIDENCE.md).

## Windows installer

| Artifact | Size (bytes) | SHA-256 | Signed |
|---|---|---|---|
| `patriki_0.2.0_x64-setup.exe` (NSIS) | 2436514 | `2ef4caef4112d953be1111e803a36f9140544ab27d8c62d0307d36836ad1c5bb` | No |
| `patriki_0.2.0_x64_en-US.msi` | 2965504 | `b986135aa1ffe3274d31b948d5663e1f50d85376c5ef88edc8c881606ecd93bc` | No |

Installation and verification: [WINDOWS_MVP_INSTALLATION.md](WINDOWS_MVP_INSTALLATION.md).

## Known issues, security and deferred decisions

- [KNOWN_ISSUES.md](KNOWN_ISSUES.md) (13 items; none blocks controlled evaluation).
- [SECURITY_STATUS.md](SECURITY_STATUS.md): server authority, hidden information, restore
  integrity and abuse limits verified; open risks listed.
- Open decisions: Q-02, Q-03, Q-04, Q-07, Q-08, Q-09, Q-10, Q-11, Q-12, Q-13, Q-14, Q-15, Q-16,
  Q-17 and Q-18, plus the email ownership policy and mail provider. Closed: Q-01 (Apache-2.0),
  Q-05 (`connect-four`) and Q-06 (email and password). Nothing in this milestone decided an open
  question; Hangman ships without a word list because of Q-07.

## Future platforms

Android, macOS, Linux and iOS are not certified in this milestone; their project structure and
platform adapters are unchanged. See [POST_MVP_ROADMAP.md](POST_MVP_ROADMAP.md) and the deferred
platform checklist in the [release documents](../release/WINDOWS_RELEASE_FINAL_REPORT.md).

## Git delivery

- Branch: `main`. Base before the milestone: `b95e326458b762f852e155ce637420f6ad9d6067`.
- The MVP was developed without intermediate commits and delivered as exactly ten new commits on
  top of the existing history (no amend, squash or rewrite):

  1. `79850c342b76596633bdaf3010ada1f3ea8f2613` feat(game-sdk): expand shared game contracts and runtime
  2. `3db0f5da8df541ce133dd4f16d2fbd99273090de` feat(games): add core board games
  3. `d82c6d644064aa03ec125a0b745136142a6f16e6` feat(games): add strategy and classic tabletop games
  4. `61b761ff2a64ce33473b3bb9d9e36b88d4d0fd50` feat(games): add party and casual games
  5. `6a8a2fc39dadc1c50d4c5804e32f897e5fb4f8ba` feat(ai): implement game-specific AI and difficulty levels
  6. `843e9b5ead77096c3d9736f976476b873dc15b5f` feat(multiplayer): integrate multi-game session and room support
  7. `fe662480a3a45a8c82f15e3b1598ceb9768f1e54` feat(ui): build multi-game catalog and gameplay experience
  8. `dbd8dad3a64388a0391560d6ee23023ec5e3beb1` feat(platform): polish Windows desktop and offline experience
  9. `26928361b1d7e542d4d1042ada1f88dbeae22229` test(qa): add game, multiplayer, security and desktop regression coverage
  10. The commit that adds this report: `docs(release): document MVP, installation and delivery`
      (its hash is reported with the delivery; a commit cannot contain its own hash).

- Remote: **none configured** (`git remote -v` is empty and `main` has no upstream).
  Nothing was pushed. Pushing needs the correct GitHub repository URL from the project owner;
  no remote was invented. No force-push or history rewrite was performed.
