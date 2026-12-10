# Patriki 0.3.0 final release report (Windows release candidate)

**Classification: Windows release candidate.** It is suitable for controlled distribution to evaluators. It is **not** public-production ready: the installers are unsigned, no game server or account service is hosted, and the release decisions Q-08, Q-09, Q-11, Q-13 and Q-14 are still open. This report covers the final release-engineering pass on 2026-12-10. Every result comes from a command that was actually run; anything not run is labeled **Not tested** or **Blocked**.

Status labels used below:

- **Verified**: run and passed.
- **Built, not tested**: the artifact exists, but its behavior was not exercised.
- **Not tested**: no test was run.
- **Known issue**: a documented limitation.
- **Blocked**: impossible in this environment, with the reason given.

## Release identity

| Item | Value | Status |
|---|---|---|
| Version | 0.3.0 in the root and every package `package.json`, `tauri.conf.json`, `Cargo.toml` and `Cargo.lock`, the executable's file and product versions, the MSI ProductVersion, the NSIS uninstall registration, and the in-app diagnostics (`patriki 0.3.0`) | Verified |
| Product name | `patriki` (lowercase; this is the approved Phase 1 product name) | Verified in the MSI, the executable and the uninstall entry |
| Publisher | `patriki contributors` (the project's real copyright holder, as stated in NOTICE) | Verified |
| Application identifier | `io.github.abolfazlrwm.patriki` (unchanged, so upgrades and stored data keep working) | Verified |
| MSI upgrade code | `{10535EC2-D7DB-566F-8558-2F5A266C3AD8}`, the same as 0.2.0 | Verified by reading both MSIs |
| Architecture | Windows x64 | Verified |
| Installer descriptions | Now describe the 30-game offline build. The 0.1.0 single-game text was replaced. | Verified in `tauri.conf.json` |

The brief proposed "Patriki" with the publisher "Patriki". The existing name and publisher were kept. Changing the product name would change the install folder, Start menu entry and uninstall key, which would break upgrades from 0.2.0. "patriki contributors" is the accurate legal holder.

## Artifacts

Both artifacts were built with `TURBO_FORCE=true pnpm build:desktop` (38 of 38 tasks uncached) from commit `20d60adf6d9746062f9e269d79d81b9015d51ebd`, with a clean working tree, on 2026-12-10. Commits after it change only documentation and release-test scripts. They are copied into the local folder `release/0.3.0/`, which Git ignores, together with `SHA256SUMS.txt` and the release notes.

| File | Size (bytes) | SHA-256 | Signed |
|---|---|---|---|
| `patriki_0.3.0_x64-setup.exe` (NSIS, per-user) | 1,647,655 | `cc0ce6031986dc1f99fce600b993bcbe97d5d874c68e9757301b58da2efd0931` | No (`NotSigned`) |
| `patriki_0.3.0_x64_en-US.msi` (WiX, per-machine) | 2,183,168 | `954c9b569cff63249339c89cadf055456114bf5aaf0c31816cee40bf72d03e20` | No (`NotSigned`) |

The checksums were computed from the copied files and checked again with a second tool: `Get-FileHash` and `certutil -hashfile` agree. They supersede the hashes in [PATRIKI_0.3.0_REPORT.md](PATRIKI_0.3.0_REPORT.md), because those installers were built before the last Go AI change.

**Latest Go AI change included (Verified):** the packaged frontend contains the new forcing-move rule (`captured>0||…>=6`) in the Go AI chunk. In the upgrade test, the installed app's Go game received a computer reply.

**Packaging fix:** the desktop build now packages a copy of the web build without source maps (`apps/desktop/scripts/prepare-frontend.mjs`). It removed 141 map references, and the build fails if a map is left. The installers shrank from 2,768,505 to 1,647,655 bytes (NSIS) and from 3,293,184 to 2,183,168 bytes (MSI).

**Contents (Verified):** the NSIS installation and the MSI administrative extraction both contain exactly `patriki-desktop.exe`, `LICENSE`, `NOTICE` and `THIRD_PARTY_NOTICES.txt`; NSIS adds `uninstall.exe`. There are no source maps, environment files, test fixtures or debug symbols. A search of the packaged frontend for development database passwords, secret variable names, private keys and GitHub tokens found nothing.

## Installation, upgrade and uninstall tests

All tests ran on Windows 11 Pro 10.0.26300 x64 with WebView2 158.0.4370.61, using `tools/release/verify-windows-installer.ps1`. Each test copy is installed into a new test folder with its own WebView2 profile, so the user's real data is never touched.

| Test | Result |
|---|---|
| NSIS fresh install in a path with spaces (`D:\new Github\patriki\.cache\windows-install-check`), with the Start Menu shortcut (`-Shortcuts`) | **Verified.** Checked: registration (name, version, publisher, location), executable version metadata, installed file list, shortcut target, launch, Persian and English, restart persistence of the language, diagnostics, closed account gate, an 800 × 600 window without clipping, keyboard play with a computer reply, the 30-game catalog with search, 11 games launched (including Go, Hearts, Klondike, Snake and Breakout), win, draw and resignation, local two-player play, offline play, and same-version reinstall |
| NSIS install in a non-ASCII path (`.cache\نصب آزمایشی é`) | **Verified**, with all of the above |
| Upgrade 0.2.0 → 0.3.0 (NSIS, in place, shared profile) | **Verified.** The Persian setting chosen in 0.2.0 survived, 0.3.0 runs with 30 games, a new favorite survived a restart, and the Go AI replied |
| Uninstall (NSIS, silent) | **Verified.** The program, its uninstall registration and the Start Menu shortcut were removed. In 2 of 7 runs the first silent uninstall failed, before the retry was added, and a manual second attempt worked; the 3 runs after that needed no retry. See known issue R-04 |
| Release executable smoke test in the real WebView2 (`smoke-windows.mjs`) | **Verified**, 7 of 7 checks: bundled build, version 0.3.0, capability allowed and refused, direction, account gate, pass-and-play |
| MSI properties and contents | **Verified** with the MSI database and an administrative extraction (`msiexec /a`): ProductName `patriki`, ProductVersion 0.3.0, Manufacturer `patriki contributors`, `ALLUSERS=1` (per machine), and an executable of version 0.3.0 |
| MSI install, launch, uninstall and upgrade | **Blocked**: the MSI installs per machine and needs administrator rights, and this session is not elevated. Status: built, not tested |
| User data after uninstall | **Not tested.** The tests use isolated WebView2 profiles. The data folder is `%LOCALAPPDATA%\io.github.abolfazlrwm.patriki` (confirmed to exist on this PC), and the guide explains how to remove it |

## Windows compatibility

| Item | Status |
|---|---|
| Windows 11 x64 (Pro 10.0.26300) | Verified (tests above) |
| Windows 10 x64 | **Not tested** (no Windows 10 environment) |
| WebView2 present (158.0.4370.61) | Verified |
| WebView2 missing or recovery | **Not tested.** The guidance is in the installation guide |
| Window resizing | Verified (800 × 600, no horizontal clipping). The minimum window size is 360 × 560 by configuration |
| Keyboard and mouse | Verified (keyboard play in Four in a Row; mouse in every test) |
| Persian RTL | Verified (`dir=rtl`, Persian diagnostics) |
| Shutdown and restart | Verified (normal window close, relaunch with persisted settings) |
| High-DPI scaling (125–200 %) | **Not tested** |

## Quality gates (from the release source)

| Check | Command | Result |
|---|---|---|
| Reproducible install | `pnpm install --frozen-lockfile --offline` | Passed |
| Everything in `pnpm verify` | `TEST_REQUIRE_SERVICES=true TURBO_FORCE=true pnpm verify` | **Passed.** Covers formatting, lint (Prisma client generated first), strict TypeScript, 39 of 39 tasks uncached and **397 tests in 37 packages** (64 server tests against PostgreSQL 18 and Redis; game engine, AI legality and two-client multiplayer suites). Also covers dependency rules (573 modules, no violations), licenses (610 packages), translation parity (31 pairs, 996 keys) and the registry (30 games) |
| Production build | `pnpm build` | 39 of 39 tasks passed |
| Browser tests | `pnpm exec playwright test` in `apps/web` with `PATRIKI_PREVIEW_PORT=4517`, `PLAYWRIGHT_CHANNEL=msedge` and `TEST_AUTH_E2E=true` | **35 of 35 passed**, including the live account flow and two-browser online play |
| Security audit | `pnpm audit --registry=https://registry.npmjs.org` | No known vulnerabilities |
| Prisma | `prisma validate`; `prisma migrate status` on `patriki` and `patriki_test` | Valid; both databases up to date |
| Desktop build | `TURBO_FORCE=true pnpm build:desktop` | NSIS and MSI built; Rust release profile; no source maps |

The browser tests ran on port 4517 because another local project uses the default port 4317. That project was left running.

## Signing and security

- **Signing: unsigned.** No code-signing certificate is available (open decision Q-09). Nothing was signed with a test certificate, and no signing material exists in the repository or the artifacts. Windows SmartScreen will warn; the guide explains how to verify the checksum first.
- **Updates:** no auto-updater, update endpoint or update key is configured.
- **Network:** the desktop build has no game server or account endpoint. The account lab is a separate, unpackaged test build.
- **Secrets:** no `.env`, key or certificate files are tracked, and the tracked files contain no tokens.
- **Online authority, sessions and authentication:** unchanged since the 0.3.0 report, and covered by the server suites above.

## Game support (unchanged since the 0.3.0 report)

30 games: 23 with a four-level computer opponent, 24 with local multiplayer, and 17 online through the self-hosted server in the browser build. The [0.3.0 report](PATRIKI_0.3.0_REPORT.md#game-list) has the per-game table.

## Known issues

| # | Issue |
|---|---|
| R-01 | The installers are unsigned, so SmartScreen warns about them (Q-09). |
| R-02 | MSI install, upgrade and uninstall were not tested: they need administrator rights, which this session did not have. |
| R-03 | Windows 10, high-DPI scaling and a PC without WebView2 were not tested. |
| R-04 | In 2 of 7 test runs, a silent uninstall started a few seconds after a reinstall failed on its first attempt: once it left the files with exit code 0, once it returned exit code 2. A second attempt worked both times. The test script now waits and retries, and reports when a retry was needed. The cause is not proven; a file scan of the freshly written executable is suspected. |
| R-05 | The Windows build has no online play or accounts; no server is hosted (Q-08). |
| R-06 | The issues in the [0.3.0 report](PATRIKI_0.3.0_REPORT.md#known-issues) still apply: four-player games and real-time games are not online, Go has no dead-stone phase, and there are no sounds, daily challenges or achievements. |
| R-07 | The Android CI job failed once, on `87c4fe3`, at the APK assembly step; no Android code had changed. It passed on `bec1e90` and on the release commit `af4e734`, so the failure was transient. Android is still a deferred platform. |

## Documentation

- English and Persian release notes: [RELEASE_NOTES_0.3.0.md](RELEASE_NOTES_0.3.0.md) and [RELEASE_NOTES_0.3.0.fa.md](RELEASE_NOTES_0.3.0.fa.md).
- English and Persian installation, upgrade, uninstall and troubleshooting guides: [WINDOWS_INSTALLATION_0.3.0.md](WINDOWS_INSTALLATION_0.3.0.md) and [WINDOWS_INSTALLATION_0.3.0.fa.md](WINDOWS_INSTALLATION_0.3.0.fa.md).
- To build the installers:

```bash
corepack enable
pnpm install --frozen-lockfile
pnpm services:up
TEST_REQUIRE_SERVICES=true pnpm verify
pnpm build:desktop
```

Then check the installers with `powershell -ExecutionPolicy Bypass -File tools/release/verify-windows-installer.ps1` (add `-Shortcuts`, `-Upgrade` or `-Target <folder>` as needed).

## Delivery

The GitHub delivery (pushed commits, the `v0.3.0` tag and the GitHub Release with its assets) is recorded in [the delivery section](#github-delivery) after it is confirmed by GitHub.

### GitHub delivery

Everything below was confirmed through the GitHub API.

| Item | Result |
|---|---|
| Branch | `main` was pushed without force; the remote head was `af4e7346fe7bf15d8fdbe1d391c09e11d0f24dec` when the tag was created |
| CI on `af4e734` | **CI** succeeded. **Desktop (Tauri)** succeeded on Windows, macOS and Ubuntu. **Android (Capacitor)** succeeded |
| Tag | `v0.3.0` is an annotated tag (`7f6563395115ef09749b31d0a6fc01cd5c630d24`) on `af4e734`. It did not exist before |
| Release | [Patriki 0.3.0 — Windows Release Candidate](https://github.com/Abolfazlrwm/patriki/releases/tag/v0.3.0), published 2026-12-10T19:45:13Z and marked as a pre-release |
| Assets | `patriki_0.3.0_x64-setup.exe` (1,647,655 bytes), `patriki_0.3.0_x64_en-US.msi` (2,183,168 bytes) and `SHA256SUMS.txt`. All three were downloaded again from GitHub, and their SHA-256 values match the table above |

This section was added in a documentation commit after the tag. The tag itself points to the release source described in this report.
