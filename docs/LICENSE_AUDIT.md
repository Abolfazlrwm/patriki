# License Audit

| | |
|---|---|
| **Status** | Phase 0 audit, 2026-12-09 |
| **Method** | GitHub REST API `license` fields, repository files (`LICENSE`, `NOTICE`, `THIRD_PARTY_NOTICES`, `OFL.txt`), npm registry `license` fields (`npm view`), crates.io API, official license pages |
| **Disclaimer** | This is an engineering audit, **not legal advice**. Items marked **Open Question** or **Assumption** need review by qualified counsel before commercial release. |

> **Labels:** **Verified** · **Recommended** · **Assumption** · **Open Question** · **Risk**.
> A repository's top-level license is **not** assumed to cover bundled assets, sub-repositories or dependencies.

---

## 1. Summary

| Item | License | Reuse in patriki |
|---|---|---|
| PlotaGame | **None** (all rights reserved) | **No code or asset reuse** without written permission (Q-02) |
| Open Party Lab (platform) | Apache-2.0 | Patterns only; any adapted snippet needs Apache-2.0 attribution and a NOTICE |
| Open Party Lab game repos | 18 Apache-2.0; **4 none** | Patterns only |
| Poly Arena | MIT (provenance caveat) | Patterns only |
| Playhouse | **None** | Patterns only |
| Plato | Proprietary | Product research only; no names, art, text or brand |
| Candidate dependencies | Permissive (MIT, Apache-2.0, BSD, ISC, OFL, PostgreSQL License) except those flagged in §3.4 | Policy in §7 |

## 2. Reference repositories

### 2.1 PlotaGame — <https://github.com/AMiR-Mofateh/PlotaGame>

- **Verified:** no `LICENSE`/`COPYING` file on the default branch (`ui-development` @ `259395d`), GitHub API `license: null`, and no license statement for Plota itself in either README.
- **Verified:** `THIRD_PARTY_NOTICES.md` covers only:
  - Qt 6 (LGPLv3, dynamically linked);
  - the MinGW-w64 runtime (GCC runtime under GPLv3 with the GCC Runtime Library Exception; `libwinpthread` under MIT/ZPL);
  - the Vazirmatn font (OFL-1.1);
  - and states that chess glyphs come from system fonts (none bundled).
- **Assets with unknown or reserved rights:** icons (`assets/icons/*`), installer bitmaps, screenshots and translation strings.
- **Implications:**
  - copyright reserves all rights by default;
  - GitHub's Terms of Service allow viewing and forking on GitHub only;
  - patriki must not copy, translate line-by-line or adapt PlotaGame code or assets;
  - **independent implementations** of public rules and well-known algorithms (alpha-beta, perft testing) are not restricted;
  - the authors are AmirMohammad Mofateh and Mahdi Habibi (README) — **Open Question Q-02**.

### 2.2 Open Party Lab — <https://github.com/Hartwich/Open-Party-Lab>

- **Verified:** Apache-2.0 (`LICENSE`, `package.json` `license` field).
- **Verified:** `NOTICE.md` states that assets, names, generated media and third-party references have separate rights considerations and must be reviewed before commercial or store distribution.
- **Verified (GitHub API)**, external game repositories:
  - Apache-2.0: `magic-arena`, `magic-duell`, `tap-race`, `pantomime`, `air-hockey`, `buzzwort`, `imposter`, `schaetzorama`, `light-trails`, `drift-racer`, `word-tiles`, `zeichnen-und-erraten`, `arena-survivor`, `minions-td`, `chaos-kommando`, `card-table`, `blickwinkel`, `student-activity`;
  - **no license detected:** `schattenjagd`, `flatterfluff`, `dungeon-party`, `dungeon-guild` (treated as all rights reserved).
- **Obligations if any Apache-2.0 code is ever adapted:**
  - include the license text;
  - carry forward the NOTICE content;
  - mark modified files;
  - note that the patent grant terminates on patent litigation.
- **Current plan:** patterns only (guarded handlers, bounded drawing state, subpath entrypoints). No code is copied.

### 2.3 Poly Arena — <https://github.com/Ilyes-Jamoussi/cross-platform-multiplayer-game>

- **Verified:** MIT, "Copyright (c) 2026 Ilyes Jamoussi and the Poly Arena contributors".
- **Risk / Assumption:** the README describes the repo as a curated re-publication of a six-author university capstone. Whether all co-authors consented to the MIT grant is unverifiable.
- No asset-specific licenses for `mobile_client/assets` (173 files) or the client avatars and music.
- **Plan:** no reuse.

### 2.4 Playhouse — <https://github.com/sanjinder/MultiplayerGames>

- **Verified:** no license (GitHub API `null`, no file), so all rights are reserved.
- **Verified (primary):** runtime content comes from Open Trivia DB (CC BY-SA 4.0, S-53), The Trivia API (CC BY-NC 4.0, commercial use requires a paid plan, S-54), Datamuse, `random-word-api.herokuapp.com` and Giphy hotlinks.
- Google Fonts used: Fredoka, Work Sans, JetBrains Mono (OFL; **Assumption** for each, not individually verified).
- **Plan:** no reuse.

### 2.5 Plato — <https://platoapp.com/en/games>

- **Proprietary** product, used for product research only. Trademarks: "Plato", game names and art. Its catalog references third-party trademarks such as "UNO®" (**Verified** on the page).
- patriki will not reuse names, artwork, copy, layouts or brand elements.

## 3. Candidate dependencies

### 3.1 Client application (bundled and distributed to users)

| Package | Version | License (Verified) |
|---|---|---|
| react, react-dom | 19.3.1 | MIT |
| @tanstack/react-query | 5.108.7 | MIT |
| @tanstack/react-router *(recommended)* | 1.171.0 | MIT |
| zustand | 5.1.0 | MIT |
| tailwindcss | 4.3.5 | MIT |
| shadcn/ui (copied source) | — | MIT (repo `shadcn-ui/ui`) |
| @radix-ui/* | 1.3.x | MIT |
| lucide-react | 1.89.0 | ISC |
| i18next / react-i18next / i18next-icu | 27.2.11 / 18.0.3 / 2.7.1 | MIT |
| socket.io-client | 4.8.4 | MIT |
| zod | 4.6.7 | MIT |
| @noble/ciphers, @noble/hashes *(engine RNG, D-31)* | 2.5.0 | MIT (independently audited per README, S-49) |
| dexie *(candidate)* | 4.4.7 | Apache-2.0 |
| idb *(alternative)* | 8.0.4 | ISC |
| perfect-freehand *(candidate)* | 1.2.3 | MIT |
| qrcode | 1.5.4 | MIT |
| @tauri-apps/api, plugins (sql, store, websocket, updater) | 2.x | Apache-2.0 OR MIT |
| @capacitor/core, android, app, network, preferences, haptics | 9.x | MIT |
| @capacitor-community/sqlite *(candidate)* | 8.1.1 | MIT |
| @aparajita/capacitor-secure-storage *(candidate)* | 8.0.1 | MIT |
| @capacitor-community/keep-awake | 8.0.1 | MIT |
| @capacitor/barcode-scanner *(candidate)* | 4.0.1 | MIT |
| @capacitor-mlkit/barcode-scanning *(alternative)* | 8.2.2 | Apache-2.0 (**Risk:** relies on Google ML Kit / Play services; availability concern Q-08) |
| phaser *(deferred)* | 4.2.1 | MIT |
| chess.js *(test oracle candidate)* | 1.4.0 | BSD-2-Clause |
| react-chessboard *(not planned; own SVG board)* | 5.12.4 | MIT |

### 3.2 Native (desktop Rust / Android)

| Component | Version | License (Verified) |
|---|---|---|
| tauri (crate) / plugins | 2.13 / 2.x | Apache-2.0 OR MIT |
| axum | 0.8.9 | MIT |
| tokio-tungstenite | 0.30.0 | MIT |
| mdns-sd | 0.22.1 | Apache-2.0 OR MIT |
| keyring | 4.2.0 | MIT OR Apache-2.0 |
| rcgen *(future LAN TLS)* | 0.14.12 | MIT OR Apache-2.0 |
| socketioxide *(evaluated, not chosen)* | 0.19.1 | MIT |
| Java-WebSocket *(candidate)* | — | MIT (repo `TooTallNate/Java-WebSocket`) |
| Ktor *(candidate)* | — | Apache-2.0 (repo `ktorio/ktor`) |
| OkHttp *(LAN client bridge)* | — | Apache-2.0 (repo `square/okhttp`) |
| netty-socketio (socketio4j) *(evaluated, not chosen)* | — | Apache-2.0 |

### 3.3 Server and tooling

| Package | Version | License (Verified) |
|---|---|---|
| @nestjs/* | 12.6.3 | MIT |
| @nestjs/throttler | 6.8.0 | MIT |
| socket.io, @socket.io/redis-streams-adapter | 4.8.4, 0.3.1 | MIT |
| prisma, @prisma/client, @prisma/adapter-pg | 7.10.1 | Apache-2.0 |
| redis (node-redis) / ioredis | 6.4.0 / 6.1.1 | MIT |
| bullmq | 6.7.13 | MIT |
| argon2 / @node-rs/argon2 | 0.45.2 / 2.2.2 | MIT |
| jose | 6.3.1 | MIT |
| helmet | 9.0.0 | MIT |
| pino / nestjs-pino | 10.4.0 / 5.3.2 | MIT |
| glicko2 *(optional; own implementation preferred)* | 1.2.4 | MIT |
| openskill *(future)* | 5.0.1 | MIT |
| typescript | 6.0.3 | Apache-2.0 |
| vite / vitest | 8.4.2 / 5.1.2 | MIT |
| @playwright/test | 1.65.2 | Apache-2.0 |
| @wdio/tauri-service | 1.5.1 | MIT |
| fast-check, msw, testcontainers | — | MIT |
| turbo, pnpm | 2.11.14, 12.28.0 | MIT |
| eslint, typescript-eslint, prettier, dependency-cruiser | — | MIT |
| @cyclonedx/cyclonedx-npm | 7.0.1 | Apache-2.0 |
| license-checker-rseidelsohn | 5.0.1 | BSD-3-Clause |
| artillery *(load testing candidate)* | 2.0.34 | MPL-2.0 (dev tool, not distributed) |
| k6 *(load testing alternative)* | — | AGPL-3.0 (dev tool, not distributed; acceptable for internal use) |
| axe-core, @axe-core/playwright *(accessibility checks)* | 4.14.1 | MPL-2.0 (test tool, not distributed) |
| Toxiproxy *(network fault injection)* | 2.13.0 | MIT (GitHub API, `Shopify/toxiproxy`) |

### 3.4 Copyleft and restricted components (flagged)

| Component | License (Verified) | Decision |
|---|---|---|
| chessground (lichess board UI) | GPL-3.0-or-later (npm), GPL-3.0 (GitHub) | **Do not use.** Distributing it in the client would subject the combined app to GPL terms |
| Stockfish (`stockfish` npm, official repo) | GPL-3.0 | **Not in the MVP.** Any future use (even as a separate WASM worker) needs legal review of GPL obligations (source availability, combined-work analysis) — Q-15 |
| GNU Backgammon | GPL (**Assumption**: GPL-3.0+, not verified this phase) | Do not use code or weights |
| Qt | LGPLv3 | Not used (patriki is not Qt-based) |
| Redis 8 server | Tri-license RSALv2 / SSPLv1 / **AGPLv3** at the licensee's choice (**Verified:** Redis `LICENSE.txt`, S-45; GitHub API reports `NOASSERTION`) | Used unmodified as a backing service (see §5) |

## 4. Fonts

### 4.1 Vazirmatn — primary UI typeface

- **Verified:** SIL Open Font License 1.1 (GitHub API `OFL-1.1`; `OFL.txt` header "Copyright 2015 The Vazirmatn Project Authors").
- **No Reserved Font Name is declared** in the copyright header. **Assumption:** this means renamed derivatives are not required; verify in the font's `name` table during Phase 1.
- **Verified:** the latest upstream release is **v33.003 (2022-06-22)**; the repository was last pushed 2023-06-14 (stable, not actively developed). npm `vazirmatn` 33.0.3 is the upstream package. `@fontsource-variable/vazirmatn` 5.3.1 (OFL-1.1) also exists.
- **Verified (README):** Latin glyphs are merged from **Roboto**, whose `googlefonts/roboto-classic` repository is OFL-1.1 (GitHub API). Non-Latin, Round-Dots and UI variants exist.
- **Phase 0 use (Verified):** the presentation decks in [presentation/](presentation/README.md) bundle three WOFF2 subsets copied unchanged from `@fontsource-variable/vazirmatn` 5.3.1, together with `OFL.txt`. Fontsource's metadata names the Google Fonts distribution as their source; which upstream release that build corresponds to is **unverified**.
- **OFL obligations for patriki:**
  1. Bundle `OFL.txt` with the app and show it on the in-app "Open-source licenses" screen.
  2. Keep the copyright notice.
  3. The font may be embedded and subset; subsetting is a modification permitted under OFL, and naming rules apply only if an RFN were declared.
  4. The font must not be sold on its own.
- **Integration (Recommended):**
  - use the variable WOFF2 from the upstream release or Fontsource, self-hosted in the app bundle (no CDN; works offline);
  - preload Regular and Bold;
  - use `font-variant-numeric: tabular-nums` for clocks and scores: the `tnum` feature is present and makes Persian digits equal-width (**Verified** by measurement, [UI_GUIDELINES.md §2.3](UI_GUIDELINES.md#23-typography)); re-check with the font build chosen for the app.

## 5. Infrastructure software

| Software | License | Notes |
|---|---|---|
| PostgreSQL | **PostgreSQL License** (permissive, "similar to the BSD or MIT licenses" — **Verified** at `postgresql.org/about/licence`, S-44) | No obligations beyond the notice |
| Redis 8 | RSALv2 / SSPLv1 / AGPLv3, at the licensee's choice | **Assumption** (to confirm with counsel): self-hosting unmodified Redis as an internal cache for patriki does not trigger AGPL source obligations (no modifications) or the RSAL/SSPL "offering as a service" restrictions (patriki does not offer Redis to third parties). Managed Redis from a cloud vendor shifts this to the vendor's terms |
| Valkey | BSD-3-Clause (**Verified**, GitHub API) | Protocol-compatible fallback if Redis licensing becomes a blocker; **not** substituted in this plan |
| Docker Desktop / Docker Engine | **Verified (S-59):** Docker Desktop is free only for personal and educational use, non-commercial open-source projects and businesses with fewer than 250 employees and less than US $10 million annual revenue; larger organizations and government entities need a paid subscription. Docker Engine (used on Linux CI runners) is open source | Project owner checks eligibility before the team grows; Podman is an alternative |
| Docker base images | Per image (Debian/Alpine packages, Node.js MIT) | Generate an image SBOM in Phase 6 |

## 6. Algorithms, patents and rating systems

| Item | Status (Verified) | Decision |
|---|---|---|
| Glicko and Glicko-2 | "The Glicko and Glicko-2 systems are in the public domain" (S-56) | Used for rated 1v1 play (D-20); implemented in-house (the `glicko2` npm package, MIT, is an optional reference) |
| TrueSkill | US patent US8538910B2, assignee Microsoft Technology Licensing; Google Patents lists it as active with an adjusted expiration of 2029-04-09 (S-55; Google notes that legal status is not a legal conclusion). "TrueSkill" is also used as a Microsoft brand | **Avoided** (D-20) |
| OpenSkill (Weng–Lin) | `openskill` npm 5.0.1, MIT (S-07); described by its authors as a patent-free alternative (**Assumption**, not legally verified) | Evaluated later for multiplayer ranking |
| Elo | Published rating method, widely implemented | Not used (Glicko-2 supersedes it) |
| ChaCha20 / SHA-256 | Public cryptographic algorithms; implementation `@noble/*` (MIT, S-49) | Used for game randomness (D-31) |
| Chess perft node counts | Public reference data (Chess Programming Wiki) | Used as test vectors |

## 7. Content, assets and trademarks

| Item | Status | Requirement |
|---|---|---|
| Game names | "Chess", "Backgammon", "Draw & Guess" are generic. **Assumption:** "Connect Four" is a Hasbro trademark | Public name "Four in a Row" (Q-05) |
| "UNO" and similar | Third-party trademark (Plato marks "UNO®") | Do not use |
| Draw & Guess word lists (fa/en) | Not yet sourced | Original, CC0 or clearly licensed lists; record the source per list (Q-07) |
| Quiz content | Not yet sourced | Open Trivia DB is CC BY-SA 4.0 (share-alike obligations, S-53); The Trivia API is CC BY-NC 4.0 (commercial use requires a paid plan, S-54) — Q-07 |
| Icons | Lucide (ISC) | Keep the license notice |
| Illustrations, sounds, music | Not yet created | Original or CC0/commercially licensed, tracked in `assets/ASSETS.md` (source, author, license, modifications) — process introduced in Phase 1 |
| Chess piece set | Not yet chosen | Commission or use a clearly licensed set (several popular sets carry CC BY-SA or GPL — check each) |

## 8. License policy for patriki

- **Allowed without review:** MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0, 0BSD, Unlicense, CC0-1.0, Zlib, BlueOak-1.0.0, PostgreSQL, OFL-1.1 (fonts), MPL-2.0 (dev tools only).
- **Allowed with review:** MPL-2.0 or LGPL in distributed code (file-level and linking obligations), CC BY-4.0 content (attribution).
- **Denied in distributed artifacts:** GPL-2.0/3.0, AGPL-3.0, SSPL, CC BY-SA content in code bundles (unless share-alike is accepted for that content), CC BY-NC, "unknown/unlicensed".
- **Enforcement:** CI runs `pnpm licenses list --json` (or `license-checker-rseidelsohn`) for JavaScript and `cargo deny check licenses` for Rust, checked against the policy, with an exceptions file that requires a reviewer.
- **Attribution:** generate `THIRD_PARTY_NOTICES` for each release (JavaScript, Rust and Android dependencies) and show it on the in-app "Open-source licenses" screen.
- **Never copy code before checking its license.** Copied snippets (even small ones) are recorded in `docs/THIRD_PARTY_CODE.md` with source, license and commit.

## 9. Unverified licensing status (to resolve)

| Item | Why unverified | Action |
|---|---|---|
| Four OPL game repos without a license | No license file or API data | Treat as all rights reserved |
| Poly Arena co-author consent | External history not accessible | No reuse |
| Playhouse fonts (Fredoka, Work Sans, JetBrains Mono) | Not checked individually | Not needed (no reuse) |
| GNU Backgammon exact license | Not retrieved this phase | Not needed (no use) |
| Vazirmatn `name`-table copyright and license strings | Binary not inspected | Phase 1 font integration task |
| Exact Redis 8 obligations for the chosen deployment | Legal interpretation | Counsel review before launch (Q-16) |
| patriki's own license | Product decision | **Open Question Q-01** (proprietary vs open source; affects contributor terms and dependency policy) |

## Phase 1 implementation status

- patriki is licensed under **Apache-2.0** (Q-01 answered), with `LICENSE` and `NOTICE` in the repository root.
- `tools/licenses/check-licenses.mjs` (`pnpm licenses:check`) scans every installed package: production dependencies must use a permissive license from the allowlist; development-only tools may also use MPL-2.0, EPL-2.0 and data licenses (P1-30, owner review requested). The latest Phase 1 result (after the dependency security overrides, decision P1-39): 610 packages scanned, 164 in the production closure, no violations, no exceptions.
- `THIRD_PARTY_NOTICES.txt` contains the license text of every production package and is shipped inside the desktop bundles (P1-31).
- Non-code assets are listed in [ASSET_REGISTER.md](ASSET_REGISTER.md). No code or asset was copied from PlotaGame, Plato or the other reference projects.
- The public name "Four in a Row" avoids the "Connect Four" trademark; this is not a legal clearance (Q-05 answered for the identifier only).
