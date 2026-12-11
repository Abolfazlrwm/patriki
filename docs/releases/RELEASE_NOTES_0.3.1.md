# Patriki 0.3.1 — Windows pre-release (hardening)

Release page: <https://github.com/Abolfazlrwm/patriki/releases/tag/v0.3.1>

Patriki is an open-source game collection in Persian and English. 0.3.1 is a **hardening
release**: it adds no games or features. The same 30 games play offline against the computer or
with other people on the same PC. The installers are **unsigned**, and no game server is hosted.

## What changed since 0.3.0

- **Upgrades from 0.3.0 keep your data.** Tested with both installers: language, favorites, game
  records and recent results survive an NSIS upgrade; the MSI upgrade replaces 0.3.0 with a
  single 0.3.1 entry.
- **The MSI installer was installation-tested** for the first time: fresh per-machine install,
  launch, upgrade from 0.3.0, uninstall, and side-by-side behavior with the NSIS installer
  (74 checks, 0 failures, on a build of the same source; the published MSI file itself was
  checked statically, see Known issues).
- **Fixed: the MSI no longer installs into the folder of the NSIS installer.** Previously a
  per-machine MSI could end up in a per-user NSIS folder (for example `%LOCALAPPDATA%\patriki`)
  or in the folder of an installed NSIS copy. Tested with the final MSI: it installs into
  `C:\Program Files\patriki` with an NSIS copy installed and with a leftover NSIS location. MSI
  upgrades still keep their folder.
- **Uninstalling keeps your data.** Both installers remove the program, its shortcuts and its
  registration, and leave your settings and statistics in
  `%LOCALAPPDATA%\io.github.abolfazlrwm.patriki`.
- **Release automation:** a tag-triggered workflow validates the version, runs every check, builds
  and install-tests the Windows installers, publishes SHA-256 checksums and creates a GitHub
  **pre-release** only after all of that passes. Code signing is supported once a certificate
  exists ([setup](CODE_SIGNING_SETUP.md)).
- **Data safety for developers:** the integration tests refuse any database whose name does not
  end in `_test`, and every change now checks a fresh database and an upgrade from the 0.3.0
  schema with existing records.
- Version 0.3.1 everywhere, including the Android project (which still said 0.1.0).

## Full game list (unchanged)

**Board and strategy (14):** Four in a Row, Tic-Tac-Toe, Gomoku, Reversi, Checkers, Chess,
Backgammon, Ludo, Mancala, Dominoes, Battleship, Hex, Quoridor, Go. **Cards (4):** Crazy Eights,
Hearts, Klondike Solitaire, FreeCell. **Puzzle and party (9):** Dots and Boxes, Nim, Hangman,
Rock Paper Scissors, Mastermind, Memory Match, 2048, Minesweeper, Sudoku. **Arcade (3):** Snake,
Light Cycles, Breakout.

Computer opponents (four levels) in 23 games, local play in 24 games. Online play exists for 17
games in the browser build with a server you run yourself; the Windows app is offline only.

## Windows requirements

- Windows 11 x64. Tested on Windows 11 Pro build 26300. **Windows 10 was not tested.**
- Microsoft Edge WebView2 Runtime (included in current Windows 11; version 158 was used).
- No account, internet connection or server is needed.

## Download and verify

| File | Size (bytes) | SHA-256 |
| --- | --- | --- |
| `patriki_0.3.1_x64-setup.exe` (recommended; current user, no administrator rights) | 1,648,404 | `934bbc7f724022728fdc886d5a96a910c97f15175d6e009ce08298242173b9e7` |
| `patriki_0.3.1_x64_en-US.msi` (all users; needs administrator rights) | 2,183,168 | `8d0dd6900cf863a2c0b20a8c62b7d0a375375ad7de723e355dfccd44c6666a21` |

In PowerShell: `Get-FileHash .\patriki_0.3.1_x64-setup.exe -Algorithm SHA256`. The value must
match the table and `SHA256SUMS.txt` exactly.

## Install

1. Run `patriki_0.3.1_x64-setup.exe`. **It is not signed**, so Windows SmartScreen shows "Windows
   protected your PC" and "Unknown publisher". Choose **More info → Run anyway**, but only for a
   file whose hash matches.
2. Start **patriki** from the Start menu.

The MSI installs for all users into `C:\Program Files\patriki` and adds a Start menu and a
desktop shortcut. Use one installer type, not both.

## Upgrade from 0.3.0

- **NSIS (recommended):** run the 0.3.1 setup over 0.3.0. Settings, favorites, records and recent
  results are kept.
- **MSI:** run the 0.3.1 MSI; it replaces 0.3.0 automatically.
- Do not switch between NSIS and MSI during an upgrade: they are separate installations and would
  appear twice in Settings → Apps.

## Uninstall

Settings → Apps → Installed apps → **patriki** → Uninstall. Your data stays in
`%LOCALAPPDATA%\io.github.abolfazlrwm.patriki`. To remove it too, choose "Delete the application
data" in the NSIS uninstaller, or delete that folder yourself after uninstalling.

## Known issues

- **Unsigned installers** (no code-signing certificate yet): SmartScreen warnings.
- **The published MSI file was not reinstalled itself.** It was rebuilt from the merged release
  commit; its database (folder search, upgrade code, shortcuts) and payload were verified, and an
  MSI build of the same source and installer template passed every installation check. The NSIS
  installer published here was fully installation-tested.
- A 0.3.0 MSI installation that ended up in an NSIS folder is upgraded in place; to move it to
  `C:\Program Files\patriki`, uninstall it first and then install the 0.3.1 MSI.
- Not tested: Windows 10, display scaling above 100 %, a PC without WebView2, a standard
  (non-administrator) account for the MSI.
- The intermittent silent-uninstall failure seen while testing 0.3.0 (2 of 7 runs) did not occur
  again in 0.3.1 testing (more than 30 automated uninstalls), but its cause was not identified.
- Online play and accounts are not available in the Windows app; no server is hosted.
- Go has no dead-stone marking phase; four-player and real-time games are local only.

Full details: [PATRIKI_0.3.1_FINAL_RELEASE_REPORT.md](PATRIKI_0.3.1_FINAL_RELEASE_REPORT.md).
