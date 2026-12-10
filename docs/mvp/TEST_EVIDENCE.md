# MVP test evidence

Environment for every run below: Windows 11 Pro x64 (build 26300), Node.js 24.16.0, pnpm 12.28.0,
PostgreSQL 18 and Redis from `infrastructure/docker/compose.dev.yml` (ports 55418 and 56418),
Microsoft Edge (WebView2 158) for browser and desktop tests. All runs on 2026-12-10, from the final
MVP working tree. No result below comes from a cache: `TURBO_FORCE=true` was set for the gate.

| Check | Command | Result |
|---|---|---|
| Full workspace gate | `TEST_REQUIRE_SERVICES=true TURBO_FORCE=true pnpm verify` | Exit 0: format, lint, typecheck (24 tasks), tests (24 tasks), dependency boundaries, licenses, i18n parity, registry |
| Unit and integration tests | part of `pnpm verify` | **280 passed, 0 failed, 0 skipped** in 22 packages |
| Dependency boundaries | `pnpm deps:check` | No violations (372 modules, 957 dependencies) |
| Licenses | `pnpm licenses:check` | Passed; 167 production packages, notices regenerated for `socket.io-client` |
| Translation parity | `pnpm i18n:check` | 16 message pairs, 539 keys, no problems |
| Prisma | `prisma validate`; `prisma migrate deploy` and `migrate status` on `patriki_test` and `patriki` | Schema valid; 4 migrations; both databases up to date |
| Dependency audit | `pnpm audit --registry=https://registry.npmjs.org` | No known vulnerabilities (the configured mirror has no audit endpoint, so the official registry was queried) |
| Workflow lint | `docker run --rm -v "${PWD}:/repo" --workdir /repo rhysd/actionlint:latest` | Exit 0 |
| Browser end-to-end | `TEST_AUTH_E2E=true PLAYWRIGHT_CHANNEL=msedge pnpm exec playwright test` in `apps/web` | **33 passed** (includes the live account flow and the two-browser online game) |
| Windows build | `pnpm build:desktop` | NSIS and MSI 0.2.0 built (23 tasks) |
| Installed application | `tools/release/verify-windows-installer.ps1` | All 8 PASS lines (install, WebView checks, reinstall, uninstall) |
| Desktop smoke | `apps/desktop/scripts/smoke-windows.mjs` against the release executable | All 7 checks passed |
| Documentation | `pnpm docs:qa` | All 5 checks passed (links and Persian text, markdownlint, cspell, Mermaid, SDK type-check) |

## Tests per package (from the gate run)

| Package | Tests | Package | Tests |
|---|---|---|---|
| game-backgammon | 13 | game-mancala | 9 |
| game-battleship | 8 | game-nim | 7 |
| game-checkers | 9 | game-reversi | 7 |
| game-chess | 14 | game-rock-paper-scissors | 9 |
| game-connect-four | 22 | game-tic-tac-toe | 13 |
| game-dominoes | 11 | game-sdk | 23 |
| game-dots-and-boxes | 8 | i18n | 8 |
| game-gomoku | 11 | net | 14 |
| game-hangman | 6 | platform | 3 |
| game-ludo | 11 | protocol | 17 |
| server | 54 | web | 3 |

## What the new tests cover

- **Games:** rules, invalid actions, turn order, wins, draws, special rules (for example the
  use-both-dice rule, en passant, Ludo's third six), serialization round trips and forged-log
  rejection, the SDK conformance kit, hidden-information views, and AI legality, cancellation and
  measured strength ordering between levels.
- **Server (`multigame.test.ts`, 13 tests):** the eight online games with two independent
  Socket.IO clients, catalog contents, hidden information, invalid/out-of-turn/repeated actions,
  disconnect and reconnect, forfeit on leave, waiting-room cleanup.
- **Net (`local-seats.test.ts`):** per-seat views for hidden-information pass-and-play.
- **Browser (`mvp.spec.ts`, 12 tests):** catalog, search, categories, all 15 games launched and
  exited, AI game to a result with restart, hand-over screen, four-player Ludo, recently played,
  Persian search and RTL, no horizontal overflow at three window sizes, online play between two
  browsers.

## Problems found and fixed during testing

- Backgammon and Ludo games could run without bound (weak players hitting each other); found by
  an AI-vs-AI game of 4,051 moves that the serializer then refused to restore. Fixed with
  documented move limits and better AI; regression tests added.
- Ludo's hard AI valued a token at home below one in the home column and lost to easy (40 %);
  fixed and measured again (70 % against easy).
- The Dominoes AI tests read the wrong placement as the winner; the hard level was then improved
  and measured against easy and medium.
- Gomoku's manifest pulled the whole engine and SDK runtime into the start-up bundle; the start-up
  chunk went from 585 kB to 479 kB, with no game engine in it.
- The new player strip pushed Four in a Row below the fold in the default 1100×800 desktop window
  (caught by the existing regression test); fixed.
- Closing one seat's view in local hidden-information play disposed the whole game; seat views now
  detach only themselves.
- `text-muted` classes in two renderers referred to a theme color that does not exist.

## Not run or not certified

- `pnpm audit` against the configured registry mirror (no endpoint); run against npmjs instead.
- Upgrade from an installed 0.1.0 to 0.2.0.
- macOS, Linux, Android and iOS: out of scope for this milestone.
- Online play inside the installed desktop app: not offered there (no server configured).
