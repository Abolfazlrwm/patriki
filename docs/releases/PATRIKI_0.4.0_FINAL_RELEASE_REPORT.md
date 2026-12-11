# Patriki 0.4.0 qualification report

RELEASE_DECISION: HOLD

No 0.4.0 tag, merge or public release exists at this qualification decision. Review branch: `release/0.4.0-online-platform`, [PR 6](https://github.com/Abolfazlrwm/patriki/pull/6). Starting main: `0fedfacf373b5e0785b4dcff03a5a2ba49ceb353`. The verified 0.3.1 pre-release tag points to `af8e95777cc6ad1e261317f2a22e536322170cdb`. Historical releases remain untouched.

## Final blocker-resolution decision (2026-12-11)

**HOLD — not approved for pre-release.** This section supersedes the earlier Windows-blocker decision retained below for provenance. PR #6 is open. The checked implementation head is `883dca6535843cb137ed84cd1662eb700ba57987`. Remote `main` remains `0fedfacf373b5e0785b4dcff03a5a2ba49ceb353`. There is no `v0.4.0` release tag, public release URL or public asset download to verify. Exact merged-source qualification has therefore not been performed.

### Current results

- **11 of 12 CI jobs passed.** The failing job is the [installed Linux native pair](https://github.com/Abolfazlrwm/patriki/actions/runs/48780700847/job/149968033376). The package installed, the offline seven-move game and normal shutdown passed, both verification mails were consumed through independent authenticated IMAP over TLS clients, and the server created the public room. Both native processes were identified. Both stopped at `control Online play` before the operator window, sign-in or match. Changing caption/route matching did not resolve that observation. This does not prove whether the underlying issue is the navigation surface or its accessibility driver. No browser result has been substituted for this gate.
- **Windows WebView2 blocker resolved.** [Windows CI](https://github.com/Abolfazlrwm/patriki/actions/runs/48780700847/job/149968033189) measured a high-integrity control with a real window/renderer but no requested debug port or listener. The standard-user installed application received the runtime argument, bound the loopback endpoint, and became ready in 944 ms in this run. The harness uses a fresh runtime-assigned port and browser identity, not a longer timeout. NSIS fresh install/reinstall, launch, UI, settings and 0.3.1 upgrade passed. The elevated MSI suite finished with zero failures, including uninstall, upgrade, shortcuts, stale location and coexistence. The Windows 11 workstation separately passed installed NSIS gameplay, restart and cleanup at normal integrity. No global debug policy, TLS exception or UAC bypass was added.
- **Real isolated email and multiplayer passed in browsers.** [Production stack qualification](https://github.com/Abolfazlrwm/patriki/actions/runs/48780700895/job/149968034201) ran the production frontend/API, PostgreSQL, Redis and Socket.IO behind certificate-validated HTTPS. Postfix delivered two backend-generated verification emails; each separate read-only Dovecot IMAP over TLS client authenticated to its own mailbox. Unverified login was refused. Both users verified and signed in, created/joined a public room, started Four in a Row, saw identical boards and the verified result, and recovered the same seat/state after a client disconnect in a ranked game. An invalid column was rejected; retrying the same valid action produced the same acknowledgement but only one stored move. Database proof: two verified owners, two single server-confirmed results, fourteen distinct actions, zero public-room rating writes and two ranked rating writes. This was actual SMTP/IMAP over TLS delivery within a private operator, not an in-memory adapter, mail catcher or lookup of codes in the database. No public service was deployed. External operator credentials were not supplied: real Internet inbox delivery remains a manual operator check.
- **Other validation.** [422 unit/integration tests in 37 workspace packages](https://github.com/Abolfazlrwm/patriki/actions/runs/48780700895/job/149968034198) and [37 standard Playwright tests](https://github.com/Abolfazlrwm/patriki/actions/runs/48780700895/job/149968034081) passed, in addition to the isolated HTTPS scenario. Refresh rotation/reuse revocation, verification expiry, recovery/reset, export/erasure, bilateral blocking, server-side room permissions, ordered results, restart recovery and multi-instance synchronization are covered by the real-services suites. Formatting, lint, strict types, boundaries, i18n, version consistency, licenses, audit and documentation checks passed. Fresh migration and upgrades from 0.3.1 and 0.3.0 passed. The production role/readiness and fixture backup/restore checks passed. No production recovery or scale guarantee is inferred.
- **Platform distinctions.** Windows 11 and the hosted Windows environment exercised installed binaries; the latter exercised both installer families. macOS installed the app from the validated DMG, presented a native window, played an offline match and quit normally. Linux installed the Debian package, played offline and exited normally; installed-native *online* play remains unqualified. Android produced a debug APK, not a physical-device qualification. Windows 10, Windows without WebView2, physical Android, installed AppImage/RPM behavior and iOS were not demonstrated.

### Available artifacts for the checked implementation

Three candidate files from [Actions run 48780700847](https://github.com/Abolfazlrwm/patriki/actions/runs/48780700847) were downloaded, matched to the GitHub archive digests and checked with both Python and Windows `certutil`. These are review artifacts, not published releases. The failed Linux job did not upload its bundles; older Linux files have not been substituted.

| Review file | Bytes | SHA-256 |
|---|---:|---|
| `patriki_0.4.0_aarch64.dmg` | 2,083,322 | `554b2f8a6358db0116ea82cf927ad8c877fd9d89f234a6ab2bb1703e02b20024` |
| `patriki_0.4.0_x64-setup.exe` | 1,662,291 | `4059cd1eca00a263d8380a86b67a005023a606f7ff594e30117ff62239d577b1` |
| `patriki_0.4.0_x64_en-US.msi` | 2,199,552 | `1ea1655f14f8b5cd7a90a69c536f588c35d022fcf2a3446ef36de7a319160df7` |

Local review manifest SHA-256: `21f8b9fbf8e6d0c4fb7f9d7dd529ba506347c22cbc68c8fec90a4fb2e9336184`. No public `v0.4.0` download verification applies.

### What must happen before merging or tagging

Inspect the accessible link/route and real post-navigation state of each installed Linux main window on the same isolated display. Preserve the native origin picker, real operator window, authentication, verified-seat recovery, game result and database assertions. Obtain a passing required job on the reviewed source (or equivalent expressly approved isolated interactive CI infrastructure); do not skip the check. If operator-hosted Internet delivery is in scope, supply an approved SMTP sender and two independently accessible test inboxes privately, not in source or PR comments. Only after mandatory gates pass may PR #6 be merged, the exact merged source built/verified and its annotated tag pushed to the single pre-release publisher. No stable release or historical release change is authorized here.

**Artifact scope:** the older independently downloaded review hashes below are historical and are not hashes of `883dca6535843cb137ed84cd1662eb700ba57987`. A complete verified release set for the current commit is not claimed: the Linux job stopped before completing its native qualification and artifact stage. Do not mix that earlier bundle set with current successful platform outputs or reuse earlier hashes in a release manifest.

## Scope

See [English notes](RELEASE_NOTES_0.4.0.md), [Persian notes](RELEASE_NOTES_0.4.0.fa.md), [security](../security/SECURITY.md) and [deployment](../deployment/PRODUCTION_DEPLOYMENT.md). No paid deployment or signing operation was requested or performed. 0.4.0 is self-hostable, not publicly hosted.

| Game ID | Offline AI | Same-device multiplayer | Online |
|---|---|---|---|
| backgammon | Yes | Yes | Yes |
| battleship | Yes | Yes | Yes |
| breakout | No | No | No |
| checkers | Yes | Yes | Yes |
| chess | Yes | Yes | Yes |
| connect-four | Yes | Yes | Yes |
| crazy-eights | Yes | Yes | No |
| dominoes | Yes | Yes | Yes |
| dots-and-boxes | Yes | Yes | Yes |
| freecell | No | No | No |
| go | Yes | Yes | Yes |
| gomoku | Yes | Yes | Yes |
| hangman | No | Yes | No |
| hearts | Yes | Yes | No |
| hex | Yes | Yes | Yes |
| klondike | No | No | No |
| ludo | Yes | Yes | No |
| mancala | Yes | Yes | Yes |
| mastermind | Yes | Yes | Yes |
| memory-match | Yes | Yes | No |
| merge-2048 | No | No | No |
| minesweeper | No | No | No |
| nim | Yes | Yes | Yes |
| quoridor | Yes | Yes | Yes |
| reversi | Yes | Yes | Yes |
| rock-paper-scissors | Yes | Yes | Yes |
| snake | Yes | Yes | No |
| sudoku | No | No | No |
| tic-tac-toe | Yes | Yes | Yes |
| tron | Yes | Yes | No |

30 games, 23 AI, 24 local multiplayer, 17 online. Ranked matchmaking and consensual spectators are limited independently to Four in a Row. No changes to engine rules or AI packages other than package version metadata.

## Historical qualification: decision and source identity

**NOT READY — BLOCKERS REMAIN.** The implementation is on the review branch, not on `main`. The required Windows desktop job failed. Local installation success is not a waiver for a failed required job. Do not merge, tag or publish this candidate. The public release API returned 404 for `v0.4.0`; the remote has no such tag. There is no public 0.4.0 release URL or published-asset verification.

| Identity | Value |
|---|---|
| Repository and PR | [GitHub repository](https://github.com/Abolfazlrwm/patriki), [draft PR 6](https://github.com/Abolfazlrwm/patriki/pull/6) into `main` |
| Starting and unchanged main | `0fedfacf373b5e0785b4dcff03a5a2ba49ceb353` |
| Previous pre-release | `v0.3.1` still resolves to `af8e95777cc6ad1e261317f2a22e536322170cdb` |
| Qualified PR source | `5c89507fa7f1666f8cdd2f5ecdc8bff804af9fc2` |
| Actual CI bundle checkout | `d15ac06449d338716c9c57fc1be9898e4117b026`, the GitHub PR test merge, **not** a merge into main. All three platforms logged this checkout; its Git tree equals the qualified PR head. |
| Evidence follow-up | This report and the bilingual notes are documentation. Their containing commit is not the source of the installers. |

## What is implemented

The original game engines, rules, AI, offline progress keys and desktop identifier are preserved. The branch adds verified email ownership before login in operator-enabled mode, credential recovery, rotating/revocable sessions, device management, own-data export and password-confirmed deletion. Profiles, handles, friends, bilateral blocks, consent-based presence and owner-only notifications use the existing account model. UI text is provided in Persian and English.

The same authoritative engines now serve code-only, public and invite-only rooms, host controls, ready/start, invitations, room recovery, casual queues and a limited verified-account ranked queue. Only stored legal moves settle results. Glicko-2 writes and verified results share a transaction. A stale or duplicate client command cannot submit a score. Single-seat expiry and mutual abandonment have separate outcomes. Cross-node notices carry sequence hints, not raw private game state. An opt-in spectator of a public Four in a Row board has no seat or action channel. The desktop opens a separate HTTPS-origin-pinned window without native capabilities; Android uses a browser tab. There is no default operator and no hosted service.

**Database:** five additive 0.4.0 migrations extend credentials, social relationships, notifications, room permissions/readiness/expiry, temporary queue tickets and reconnect leases. Existing 0.3.1 games with null leases retain their prior policy. The self-host API role is separate from the migration owner, cannot update migration bookkeeping, and cannot update/delete the verified result and action ledgers. Current credentials/profile are erased on account deletion; pseudonymous audit, rating history and shared results remain. This is not a promise to erase every backup or previously delivered view.

## Verification evidence

| Check | Actual result on qualified source or stated environment |
|---|---|
| Frozen install, format, lint, TypeScript, boundaries, localization and versions | CI passed. `pnpm install --frozen-lockfile`, `pnpm format:check`, `pnpm lint`, `pnpm typecheck`, `pnpm deps:check`, `pnpm i18n:check`, `pnpm registry:check`, `pnpm version:check`, `pnpm installer:check`. Version checker covered 47 declarations. |
| Unit, engine, integration and security regressions | [422 tests passed across 37 Vitest package summaries](https://github.com/Abolfazlrwm/patriki/actions/runs/48744143205/job/149843437947) with `pnpm run test` and `TEST_REQUIRE_SERVICES=true`. Real PostgreSQL and Redis; includes account verification/rotation, privacy/erasure, spectator consent, all 17 online games, ranked settlement and cross-node delivery. |
| Browser | [37 Chromium Playwright tests passed in 35.1 seconds](https://github.com/Abolfazlrwm/patriki/actions/runs/48744143205/job/149843438395) against a production frontend build and live test API. Includes two independent accounts, public room, viewer, ready/start and casual queue. Traces are off for tests handling credentials. |
| Schema and data | Prisma validation, fresh deploy and upgrades from both `v0.3.0` and `v0.3.1` passed in CI. Local `pnpm --filter @patriki/server db:check-migrations --from v0.3.1` also passed: no schema drift and the representative account, profile, session, room, membership and catalog rows survived. |
| Deployment and recovery | [Disposable Compose smoke and logical restore passed](https://github.com/Abolfazlrwm/patriki/actions/runs/48744143205/job/149843437556). Runtime API readiness checked PostgreSQL/Redis, site served the real catalog and frontend, role grants were checked, and a custom-format dump was restored to a distinct DB with comparison of a fixture profile, catalog and migration counts. No guarantee about an operator’s backup system. |
| Normal load, not a capacity guarantee | Two local authority instances, 16 completed games, four concurrent, 352 acknowledged/stored actions, 16 verified results, no gaps/duplicate IDs. CI: 10.1 seconds, 35 actions/s, acknowledgement p50 6 ms, p95 85 ms, p99 134 ms. Windows development machine: 13.4 seconds, p95 94 ms. Not a WAN, adversarial or sustained-load test. |
| Production builds and provenance | Web, server, [macOS](https://github.com/Abolfazlrwm/patriki/actions/runs/48744143186/job/149843437669), [Ubuntu](https://github.com/Abolfazlrwm/patriki/actions/runs/48744143186/job/149843438330) and [Android debug APK](https://github.com/Abolfazlrwm/patriki/actions/runs/48744143227/job/149843437365) built. Windows produced both installers. License checks, dependency audit and documentation QA passed. APK build is not physical-device testing or an Android store release. |
| Windows hosted qualification | [Required job **failed**](https://github.com/Abolfazlrwm/patriki/actions/runs/48744143186/job/149843438159). The runner reported Evergreen WebView2 `158.0.4370.45`. The installed process stayed alive, but the isolated loopback WebView2 test endpoint did not become ready. It failed on the fresh candidate and again while preparing the published 0.3.1 NSIS baseline for upgrade. The cause is not proven. |

### Actual Windows installer tests

- **Windows 11 x64, downloaded CI NSIS bytes listed below:** fresh per-user install and reinstall **passed** (11 driver assertions); clean 0.3.1-to-0.4.0 upgrade **passed** (8 driver assertions). Used isolated WebView profiles, paths with spaces and Persian characters, the actual Start Menu link and executable metadata. Persian/English, persisted language, Hex favorite, Tic-Tac-Toe history, Go AI, local play, offline play, restart and uninstall were checked. The remaining files at installation were the program, uninstaller and notices only. On completion, zero Patriki registrations/processes remained and a separate registry read matched the original NSIS location value and type. This is not proof of a live native online match.
- **GitHub hosted Windows, downloaded candidate MSI:** the actual source file staged by the job was installed per machine, launched, normally closed and uninstalled; upgraded from the checksum-verified 0.3.1 MSI; tested registration, shortcuts, NSIS coexistence and stale NSIS location handling. **76 passing MSI assertions, zero failures**; all 9 logged MSI install/uninstall invocations exited 0. MSI success is independent of the subsequent NSIS upgrade-stage UI failure. The downloaded MSI’s `ProductVersion` is `0.4.0`; the 0.3.1 and 0.4.0 `UpgradeCode` is `{10535EC2-D7DB-566F-8558-2F5A266C3AD8}`. Product is `patriki`, manufacturer `patriki contributors`. Local downloaded MSI was inspected; no separate elevated Windows 11 installation of those bytes is claimed.
- **Signing:** downloaded Windows installer signatures both returned `NotSigned`. No configured `WINDOWS_CERTIFICATE` or `WINDOWS_CERTIFICATE_PASSWORD` secret name was found in the repository or release environment. No substitute certificate was generated. Windows may display a SmartScreen/unknown-publisher warning; a checksum is not a publisher signature.

## Downloaded review artifacts (not release assets)

Downloaded from [desktop Actions run 48744143186](https://github.com/Abolfazlrwm/patriki/actions/runs/48744143186), associated with the checked PR head above. Each archive was required to contain exactly the current-version products for that platform and its checksum manifest. File bytes were checked with Python `hashlib` and Windows `certutil`; the Windows installer metadata/signatures were inspected separately. An initial archive transfer timed out; the subsequent complete downloads succeeded. The consolidated local review kit is `release/0.4.0-review/` (gitignored). These checks do **not** assert publication or an anonymous public release download.

| Review installer | Bytes | SHA-256 |
|---|---:|---|
| `patriki-0.4.0-1.x86_64.rpm` | 2,113,954 | `9f1a5b0863f9834d49efcfb102171e9fccddb22fdf59ec6bc456ab240f00383f` |
| `patriki_0.4.0_aarch64.dmg` | 2,083,325 | `1c1f4a954bb54e9f865c0423bbc4e3f64338a9c577f30191714d0a84b56e6fe5` |
| `patriki_0.4.0_amd64.AppImage` | 80,644,600 | `0612e5ab8d3bea1445e18469fdf801671517bb8a4e11c96ffcd9645616ec8e8d` |
| `patriki_0.4.0_amd64.deb` | 2,109,364 | `168d75af82cd914b6ff67aefb50a04e9bf01a285114e51591d3c4b4402af38c2` |
| `patriki_0.4.0_x64-setup.exe` | 1,661,743 | `43509bcef36c51bc0798a08ecd513ea39636af30963a9d36e81e9921950a145c` |
| `patriki_0.4.0_x64_en-US.msi` | 2,199,552 | `57cf9e93342bb46c09762baa8ca109717c834c3b5d908af6978c8720620e1f65` |

Combined `SHA256SUMS.txt` SHA-256: `61fc5d9ff064693a70848fd5e7d6ef89dafe9be04316c275e8041eed1715a36f`. Linux and macOS packages were built and their bytes verified; they were not installed on those operating systems. Do not reuse these digests for a later build from main.

## Failures resolved or retained

Fixed queue foreign-key drift, Redis ACL ownership when dropping privileges, per-device account export scope, a room-browser effect lint issue, the controller import cycle, locale/consent test selectors, strict test typing and a startup-readiness race. An Android dependency download returned HTTP 429 on an earlier run; the subsequent debug build passed. A local parallel verification run failed while both project data containers were stopped: services-required tests failed, not skipped. The containers were restarted without dropping volumes and the uncached serial workspace test run completed. Earlier browser runs failed before the locale and consent fixes. The numbers above are from the named successful suite jobs, not those failed attempts.

The earlier native bundle wildcard also selected cached old installers and bundler tooling. The workflow now moves cached bundle output aside and stages an exact version/architecture filename allowlist; the publisher independently rejects extra files. A read-only registry-handle restore attempt failed during local testing. Restoration was completed via the scoped writable handle and verified by reread. WSH reported a lossy ANSI shortcut string for a Persian path; the Windows shell Unicode target resolved to the exact existing executable and the full upgrade test then passed. The outstanding hosted Windows UI failure was **not skipped, ignored or marked successful**.

## Installation, remaining risks and owner action

1. For controlled review on Windows x64, verify the downloaded installer against this build’s manifest. Use NSIS for the current user or MSI with administrator privileges for a per-machine install. Close the app before upgrading and stay with the existing installer family; do not delete application data. Install Evergreen WebView2 if missing; do not disable SmartScreen or TLS verification. Uninstall using Windows Installed apps. See the [English instructions](RELEASE_NOTES_0.4.0.md) or [Persian instructions](RELEASE_NOTES_0.4.0.fa.md).
2. Local/offline play requires no account. Online evaluation needs a real Patriki site, API and socket on a trusted HTTPS origin. Follow the [deployment guide](../deployment/PRODUCTION_DEPLOYMENT.md); supply operator-controlled secrets and a configured sender. Prove inbox receipt before opening registration. No domain, public server, paid service or signing certificate has been purchased or deployed.
3. **Blocking CI action:** diagnose the missing WebView2 automation endpoint on the hosted runner, or provide an owner-approved isolated interactive Windows CI environment that runs the same fresh/upgrade UI assertions on the intended bytes. Verify the complete Windows job passes; local success does not override it. Also exercise two installed native clients against a trusted TLS test operator, including verification mail, join, move, disconnect and recovery. Do not install an unapproved trust root on a user machine.
4. **Not verified:** live delivery to an operator-owned mailbox, physical Android runtime, iOS, installed macOS/Linux behavior, Windows 10, mixed/high DPI and recovery with WebView2 absent. Confirm retention, age/consent, moderation, proxy trust, mail and backup operations before any public service. Registration stays disabled by default.
5. Only after all mandatory checks pass: qualify the merged main commit, create its **annotated** tag and let the single release workflow publish a **pre-release**, never latest stable. The workflow must download and verify the published bytes. That tag, merge, release and public download have **not** happened here.
