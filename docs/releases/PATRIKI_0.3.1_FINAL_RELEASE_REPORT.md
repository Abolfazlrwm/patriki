# Patriki 0.3.1 — Final release report (release hardening)

Date: 2026-12-11 (local time, UTC+03:30). Branch: `release/0.3.1-hardening`.
Plan: [PATRIKI_0.3.1_EXECUTION_PLAN.md](PATRIKI_0.3.1_EXECUTION_PLAN.md).
Status legend: **Verified** (executed here, passed) · **CI** (passed on GitHub Actions) ·
**Not tested** · **Blocked** · **Known issue**.

## 1. Executive summary

0.3.1 hardens the 0.3.0 Windows release candidate without adding features. All 30 games, AI,
local multiplayer, offline mode, localization, favorites, settings and statistics behave as in
0.3.0 (403 workspace tests, 35 browser tests, packaged-app checks).

- **NSIS (final build):** fresh install, paths with spaces and non-ASCII characters, Start Menu
  shortcut, registration, reinstall, uninstall, reinstall after uninstall, and an **upgrade from
  0.3.0 that keeps the language, a favorite, a game record and a recent result** — verified.
- **MSI/NSIS folder conflict (K-1) fixed in the installer template:** the MSI took its folder from
  a registry value that only the NSIS installer writes. A project WiX template now ignores it
  (section 5); a static regression check runs in `pnpm verify` and CI.
- **MSI (previous build, before the fix):** fresh per-machine install, launch, uninstall, upgrade
  0.3.0 → 0.3.1 and side-by-side behavior verified with administrator rights.
- **MSI (final build, with the fix): not installation-tested.** The elevated run was declined at
  the UAC prompt. A leftover test installation of the previous MSI build is still on the test PC
  (section 5.3).
- Release engineering: version check, checksum/staging script with signature enforcement,
  migration upgrade check, test-database guard, CI database job, Windows installer smoke test in
  CI, tag-triggered pre-release workflow with optional code signing. **Unsigned.**

**Conclusion: NOT READY — BLOCKERS REMAIN** (one blocker: the elevated MSI run on the final
build; section 15). No tag or release was created; PR #5 is open and not merged.

## 2. Starting commit and final commit

| Item | Value |
| --- | --- |
| Starting commit | `24cd15b` (`main`, after the v0.3.0 release record) |
| Installer source commit | `236988a` (MSI template fix). Later commits change only test scripts and documentation |
| Final commit | head of pull request [#5](https://github.com/Abolfazlrwm/patriki/pull/5); this report is part of the last commit and cannot contain that commit's own hash |

## 3. Changes implemented

| Commit | Change |
| --- | --- |
| `5de2df5` build(release) | Version 0.3.1 in all 42 `package.json` files, `tauri.conf.json`, `Cargo.toml`, `Cargo.lock`; Android `versionName` 0.1.0 → 0.3.1, `versionCode` 1 → 301; `pnpm version:check` (47 declarations) |
| `92ad091` test(windows) | Version-agnostic release tests; `verify-windows-installer.ps1` gains `-Reinstall`, `-NoLaunch`, uninstall-command and user-data checks and uninstall diagnostics; `package-windows.ps1` rewritten (staging, `SHA256SUMS.txt`, re-hash) |
| `0fd1fe2` fix(server) | Integration tests refuse any database whose name does not end in `_test`; 6 regression tests |
| `f4d6910` test(db) | `db:check-migrations --from <tag>`: fresh migration + drift check; upgrade with record preservation |
| `83038ce` ci | Version check, database job, Playwright report always uploaded, reusable CI; Windows install smoke test and checksums in the desktop workflow; `release.yml` |
| `a3cb918` fix(release) | `-RequireSignature` verifies the payloads inside the installers |
| `2e3b426` test(windows) | Upgrade test stores favorite/statistics in 0.3.0 and checks them in 0.3.1; `verify-windows-msi.ps1` |
| `366e2b8` docs(release) | Plan, report, EN/FA notes, signing and hosting guides, READMEs |
| `236988a` fix(windows) | **K-1 fix:** project WiX template `apps/desktop/src-tauri/wix/main.wxs`; `pnpm installer:check`; MSI regression cases |
| later | `-AllowInstalledMsi` for NSIS tests next to an installed MSI; documentation |

## 4. Windows NSIS results (final build)

Installer `patriki_0.3.1_x64-setup.exe`, 1,648,057 bytes, SHA-256
`1ced3b9271205278f040995d0b57e1b2a72ca479dd8a605ed6ca7a8d0f18d2dd`, unsigned, current-user
mode. Environment: Windows 11 Pro 10.0.26300 x64, standard (non-elevated) session, WebView2
158.0.4370.61. The NSIS installer does not use the WiX template, so the K-1 fix does not change
its behavior; it was nevertheless re-tested after the rebuild. These runs used
`-AllowInstalledMsi` because the leftover MSI (section 5.3) was installed, so they also show that
NSIS works next to an installed MSI and leaves it untouched.

| Test | Command | Result |
| --- | --- | --- |
| Fresh install into a path with spaces, Start Menu shortcut, registration (location, version, publisher, uninstall command), executable version, exact file list, packaged-app checks (startup, Persian, restart persistence, diagnostics, 800×600 window, keyboard play, AI reply, 30-game catalog, 11 more games launched, local win/draw/resign, offline WebView), same-version reinstall, uninstall, reinstall after uninstall, uninstall | `verify-windows-installer.ps1 -AllowInstalledMsi -Shortcuts -Reinstall -Target "…\.cache\patriki install check"` | **Verified**, 10 PASS, no uninstall retry |
| Same, non-ASCII path `…\.cache\پاتریکی test` | `verify-windows-installer.ps1 -AllowInstalledMsi -Target …` | **Verified**, 8 PASS |
| Upgrade 0.3.0 → 0.3.1 (0.3.0 installer from the GitHub release): favorite (Hex), lost Tic-Tac-Toe game and Persian stored in 0.3.0; 0.3.1 shows the favorite, "1 game, 0 won, 1 lost, 0 drawn", one recent result and Persian; 30 games; new favorite persists; Go AI replies | `verify-windows-installer.ps1 -AllowInstalledMsi -Upgrade -Shortcuts -OldVersion 0.3.0` | **Verified**, 7 PASS |
| Uninstall keeps user data (`%LOCALAPPDATA%\io.github.abolfazlrwm.patriki`) | all runs | **Verified** |
| Silent uninstall reliability | 24 dedicated cycles plus about 20 uninstalls in the installer runs of the previous and the final build | **Verified**: no failure; the 0.3.0 failure (exit code 2 = NSIS `Abort` when the Restart Manager reports the executable in use) was **not reproduced**; cause unknown |
| Same tests on the previous build (`a3cb918`) | same commands without `-AllowInstalledMsi` | **Verified** (identical results) |
| CI: silent install, reinstall, uninstall with shortcut on `windows-latest` | desktop workflow | **CI** |

## 5. Windows MSI results

Final installer `patriki_0.3.1_x64_en-US.msi`, 2,183,168 bytes, SHA-256
`740c9707c7274e0431dde65eeeff9bb0184b66ceba8912eec9774300fee0156f`, unsigned, per-machine
(`ALLUSERS=1`), UpgradeCode `{10535EC2-D7DB-566F-8558-2F5A266C3AD8}` (unchanged since 0.2.0).

### 5.1 Installation tests (previous MSI build, before the K-1 fix)

Run elevated after the owner approved UAC prompts: `tools/release/verify-windows-msi.ps1`
(ProductCode of that build `{560CF4D6-E25A-49ED-965A-C90CC982D60B}`).

| Test | Result |
| --- | --- |
| Fresh install: one HKLM entry, version 0.3.1, publisher, `MsiExec /X{…}`, `C:\Program Files\patriki\patriki-desktop.exe` 0.3.1, license files, Start Menu `Programs\patriki\patriki.lnk` and Public Desktop shortcut | **Verified** |
| Installed app starts, keeps running, closes | **Verified** |
| Uninstall removes entry, executable and shortcuts; user data kept | **Verified** |
| Upgrade 0.3.0 MSI → 0.3.1 MSI: one entry, version 0.3.1, executable 0.3.1, shortcuts, app starts | **Verified** |
| Uninstall after the upgrade | **Verified** (third run) |
| MSI first, then NSIS: two registrations, separate folders, NSIS uninstall leaves the MSI intact | **Verified** (third run) |
| With an NSIS location value present, the MSI installed into that folder | **Observed** → K-1 |

Run history: run 1 had a script bug and ran no assertions; run 2 exposed K-1; run 3 passed
except one wrong shortcut path in the script; run 4 stopped after "upgraded app starts" because
the elevated console was put into QuickEdit selection mode and the window was later closed, so
its cleanup never ran (5.3).

### 5.2 K-1: cause and fix

- **Cause (Tauri WiX template, not Windows Installer or upgrade metadata):** the stock
  `main.wxs` of `tauri-cli-v2.13.0` fills `INSTALLDIR` from two `RegistrySearch` entries under
  `HKCU\Software\patriki contributors\patriki`: the key's **default value**, which only the NSIS
  installer writes (`WriteRegStr SHCTX "${MANUPRODUCTKEY}" "" $INSTDIR`) and a normal NSIS
  uninstall leaves behind, and the named value `InstallDir`, which the MSI writes for its own
  upgrades. A per-machine MSI therefore went into a per-user NSIS folder, or into the folder of an
  installed NSIS copy, where uninstalling one product would delete the other's files.
- **Fix (`236988a`):** `apps/desktop/src-tauri/wix/main.wxs` is the upstream template of the
  pinned CLI with only the default-value search removed; `tauri.conf.json` sets
  `bundle.windows.wix.template`. Unchanged: the MSI's own `InstallDir` search (MSI upgrades keep
  their folder), UpgradeCode, `MajorUpgrade`, per-machine scope, shortcuts, NSIS (which reads only
  the default value) and NSIS's migration from a WiX installation. Existing user data is not
  involved (it lives in `%LOCALAPPDATA%\io.github.abolfazlrwm.patriki`). An existing 0.3.0 MSI
  that was installed into an NSIS folder is upgraded in place, because the MSI's own value points
  there.
- **Verified:** the generated `target/release/wix/x64/main.wxs` of the final build contains only
  the `InstallDir` search; `pnpm installer:check` passes on the project template and **fails on
  the stock template** (checked); the final NSIS build passed every test (section 4).
- **Regression tests:** `pnpm installer:check` (in `pnpm verify` and the CI quality job; also
  fails when `@tauri-apps/cli` is upgraded without re-deriving the template) and two new cases in
  `verify-windows-msi.ps1` (NSIS installed first, then the MSI; a stale NSIS location pointing at
  a user folder) that require the MSI to install into `C:\Program Files\patriki`.
- **Not yet run:** those two installation cases and the rest of the MSI suite on the final build
  (5.3).

### 5.3 Cleanup of the interrupted run and the blocked re-test

Checked on the test PC after run 4 (non-elevated, read-only queries):

| Item | State |
| --- | --- |
| Elevated PowerShell of run 4 | Gone (closed); could not be resumed |
| patriki process | **Not running** (verified) |
| Test MSI (previous build, `{560CF4D6-…}`) | **Still installed** in `C:\Program Files\patriki` with its Start Menu and Public Desktop shortcuts |
| Saved registry setting (`HKCU\Software\patriki contributors\patriki`, default value) | Equal to the saved original (`…\.cache\windows-install-check`, itself an earlier NSIS test value). It was rewritten by the NSIS tests, not by the interrupted script. The key also still holds the leftover MSI's own values, which its uninstall removes |
| NSIS test installations, temporary WebView profiles | None left (verified; profiles deleted) |

A combined elevated run (uninstall the leftover by product code, restore the original key from
`.cache/nsis-location-key.original.reg`, then the full MSI suite on the final build) was
started; the UAC prompt was **declined**, so nothing was changed. **Blocked** until the owner
approves it. Command, from the repository root in a normal PowerShell:

```powershell
powershell -ExecutionPolicy Bypass -File .cache\run-msi-elevated.ps1
```

(This wrapper is local-only; the committed equivalent is
`msiexec /x {560CF4D6-E25A-49ED-965A-C90CC982D60B} /qn` followed by
`tools/release/verify-windows-msi.ps1` in an elevated, minimized PowerShell.)

## 6. Code signing status

**Unsigned** — exact status: `Get-AuthenticodeSignature` reports `NotSigned` for both final
installers and for the executable inside the MSI. No trusted certificate exists; none was
fabricated. SmartScreen warnings remain. [CODE_SIGNING_SETUP.md](CODE_SIGNING_SETUP.md) lists the
requirements, the `release` environment secrets (`WINDOWS_CERTIFICATE`,
`WINDOWS_CERTIFICATE_PASSWORD`) and variables (`WINDOWS_TIMESTAMP_URL`, `WINDOWS_PUBLISHER`).
The signing path was exercised once with a throwaway self-signed certificate (deleted, artifacts
discarded), which found and fixed a payload-verification bug (`a3cb918`). The workflow's
secret-import step has not run on GitHub.

## 7. CI/CD results

Hardening already present: frozen-lockfile installs, caches, SHA-pinned actions, read-only token,
`persist-credentials: false`. Added: version check, MSI template check, database job, Playwright
report always uploaded, Windows install smoke test and `SHA256SUMS.txt`, macOS/Linux checksums,
and `release.yml` (validate version/tag/notes → full CI → Windows build, install test, checksums,
optional signing → `gh release create --prerelease --latest=false --verify-tag` only on a tag
push after every job passed; never a stable release; refuses an existing release). actionlint
1.7.12: clean. `release.yml` cannot be dry-run before it exists on `main`.

PR #5 at `366e2b8` (last head before the K-1 commits): **all 11 checks passed** — Format/lint/
types/boundaries, Unit and integration tests, Prisma schema and migrations, Build, Licenses and
vulnerabilities, Playwright, Documentation QA, Android debug APK, Tauri Windows (with the
install smoke test), Tauri Ubuntu, **Tauri macOS (4 min 55 s)**. The earlier macOS failure at
`83038ce` was infrastructure only: "The job was not acquired by Runner of type hosted" (GitHub
macOS capacity); no step ran. The checks for the final head are listed in the pull request.

## 8. Test results and exact counts

| Check | Command | Result |
| --- | --- | --- |
| Workspace gate, uncached, services required | `TEST_REQUIRE_SERVICES=true TURBO_FORCE=true pnpm verify` | **Pass** on the final tree: format, lint, typecheck, 39/39 Turbo tasks uncached, **403 tests passed in 37 packages, 0 failed, 0 skipped**, boundaries, licenses, i18n, registry, version check, MSI template check |
| Browser E2E | `PATRIKI_PREVIEW_PORT=4517 PLAYWRIGHT_CHANNEL=msedge TEST_AUTH_E2E=true pnpm exec playwright test` | **35 passed** |
| Prisma | `prisma validate`; `prisma migrate status` | **Pass** |
| Migrations | `db:check-migrations --from v0.3.0` | **Pass** (local and CI) |
| Dependency audit | `pnpm audit` | **No known vulnerabilities** |
| Docs QA | `pnpm docs:qa` | **Pass** |
| Desktop build | `TURBO_FORCE=true pnpm build:desktop` | **Pass**, 0 of 38 tasks cached |
| Installer tests | sections 4 and 5 | see there |

## 9. Security review

| Area | Finding |
| --- | --- |
| Dependencies | `pnpm audit`: none; no dependency added or upgraded; Dependabot majors left unmerged |
| Authentication / sessions | Unchanged: argon2id, rotating refresh grants, revocation, in-memory access tokens |
| Configuration | Production refuses guest sign-in and the account sandbox; CORS origins validated |
| Rate limiting | **H-1 (medium, before hosting):** no trusted-proxy setting; documented in [PRODUCTION_HOSTING.md](../deployment/PRODUCTION_HOSTING.md) |
| Data safety | **Fixed:** test suites could truncate a non-test database (`0fd1fe2`) |
| Secrets | None committed; signing secrets only via the `release` environment; packaged frontend (146 files) and both installers scanned: no source maps, no `sourceMappingURL`, no development credentials, keys or tokens |
| Build paths | **K-7 (low, privacy):** locally built executables contain Rust panic-location paths of the builder's Cargo registry, including the Windows user name (`C:\Users\<name>\.cargo\registry\…`; also true for the locally built 0.3.0 assets). No project path or secret. Release-workflow builds contain the CI runner's path instead |

## 10. Database migration results

No new migrations. Fresh database: 5 migrations, no drift. Upgrade from `v0.3.0` with 3 users
(credentials, profiles, sessions), a room with two members and 17 catalog rows: no pending
migrations, `migrate status` clean, records unchanged, no drift (local and CI). The server never
migrates or deletes data at start-up.

## 11. Platform compatibility matrix

| Platform | Status |
| --- | --- |
| Windows 11 x64, standard user, NSIS | **Verified** (final build) |
| Windows 11 x64, administrator, MSI | **Verified** for the previous build; final build **Blocked** (5.3) |
| Windows 10 x64 | **Not tested** |
| High-DPI > 100 % | **Not tested** |
| Without preinstalled WebView2 | **Not tested** |
| Browser (Edge/Chromium) | **Verified** |
| macOS, Linux bundles | **CI** built; not tested on those systems |
| Android | Debug APK **CI** built (`versionName` 0.3.1); not installed on a device |
| iOS | Not supported |

## 12. Known issues and untested areas

| ID | Issue | Severity |
| --- | --- | --- |
| K-1 | MSI took the NSIS install folder — **fixed in the template**, static regression check passes; installation re-test of the final MSI pending | Medium until re-tested |
| K-2 | Unsigned installers, SmartScreen warnings | Medium |
| K-3 | 0.3.0 intermittent silent-uninstall failure not reproduced; cause unknown | Low |
| K-4 | H-1 trusted-proxy setting needed before hosting | Medium (future) |
| K-5 | No online play or accounts in the desktop app; no server hosted | Product limitation |
| K-6 | Go without dead-stone phase; 4-player and real-time games local only; main JS chunk about 510 kB; the NSIS setup's own version resource has an empty CompanyName (the installed executable's is correct) | Low |
| K-7 | Builder's user name in panic paths of locally built executables | Low |
| — | Untested: final MSI installation, Windows 10, high DPI, no WebView2, MSI under a standard account, macOS/Linux/Android on devices, `release.yml` on GitHub, signing with a trusted certificate | — |

## 13. Files added or modified

Added: `.github/workflows/release.yml`, `apps/desktop/src-tauri/wix/main.wxs`,
`apps/server/scripts/check-migration-upgrade.mjs`, `apps/server/test/test-database-guard.test.ts`,
`tools/release/check-version.mjs`, `tools/release/check-wix-template.mjs`,
`tools/release/verify-windows-msi.ps1`, `docs/deployment/PRODUCTION_HOSTING.md`,
`docs/releases/PATRIKI_0.3.1_EXECUTION_PLAN.md`, `docs/releases/CODE_SIGNING_SETUP.md`,
`docs/releases/RELEASE_NOTES_0.3.1.md`, `docs/releases/RELEASE_NOTES_0.3.1.fa.md`, this report.

Modified: 42 `package.json` files, `tauri.conf.json`, `Cargo.toml`, `Cargo.lock`,
`build.gradle`, `.github/workflows/ci.yml`, `.github/workflows/desktop.yml`,
`apps/server/test/global-setup.ts`, `apps/desktop/scripts/smoke-windows.mjs`,
`apps/desktop/scripts/windows-release.mjs`, `apps/web/e2e/app.spec.ts`,
`tools/release/verify-windows-installer.ps1`, `tools/release/package-windows.ps1`,
`tools/docs-qa/run-all.mjs`, `tools/docs-qa/cspell.json`, `README.md`, `README.fa.md`.

Local only (git-ignored): `release/0.3.1/` (final installers and `SHA256SUMS.txt`), logs in `.cache/`.

## 14. Git branch and pull request status

- Branch `release/0.3.1-hardening`, pushed normally (no force push, no history rewrite).
- Pull request [#5](https://github.com/Abolfazlrwm/patriki/pull/5): open, ready for review, **not merged**.
- `v0.3.0` tag and release untouched. **No `v0.3.1` tag or release created.**
- `sokhan` and `patrik vpn` not touched.

## 15. Release readiness decision

| Criterion | State |
| --- | --- |
| 30 games functional | Met |
| No open critical/high regression | Met |
| Required CI jobs pass | Met at `366e2b8` (11/11); final head: see PR |
| Existing and new tests pass | Met (403 + 35, installer checks) |
| NSIS generated and verified | Met (final build) |
| MSI tested if advertised | **Not met for the final build** (previous build verified; final MSI changed by the K-1 fix and not installation-tested) |
| Upgrade from 0.3.0 keeps data | Met (NSIS with data; MSI upgrade verified on the previous build) |
| Uninstall verified | Met (NSIS final; MSI previous build) |
| Checksums generated and independently checked | Met (manifest, `Get-FileHash`, `certutil`, build output) |
| Documentation, version consistency, signing disclosure, limitations | Met |

**NOT READY — BLOCKERS REMAIN.** The single blocker is environmental: one approved elevated run
of `verify-windows-msi.ps1` on the final MSI (fresh install, launch, uninstall, 0.3.0 upgrade,
NSIS-first side by side, stale NSIS location), which also removes the leftover test MSI. If it
passes, the remaining items are documented limitations (unsigned, untested environments, no
hosted server) and the decision becomes **READY WITH DOCUMENTED LIMITATIONS**; then merge PR #5
after review and push tag `v0.3.1` on `main` to let the release workflow create the pre-release.
