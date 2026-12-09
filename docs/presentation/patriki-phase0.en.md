---
marp: true
theme: patriki
paginate: true
size: 16:9
lang: en
title: patriki — Phase 0
description: Repository audit, technical research and architecture foundation
footer: patriki · Phase 0 · 2026-12-10
---

<!-- _class: lead -->
<!-- _paginate: false -->

# patriki

## Phase 0 — Audit, research and architecture foundation

**Status:** documentation complete and reviewed · **Next:** approval to start Phase 1

<!--
Phase 0 is finished. Everything shown here is documented in the repository; nothing has been implemented yet. The goal of this meeting is approval for Phase 1 and two answers, Q-05 and Q-18.
-->

---

## The product

- A **social gaming platform**: Windows · macOS · Linux · Android (iOS kept possible)
- Play **online**, on the **same Wi-Fi (LAN)** without internet, or **offline against AI**
- **Persian (full right-to-left) and English**, both first-class
- Confirmed stack: React + TypeScript + Vite · Tauri 2 · Capacitor · NestJS · Socket.IO · PostgreSQL + Prisma · Redis

<div class="callout">Inspired by the social play of apps such as Plato, with its own identity, architecture and catalog.</div>

<!--
The confirmed decisions from the brief are unchanged. The hardest requirement is the three play modes. Persian is first-class from day one, not a later translation.
-->

---

## What Phase 0 delivered

| Activity | Result |
|---|---|
| Audited | PlotaGame and three reference projects at pinned commits; Plato catalog researched |
| Verified | **58 primary sources**: official releases, documentation, registries |
| Designed | Architecture, Game SDK, hybrid networking, data model, security, UI, testing, roadmap |
| Tested | Links, identifiers, diagrams, SDK types (TS strict), color contrast (WCAG) |
| Documented | 15 required documents, 9 decision records, evidence register, traceability matrix |

<!--
We read source code at pinned commits instead of relying on READMEs. Every important claim has a source ID in SOURCES.md and a label such as Verified, Assumption or Risk. The documents are checked automatically, like code.
-->

---

## Finding 1 — PlotaGame: a strong reference, not reusable code

- 11 games, strong AI, a LAN server, Persian UI, CI on three operating systems
- **No license** → all rights reserved; nothing may be copied
- Rules engines depend on **Qt types** → they cannot run in WebViews or NestJS
- Networking has no authentication or TLS, and ratings are self-reported

<div class="callout"><strong>Decision:</strong> rewrite every game's rules in TypeScript and use PlotaGame only as a behavioral reference (<span class="id">ADR-0001</span>).</div>

<!--
PlotaGame is the closest reference, with eleven games and a LAN server. Without a license nothing can be copied, and its engines depend on Qt types. So the rules are rewritten in TypeScript, and PlotaGame stays a behavioral reference.
-->

---

## Finding 2 — lessons from the reference projects

| Adopt | Avoid |
|---|---|
| Reducer-style game contract with per-player views (Open Party Lab) | Trusting `playerId` sent by the client (Poly Arena) |
| Crash-proof socket handlers and bounded drawing data (Open Party Lab) | Guessable room codes (all three) |
| Server-side interception of correct guesses (Playhouse) | In-memory servers that lose matches on restart |
| Async turns, link invites, in-game chat (Plato) | A release APK signed with debug keys (Poly Arena) |

<!--
The left column lists patterns we adopt. The right column lists concrete defects found in the reference code; each one has a matching mitigation in SECURITY.md.
-->

---

## Finding 3 — platform realities, verified at the source

- **Android 17:** new `ACCESS_LOCAL_NETWORK` permission; without it LAN connections fail silently
- **macOS 15:** joiners and mDNS need Local Network permission; *accepting* connections does not
- **Windows:** the firewall prompts when a game starts hosting
- **Capacitor:** its `https://localhost` origin blocks `ws://` (mixed content)
- **2026 toolchain:** TypeScript 7 (no API yet), NestJS 12, Capacitor 9, pnpm 12 (Rust), Phaser 4, Prisma 8 RC on `latest`

<p class="muted">Evidence: Android 17 behavior changes, Apple TN3179, Capacitor docs source, npm registry (see SOURCES.md).</p>

<!--
These platform behaviors were verified at primary sources. The Android 17 permission is the biggest LAN risk, and spikes SP-02 and SP-03 test it first. The 2026 toolchain moved a lot, so versions are pinned in ADR-0008.
-->

---

## Architecture — one app, one engine, three authorities

<div class="arch">
<div class="node client">React app<small>one UI: session client and renderer</small></div>
<div class="link via r1">Socket.IO over WSS</div>
<div class="link via r2">WebSocket via native socket</div>
<div class="link via r3">in-process loopback</div>
<div class="node auth r1">Online<small>server authority (NestJS)</small></div>
<div class="node auth r2">LAN<small>host device authority</small></div>
<div class="node auth r3">Offline<small>local authority and AI worker</small></div>
<div class="link feed r1"></div>
<div class="link feed r2"></div>
<div class="link feed r3"></div>
<div class="shared"><div class="shared-title">Shared code, identical in every mode</div><div class="node">Session runtime<small>seq · idempotency · clocks · per-viewer views</small></div><div class="down">▼</div><div class="node">Game engine<small>pure TypeScript rules</small></div></div>
</div>

- The same rules and session runtime run on the server, on a LAN host and offline
- A conformance test replays one game through all three authorities and expects identical results
- Only the online authority produces **verified** results for ratings

<!--
One React app runs everywhere. The rules engine and session runtime are shared by three authorities, so every rule is written once. A conformance test proves that all three produce identical results.
-->

---

## Online — a server that survives crashes and scales

<div class="flow">
<div class="node">Client<small>sends an intent with an <code>actionId</code></small></div>
<div class="link"></div>
<div class="node">Any server instance<small>validates schema, actor and rules</small></div>
<div class="link"></div>
<div class="node">PostgreSQL<small>appends the action with a unique <code>seq</code></small></div>
<div class="link"></div>
<div class="node">Redis<small>keeps the snapshot and recent events</small></div>
<div class="link"></div>
<div class="node">Socket.IO<small>fans out per-viewer events across instances</small></div>
</div>

<p class="muted">A conflicting or duplicate action is detected at the database: reload the snapshot and retry.</p>

- **Any instance** can process any game: order comes from PostgreSQL, state is a rebuildable Redis cache
- The acting player is taken **only** from the authenticated connection
- **Ratings (Glicko-2)** come only from server-verified games
- **Fair dice:** a ChaCha20 stream with a public commitment, revealed after the game

<!--
Any server instance can process any game. PostgreSQL fixes the order with a unique sequence number and Redis holds a snapshot that can be rebuilt, so a crash loses no game. The acting player always comes from the authenticated socket.
-->

---

## LAN — play together without internet

<div class="steps">
<div class="step"><span class="n">1</span><br><b>Host</b> starts a listener, advertises <code>_patriki._tcp</code> and shows a room code and QR</div>
<div class="step"><span class="n">2</span><br><b>Joiner</b> finds the host by mDNS, by scanning the QR or by typing the address</div>
<div class="step"><span class="n">3</span><br>Joiner connects by <b>WebSocket</b> through the native bridge and sends a join token</div>
<div class="step"><span class="n">4</span><br>Host sends a <b>snapshot</b>; every action comes back as events ordered by <code>seq</code></div>
</div>

- The host device runs the same TypeScript authority behind a small native socket
- No internet or account needed · LAN games are **never rated**
- Android 17 needs the new local-network permission; Windows shows a firewall prompt for the host

<!--
The host device runs the same authority behind a small native socket. Discovery has three fallbacks. LAN games never change ratings because no trusted server observes them.
-->

---

## Game SDK — the contract every game implements

```ts
interface GameRules<C, S, A, V, E extends GameEvent> {
  setup(ctx: SetupContext<C>): Transition<S, E>;           // deterministic from a seed
  validate(state: S, action: A, actor: SeatIndex, ctx: RuleContext): Validation;
  apply(state: S, action: A, actor: SeatIndex, ctx: RuleContext): Transition<S, E>;
  view(state: S, viewer: Viewer): V;                       // hidden information stays hidden
  status(state: S): GameStatus;
  // … plus activeSeats, legalActions and deadline hooks (GAME_SDK.md §4.4)
}
```

- Pure, deterministic, JSON-serializable state · versioned engines · AI sees only its own view
- A conformance kit tests every game · the proposals compile under TypeScript 6 strict mode

<!--
Every game implements this contract. State is plain JSON, transitions are deterministic and the view function hides secret information. These proposals type-check under TypeScript 6 strict mode.
-->

---

## Monorepo — few packages, enforced boundaries

<div class="layers">
<div class="layer"><div class="layer-name">Applications</div><div class="chips"><span class="chip"><code>apps/web</code> the only UI</span><span class="chip"><code>apps/desktop</code> Tauri shell</span><span class="chip"><code>apps/mobile</code> Capacitor shell</span><span class="chip"><code>apps/server</code> NestJS modular monolith</span></div></div>
<div class="layer-arrow">▼ imports point downward only ▼</div>
<div class="layer"><div class="layer-name">Games and runtime</div><div class="chips"><span class="chip"><code>games/*</code> engine · AI · renderer · strings</span><span class="chip"><code>net</code> transports · session client · LAN host</span><span class="chip"><code>platform-*</code> browser · Tauri · Capacitor adapters</span></div></div>
<div class="layer-arrow">▼</div>
<div class="layer"><div class="layer-name">Foundation<small>no internal dependencies</small></div><div class="chips"><span class="chip"><code>game-sdk</code></span><span class="chip"><code>protocol</code></span><span class="chip"><code>ui</code></span><span class="chip"><code>i18n</code></span><span class="chip"><code>config</code> tooling only</span></div></div>
</div>

<p class="muted">9 packages instead of the proposed 11 · the 5 proposed services became modules of one NestJS server · the server never imports UI or renderer code · rules are checked in CI with dependency-cruiser.</p>

<!--
We trimmed the proposed structure to nine packages and one server. Imports only point downward, and CI enforces it, which also prevents dependency cycles.
-->

---

## Games and order

| # | Game | Why this position |
|---|---|---|
| 1 | **Four in a Row** | Smallest rules; proves the SDK in every mode |
| 2 | **Chess** | Flagship strategy game; correctness checked with perft |
| 3 | **Backgammon** | Adds fair, verifiable dice and expectiminimax AI |
| 4 | **Draw & Guess** | Party game; needs online rooms, moderation and Persian/English word lists |

<p class="muted">Later: Othello, Checkers, Dots & Boxes, Gomoku, Quiz Battle, Mafia, card games (for example the Iranian game Hokm).</p>

<!--
The order reduces risk step by step. Four in a Row proves the SDK, Chess proves correctness, Backgammon adds fair dice, and Draw & Guess brings the social features and moderation.
-->

---

## Security and licensing

- **32 classified risks:** 4 critical · 12 high · 11 medium · 5 low, each with a mitigation and a test
- Identity from the authenticated connection only · schema validation everywhere · rate limits
- Argon2id passwords · rotating refresh tokens · OS secure storage
- **No GPL code** (chessground, Stockfish) · TrueSkill avoided (patented to 2029) · Glicko-2 is public domain
- Vazirmatn font under OFL-1.1, bundled with its license

<!--
There are 32 classified risks, each with a mitigation and a test. For licensing we avoid GPL code in the client and use Glicko-2 because TrueSkill is patented until 2029.
-->

---

## Design direction — "Firouzeh & Saffron"

<div class="swatches">
<div class="swatch" style="background:#0B7F77;color:#FFFFFF">Firouzeh 600<br>primary</div>
<div class="swatch" style="background:#F2A516;color:#121526">Zafaran 500<br>accent</div>
<div class="swatch" style="background:#B82A3B;color:#FFFFFF">Anar 600<br>danger</div>
<div class="swatch" style="background:#2357B4;color:#FFFFFF">Lajvard 600<br>info</div>
<div class="swatch" style="background:#121526;color:#F6F7FB">Ink 900<br>text</div>
</div>

- An original identity rooted in Persian material culture; no imitation of Plato
- Vazirmatn for both scripts · logical CSS for right-to-left · game boards are never mirrored
- **All 25 color pairings verified** against WCAG 2.2 AA (two issues found and fixed)

<!--
The identity is original, built on turquoise and saffron from Persian material culture. Every color pairing was measured against WCAG 2.2 AA; two failures were found and fixed.
-->

---

## Roadmap (estimates)

<div class="timeline">
<div class="phase done"><span class="num">PHASE 0</span>Audit and architecture<span class="dur">Done</span></div>
<div class="phase next"><span class="num">PHASE 1</span>Foundation and spikes<span class="dur">4–6 weeks</span></div>
<div class="phase"><span class="num">PHASE 2</span>Offline and LAN MVP<span class="dur">6–8 weeks</span></div>
<div class="phase"><span class="num">PHASE 3</span>Online core and social MVP<span class="dur">8–10 weeks</span></div>
<div class="phase"><span class="num">PHASE 4</span>Backgammon, Draw &amp; Guess, moderation<span class="dur">6–8 weeks</span></div>
<div class="phase"><span class="num">PHASE 5</span>Social expansion and retention<span class="dur">6–8 weeks</span></div>
<div class="phase"><span class="num">PHASE 6</span>Hardening and public beta<span class="dur">4–6 weeks</span></div>
</div>

<div class="callout"><strong>Phase 1 exit criteria:</strong> CI green on Windows, macOS, Linux and Android builds · Four in a Row playable offline against AI in every shell · 9 spike reports with decisions.</div>

<!--
These estimates assume the default team in Q-18, two engineers plus part-time design and QA. Phase 1 ends with CI on every platform, the first game playable offline and nine spike decisions.
-->

---

## Top risks

| Risk | Mitigation |
|---|---|
| Android 17 permission and mixed content break LAN joins | Spikes <span class="id">SP-02</span> and <span class="id">SP-03</span>; native socket bridge; permission screens |
| Networks that block discovery | QR invitations and manual join |
| Access to US services from Iran (`developer.android.com` returned HTTP 403 during research) | Decide audience, hosting and stores early (<span class="id">Q-08</span>) |
| Chat and drawing abuse | Reporting, blocking and moderation ship with chat |
| Code-signing cost | Budget decision before beta (<span class="id">Q-09</span>) |

<!--
The first two risks are technical and are tested in Phase 1. The third is about access to US services from Iran and needs a business decision, Q-08, before Phase 3.
-->

---

## Decisions needed

| Needed by | Questions |
|---|---|
| Before Phase 1 | **<span class="id">Q-05</span>** package name for Four in a Row · **<span class="id">Q-18</span>** team size and timeline |
| End of Phase 1 | **<span class="id">Q-04</span>** plain WebSocket (not Socket.IO) for LAN only |
| Before Phase 2 | **<span class="id">Q-17</span>** native Persian reviewer · <span class="id">Q-02</span> license from the PlotaGame authors (optional) |
| Before Phase 3 | **<span class="id">Q-06</span>** login method · **<span class="id">Q-08</span>** audience, hosting, stores · <span class="id">Q-11</span> · <span class="id">Q-12</span> · <span class="id">Q-13</span> · <span class="id">Q-14</span> · <span class="id">Q-16</span> |
| Before Phase 4 | <span class="id">Q-03</span> · **<span class="id">Q-07</span>** word and question content · <span class="id">Q-10</span> |
| Before public release | **<span class="id">Q-01</span>** patriki's license · **<span class="id">Q-09</span>** code signing · <span class="id">Q-15</span> |

<p class="muted">All 18 questions, with the default used until answered: PHASE_0_REPORT.md §6.</p>

<!--
Only Q-05 and Q-18 block Phase 1. Every question has a documented default, so work continues even if an answer comes late.
-->

---

<!-- _class: lead -->
<!-- _paginate: false -->

# The ask

1. **Approve** the Phase 0 deliverables
2. **Answer** <span class="id">Q-05</span> and <span class="id">Q-18</span>
3. **Start Phase 1**: foundation and spikes (about 4–6 weeks, estimate)

<p class="closing-docs">Read first: <strong>docs/EXECUTIVE_SUMMARY.md</strong> · <strong>docs/PHASE_0_REPORT.md</strong></p>

<!--
Three requests. Approve the deliverables, answer the two questions, and give the go-ahead for Phase 1.
-->
