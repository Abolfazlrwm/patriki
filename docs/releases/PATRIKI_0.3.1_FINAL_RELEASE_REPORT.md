# Patriki 0.3.1 — Final release report (release hardening)

Date: 2026-12-11 (local time, UTC+03:30). Branch: `release/0.3.1-hardening`.
Plan: [PATRIKI_0.3.1_EXECUTION_PLAN.md](PATRIKI_0.3.1_EXECUTION_PLAN.md).
Status legend: **Verified** (executed here, passed) · **CI** (passed on GitHub Actions) ·
**Not tested** · **Blocked** · **Known issue**.

## 1. Executive summary

0.3.1 hardens the 0.3.0 Windows release candidate without adding features. All 30 games, AI,
local multiplayer, offline mode, localization, favorites, settings and statistics behave as in
0.3.0 (403 workspace tests, 35 browser tests, packaged-app checks).

Main results:

- **NSIS:** fresh install, paths with spaces and non-ASCII characters, Start Menu shortcut,
  registration, same-version reinstall, uninstall, reinstall after uninstall, and an
  **upgrade from 0.3.0 that keeps the language, a favorite, a game record and a recent result**,
  all verified on Windows 11 with the final installer.
- **MSI:** for the first time actually installed (elevated, approved by the owner through UAC):
  fresh per-machine install, launch, uninstall, **upgrade 0.3.0 → 0.3.1**, and side-by-side
  behavior with NSIS. One real interaction problem was found and documented (K-1).
- **Intermittent uninstall failure (0.3.0):** not reproduced in more than 30 silent uninstalls;
  root cause not identified; the test harness now records the uninstaller's own message.
- **Release engineering:** version check, rewritten checksum/staging script with signature
  enforcement, migration upgrade check, test-database guard, CI database job, Windows installer
  smoke test in CI, and a tag-triggered pre-release workflow with optional code signing.
- **Signing:** still **unsigned**; the signing path was exercised once with a throwaway test
  certificate, which also exposed and fixed a verification bug.

**Conclusion: READY WITH DOCUMENTED LIMITATIONS** (section 15). No tag or release has been
created; the pull request is open and not merged.

## 2. Starting commit and final commit

| Item | Value |
| --- | --- |
| Starting commit | `24cd15b` (`main`, after the v0.3.0 release record) |
| Installer source commit | `a3cb918` — the commits after it change only tests, tooling scripts and documentation (`git diff a3cb918 HEAD -- apps/web/src apps/desktop/src-tauri packages games` is empty) |
| Final commit | the head of pull request [#5](https://github.com/Abolfazlrwm/patriki/pull/5) (this report is part of the last commit, so it cannot contain that commit's own hash) |

## 3. Changes implemented

| Commit | Change |
| --- | --- |
| `5de2df5` build(release) | Version 0.3.1 in all 42 `package.json` files, `tauri.conf.json`, `Cargo.toml`, `Cargo.lock`; Android `versionName` 0.1.0 → 0.3.1, `versionCode` 1 → 301; `tools/release/check-version.mjs` (`pnpm version:check`, in `pnpm verify` and CI; 47 declarations) |
| `92ad091` test(windows) | Release tests read the version from the build; `verify-windows-installer.ps1` gains `-Reinstall`, `-NoLaunch`, uninstall-command and user-data checks and uninstall diagnostics; `package-windows.ps1` (stale since 0.1.0) rewritten as a version-aware staging and checksum script |
| `0fd1fe2` fix(server) | Integration tests refuse any database whose name does not end in `_test` (they `TRUNCATE` all user tables); 6 regression tests |
| `f4d6910` test(db) | `pnpm --filter @patriki/server db:check-migrations --from <tag>`: fresh migration + drift check, and upgrade from a release's migrations with record preservation |
| `83038ce` ci | CI: version check, database job, Playwright report always uploaded, reusable via `workflow_call`. Desktop: Windows silent install/reinstall/uninstall and installers with verified checksums; macOS/Linux checksums. New `release.yml` (section 7) |
| `a3cb918` fix(release) | `-RequireSignature` verifies the payloads inside the installers instead of the loose build copy (found with the signing test) |
| later commits | Upgrade test stores favorites/statistics in 0.3.0 and checks them in 0.3.1; `tools/release/verify-windows-msi.ps1`; documentation |

## 4. Windows NSIS results

Installer `patriki_0.3.1_x64-setup.exe`, 1,648,634 bytes, SHA-256
`7201ea1fdc13ce2a1a28795a0e82b0397a8ef1434457a5b08d3cdbe251f30553`, unsigned, current-user
install mode. Environment: Windows 11 Pro 10.0.26300 x64, standard (non-elevated) session,
WebView2 158.0.4370.61.

| Test | Command | Result |
| --- | --- | --- |
| Fresh install into a path with spaces, Start Menu shortcut, registration (location, version, publisher, uninstall command), executable version resource, exact file list, packaged-app checks (startup, Persian, restart persistence, diagnostics, 800×600 window, keyboard play, AI reply, 30-game catalog, 11 more games launched, local two-player win/draw/resign, offline WebView), same-version reinstall, uninstall, reinstall after uninstall, second uninstall | `verify-windows-installer.ps1 -Shortcuts -Reinstall -Target "…\.cache\patriki install check"` | **Verified**, 10 PASS lines, no uninstall retry |
| Same, non-ASCII path `…\.cache\پاتریکی test` | `verify-windows-installer.ps1 -Target …` | **Verified**, 8 PASS lines |
| Upgrade 0.3.0 → 0.3.1 (0.3.0 installer from the GitHub release): 0.3.0 stores a favorite (Hex), a lost Tic-Tac-Toe game and Persian; after the upgrade 0.3.1 shows the favorite, the record "1 game, 0 won, 1 lost, 0 drawn", one recent result and Persian; 30 games; new favorite persists across restart; Go AI replies | `verify-windows-installer.ps1 -Upgrade -Shortcuts -OldVersion 0.3.0` | **Verified**, 7 PASS lines (a first attempt failed on a test-script selector, fixed, then passed) |
| Uninstall keeps user data (`%LOCALAPPDATA%\io.github.abolfazlrwm.patriki`) | every run above | **Verified** |
| Silent uninstall reliability | `.cache` experiment: 7 plain cycles, 9 after a same-version reinstall, 8 after launching and closing the app (24 observed) plus 8 uninstalls in the runs above and the signing checks | **Verified**: 0 failures in 32 uninstalls; the 0.3.0 failure (exit code 2 = NSIS `Abort`, which Tauri's uninstaller uses when the Restart Manager reports `patriki-desktop.exe` in use and cannot close it) was **not reproduced**; cause unknown |
| CI: silent install, reinstall, uninstall with shortcut on `windows-latest` | desktop workflow | **CI** passed on PR #5 |

Code analysis: Tauri's NSIS uninstaller deletes `%APPDATA%`/`%LOCALAPPDATA%\<bundle id>` only
when the user ticks "Delete the application data" and never in update mode, so normal upgrades
and uninstalls cannot delete user data.

## 5. Windows MSI results

Installer `patriki_0.3.1_x64_en-US.msi`, 2,183,168 bytes, SHA-256
`2eb55b61366d706a842c2b45ee1b0b43681eb36efc4985652039c7744d556cb0`, unsigned, per-machine
(`ALLUSERS=1`), UpgradeCode `{10535EC2-D7DB-566F-8558-2F5A266C3AD8}` (unchanged since 0.2.0),
ProductCode `{560CF4D6-E25A-49ED-965A-C90CC982D60B}` (0.3.0: `{7E5FB853-30E4-4DD0-9D7B-2836897382D8}`).
Run elevated after the owner approved the UAC prompts:
`tools/release/verify-windows-msi.ps1` (log `.cache/msi-test.log`, msiexec logs `.cache/msi-*.log`).

| Test | Result |
| --- | --- |
| Fresh install: one HKLM entry, version 0.3.1, publisher, `MsiExec /X{…}` uninstall string, `C:\Program Files\patriki\patriki-desktop.exe` version 0.3.1, license files, Start Menu `Programs\patriki\patriki.lnk` and Public Desktop shortcut pointing at the executable | **Verified** |
| Installed app starts, keeps running and closes | **Verified** |
| Uninstall removes entry, executable and shortcuts; user data kept | **Verified** |
| Install 0.3.0 MSI, then 0.3.1 MSI: exactly one entry afterwards, version 0.3.1, executable 0.3.1, shortcuts updated, app starts | **Verified** (major upgrade through the shared UpgradeCode) |
| Uninstall after the upgrade | **Verified** in the third run; see the note below for the fourth |
| MSI and NSIS side by side: two separate registrations (HKLM product code and HKCU `patriki`), both shortcuts; NSIS uninstall removes only its own shortcut and leaves the MSI installation; MSI uninstall afterwards clean | **Verified** (third run) |
| **K-1:** with `HKCU\Software\patriki contributors\patriki` present (written by NSIS, left behind by a normal NSIS uninstall), the per-machine MSI installed into the folder from that key instead of `C:\Program Files\patriki` | **Known issue, observed** (msiexec log: `INSTALLDIR` from the registry search). Tauri's WiX template reuses the NSIS location on purpose |
| Standard (non-administrator) account, Windows 10 | **Not tested** |

MSI test history, for transparency: run 1 had a script bug (return value polluted by log output)
and ran no assertions; run 2 exposed K-1; run 3 passed everything except a wrong shortcut path in
the script; run 4 (all checks corrected) is recorded in `.cache/msi-test.log`.

## 6. Code signing status

**Unsigned.** No trusted certificate exists; none was fabricated. SmartScreen warnings remain.
[CODE_SIGNING_SETUP.md](CODE_SIGNING_SETUP.md) lists the certificate requirements, the
`release` environment secrets (`WINDOWS_CERTIFICATE`, `WINDOWS_CERTIFICATE_PASSWORD`) and
variables (`WINDOWS_TIMESTAMP_URL`, `WINDOWS_PUBLISHER`), and the cloud-HSM alternative.

Pipeline check with a throwaway self-signed certificate (created for one day, deleted
immediately, artifacts discarded, release rebuilt unsigned): Tauri signed and timestamped both
installers, the executable inside each, the NSIS uninstaller and plugins; `-RequireSignature`
rejected the untrusted signature as intended. It also showed that the loose
`target/release/patriki-desktop.exe` is re-patched after signing, so the first version of the
verification would have failed even for a correctly signed build; fixed in `a3cb918`. The
workflow's secret-import step has not run on GitHub (no secrets exist).

## 7. CI/CD results

Already in place before 0.3.1: frozen-lockfile installs, pnpm store and Cargo caches, actions
pinned to commit SHAs, `contents: read` permissions, `persist-credentials: false`.

Added: version check; database job (`prisma validate`, fresh migration, `v0.3.0` upgrade with
records, drift check); Playwright report always uploaded; Windows installer smoke test and
`SHA256SUMS.txt` in the desktop workflow; checksums for macOS/Linux bundles; `release.yml`:

1. `validate`: all version declarations match the tag, the tagged commit is on `main`, EN/FA
   release notes exist;
2. `checks`: the complete CI workflow (`workflow_call`);
3. `windows` (environment `release`): optional certificate import, build, install test, staging
   with checksums, signature enforcement when signing, certificate removal;
4. `publish` (only on a tag push, only after 1–3 pass, `contents: write` only here): re-verifies
   checksums after the artifact transfer and runs `gh release create --prerelease --latest=false
   --verify-tag`; refuses to touch an existing release. Never a stable release.

Workflows lint clean with actionlint 1.7.12. `release.yml` cannot be dry-run before it exists on
the default branch.

PR #5 checks (commit `83038ce`): Format/lint/types/boundaries, Unit and integration tests,
**Prisma schema and migrations**, Build, Licenses and vulnerabilities, Playwright, Documentation
QA, Android debug APK, Tauri Windows (with the new install smoke test) and Ubuntu: **passed**.
Tauri macOS: **failed before starting** — "The job was not acquired by Runner of type hosted"
(GitHub capacity notice); re-run requested. Later commits re-run the checks on the PR.

## 8. Test results and exact counts

| Check | Command | Result |
| --- | --- | --- |
| Workspace gate, uncached, services required | `TEST_REQUIRE_SERVICES=true TURBO_FORCE=true pnpm verify` | **Pass**: format, lint, typecheck, 39/39 Turbo tasks (0 cached), **403 tests passed in 37 packages, 0 failed, 0 skipped** (0.3.0: 397; +6 database-guard tests), no dependency violations (576 modules), licenses (610 packages), i18n parity (996 keys), registry (30 games), version check (47 declarations) |
| Browser E2E | `apps/web`: `PATRIKI_PREVIEW_PORT=4517 PLAYWRIGHT_CHANNEL=msedge TEST_AUTH_E2E=true pnpm exec playwright test` | **35 passed** (1.3 min): all 30 games open and exit, catalog, search, Persian RTL, favorites and statistics persistence, AI games, keyboard play, layouts, accounts sandbox, two-browser online game through the live server |
| Prisma | `prisma validate`; `prisma migrate status` | **Pass**; 5 migrations, up to date |
| Migrations | `pnpm --filter @patriki/server db:check-migrations --from v0.3.0` | **Pass** locally and in CI (section 10) |
| Dependency audit | `pnpm audit --registry=https://registry.npmjs.org` | **No known vulnerabilities** |
| Docs QA | `pnpm docs:qa` | **Pass** (links, markdownlint, cspell, Mermaid, SDK type-check) |
| Desktop build | `pnpm build:desktop` | **Pass**: NSIS + MSI, unsigned |
| Checksums | `tools/release/package-windows.ps1` (writes and re-hashes), then Python `hashlib` and `certutil -hashfile` | **Match** for both files |
| Installer tests | sections 4 and 5 | see there |

The 0.3.0 Go AI change is intact (Go AI reply checked in the upgraded app; Go engine and AI tests
in the 403).

## 9. Security review

| Area | Finding |
| --- | --- |
| Dependencies | `pnpm audit`: none; lockfile frozen in CI; no dependency added or upgraded; Dependabot majors (TypeScript 7, `@types/node` 26) left unmerged |
| Authentication / sessions | Unchanged since 0.3.0: argon2id hashes, rotating refresh grants, revocation, access tokens in memory; covered by the integration suites |
| Configuration | Server refuses production with the development guest sign-in or the account sandbox; CORS origins validated (no wildcard) |
| Rate limiting | **H-1 (medium, before any hosting):** the client address comes from the socket and `trust proxy` is off, so behind a reverse proxy all clients would share one rate-limit bucket. Not exploitable while nothing is hosted; documented as a required change in [PRODUCTION_HOSTING.md](../deployment/PRODUCTION_HOSTING.md) |
| WebSocket authorization, input validation, database boundaries | Unchanged; existing tests pass |
| Data safety | **Fixed:** test suites could truncate a non-test database (`0fd1fe2`) |
| Secrets | No secrets committed; signing material only via environment secrets, never logged; test certificate deleted |
| Desktop | CSP and capability lockdown unchanged; no network origin configured; installers contain only the executable, uninstaller and license files (checked) |

## 10. Database migration results

- No new migrations in 0.3.1.
- Fresh database: 5 migrations applied, `migrate diff --exit-code` against `schema.prisma`:
  **no drift**.
- Upgrade: `v0.3.0` migrations, then 3 users with credentials, profiles (one Persian name) and
  sessions, a room with two members, 17 catalog rows → current migrations: "no pending
  migrations", `migrate status` clean, **all records byte-identical**, no drift. Locally and in CI.
- The server never migrates or deletes data at start-up; production migrations are the explicit
  `prisma migrate deploy` step. No backup or rollback guarantee is implemented; see the hosting guide.

## 11. Platform compatibility matrix

| Platform | Status |
| --- | --- |
| Windows 11 x64 (standard user, NSIS) | **Verified** |
| Windows 11 x64 (administrator via UAC, MSI) | **Verified** (section 5) |
| Windows 10 x64 | **Not tested** (no environment) |
| High-DPI > 100 % | **Not tested** |
| Without preinstalled WebView2 | **Not tested** (no safe environment; the NSIS installer can download the bootstrapper) |
| Browser (Chromium/Edge) | **Verified** (Playwright) |
| macOS, Linux desktop bundles | Ubuntu bundle **CI** built; macOS waiting for a runner; neither tested on the OS |
| Android | Debug APK **CI** built (unsigned, `versionName` 0.3.1); not installed on a device; no local JDK/SDK |
| iOS | Not supported |

## 12. Known issues and untested areas

| ID | Issue | Severity |
| --- | --- | --- |
| K-1 | MSI installs into the folder recorded by an earlier NSIS installation (registry key left by NSIS uninstall); workaround `INSTALLDIR="C:\Program Files\patriki"` or delete the key | Medium (MSI users who used NSIS before) |
| K-2 | Unsigned installers, SmartScreen warnings | Medium (distribution trust) |
| K-3 | Intermittent 0.3.0 silent-uninstall failure not reproduced, cause unknown | Low |
| K-4 | H-1 trusted-proxy setting needed before hosting | Medium (future hosting) |
| K-5 | Online play and accounts absent from the desktop app; no server hosted | Product limitation |
| K-6 | Go without dead-stone phase; 4-player and real-time games local only; main JS chunk about 510 kB | Low |
| — | Untested: Windows 10, high DPI, no WebView2, MSI under a standard account, macOS/Linux/Android on devices, `release.yml` on GitHub, signing with a trusted certificate | — |

## 13. Files added or modified

Added: `.github/workflows/release.yml`, `apps/server/scripts/check-migration-upgrade.mjs`,
`apps/server/test/test-database-guard.test.ts`, `tools/release/check-version.mjs`,
`tools/release/verify-windows-msi.ps1`, `docs/deployment/PRODUCTION_HOSTING.md`,
`docs/releases/PATRIKI_0.3.1_EXECUTION_PLAN.md`, `docs/releases/CODE_SIGNING_SETUP.md`,
`docs/releases/RELEASE_NOTES_0.3.1.md`, `docs/releases/RELEASE_NOTES_0.3.1.fa.md`, this report.

Modified: 42 `package.json` files, `tauri.conf.json`, `Cargo.toml`, `Cargo.lock`,
`build.gradle`, `.github/workflows/ci.yml`, `.github/workflows/desktop.yml`,
`apps/server/test/global-setup.ts`, `apps/desktop/scripts/smoke-windows.mjs`,
`apps/desktop/scripts/windows-release.mjs`, `apps/web/e2e/app.spec.ts`,
`tools/release/verify-windows-installer.ps1`, `tools/release/package-windows.ps1`,
`tools/docs-qa/run-all.mjs`, `README.md`, `README.fa.md`.

Not committed (local, git-ignored): `release/0.3.1/` (installers and `SHA256SUMS.txt`), test logs in `.cache/`.

## 14. Git branch and pull request status

- Branch `release/0.3.1-hardening`, pushed normally (no force push, no history rewrite).
- Pull request [#5](https://github.com/Abolfazlrwm/patriki/pull/5) against `main`: open, **not merged**.
- Tag `v0.3.0` and its release untouched. **No `v0.3.1` tag or release created.**
- The `sokhan` and `patrik vpn` projects were not touched.

## 15. Release readiness decision

Acceptance criteria (execution plan, section 5):

| Criterion | State |
| --- | --- |
| 30 games functional | Met |
| No open critical/high regression | Met |
| Required CI jobs pass | Met except macOS (runner capacity, not code); confirm on the PR |
| Existing and new tests pass | Met (403 + 35) |
| NSIS generated and verified | Met |
| MSI tested if advertised | Met for Windows 11 with an administrator; K-1 documented |
| Upgrade from 0.3.0 keeps data | Met (NSIS with data; MSI upgrade path) |
| Uninstall verified | Met |
| Checksums generated and independently checked | Met |
| Documentation complete, version consistent, signing disclosed, limitations listed | Met |

**READY WITH DOCUMENTED LIMITATIONS.** Limitations: unsigned installers (K-2), MSI/NSIS location
interaction (K-1), Windows 10 / high DPI / no-WebView2 untested, no hosted server. Next steps for
the owner: merge PR #5 after review, then push tag `v0.3.1` on `main`; the release workflow
creates the pre-release from that tag. The locally built installers in `release/0.3.1/` match
the hashes above and can be used for manual checks; the workflow builds its own and publishes
its own checksums.
