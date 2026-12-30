# Testing guide

> For the [0.7.1 qualification](releases/PATRIKI_0.7.1_FINAL_QUALIFICATION_REPORT.md), the Windows job also checks both pinned 0.7.0 installers with standard-user preferences. The [signing policy tests](../tools/release/test_android_release.py) do not produce signatures. The [Android bridge browser test](../apps/web/e2e/android-lan.spec.ts) is a simulation, not a hardware check.
>
> For 0.7.0 see the [automated gates and release procedure](releases/RELEASE_WORKFLOW_0.7.0.md), [LAN device matrix](LAN.md) and [release report](releases/PATRIKI_0.7.0_FINAL_RELEASE_REPORT.md). The Windows runner tests NSIS and MSI upgrades from both 0.3.1 and 0.5.0. Never use those CI installers over a real user installation for testing.
>
> For current account, room, queue, database and socket behavior, see the [0.4.0 online contract](ONLINE_PLATFORM.md) and [qualification report](releases/PATRIKI_0.4.0_FINAL_RELEASE_REPORT.md). The earlier phase descriptions below are historical.

What runs, where it runs and how to run it. The strategy behind it is in [TESTING_STRATEGY.md](TESTING_STRATEGY.md); this guide describes the suites that exist after Phase 1.

## 1. Rules

- A test that cannot run (missing service, SDK or operating system) is reported as **skipped** or **blocked**, never as passed.
- Every bug found gets a regression test. Examples from Phase 1: the Tailwind source glob that left the board's column buttons unstyled (an end-to-end test checks that they cover the board), the AI test that missed a transient status, the game page that scrolled in the 1100×800 desktop window (first the buttons, then the footer, fell below the fold; now asserted in Persian and English), and the connection-pool self-deadlock found by SP-07. A regression test is only accepted after it has been seen to fail against the old code.
- Game rules are tested without React, a network or a platform: the same engine then runs under all three authorities.

## 2. Suites

| Suite | Location | Runner | Needs |
|---|---|---|---|
| Game SDK contracts, session runtime, ChaCha20 RNG (RFC 8439 vector) | `packages/game-sdk/test` | Vitest | Nothing |
| connect-four rules, serializer, conformance kit, golden log, AI legality and budgets | `games/connect-four/test` | Vitest | Nothing |
| Protocol schemas, limits, room codes, display-name rules | `packages/protocol/test` | Vitest | Nothing |
| Session client ordering, offline and LAN authorities, **authority parity** | `packages/net/test` | Vitest | Nothing |
| i18n (ICU messages, Persian digits, Solar Hijri dates) and platform adapters | `packages/i18n`, `packages/platform` | Vitest | Nothing |
| Web settings store | `apps/web/src` | Vitest | Nothing |
| Server configuration and Glicko-2 | `apps/server/test/config.test.ts`, `glicko2.test.ts` | Vitest | Nothing |
| Server HTTP security, rooms, limits | `apps/server/test/http.test.ts` | Vitest + real HTTP | PostgreSQL 18, Redis 8 |
| Online authority over Socket.IO: full game, **online parity**, reconnection, restart recovery, socket security | `apps/server/test/online.test.ts` | Vitest + Socket.IO client | PostgreSQL 18, Redis 8 |
| Web end-to-end (Persian and English, light and dark, keyboard, touch, AI, layout) | `apps/web/e2e` | Playwright | A Chromium-based browser |
| Desktop smoke test in the real WebView2 | `apps/desktop/scripts/smoke-windows.mjs` | Playwright over CDP | Windows, a desktop build |
| Translation key parity | `tools/i18n/check-parity.mjs` | Node.js | Nothing |
| Documentation QA | `tools/docs-qa/run-all.mjs` | Node.js | Network on the first run (installs pinned tools) |

## 3. Authority parity

The same connect-four action sequence (22 moves, seat 1 wins) is played under the offline authority (`LocalAuthority`), the LAN host (`LanHostAuthority` over an in-memory network) and the real online server (NestJS, Socket.IO, PostgreSQL, Redis). The test compares the final state hash stored by the server with the hashes of the other two authorities and compares the final views ([online.test.ts](../apps/server/test/online.test.ts)).

## 4. Integration tests and services

`apps/server/test/global-setup.ts` connects to `TEST_DATABASE_URL` and `TEST_REDIS_URL` (defaults: the Docker Compose services, database `patriki_test`, Redis database 1) and applies the migrations. If either service is unreachable it prints a warning and the integration suites are **skipped**; with `TEST_REQUIRE_SERVICES=true` the run **fails** instead. CI starts both services as job containers and sets `TEST_REQUIRE_SERVICES=true`, so a green CI job always includes the integration suites.

Turborepo runs tasks in strict environment mode: a task only sees the variables declared for it in `turbo.json` (plus system variables such as `PATH`, `HOME` and `CI`). Declare every new variable a test or build reads, or it is silently dropped (decision P1-40). `typecheck` and `test` depend on a `transit` task, so changing any workspace package re-runs the checks of the packages that use it instead of replaying cached results.

## 5. Commands

```bash
pnpm test                                               # every Vitest suite through Turborepo
pnpm --filter @patriki/server test                      # server only (start the services first)
PLAYWRIGHT_CHANNEL=msedge pnpm test:e2e                 # builds the web app, then runs Playwright in Edge
node apps/desktop/scripts/smoke-windows.mjs shot.png    # with the desktop app started for CDP (see the script)
pnpm i18n:check
pnpm docs:qa
```

The Playwright configuration serves the production build on `127.0.0.1:4317` and never reuses a server that is already listening, so a busy port fails loudly instead of testing another application. If another application needs that port, set `PATRIKI_PREVIEW_PORT` (for example `4517`). The preview server and Playwright both read it. `pnpm --filter @patriki/web test:e2e` skips the build step and tests whatever is in `apps/web/dist`; use the root command after changing code. Without `PLAYWRIGHT_CHANNEL`, install Playwright's Chromium first (`pnpm --filter @patriki/web exec playwright install chromium`).

## Registered account checks

With the isolated `patriki_test` PostgreSQL database and Redis reachable, run `TEST_REQUIRE_SERVICES=true pnpm --filter @patriki/server exec vitest run test/accounts.test.ts`. The suite migrates that database first. It exercises the actual HTTP server and socket gateway, with a test double only for mail delivery. Never point this suite at a live database.

For the live browser flow, build the web and server packages (`pnpm build`), migrate the isolated test database, free ports 3317 and 4317, and run `TEST_AUTH_E2E=true PLAYWRIGHT_CHANNEL=msedge pnpm test:e2e` (PowerShell: set the two variables with `$env:`). Playwright starts both servers. Without `TEST_AUTH_E2E=true` the live account test is reported as skipped. CI configures the database, Redis and Chromium for this flow. No email is sent by the browser tests.

## Windows release checkpoint

The Windows test driver distinguishes a bundle launched after actual NSIS installation from a controlled, unbundled native account executable. It uses disposable WebView profiles, current-user test credentials and an in-memory test mail capture, never a real inbox. [Reproduce the Windows runs](release/RELEASE_EVIDENCE.md).

## 0.4.0 online qualification

Use the frozen lockfile, `pnpm services:up`, `TEST_REQUIRE_SERVICES=true` and the disposable test database. Run `pnpm verify`, `pnpm audit`, `pnpm docs:qa`, and `pnpm --filter @patriki/server db:check-migrations --from v0.3.1`. Build `@patriki/server` and `@patriki/web` before running the live Playwright suite; set `TEST_AUTH_E2E=true`, and choose an unused `PATRIKI_PREVIEW_PORT` rather than ending an unrelated process. On Windows, `PLAYWRIGHT_CHANNEL=msedge` selects the installed browser for isolated test contexts.

After migrating and building, set loopback `TEST_DATABASE_URL` (database name ending in `_test`) and `TEST_REDIS_URL` and run `node apps/server/scripts/measure-online.mjs`. It starts two short-lived instances on OS-assigned ports and measures sixteen normal games, four at a time. The workload checks committed action IDs, sequences and results. The default spike's separate experiments are not run. Keep measured latency and environment together; do not extrapolate to public capacity.
