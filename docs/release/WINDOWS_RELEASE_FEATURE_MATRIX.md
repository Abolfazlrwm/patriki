# Windows feature and platform matrix

Scope: default **0.1.0 x64** binary unless a row explicitly says account lab or server. Do not advertise network play in the Windows installer. Current run results, including limitations, are in [RELEASE_EVIDENCE.md](RELEASE_EVIDENCE.md).

| Player experience | Status and boundary | Evidence surface |
|---|---|---|
| Startup, first visit, language | Bundled catalog is the welcome screen, no forced account or modal. Detects Persian/English, allows switching immediately and remembers the preference. | Installed WebView startup and restart; browser settings tests |
| Navigation, settings, version, help | Home, settings, game setup/play, About. Version comes from native metadata. About exposes a selectable allowlisted support string; no ticket or download service is implied. Skip link now focuses the main content without changing route. | Windows driver and browser skip-link test |
| Loading, unavailable games, errors | Async game loader, retry, unknown-game error, action rejection and AI fallback; local games remain available without backend. One shipped game, so no fabricated empty catalog. Network indicator is not server readiness. | Browser unknown-game and local tests; source `GameScreen` |
| Four in a Row | Pure TS rules: turn, gravity, full column, four directions, terminal/draw, deterministic replay. Renderer only proposes moves; authority validates. | Engine tests; installed win and full-board draw |
| AI and interaction | Four difficulty levels: bounded depths 1/3/6/9, increasing node budgets, easy includes seeded variation. Worker uses a copied position; legal fallback if AI fails. Not unbeatable or guaranteed to achieve a depth within deadline. | Search tests, browser full game, installed worker response |
| Restart/exit, history | New round, resignation, return to setup/home. Rounds are volatile; leaving, closing or starting again ends the current round. No saved offline match or history screen. | Installed driver and engine tests; warning on home |
| Input and layout | SVG with column buttons, keyboard focus and touch targets, live result/turn announcements, responsive dimensions and reduced-motion styles. Text and focus order follow locale; identifiers remain isolated LTR. | Browser desktop/mobile geometry and keyboard tests; installed key activation. Not a formal screen-reader or low-vision certification. |
| Registered accounts | **Development/test only**: email + password, reset, rotation, revoke-all. Public registration gated. Ordinary Windows installer hides account entry; even direct navigation shows unavailable. Controlled build has a separate native credential boundary. | HTTP, Socket.IO, browser tests and separate native test evidence |
| Account persistence | Only a fixed refresh slot in Windows Credential Manager in the account lab. Explicit Renew session after restart. Password never saved by the app. Logout clears the local slot; network outage can leave a server family live until revoked or expired. | Native round-trip and restart checks; see security review |
| Social/ranked features | No friends, chat, quick match, tournament, rated queue or history UI. Verified server match results are not a finished ranking product. | Structural audit; intentionally absent from catalog/navigation |

## Multiplayer is not one feature

| Mode | Transport and authority | Recovery, limits, duplicates and cleanup | Shipped? |
|---|---|---|---|
| Two on one computer | In-process transport, local `SessionHost`, two human seats | No network timeout/reconnect. Host validates turns and orders events. Disposal on exit; restart creates a new round. | Yes |
| Computer opponent | Same local authority, Web Worker proposes actions | No reconnect; bounded search and validated fallback. Worker/session disposed on exit. Results not rated. | Yes |
| Online rooms | Real NestJS REST rooms + Socket.IO `/play`, Redis Streams adapter, PostgreSQL authoritative action ledger/results | Authenticated rejoin/resync; seat from membership. Durable action-ID uniqueness, ordered commits, replay/retry. Socket leave cleanup and rate limits; no competitive disconnect clock, automatic forfeits, complete room expiry policy or public matchmaking UI. | Server integration only; no desktop room screen |
| LAN | Shared host and client protocol with in-memory test driver | Tested sequencing and retry model, not Wi-Fi discovery, real host lifecycle, firewall traversal or disconnect deadlines on two devices. | No |

## Platform matrix

| Platform | Release status |
|---|---|
| Windows 11 x64 | Only current qualification host; see exact OS build, install evidence and gate verdict in [final report](WINDOWS_RELEASE_FINAL_REPORT.md). |
| Windows 10 x64 | Intended target, not certified by a Windows 11 run. Needs an appropriate clean VM and compatible WebView2. |
| Android, macOS, Linux, iOS | Future targets, not failures of this Windows release. See [deferred environments and tests](POST_RELEASE_ROADMAP.md). |
