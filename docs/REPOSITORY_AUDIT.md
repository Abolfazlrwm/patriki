# Repository Audit — PlotaGame

| | |
|---|---|
| **Repository** | <https://github.com/AMiR-Mofateh/PlotaGame> |
| **Audited commit** | `259395da766bb49d1a25b2c7fe181aa568d02c17` (branch `ui-development`, the default branch; commit date 2026-12-10T00:10:01+03:30, message "Plota 2.2.0: UNO for up to eight players, online tables, better playing cards") |
| **Audit date** | 2026-12-09 (UTC) |
| **Method** | Full clone (`git clone --filter=blob:none`), source reading, static counts, GitHub REST API (metadata, releases, workflow runs). The project was **not built locally** (no Qt toolchain on the audit machine); build health is taken from GitHub Actions results. |
| **Auditor role** | patriki Phase 0 (architecture and technical lead) |

> **Label legend:** **Verified** = confirmed from source, API or official documentation (source cited) · **Recommended** = patriki recommendation · **Assumption** = not verified · **Open Question** = needs a user decision · **Risk** = identified risk.
>
> **Important:** The repository is actively changing. Its HEAD moved about 14 minutes before this audit started, and the v2.2.0 release workflow was still queued. All findings refer to the commit above.

---

## 1. Executive summary

PlotaGame ("Plota") is a mature, well-engineered **C++20 / Qt 6 Widgets desktop game hub**. It has 11 games, strong AI, local accounts with Elo ratings, an authoritative TCP game server usable on LAN, Persian/English UI with RTL, a test suite and a three-OS release pipeline.

For patriki it is a **high-quality behavioral reference, not a code source**:

1. **Verified:** The repository has **no license file**. The GitHub API reports `license: null`, and only `THIRD_PARTY_NOTICES.md` exists, covering Qt, MinGW and Vazirmatn. By default this means *all rights reserved*: patriki may not copy, translate or adapt its code or assets without written permission from the authors. See [LICENSE_AUDIT.md](LICENSE_AUDIT.md).
2. **Verified:** The rule engines are separated from the UI, but they still depend on Qt types (`QString`, `QChar`, `QJsonObject`; `QObject`/`QTimer` in `UnoDirector`). They cannot be compiled to WebAssembly or linked into a TypeScript application without refactoring, and the confirmed patriki stack (React/TypeScript client, NestJS server) cannot host Qt code.
3. **Recommended:** patriki will **re-implement all game rules in TypeScript** in a single shared engine package per game, used by the server, the LAN host and offline play. PlotaGame is used only as a *behavioral and architectural reference*: ideas, public algorithms and public test vectors such as chess perft counts. If the authors grant a license, its engines could additionally serve as a line-by-line porting reference (Open Question Q-02).
4. **Verified:** The networking, account and rating systems are designed for a trusted single machine or LAN. There is no authentication on the wire, no TLS, ratings are self-reported, and there is no reconnection. None of it can be reused for patriki's internet-facing online mode, which needs server-verified identity and ratings.

---

## 2. Overall architecture (Verified)

Source: `README.md` (Architecture section), `CMakeLists.txt`, `src/core/CMakeLists.txt`, `src/app/CMakeLists.txt`, `src/server/CMakeLists.txt`.

```mermaid
flowchart TB
    subgraph core["plota_core (static library, Qt Core + Network)"]
        rules["Rule engines (value types)"]
        search["Search.h generic alpha-beta"]
        accounts["UserStore (users.json)"]
        server["GameServer (TCP, rooms, clocks)"]
        client["GameClient"]
        lan["LanBrowser (UDP discovery)"]
        search --> rules
        server --> rules
    end
    subgraph ui["plota_ui (Qt Widgets)"]
        session["GameSession (turns, AI thread, clocks, undo)"]
        views["Animated board / card views"]
        pages["Pages and overlays"]
        audio["Synthesized audio"]
        views --> session
        pages --> session
        session --> rules
        session --> search
    end
    app["PlotaGame executable"] --> ui
    headless["plota-server executable"] --> server
    pages --> client
    pages --> accounts
    client <-->|"JSON lines over TCP 45454"| server
```

- **Verified:** `plota_core` links only `Qt6::Core` and `Qt6::Network` (`src/core/CMakeLists.txt`). It has no GUI dependency, so rules, AI, accounts and networking are cleanly separated from the Widgets UI.
- **Verified:** The same `GameServer` class runs inside the desktop app ("Host a game server") and as the headless `plota-server` executable (`src/server/main.cpp`).
- **Verified:** Size by static line count: core 9,474 lines (of which game engines 5,993 and networking 1,754), UI 22,184 lines, tests 3,080 lines.

## 3. Repository structure (Verified)

```text
PlotaGame/
├── CMakeLists.txt              root project (C++20, Qt >= 6.5, option PLOTA_BUILD_TESTS)
├── src/core/                   plota_core: GameTypes.h, IGame.h, Search.h, GameInfo.*,
│   ├── games/                  11 engines (Chess, Checkers, ConnectFour, DotsAndBoxes, Gomoku,
│   │                           Mancala, Minesweeper, Othello, Spades, TicTacToe, Uno + UnoDirector)
│   ├── accounts/UserStore.*    local accounts, PBKDF2, Elo, history
│   └── net/                    Protocol, GameServer, GameClient, LanDiscovery
├── src/app/                    Qt Widgets application (pages, overlays, widgets, audio, cards, game views)
├── src/server/main.cpp         headless dedicated server
├── tests/                      11 Qt Test suites + app smoke test registration
├── translations/plota_fa.ts    Persian translation (Qt Linguist)
├── assets/                     Vazirmatn TTFs + OFL.txt, icons, installer bitmaps, .desktop file
├── installer/windows/Plota.iss Inno Setup script
├── scripts/deploy-windows.ps1  windeployqt packaging + self-test
├── docs/                       PROTOCOL.md, release notes, 32 screenshots
└── .github/workflows/build.yml CI + release
```

- **Verified:** There are 208 tracked files. Branches: `ui-development` (default, 19 commits), `ci/release-check` (same HEAD), `main` (2026-02-18, "Add installer"), `Server` (2026-02-18, original Qt `.pro` server) and `master` (2026-01-07, initial commit). Tags: `v2.0.0`, `v2.1.0`, `v2.1.1`, `v2.2.0`.
- **Verified:** The README states that version 2.0 was a complete rewrite of a university "Advanced Programming" project by AmirMohammad Mofateh (client) and Mahdi Habibi (server). The original code is preserved in the history (`ui-development` up to `e17f876`, and the `Server` branch).

## 4. Programming languages (Verified)

GitHub languages API (bytes): C++ 978,480 · CMake 7,289 · PowerShell 3,271 · Inno Setup 2,298. In addition, the translation catalog (`plota_fa.ts`) is Qt Linguist XML.

## 5. Build system (Verified)

- CMake ≥ 3.21, Ninja and C++20 (`CMAKE_CXX_STANDARD 20`). Supported compilers per README: MinGW 13, MSVC 2022, GCC 11+ and Clang 14+.
- Qt ≥ 6.5 with the Core, Gui, Widgets, Network and LinguistTools modules (Test for the unit tests). CI pins Qt **6.8.3** (`build.yml` `env.QT_VERSION`).
- MSVC flags `/utf-8 /W3 /permissive-`; GCC/Clang flags `-Wall -Wextra`.
- **Verified (search of every CMake file, CI workflow, script and document at the pinned commit):** no sanitizer, coverage or static-analysis builds are configured (no matches for `-fsanitize`, coverage tools, `clang-tidy`, `cppcheck` or CodeQL).

## 6. UI framework (Verified)

- Qt 6 Widgets with custom painting and animation (`src/app/widgets`, `src/app/game/boards/*View.cpp`), a custom dark theme (`Theme.cpp`), overlays and pages.
- Audio is **synthesized in code** (`src/app/audio`: DSP, mixer, generative music). No audio files are shipped, which avoids audio licensing entirely.
- Chess pieces are drawn from glyphs of fonts installed on the system (`THIRD_PARTY_NOTICES.md`), so no piece artwork is bundled.
- **Not reusable:** The UI is Qt Widgets and patriki's UI is React. Visual design and assets are covered by the missing license.

## 7. Game engines and rules (Verified)

Source: `src/core/GameTypes.h`, `src/core/IGame.h`, `src/core/games/*`, `README.md`.

| Engine | Lines (h+cpp) | Notes |
|---|---:|---|
| ConnectFour | 245 | 7×6 bitboards; `Move.to` = column |
| Chess | 958 | Full FIDE rules incl. castling, en passant, promotion, threefold repetition, fifty-move rule, insufficient material; SAN; FEN; perft |
| Othello | 269 | Bitboards, automatic passes |
| Checkers | 364 | English draughts, mandatory captures, multi-jumps, no-progress draw |
| Gomoku | 300 | 15×15 freestyle |
| DotsAndBoxes | 407 | 5×5 boxes, extra turn on completion |
| Mancala | 231 | Kalah 6×4 |
| TicTacToe | 159 | — |
| Minesweeper | 697 | No-guess board generation via a logic solver, which also powers hints |
| Spades | 923 | Four-player partnerships, Nil bids, bags; hidden hands |
| Uno (+ UnoDirector) | 1,134 | 2–8 players, hidden hands, server-side director with timers |

Design characteristics (Verified):

- Each two-player board game is a **small value type** with `generate / play / status / evaluate / hash`. The type-erased `IGame` interface (`IGame.h`) plus the `GameAdapter<G>` template expose the engines to the UI, the server and replays. The README states the server "re-uses the exact same rules to validate moves".
- `Move { int16 from; int16 to; int16 flag; }` (`GameTypes.h` L37) is a compact, game-agnostic move encoding with the wire form `"from:to:flag"`. `MoveList` is a fixed array of 256 moves, so no allocations occur during search.
- The numeric values of the `GameKind` enum are part of the save format and the protocol ("only append new entries", `GameTypes.h` L13–28). This is an implicit versioning rule.
- **Gap:** There is no explicit engine version or state-serialization version. Replays store encoded move lists (`MatchRecord.moves`) and depend on the rules never changing.
- **Gap:** There is **no Backgammon** and **no Draw & Guess**, so two of patriki's four initial games have no reference here.
- **Verified:** The engines use Qt types (`QString`/`QChar` in all board engines for notation and end reasons, `QJsonObject` in `Uno`, `QObject`/`QTimer` in `UnoDirector`). Compiling them to WebAssembly would need Qt for WebAssembly or a refactor to the standard library.

## 8. AI implementations (Verified)

Source: `src/core/Search.h`, `src/core/games/*.cpp` (`think` functions), `README.md`.

- **Generic searcher** (`Search.h`, 413 lines): negamax alpha-beta with iterative deepening, a transposition table (`2^ttBits` entries), killer moves and quiescence search for chess-like games. Games in which a player may move several times in a row (Dots & Boxes, Mancala, Checkers multi-jumps) are handled by negating the score only when the side to move changes.
- **Difficulty model** (`SearchParams`, `Search.h` L39): `maxDepth`, `timeMs`, `noise` (random score noise at the root), `blunderPercent` (chance of playing a random root move), `seed` and `ttBits`. Examples:
  - Connect Four levels (`ConnectFour.cpp` L172–182): depth 2/4/10/30, 500–2,200 ms, noise 25/6/0/0, blunder 20/4/0/0 %.
  - Chess levels (`Chess.cpp` L782–792): depth 1/2/6/64, 600–3,200 ms, noise 240/70/0/0, blunder 10/2/0/0 %.
- **Deterministic seeds** (`AiParams.seed`) give reproducible AI tests. The AI runs on a background thread (README).
- **Other AI types:** Spades uses Monte Carlo simulation over deals consistent with observed play, Minesweeper uses a logic solver, and UNO uses heuristic players that see only their own hand.
- **Recommended (concept reuse, no code):** patriki adopts the *idea* of parameterizing difficulty by depth, time budget, root noise and blunder rate, with seeded randomness. These are general, well-known techniques; see [GAME_SDK.md §9](GAME_SDK.md#9-ai-integration).

## 9. Networking architecture (Verified)

Source: `docs/PROTOCOL.md`, `src/core/net/Protocol.h`, `GameServer.cpp`, `GameClient.cpp`.

- **Transport:** TCP on port **45454**, carrying one UTF-8 JSON object per line, each with a `"t"` type field (`Protocol.h` L23–27). Lines over **64 KiB** close the connection, chat messages are limited to **300 characters** and names to **24 characters**.
- **Protocol version 3** (`kProtocolVersion = 3`). **Minor inconsistency:** the header comment in `Protocol.h` L7 still says "version 2".
- **Handshake:** `hello{v, name, rating, color}` must come first. A wrong version causes an error and a disconnect (`GameServer.cpp` L273–310).
- **Authoritative server:** The server owns the rules engine of every room, validates each move against the legal-move list (`decodeMove`), keeps the clocks with a 200 ms tick and decides results.
- **Duplicate and out-of-order guard:** every `move` carries `ply` (the number of moves already played), and a mismatch is rejected as "Move is out of sync" (`GameServer.cpp` L438–441).
- **Hidden information:** For UNO, each client receives only its own view and the events it may see. A network test checks that nobody sees another player's drawn cards (`tests/tst_network.cpp` L16–51).
- **Single-threaded:** The server runs on the Qt event loop with in-memory `std::map` storage of clients and rooms. There is no persistence.

## 10. Online multiplayer (Verified)

- "Online" in Plota means the same TCP server reached over the internet via **router port forwarding or a virtual-LAN tool** (README "Playing online"). There is no hosted service, no NAT traversal and no relay.
- **No authentication:** identity is the self-declared `name` in `hello`. Names are made unique by suffixing, e.g. "Amir (2)" (`GameServer.cpp` L285–296).
- **No TLS:** traffic is plaintext JSON.
- **No reconnection:** a disconnect during a game ends it with reason `disconnect` and the opponent wins (`GameServer.cpp` `leaveRoom`, L551 ff.). UNO seats are handed to a computer player.
- **Present:** rooms, lobby, room and lobby chat, draw offers, rematches with colors swapped and clocks (`base`/`inc`).
- **Heartbeat:** the server answers a `ping` message with `pong` (`GameServer.cpp` L267–268), but no client-side use of `ping` was found in `GameClient.cpp` and there is no server-side heartbeat timeout. Dead peers are detected only by TCP.

## 11. LAN multiplayer (Verified)

- **Discovery:** the server broadcasts the UDP datagram `{"plota":3,"name","port","players","open"}` to port **45455** every 1.5 s. The client binds port 45455 (`LanDiscovery.cpp` L28) and lists servers seen in the last 5 s (L100).
- **Fallback:** manual `host-ip:45454` entry.
- **Firewall:** The README instructs Windows users to allow the app through Windows Firewall when hosting.
- **Risk (for any similar design in patriki):** UDP broadcast is often filtered on guest, enterprise and mesh Wi-Fi. On Android it requires a `MulticastLock` and, when targeting API 37, the local-network runtime permission (see [HYBRID_NETWORKING.md](HYBRID_NETWORKING.md)).

## 12. User accounts and authentication (Verified)

Source: `src/core/accounts/UserStore.h/.cpp`.

| Aspect | Implementation | Assessment |
|---|---|---|
| Storage | Local `users.json` in the data directory (`UserStore.cpp` L225), written atomically with `QSaveFile` | Local to one computer, no server accounts |
| Password hashing | PBKDF2-HMAC-SHA256, **60,000 iterations** (`s_iterations`, L23), 16-byte random salt, 32-byte output (L44–48) | Below the OWASP recommendation of 600,000 iterations for PBKDF2-HMAC-SHA256; patriki uses Argon2id instead |
| Comparison | Constant-time byte comparison (L50–58) | Good practice |
| Recovery | One-time 16-character code from a 32-symbol alphabet (about 80 bits), stored as PBKDF2 with 20,000 iterations (L69–79, L436–442) | Reasonable for a local application |
| "Remember me" | 32 random bytes as a base64url token; only its SHA-256 hash is stored (L444–450) | Good practice |
| Personal data | Optional email and phone, stored in plaintext JSON and unverified | Privacy note: readable by anyone with file access |
| Network identity | None; the network `hello` is unauthenticated | Not usable for online play |

## 13. Rating and ranking systems (Verified)

- **Elo** with K = 32 (`eloDelta`, L173–177) and a rating floor of 100 (L487), tracked per game in `GameStats` together with wins, losses, draws and streaks.
- The **leaderboard** covers the accounts on one computer. Leaderboard points are 3 per win and 1 per draw in rated games (`UserProfile::points`).
- **Risk:** In online/LAN play the opponent's rating comes from the **self-reported** `hello.rating`, clamped to 100–4000 (`GameServer.cpp` L297). Ratings are therefore not verifiable or tamper-proof, and `users.json` can be edited directly.
- **Recommended:** patriki computes competitive ratings **only on the server, from server-authoritative online matches**, using Glicko-2 (see [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) and [HYBRID_NETWORKING.md §8](HYBRID_NETWORKING.md#8-result-verification-and-ranking-separation)).

## 14. Game history (Verified)

- `MatchRecord` stores the game id, mode (`ai`, `local`, `online` or `solo`), opponent, side, AI level, result, reason, date, duration, rating delta, a rated flag and the **encoded move list** for replays. History is capped at **300 records per user** (`kMaxHistory`, L28).
- A replay viewer re-plays the encoded moves.
- **Gap:** Replays have no engine-version metadata, so a rules change could silently break old replays. patriki's replay format includes the engine version and periodic state hashes ([GAME_SDK.md §11](GAME_SDK.md#11-replays)).

## 15. Localization (Verified)

- Qt Linguist catalog `translations/plota_fa.ts`: **727 messages in 26 contexts, 0 unfinished**.
- Runtime language switching via `QTranslator`. RTL layout via `QApplication::setLayoutDirection(Qt::RightToLeft)` (`MainWindow.cpp` L100, L103).
- The Vazirmatn font (Regular, Medium, Bold and Black TTFs) is bundled with `OFL.txt` and loaded via `QFontDatabase::addApplicationFont`. A command-line option `--lang fa|en` is available.
- **Lesson for patriki:** complete, measurable translation coverage ("0 unfinished") is achievable. patriki enforces it with a CI check for missing keys ([TESTING_STRATEGY.md](TESTING_STRATEGY.md)).

## 16. Platform compatibility (Verified from README and CI; not tested locally)

| Platform | Artifact | Notes |
|---|---|---|
| Windows 10/11 x64 | Inno Setup installer (per-user) and portable ZIP | Not code-signed, so SmartScreen warns |
| Linux x86_64 | AppImage | Requires glibc 2.39+ (Ubuntu 24.04+, Fedora 40+, Debian 13+) |
| macOS 12+ (universal) | DMG | Ad-hoc signed and **not notarized**; users must bypass Gatekeeper manually |
| Android / iOS | — | Not supported |

## 17. Build and release pipelines (Verified)

Source: `.github/workflows/build.yml` (266 lines), GitHub releases API, GitHub Actions runs API.

- **Triggers:** pushes to all branches, `v*` tags, pull requests and manual dispatch. Concurrency groups cancel superseded runs.
- **Jobs:** `version`, `windows` (MinGW 13 + Qt via `jurplel/install-qt-action@v4`, ctest, windeployqt, portable ZIP, Inno Setup installer, **silent install → smoke test → uninstall verification**), `linux` (ctest offscreen, linuxdeploy AppImage, AppImage smoke test), `macos` (universal build, macdeployqt, ad-hoc `codesign`, smoke test, DMG with retries) and `release` (SHA256SUMS + `softprops/action-gh-release@v3`, tag only).
- **Results:** releases v2.0.0, v2.1.0 and v2.1.1 are published, each with four artifacts plus `SHA256SUMS.txt`. The workflow run for the audited SHA on `ci/release-check` **completed successfully**, while the `v2.2.0` and `ui-development` runs were still queued.
- **Strength worth emulating:** every packaged artifact is smoke-tested in CI, including install and uninstall.
- **Risks observed:**
  - `permissions: contents: write` is granted at workflow level (L10–11) to all jobs, including builds of untrusted pull requests, instead of only to the release job.
  - Actions are pinned to major tags (`@v4`, `@v7`) instead of commit SHAs.
  - `linuxdeploy` is downloaded from the `continuous` channel without version or checksum pinning (L164–166).
  - macOS builds are ad-hoc signed and Windows binaries unsigned.

## 18. Dependencies (Verified)

- Qt 6 (Core, Gui, Widgets, Network, LinguistTools, Test), dynamically linked (`THIRD_PARTY_NOTICES.md`).
- MinGW-w64 runtime DLLs in Windows packages: GCC runtime under GPLv3 with the GCC Runtime Library Exception, `libwinpthread` under MIT/ZPL.
- Bundled Vazirmatn font (OFL-1.1). Chess glyphs come from system fonts (not bundled).
- No other third-party C++ libraries.

## 19. Licensing (Verified)

- **No `LICENSE`/`COPYING` file** on the default branch. The GitHub API `license` field is `null`, and the README and Persian README contain no license grant for Plota itself.
- `THIRD_PARTY_NOTICES.md` covers only third-party components: Qt (LGPLv3), the MinGW runtime and Vazirmatn (OFL-1.1).
- **Consequence:** By default, copyright law reserves all rights to the authors. GitHub's Terms of Service allow viewing and forking on GitHub but grant no right to reuse the code elsewhere. **patriki must not copy, translate or adapt PlotaGame code or assets** (icons, installer artwork, screenshots, translation strings) without written permission. See [LICENSE_AUDIT.md §2](LICENSE_AUDIT.md#2-reference-repositories).

## 20. Security (Verified findings)

| # | Finding | Location | Severity *for patriki if copied* |
|---|---|---|---|
| P-1 | No authentication on the network protocol; identity is self-declared | `GameServer.cpp` L273–310 | Critical (online) |
| P-2 | Self-reported rating accepted from clients | `GameServer.cpp` L297 | Critical (ranking integrity) |
| P-3 | Plaintext TCP, no TLS | `Protocol.h`, `PROTOCOL.md` | High (internet) / Medium (LAN) |
| P-4 | No per-client message rate limiting or connection limits (a 64 KiB line cap exists) | `GameServer.cpp` | High |
| P-5 | PBKDF2 at 60,000 iterations, below current OWASP guidance | `UserStore.cpp` L23 | Medium (local accounts) |
| P-6 | Email and phone stored in plaintext local JSON | `UserStore.cpp` | Low–Medium (privacy) |
| P-7 | CI grants `contents: write` workflow-wide; actions not SHA-pinned; unpinned tool downloads | `build.yml` L10–11, L164–166 | Medium (supply chain) |
| P-8 | Unsigned or ad-hoc-signed binaries | `build.yml` | Medium (distribution trust) |

**Good practices observed (Verified):**

- server-side move validation against the legal-move list;
- the `ply` duplicate guard;
- line-length limits;
- name and chat sanitization (`sanitizeName`, `sanitizeChat`);
- constant-time hash comparison;
- hashed "remember me" tokens;
- tests asserting that hidden information does not leak.

## 21. Testing coverage (Verified by static inspection; not executed locally)

- **CTest registers 12 tests:** 11 Qt Test executables plus an end-to-end `smoke_test` of the real app, run with `QT_QPA_PLATFORM=offscreen` (`tests/CMakeLists.txt`).
- **Suites and test-function counts** (static count of `private slots`, 105 in total): games 27, uno 15, spades 11, minesweeper 10, audio 9, session 9, accounts 8, new-games UI 6, network 4, board input 4, online UI 2.
- **Notable tests:**
  - chess **perft** on standard reference positions (start position at depths 1, 3 and 4, "Kiwipete" d3, positions 3–5) in `tst_games.cpp` L48–70;
  - real-TCP network tests including hidden-hand leakage checks;
  - UI flow tests.
- **Gaps:** no coverage measurement, no fuzzing or property-based tests, no load tests, no multi-machine LAN tests.

---

## 22. Separation of concerns (Verified)

| Concern | Where | Separated? |
|---|---|---|
| Game logic | `src/core/games`, `IGame.h`, `GameTypes.h` | **Yes**: no GUI dependency, though it depends on Qt Core types |
| UI | `src/app/**` | **Yes** |
| Networking | `src/core/net` | **Partly**: server room logic is interleaved with protocol handling in one 35 KB class (`GameServer.cpp`) |
| AI | `Search.h` + per-game `think` | **Yes** for board games; card AIs live in their engines |
| User accounts | `src/core/accounts` | **Yes**, but local-only |
| Server | `src/server/main.cpp` reuses `GameServer` | **Yes** |

## 23. Reuse assessment

### 23.1 Integration options considered

| Option | Feasibility | Verdict |
|---|---|---|
| Link the C++/Qt code into the TypeScript app | Impossible in a WebView. Tauri's Rust side could FFI into C++ on desktop only, not in the Capacitor Android WebView or the NestJS server | **Rejected** |
| Compile the engines to WebAssembly (Emscripten) | Requires removing Qt types from all engines or shipping Qt for WebAssembly (size, LGPL obligations). Would split debugging and determinism across languages | **Rejected** (also blocked by the license) |
| Run Plota as a sidecar process | Desktop only; duplicates networking; no Android | **Rejected** |
| **Translate the rules to TypeScript** | Engines are compact (Connect Four 245 lines, Chess 958 lines) and public test vectors exist (perft). One language across client, server and LAN host | **Recommended** (independent implementation; no code copying unless licensed) |

### 23.2 Reuse matrix

| PlotaGame asset | patriki reuse | Condition |
|---|---|---|
| Rule engines (C++) | Behavioral reference only; rewritten in TypeScript | Line-level porting only with written permission (Q-02) |
| Generic alpha-beta design and difficulty parameters | Concept reuse (public techniques) | None; no code copied |
| Chess perft positions and node counts | Reuse as test vectors | These are public reference data (Chess Programming Wiki), sourced independently |
| JSON-lines protocol | Concept reference only (the `ply` guard maps to patriki's `seq`) | patriki uses Socket.IO online and its own envelope ([HYBRID_NETWORKING.md](HYBRID_NETWORKING.md)) |
| UDP broadcast discovery | Rejected as the primary method; patriki uses mDNS/DNS-SD plus QR and manual entry, with UDP beacon as an optional fallback | — |
| Accounts and Elo | Rejected | Server-side Argon2id and Glicko-2 instead |
| Persian translation strings | Not reused | patriki writes its own strings (copyright) |
| Vazirmatn font | Use the upstream font directly (OFL-1.1), **not** PlotaGame's copy | Obtain from the upstream project or npm |
| Icons, installer art, screenshots | Not reused | All rights reserved |
| CI pattern: smoke-test every packaged artifact | Concept reuse | patriki CI gates ([TESTING_STRATEGY.md](TESTING_STRATEGY.md)) |

### 23.3 What patriki must build that PlotaGame does not have

- Backgammon and Draw & Guess engines.
- Internet-grade online infrastructure: accounts, authentication, TLS, reconnection, persistence, horizontal scaling.
- Android support and mobile lifecycle handling.
- A formal SDK with versioned engines, serializers and per-viewer projections.
- Social features: friends, invitations, moderation and reporting.

---

## 24. Open questions raised by this audit

- **Q-02:** Do you have a relationship with the PlotaGame authors (AmirMohammad Mofateh, Mahdi Habibi)? A written license, for example MIT, would allow line-level porting of engines and AI. Without one, patriki implements everything independently.
- **Q-03:** "UNO" is a third-party trademark (Plato itself labels its equivalent "UNO®-style"). If a shedding card game is desired later, it must use an original name and card design. See [GAME_CATALOG.md](GAME_CATALOG.md).
