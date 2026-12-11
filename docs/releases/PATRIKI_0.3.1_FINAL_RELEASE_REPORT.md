# Patriki 0.3.1 — Final release report (release hardening)

Date: 2026-12-11 (local time, UTC+03:30). Plan:
[PATRIKI_0.3.1_EXECUTION_PLAN.md](PATRIKI_0.3.1_EXECUTION_PLAN.md).
Status legend: **Verified** (executed here, passed) · **CI** (passed on GitHub Actions) ·
**Not tested** · **Blocked** · **Known issue**.

## 0. Publication record

| Item | Value |
| --- | --- |
| Release | **Patriki 0.3.1**, GitHub **pre-release** (not latest, not stable): <https://github.com/Abolfazlrwm/patriki/releases/tag/v0.3.1>, published 2026-12-11 06:14:53 UTC |
| Tag | `v0.3.1`, annotated (tag object `ef53b3973f6a0f9e7a5e734f30af3a0682edd677`) → commit `af8e95777cc6ad1e261317f2a22e536322170cdb` |
| Pull request | [#5](https://github.com/Abolfazlrwm/patriki/pull/5) merged 2026-12-11 05:46:16 UTC with a merge commit, authorized by the owner |
| Main after merge | `af8e957` (merge commit; tree identical to the reviewed head `1c104d9`) |
| Build source commit | `af8e957` = tagged commit; working tree clean before and after the build |
| Original branch / head | `release/0.3.1-hardening` at `1c104d9` (branch kept) |
| Build environment | Windows 11 Pro 10.0.26300 x64, Node 24.16, pnpm 12.28, `@tauri-apps/cli` 2.13.0, Rust stable (MSVC), WebView2 158.0.4370.61; `pnpm install --frozen-lockfile`, `TURBO_FORCE=true pnpm build:desktop` (0 of 38 tasks cached), frontend without source maps |
| Signing | **Unsigned** (`NotSigned`); no signing secrets or `release` environment configured |
| `v0.3.0` | Tag object `7f65633`, commit `af4e734`, release and its three assets unchanged |

Published assets:

| File | Size (bytes) | SHA-256 |
| --- | --- | --- |
| `patriki_0.3.1_x64-setup.exe` | 1,648,404 | `934bbc7f724022728fdc886d5a96a910c97f15175d6e009ce08298242173b9e7` |
| `patriki_0.3.1_x64_en-US.msi` | 2,183,168 | `8d0dd6900cf863a2c0b20a8c62b7d0a375375ad7de723e355dfccd44c6666a21` |
| `SHA256SUMS.txt` | 188 | `944352a8fe0f176eba3313c9dae87ae03e9531cee6984837e02c2f6ee72d2294` |

Download verification after publishing: all three assets were downloaded again (`gh release
download`) and anonymously through their public `browser_download_url`. The installers are
byte-identical to the staged files; their SHA-256 values match `SHA256SUMS.txt` with Python
`hashlib`, `Get-FileHash` and `certutil`, and match GitHub's own asset digests. The release page
answers HTTP 200 without authentication, shows "Pre-release" and renders the notes (tables,
SmartScreen warning). `releases/latest` returns 404, so no release is marked latest.

## 1. Executive summary

0.3.1 hardens the 0.3.0 Windows release candidate without adding features. All 30 games, AI,
local multiplayer, offline mode, localization, favorites, settings and statistics behave as in
0.3.0.

- **NSIS (published file):** fresh install, paths with spaces and non-ASCII characters, Start
  Menu shortcut, registration, launch/close, reinstall, uninstall, reinstall after uninstall, and
  an **upgrade from 0.3.0 that keeps language, a favorite, a game record and a recent result** —
  verified on the published installer.
- **MSI/NSIS folder conflict (K-1): fixed and installation-tested** (74 checks, 0 failures,
  including both regression cases) on an MSI built from the same source and template before the
  merge (5.0).
- **MSI (published file):** rebuilt from the merged commit; its database (single `InstallDir`
  search, UpgradeCode, Program Files default, shortcuts) and payload were verified statically.
  It was **not reinstalled itself**: the elevated run was declined at the UAC prompt (5.4).
- Release engineering: version and template checks, checksum/staging script with signature
  enforcement, migration upgrade check, test-database guard, CI database job, Windows installer
  smoke test in CI, tag-triggered workflow. **Unsigned.**

**Conclusion: READY WITH DOCUMENTED LIMITATIONS — published as a GitHub pre-release** (section 15).

## 2. Commits

| Item | Value |
| --- | --- |
| Starting commit | `24cd15b` (`main`, after the v0.3.0 release record) |
| Release branch head | `1c104d9` |
| Merge commit / tag / build source | `af8e957` |
| Documentation after the tag | the commit containing this report updates only `docs/` (no source change) |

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
| `c017ec5`, `c01d035`, `bf41b5a` | Prettier ignores the WiX template; `-AllowInstalledMsi` for NSIS tests next to an installed MSI; documentation |
| `1c104d9` docs(release) | Final MSI results, cleanup and decision |
| `af8e957` merge | PR #5 merged into `main`; tagged `v0.3.1` |
| post-tag docs | Publication record, final checksums, release links (this report, EN/FA notes) |

## 4. Windows NSIS results

**Published installer** `patriki_0.3.1_x64-setup.exe`, 1,648,404 bytes, SHA-256
`934bbc7f724022728fdc886d5a96a910c97f15175d6e009ce08298242173b9e7`, built from `af8e957`, unsigned, current-user mode. Environment as in section 0,
standard (non-elevated) session. Each row below was run on this exact file (logs
`.cache/nsis-final-*.log`); the same tests had also passed on the two earlier builds of the branch
(`a3cb918`, `236988a`).

| Test | Command | Result |
| --- | --- | --- |
| Fresh install into a path with spaces, Start Menu shortcut, registration (location, version, publisher, uninstall command), executable version, exact file list, packaged-app checks (startup, Persian, restart persistence, diagnostics, 800×600 window, keyboard play, AI reply, 30-game catalog, 11 more games launched, local win/draw/resign, offline WebView), same-version reinstall, uninstall, reinstall after uninstall, uninstall | `verify-windows-installer.ps1 -Shortcuts -Reinstall -Target "…\.cache\patriki install check"` | **Verified**, 10 PASS, no uninstall retry |
| Same, non-ASCII path `…\.cache\پاتریکی test` | `verify-windows-installer.ps1 -Target …` | **Verified**, 8 PASS |
| Upgrade 0.3.0 → 0.3.1 (0.3.0 installer from the GitHub release): favorite (Hex), lost Tic-Tac-Toe game and Persian stored in 0.3.0; 0.3.1 shows the favorite, "1 game, 0 won, 1 lost, 0 drawn", one recent result and Persian; 30 games; new favorite persists; Go AI replies | `verify-windows-installer.ps1 -Upgrade -Shortcuts -OldVersion 0.3.0` | **Verified**, 7 PASS |
| Uninstall keeps user data (`%LOCALAPPDATA%\io.github.abolfazlrwm.patriki`) | all runs | **Verified** |
| Silent uninstall reliability | 24 dedicated cycles plus about 20 uninstalls in the installer runs of the previous and the final build | **Verified**: no failure; the 0.3.0 failure (exit code 2 = NSIS `Abort` when the Restart Manager reports the executable in use) was **not reproduced**; cause unknown |
| Same tests on the earlier builds (`a3cb918`; `236988a` next to an installed MSI with `-AllowInstalledMsi`) | same commands | **Verified** (identical results) |
| CI: silent install, reinstall, uninstall with shortcut on `windows-latest` | desktop workflow | **CI** |

## 5. Windows MSI results

Per-machine (`ALLUSERS=1`), UpgradeCode `{10535EC2-D7DB-566F-8558-2F5A266C3AD8}` (unchanged
since 0.2.0), unsigned. Three MSI builds are involved; builds are not byte-reproducible:

| Build | SHA-256 | What was verified |
| --- | --- | --- |
| `a3cb918` (before the K-1 fix) | `2eb55b61…6cb0` | Installation suite (5.1); exposed K-1 |
| `236988a` (with the fix, before the merge) | `740c9707…0156f` | **Full installation suite, 74 PASS / 0 FAIL** (5.0) |
| `af8e957` (**published**) | `8d0dd6900cf863a2c0b20a8c62b7d0a375375ad7de723e355dfccd44c6666a21` | Static database and payload verification (5.4); not reinstalled |

`236988a` and `af8e957` have identical application sources, installer template and Tauri
configuration (`git diff 236988a af8e957 -- apps/desktop apps/web/src packages games` is empty;
later commits changed only test scripts, `.prettierignore` and documentation).

### 5.0 MSI build with the K-1 fix (`236988a`) — installation-tested

Run on 2026-12-11 03:17–03:18 (UTC+03:30), elevated (`CHATIPATI\CMG`, UAC approved by the
owner), through the local wrapper `.cache/msi-cleanup-and-test.ps1`: uninstall the leftover
(`/x {560CF4D6-…}`, exit code 0), restore the original registry key, then the committed
`tools/release/verify-windows-msi.ps1` (unchanged at `bf41b5a`). The tested file
was the build of `236988a` (SHA-256 `740c9707…0156f`, ProductCode
`{3C90CDFD-EAC6-4330-8313-252CE635E622}`).
Evidence: `.cache/msi-test.log` (74 PASS lines, 0 FAIL lines, `MSI test finished: 0 failure(s)`, wrapper
exit code 0) and the msiexec verbose logs `.cache/msi-*.log`.

| Test | Result |
| --- | --- |
| Fresh install: one HKLM entry, version 0.3.1, publisher `patriki contributors`, `MsiExec.exe /X{3C90CDFD-…}`, `C:\Program Files\patriki\patriki-desktop.exe` version 0.3.1, LICENSE/NOTICE/THIRD_PARTY_NOTICES, Start Menu `Programs\patriki\patriki.lnk`, Public Desktop shortcut, "Uninstall patriki" shortcut in the folder | **Verified** |
| Installed app starts, keeps running, closes | **Verified** |
| Uninstall: no entry, executable and shortcuts removed, user app data kept | **Verified** |
| 0.3.0 MSI install (same checks for 0.3.0) | **Verified** |
| Upgrade 0.3.0 → 0.3.1: exactly one entry, version 0.3.1, executable 0.3.1, shortcuts; upgraded app starts and closes | **Verified** |
| Uninstall after the upgrade (exit code 0): entry, executable, shortcuts removed; user data kept | **Verified** |
| **K-1 regression, NSIS first then MSI:** two separate registrations (HKLM `{3C90CDFD-…}` in `C:\Program Files\patriki\`, HKCU `patriki` in the NSIS folder); MSI files in Program Files, NSIS files in the NSIS folder; both shortcuts; NSIS uninstall removes only its own shortcut and leaves the MSI intact; MSI uninstall clean | **Verified** |
| **K-1 regression, stale NSIS location** (default value pointing at a user folder): MSI installed into `C:\Program Files\patriki\`, nothing in the stale folder; uninstall clean | **Verified** |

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
- **Installation-tested:** both cases passed on the final MSI (5.0). Together with the static
  check, the conflict fix is verified.

### 5.3 Cleanup and registry restoration (verified)

The elevated session of run 4 had been closed without running its cleanup; it left the previous
MSI build installed. The final elevated run removed it (exit code 0) and restored the key before
testing; `verify-windows-msi.ps1` exported the key, removed it for the tests and restored it in
its `finally` block (`NSIS location key restored: True`).

Checked afterwards in a normal session (2026-12-11):

| Item | State |
| --- | --- |
| patriki processes | None |
| Uninstall entries named patriki (HKLM, HKCU, WOW6432Node) | None |
| `C:\Program Files\patriki`, Start Menu folder, Public Desktop and user Start Menu shortcuts | None |
| `HKLM\Software\patriki contributors` | Absent |
| `HKCU\Software\patriki contributors\patriki` | Only the original default value (`…\.cache\windows-install-check`, itself an earlier NSIS test value); a fresh `reg export` is **byte-identical** to the export saved before the MSI tests |
| User app data `%LOCALAPPDATA%\io.github.abolfazlrwm.patriki` | Present (preserved) |
| Temporary test folders (`msi-nsis-coexist`, `stale-nsis-location`, `msi-profile`, WebView profiles) | None; an old 0.3.0 MSI extraction in `.cache` was deleted |
| `msiexec.exe` | One process: the Windows Installer service host (parent `services.exe`, manual-start service that stops when idle), not an installation |

### 5.4 Published MSI (`af8e957`) — static verification; reinstall blocked

The elevated run of `verify-windows-msi.ps1` on the published file was started through UAC on
2026-12-11 and **declined** at the prompt ("The operation was canceled by the user"); nothing was
installed. Verified without elevation on the published file (ProductCode
`{B80FE4DE-50B0-4520-AD3E-4C1A3482604F}`):

| Check | Result |
| --- | --- |
| Property table: ProductName `patriki`, ProductVersion `0.3.1`, Manufacturer `patriki contributors`, `ALLUSERS=1`, UpgradeCode `{10535EC2-…}` | **Verified** |
| `AppSearch`/`RegLocator`: `INSTALLDIR` has exactly one search, `HKCU\Software\patriki contributors\patriki` value `InstallDir` (the NSIS default-value search is absent — the K-1 fix is in the published file) | **Verified** |
| `Upgrade` table: same UpgradeCode, from version 0, `WIX_UPGRADE_DETECTED` (major upgrade of 0.3.0) | **Verified** |
| `Directory`: `INSTALLDIR` = `ProgramFiles64Folder\patriki` | **Verified** |
| `Shortcut`: Start Menu (`ApplicationProgramsFolder`), Desktop, "Uninstall patriki" in `INSTALLDIR` | **Verified** |
| Administrative extraction: `patriki-desktop.exe` (file version 0.3.1), LICENSE, NOTICE, THIRD_PARTY_NOTICES.txt — nothing else; executable `NotSigned` | **Verified** |
| Fresh install, launch, uninstall, 0.3.0 upgrade, regression cases on this exact file | **Not tested** (UAC declined); covered by the identical-source build in 5.0 |

## 6. Code signing status

**Unsigned** — exact status: `Get-AuthenticodeSignature` reports `NotSigned` for both published
installers and for the executable inside the published MSI. The repository has no Actions
secrets and no `release` environment, so no trusted certificate is configured; none was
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
macOS capacity); no step ran. PR #5 head `1c104d9`: **11/11 passed**.

After the merge (push to `main`, commit `af8e957`): CI, Desktop (Windows, macOS, Ubuntu) and
Android workflows **succeeded**.

Tag `v0.3.1` (release workflow run [48726762157](https://github.com/Abolfazlrwm/patriki/actions/runs/48726762157)):
version/tag/notes validation, all eight CI jobs and the workflow's own Windows build with silent
install/reinstall/uninstall and checksum staging **passed**. Its final `GitHub pre-release` job
**failed by design** in the step "Create the pre-release (refuses to touch an existing release)":
the release had already been published manually with the locally installation-tested files
(section 0), and the guard left it unchanged (verified: one release for `v0.3.1`, same assets and
digests). The workflow's CI-built installers were not published.
Follow-up for the next release: publish either through the workflow or manually, not both; a
manual publication should be preceded by building with `workflow_dispatch` (dry run) or the tag
run will end red as here.

## 8. Test results and exact counts

All on the merged commit `af8e957` (clean tree) unless stated otherwise.

| Check | Command | Result |
| --- | --- | --- |
| Frozen install | `pnpm install --frozen-lockfile` | **Pass** (lockfile unchanged by the release) |
| Workspace gate, uncached, services required | `TEST_REQUIRE_SERVICES=true TURBO_FORCE=true pnpm verify` | **Pass**: format, lint, typecheck, 39/39 Turbo tasks uncached, **403 tests passed in 37 packages, 0 failed, 0 skipped**, boundaries, licenses, i18n, registry (**30 games**), version check (47 declarations), MSI template check |
| Browser E2E | `PATRIKI_PREVIEW_PORT=4517 PLAYWRIGHT_CHANNEL=msedge TEST_AUTH_E2E=true pnpm exec playwright test` | **35 passed, 0 failed** (all 30 games open and exit; online game between two browsers) |
| Prisma | `prisma validate`; `prisma migrate status` | **Pass**; 5 migrations, up to date |
| Migrations | `node scripts/check-migration-upgrade.mjs --from v0.3.0` | **Pass**: fresh without drift; upgrade with all records unchanged |
| Dependency audit | `pnpm audit --registry=https://registry.npmjs.org` | **No known vulnerabilities** |
| Docs QA | `pnpm docs:qa` | **Pass** |
| Production web + desktop build | `TURBO_FORCE=true pnpm build:desktop` | **Pass**, 0 of 38 tasks cached, NSIS + MSI |
| Android | CI debug APK on `af8e957` | **CI** passed (no local JDK/SDK) |
| NSIS installer tests (published file) | section 4 | **25 PASS, 0 FAIL** |
| MSI installer tests | section 5 | 74 PASS / 0 FAIL on the identical-source build; published file statically verified |
| Checksums | `package-windows.ps1`, Python, `Get-FileHash`, `certutil`, post-publish download | **All agree** |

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
| Windows 11 x64, standard user, NSIS | **Verified** (published file) |
| Windows 11 x64, administrator (UAC), MSI | **Verified** on the identical-source build `236988a`; published file statically verified, not reinstalled |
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
| K-1 | MSI took the NSIS install folder — **fixed and verified** (template check, both installation regression cases on the identical-source MSI, single `InstallDir` search confirmed in the published MSI) | Resolved |
| K-8 | The published MSI file was not reinstalled (UAC declined); identical-source build passed every installation check | Low |
| K-2 | Unsigned installers, SmartScreen warnings | Medium |
| K-3 | 0.3.0 intermittent silent-uninstall failure not reproduced; cause unknown | Low |
| K-4 | H-1 trusted-proxy setting needed before hosting | Medium (future) |
| K-5 | No online play or accounts in the desktop app; no server hosted | Product limitation |
| K-6 | Go without dead-stone phase; 4-player and real-time games local only; main JS chunk about 510 kB; the NSIS setup's own version resource has an empty CompanyName (the installed executable's is correct) | Low |
| K-7 | Builder's user name in panic paths of locally built executables | Low |
| — | Untested: Windows 10, display scaling above 100 %, no WebView2, MSI by a standard (non-administrator) user, reinstall of the published MSI file, macOS/Linux/Android on devices, signing with a trusted certificate | — |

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

- PR [#5](https://github.com/Abolfazlrwm/patriki/pull/5) **merged** into `main` (merge commit `af8e957`); no force push, no history rewrite.
- Branch `release/0.3.1-hardening` kept at `1c104d9`.
- Tag `v0.3.1` (annotated) → `af8e957`; release <https://github.com/Abolfazlrwm/patriki/releases/tag/v0.3.1> (pre-release).
- `v0.3.0` tag and release untouched.
- `sokhan` and `patrik vpn` not touched.

## 15. Release readiness decision

| Criterion | State |
| --- | --- |
| 30 games functional | Met (registry 30 games; E2E opens all 30; packaged-app catalog check) |
| No open critical/high regression | Met |
| Required CI jobs pass | Met (PR head 11/11; post-merge `main` all workflows; tag workflow: all validation, CI and Windows build jobs passed, publish guard failed as designed, section 7) |
| Existing and new tests pass | Met (403 + 35 + installer checks) |
| NSIS generated and verified | Met (published file) |
| MSI tested | Met on the identical-source build (74/0); published file statically verified (K-8) |
| Upgrade from 0.3.0 keeps data | Met (NSIS with settings, favorites, record, recent result; MSI upgrade with user data kept) |
| Uninstall verified | Met |
| Checksums generated and independently checked, including after download | Met |
| Documentation, version consistency, signing disclosure, limitations | Met |

**READY WITH DOCUMENTED LIMITATIONS — published as the GitHub pre-release Patriki 0.3.1.**

Documented limitations: unsigned installers (K-2, SmartScreen warnings); published MSI file not
reinstalled itself (K-8); untested Windows 10, display scaling above 100 %, PCs without WebView2
and MSI installs by a standard user; no hosted server, so no online play or accounts in the
desktop app (K-5); trusted-proxy setting required before any hosting (K-4); 0.3.0 uninstall
flakiness not reproduced but unexplained (K-3); minor items K-6 and K-7 (the published, locally
built executables contain the builder's Windows user name in Rust panic paths).
