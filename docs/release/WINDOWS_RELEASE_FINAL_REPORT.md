# Windows release qualification · patriki 0.1.0

**Final classification: C — Windows Release Candidate for the offline NSIS edition on the tested Windows 11 x64 host.** Not a public release, not certification of all Windows 10/11 environments, and not an account-enabled distribution. The MSI is build-only.

## Exact artifacts and installation evidence

| Installer | Bytes | SHA-256 | Authenticode |
|---|---:|---|---|
| `patriki_0.1.0_x64-setup.exe` | 1,959,341 | `7fe6dfc4941845b9cb27438019e7a46807b37371dd0b1594aa6a2c06e0084357` | NotSigned |
| `patriki_0.1.0_x64_en-US.msi` | 2,490,368 | `d2b5cf24febbb800fa6da26c95bbdadfcdef17d6117d939f268664711526b6e2` | NotSigned |

`pnpm build:desktop` exited 0. On the final bytes the NSIS driver exited 0: clean current-user install with verified publisher/version/notices; actual installed binary launched with a fresh profile outside the source directory; Persian survived a normal process close and reopen; real window resize, keyboard play, AI, win, draw and offline play passed. Same-version reinstall and uninstall passed; executable and registration were removed. No registry cleanup was substituted for the uninstaller. Windows runtime already present; no independent test of missing runtime or a stock Windows 10 machine. The MSI was not installed. No updater or signing credential was created. See [checksum manifest](SHA256SUMS.txt).

![Installed Windows game after a win at the smaller window size](installed-windows-board.png)

## Executive summary and scope

The Windows handoff is an offline-first social board game: one person plays the computer, or two people take turns on the same device. Persian/English, keyboard play, themes, version and copyable diagnostic information are in the same React app. Home no longer advertises unsupported network modes. The skip link keeps users on the current screen. Normal installation starts no service and exposes no account endpoint.

Separate from that distributable, an opt-in native engineering build exercises email/password accounts, Credential Manager, process restart, recovery and revoked sessions with the real NestJS service and a controlled test mail capture. An empty 204 logout response initially appeared as a failure; the UI was fixed and regression-tested in browser and native tests. **This is not public account availability, actual email delivery or secure native transport to a hosted endpoint.** No owner decision was inferred. See [every audited feature and mode](WINDOWS_RELEASE_FEATURE_MATRIX.md), [test evidence by command](RELEASE_EVIDENCE.md) and the [security review](SECURITY_RELEASE_REVIEW.md).

## Product and security findings

- Verified game fundamentals: independent rules tests, per-turn validation, wins in four directions, draw, replay, AI legality and authority parity. Actual installed tests replayed a win and all 42 moves of a draw, restarted, used keyboard/worker AI, resigned and returned home. Frames are not proof of all possible move sequences or solver-optimal play.
- Offline results never feed rankings. Online server authority and real Socket.IO integration are tested separately; there is no client room flow in the installer. LAN transport tests are not evidence of native LAN multiplayer. No automatic match timeout/forfeit or offline history is advertised.
- Native IPC is limited to local navigation and the privileged account operations in the controlled build. The WebView never reads a refresh token. Wrong-password, inactive account, expired session, family replay, duplicate canonical registration without credential replacement, expired/single-use reset, socket rejection and live disconnection are covered by server tests. Native logout clears its slot even if remote revocation cannot be confirmed. No production sender selected.
- Accessibility: tested Persian RTL/English LTR, language persistence, keyboard board input, live status, skip-to-main and actual reduced window dimensions. Theme and reduced-motion support are implemented; Narrator, full 200% Windows scaling, high contrast and an independent Persian editorial pass are not certified. An 800×600 window may scroll vertically; it must not clip columns horizontally.
- Support details expose version, shell, locale and network-presence only; a network-present label is not server readiness. Server requests have independent diagnostic IDs; logs and responses avoid raw request bodies, credentials and driver diagnostics in the reviewed error paths. See [operations and rollback](PRODUCTION_DEPLOYMENT_GUIDE.md).

## Remaining gates

| Priority | Consequence and next action |
|---|---|
| P0 for public accounts | Keep public registration off. Decide email ownership, Q-11, Q-13 and Q-14; approve TLS endpoint and sender, demonstrate inbox delivery, and test recovery after restoring data. Do not distribute the loopback lab build. |
| P1 for external Windows rollout | Sign via an owner-approved process, review native redistribution obligations, test clean supported Windows 10/11 images, missing-runtime installation and real version-to-version upgrade/rollback. No public host, support URL or update feed has been invented. |
| P2 | Manual accessibility/localization pass, confirmation on destructive navigation, game history, broader AI latency sampling; operational load and backup drills before networking. |
| P3 | Android, macOS, Linux and optional iOS are preserved, not release failures. See [required devices, SDKs, signing and test matrix](POST_RELEASE_ROADMAP.md). |

[All decisions Q-02 through Q-18](OPEN_RELEASE_DECISIONS.md) are accounted for, including closed Q-05 and Q-06. The release does not depend on an SMS path.

<!-- cspell:words sokhan -->

## Git and provenance

Started on clean `main` at `2e1b8cc` with 25 commits since `60f5e07`. Implementation commits: `d58a06f` (server), `42a13e1` (product UI) and `5a758c9` (Windows credentials and installer tests). The following documentation/packaging commit carries this report. The exact final HEAD, branch, clean-tree attestation and **all** hashes are written at packaging time into `BUILD_REVISION.txt` inside the handoff archive; a tracked file cannot embed the hash of its own commit. In the checkout use `git log 2e1b8cc..HEAD --oneline` and `git status -sb`. No remote configured, nothing pushed or published, no history rewrite. Work remained in patriki; sokhan was not modified.

## Reproduce the handoff (PowerShell)

Use Node 24, pnpm 12.28.0 via Corepack, the MSVC Rust toolchain, WebView2 and Docker for backend tests. Keep all commands in this repository; don't point tests at a live database. Local installed Edge is the test browser. With no global pnpm shim, enter the project Corepack shim directory in PATH as described in [setup](../SETUP.md).

```powershell
corepack pnpm install --frozen-lockfile
pnpm services:up
$env:DATABASE_URL='postgresql://patriki:patriki-dev-only@127.0.0.1:55418/patriki_test'
pnpm --filter @patriki/server db:migrate
pnpm --filter @patriki/server prisma:validate
$env:TEST_REQUIRE_SERVICES='true'
pnpm verify
pnpm build
$env:TEST_AUTH_E2E='true'; $env:PLAYWRIGHT_CHANNEL='msedge'
pnpm test:e2e
pnpm docs:qa
# Optional web development, separate terminal:
pnpm --filter @patriki/web dev
# Controlled accounts, only with isolated DB and port 3317 free:
pnpm --filter @patriki/desktop exec tauri build --no-bundle --features account-lab
Copy-Item -Force apps/desktop/src-tauri/target/release/patriki-desktop.exe .cache/patriki-account-lab.exe
node apps/desktop/scripts/windows-release.mjs lab
# Build standard installers AFTER the lab executable:
pnpm build:desktop
powershell -NoProfile -File tools/release/verify-windows-installer.ps1
Get-ChildItem apps/desktop/src-tauri/target/release/bundle -Recurse -Include *.msi,*.exe | Get-FileHash -Algorithm SHA256
powershell -NoProfile -File tools/release/package-windows.ps1
```

The handoff packager refuses changed installer bytes. A new build, even with the same version, requires fresh validation and a new checksum manifest. No release tag, remote, feed, signing key or hosting provider is created by these commands.
