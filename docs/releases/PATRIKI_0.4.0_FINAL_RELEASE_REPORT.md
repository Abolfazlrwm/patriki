# Patriki 0.4.0 qualification report

RELEASE_DECISION: READY_FOR_PRERELEASE

## Source and release status

[PR 6](https://github.com/Abolfazlrwm/patriki/pull/6) targets `main` from `release/0.4.0-online-platform`. Starting main: `0fedfacf373b5e0785b4dcff03a5a2ba49ceb353`. The 0.3.1 pre-release still points to `af8e95777cc6ad1e261317f2a22e536322170cdb`. Last tested implementation: `4d87aa0ea71bc280956bc0867d71dcba846c9892`. Pull request builds test GitHub's temporary merge tree; they are **not** published release binaries. The single publishing workflow rebuilds from the exact annotated tag on `main`, verifies all platform manifests, and downloads the public assets for comparison.

All twelve review jobs passed on the named implementation. This decision approves a **pre-release**, not a stable release or a public online service. Publication is complete only after the tagged workflow and anonymous download verification pass. Use the [release page](https://github.com/Abolfazlrwm/patriki/releases/tag/v0.4.0) for the published manifest, never a historical review hash.

## Linux installed-client investigation

The navigation was present and worked. [Independent pointer test and installed pair](https://github.com/Abolfazlrwm/patriki/actions/runs/48793962836/job/150014077090): a click on the rendered **Online play** link in the installed WebKitGTK application opened the HTTPS picker. The accessibility driver had discarded that link because WebKitGTK exposed a `form` role with the `jump` action, not the expected link role. A heading with the same name had no such action. The named origin field was editable and focusable but did not implement the optional editable-text interface. Neither observation was a certificate, backend, window-creation or navigation failure.

The driver now chooses the advertised action by exact label or route and checks actual keyboard focus before typing. The HTTPS origin pin, permissions, authentication and shipped application code were not changed to make the tests pass. The independent pointer check ran in a virtual X desktop, not a human-operated physical Linux session.

[Two installed Debian clients on Ubuntu 22.04](https://github.com/Abolfazlrwm/patriki/actions/runs/49074647213/job/150955726852) passed on `4d87aa0ea71bc280956bc0867d71dcba846c9892`. Each ran the packaged executable on its own X display, D-Bus session and profile. Two independent accounts proved ownership of their separate mailboxes using actual SMTP delivery and authenticated IMAP over TLS. The installed host created two public rooms using the UI. Both installed clients signed in and played two complete Four in a Row matches. The driver compared **all 42 rendered cells on both desktops** with each other and with the legal move sequence at every turn. It did not read the DOM or server state for this comparison. In match two the peer quit normally; the host displayed the disconnect. The peer relaunched, signed in again and recovered the same seat and previously observed board. Both received both server-confirmed results and quit normally. PostgreSQL contained one seven-move result per room, fourteen unique actions in total, two verified owners and no rating writes. Four separate driver regression tests passed.

A [previous attempt](https://github.com/Abolfazlrwm/patriki/actions/runs/48797080428/job/150024969351) reached both operator windows but timed out waiting for one sign-in confirmation. Both mailboxes were verified. That run did not pass. The final driver identifies the newly mapped operator window by process and window ID, checks real keyboard focus and field input, and reports non-secret error categories. It does not retry a failed login until it passes or bypass the login form.

## Validation

| Surface | Evidence and scope |
|---|---|
| Workspace and browser | [CI run](https://github.com/Abolfazlrwm/patriki/actions/runs/49074647219). 422 unit, engine, integration and security tests across 37 workspace package summaries; 37 regular Chromium Playwright tests. The services-required tests use real PostgreSQL and Redis. The real-mail scenario and the native tests below are separate. |
| Authentication and integrity | Rotation and replay revocation, verification expiry, reset, export and deletion, bilateral blocking, room authorization, ordered moves, server-only results, multi-instance delivery and recovery are exercised in CI. No repair weakened a security check or added native permissions for remote content. |
| Private HTTPS operator | Production frontend/API, Socket.IO, PostgreSQL and Redis. Two different mailboxes receive backend-generated mail via TLS SMTP, read using independently authenticated IMAP over TLS. Browser clients complete a public and a ranked Four in a Row game; an illegal column is rejected and a legal command retried with the same ID is stored once. Database: two verified owners, two single results, fourteen distinct actions, no public rating writes and two ranked rating changes. Not an Internet email delivery claim or a hosted public service. |
| Schema and recovery | Fresh schema and upgrades from 0.3.1 and 0.3.0; representative data preserved, no schema drift. Runtime role grants, production readiness, a logical backup and restore into a different test database passed. No guarantee about operator backups. |
| Windows | [Desktop run](https://github.com/Abolfazlrwm/patriki/actions/runs/49074647213): NSIS per-user fresh install, UI, normal close/restart, reinstall, uninstall and 0.3.1 upgrade; includes spaces and Persian paths and preserved settings, favorites and history. Elevated MSI installation, shortcuts, registration, launch, shutdown, uninstall, 0.3.1 upgrade and NSIS folder isolation. Standard-user WebView2 automation uses the runtime-assigned loopback endpoint. Windows 11 also exercised installed NSIS offline gameplay; that earlier local run is not a test of later CI bytes. |
| macOS | Disk image mounted; installed app launched in a native window, completed an offline two-player game and quit normally. Not a hosted online game test or a notarization claim. |
| Linux | Debian package installed and removed on Ubuntu 22.04 x64. Independent installed offline seven-move win and normal window-manager shutdown. See the native pair evidence above for online coverage. AppImage and RPM are built and their checksums verified; neither is separately installed. |
| Android | [Capacitor debug APK](https://github.com/Abolfazlrwm/patriki/actions/runs/49074647204) built. No physical-device test, store release or iOS release. |
| Release hygiene | Frozen install, formatting, lint, strict types, package boundaries, registry, localization, version consistency, WiX template, license checks, dependency audit and documentation QA. All are required; a package build alone does not pass installation qualification. |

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

## What is implemented

The original game engines, rules, AI, offline progress keys and desktop identifier are preserved. The branch adds verified email ownership before login in operator-enabled mode, credential recovery, rotating/revocable sessions, device management, own-data export and password-confirmed deletion. Profiles, handles, friends, bilateral blocks, consent-based presence and owner-only notifications use the existing account model. UI text is provided in Persian and English.

The same authoritative engines now serve code-only, public and invite-only rooms, host controls, ready/start, invitations, room recovery, casual queues and a limited verified-account ranked queue. Only stored legal moves settle results. Glicko-2 writes and verified results share a transaction. A stale or duplicate client command cannot submit a score. Single-seat expiry and mutual abandonment have separate outcomes. Cross-node notices carry sequence hints, not raw private game state. An opt-in spectator of a public Four in a Row board has no seat or action channel. The desktop opens a separate HTTPS-origin-pinned window without native capabilities; Android uses a browser tab. There is no default operator and no hosted service.

**Database:** five additive 0.4.0 migrations extend credentials, social relationships, notifications, room permissions/readiness/expiry, temporary queue tickets and reconnect leases. Existing 0.3.1 games with null leases retain their prior policy. The self-host API role is separate from the migration owner, cannot update migration bookkeeping, and cannot update/delete the verified result and action ledgers. Current credentials/profile are erased on account deletion; pseudonymous audit, rating history and shared results remain. This is not a promise to erase every backup or previously delivered view.

## Earlier failures and evidence

- [Windows hosted failure](https://github.com/Abolfazlrwm/patriki/actions/runs/48744143186/job/149843438159): the high-integrity application opened a window but did not expose the requested runtime endpoint. A standard-user installed application did. The qualifying job uses the correct integrity and checks the real UI, not merely the process. Locally downloaded Windows installers were unsigned; no substitute certificate was used.
- [Earlier Linux failure](https://github.com/Abolfazlrwm/patriki/actions/runs/48780700847/job/149968033376): the two installed processes timed out at **Online play** despite successful offline play and mail delivery. [Prior review report](https://github.com/Abolfazlrwm/patriki/blob/c090d749da82b9f1cd7ec62d5618a56736cecfa7/docs/releases/PATRIKI_0.4.0_FINAL_RELEASE_REPORT.md) retains the failed runs, earlier fixes, measured load and historical review hashes. Those hashes are not release checksums.

## Installation and limits

Windows x64: verify the applicable SHA-256, then use NSIS for a per-user installation or MSI with administrator privileges for a per-machine installation. Close Patriki and stay with the same installer family for upgrades. Do not remove user data, disable SmartScreen or disable TLS checks. An unsigned installer can produce an unknown-publisher warning. On Linux, the tested installation path is the Debian package with its WebKitGTK dependencies. On macOS, install the application from the disk image. See the [English instructions](RELEASE_NOTES_0.4.0.md) and [Persian instructions](RELEASE_NOTES_0.4.0.fa.md).

No public operator is hosted. Offline play needs no account. For online play, use a trusted operator's HTTPS origin and verified email accounts. External email delivery, physical Android, Windows 10, mixed/high DPI and recovery without WebView2 were not validated. A dedicated human Linux desktop session was not available. Registration stays disabled by default; operators are responsible for mail, retention, moderation, proxy configuration and backups. See the [deployment guide](../deployment/PRODUCTION_DEPLOYMENT.md) and [security guidance](../security/SECURITY.md).
