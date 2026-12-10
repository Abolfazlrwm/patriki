# Patriki 0.3.1 — Execution plan (release hardening)

Status: in progress on branch `release/0.3.1-hardening`. This plan is the starting record; the
results are in [PATRIKI_0.3.1_FINAL_RELEASE_REPORT.md](PATRIKI_0.3.1_FINAL_RELEASE_REPORT.md).

0.3.1 is a hardening release. It adds no games or product features. The 30-game catalog, AI,
local multiplayer, offline mode, localization, favorites, settings and statistics must behave
exactly as in 0.3.0.

## 1. Baseline

| Item | Value |
| --- | --- |
| Baseline commit | `24cd15b` (`main`, "docs(release): record the published GitHub release v0.3.0") |
| Previous release | tag `v0.3.0` (annotated) on `af4e734`; GitHub pre-release "Patriki 0.3.0 — Windows Release Candidate" |
| 0.3.0 installers | `patriki_0.3.0_x64-setup.exe` (1,647,655 B, SHA-256 `cc0ce603…0931`), `patriki_0.3.0_x64_en-US.msi` (2,183,168 B, SHA-256 `954c9b56…3e20`), both unsigned, built from `20d60ad` |
| CI on the baseline | CI, Desktop (Windows, macOS, Ubuntu) and Android workflows green on `24cd15b` and `af4e734` |
| Local environment | Windows 11 Pro 10.0.26300 x64, standard (non-elevated) user, WebView2 158.0.4370.61, Node 24.16, pnpm 12.28, PostgreSQL 18 and Redis 8 in Docker |
| Open dependency PRs | Dependabot majors (TypeScript 7, `@types/node` 26) are out of scope and stay unmerged |

## 2. Confirmed issues at the baseline

| ID | Issue | Evidence | Severity |
| --- | --- | --- | --- |
| C-1 | `tools/release/package-windows.ps1` cannot run: it still expects 0.1.0 file names and a `docs/release/SHA256SUMS.txt` that no longer exists | Source inspection | Medium (release tooling) |
| C-2 | Release test scripts hardcode `0.3.0` (`smoke-windows.mjs`, `windows-release.mjs`, `verify-windows-installer.ps1`, `apps/web/e2e/app.spec.ts`), so every version bump breaks them | Source inspection | Low |
| C-3 | Android `versionName` is still `0.1.0` and `versionCode` 1 while the app is 0.3.0 | `apps/mobile/android/app/build.gradle` | Low |
| C-4 | No release workflow: installers are built and uploaded by hand; CI does not checksum or install-test the Windows build | `.github/workflows` | Medium |
| C-5 | CI runs `prisma migrate deploy` only as an e2e prerequisite; there is no schema drift or upgrade check | `.github/workflows/ci.yml` | Medium |
| C-6 | The integration test helper `TRUNCATE`s every user table of whatever `TEST_DATABASE_URL` names; nothing stops it from pointing at a real database | `apps/server/test/helpers.ts` | Medium (data safety, developer machines and CI) |
| C-7 | Intermittent silent NSIS uninstall failure (exit code 2, files left) in 2 of 7 runs of the 0.3.0 qualification | 0.3.0 final report | Unknown — to investigate |

## 3. Untested areas at the baseline

- MSI install, uninstall and upgrade (the MSI is per-machine and needs elevation; the 0.3.0 session was not elevated).
- Upgrade 0.3.0 → next version (only 0.2.0 → 0.3.0 was tested).
- Windows 10, high-DPI scaling above 100 %, a machine without WebView2, an administrator account.
- Code signing (no certificate exists).
- Database upgrade from the 0.3.0 schema with existing records.

## 4. Planned changes

1. Version 0.3.1 everywhere: all workspace `package.json` files, `tauri.conf.json`, `Cargo.toml`,
   the `patriki-desktop` entry of `Cargo.lock`, Android `versionName`/`versionCode`. Add
   `tools/release/check-version.mjs` (`pnpm version:check`, part of `pnpm verify` and CI).
2. Test scripts read the expected version from the Tauri configuration or the web package.
3. Installer reliability: investigate C-7 with repeated install/uninstall cycles; extend
   `verify-windows-installer.ps1` (`-Reinstall`, `-NoLaunch`, user-data preservation check,
   uninstall diagnostics, default upgrade source 0.3.0); test fresh, spaces, non-ASCII, shortcuts,
   registration, upgrade 0.3.0 → 0.3.1 with data, uninstall and reinstall.
4. MSI: inspect properties; attempt install/uninstall/upgrade only with an elevated session the
   owner approves; otherwise record it as blocked.
5. Rewrite `package-windows.ps1` as a version-aware staging script that writes and independently
   re-verifies `SHA256SUMS.txt` and can require valid Authenticode signatures.
6. CI/CD: database job (Prisma validate, fresh migration and 0.3.0 → current upgrade with drift
   check), version check, always-uploaded Playwright report, Windows installer smoke test and
   checksums in the desktop workflow, reusable CI workflow, and a tag-triggered release workflow
   that publishes only a pre-release after all jobs pass. Optional code signing from secrets.
7. Data safety: refuse integration tests against a database whose name does not end in `_test`.
8. Documentation: code-signing setup, production hosting, release notes (EN/FA), READMEs, CI and
   security notes, final report.

## 5. Acceptance criteria

The `v0.3.1` tag and pre-release are created only when all hold:

- All 30 games appear, open and play (browser E2E and packaged-app checks).
- `pnpm verify` passes uncached with the integration services required; Playwright passes.
- `pnpm audit` reports no high or critical vulnerability.
- Prisma validates; fresh and 0.3.0 → 0.3.1 migrations pass with records preserved and no drift.
- The NSIS installer is rebuilt from the final source and passes fresh, path-with-spaces,
  non-ASCII path, shortcut, registration, upgrade-from-0.3.0 (settings and favorites kept),
  uninstall and reinstall checks on this machine.
- The MSI is either actually install/uninstall/upgrade-tested or clearly labelled as not validated.
- SHA-256 checksums are generated and independently verified.
- Version metadata is consistent (`pnpm version:check`, executable version resource).
- Signing status is disclosed (unsigned unless a trusted certificate is configured).
- CI is green on the pull request.
- No known critical or high-severity regression is open.

## 6. Risks and dependencies

| Risk | Mitigation |
| --- | --- |
| MSI tests need administrator rights | Ask the owner for an elevated run; otherwise document as not validated |
| No trusted code-signing certificate | Keep unsigned, disclose SmartScreen behavior, provide the CI hooks and setup guide |
| The release workflow cannot be dry-run before it exists on `main` (GitHub only dispatches workflows from the default branch) | Lint with actionlint; reuse the same scripts that run locally and in the desktop workflow |
| GitHub Actions log download is blocked from this network | Use the check-run and annotation APIs |
| Intermittent NSIS uninstall failure may not reproduce | Keep a bounded retry in the test harness, but log the uninstaller's own message and exit codes |
