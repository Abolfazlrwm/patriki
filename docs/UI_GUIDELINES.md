# UI and Design Foundation

| | |
|---|---|
| **Status** | Phase 0 design direction. **No UI is implemented in Phase 0.** Token values are initial proposals to be validated with contrast tooling and user testing in Phase 1. |
| **Stack** | Tailwind CSS 4 + shadcn/ui (`rtl: true`) + Radix primitives + Vazirmatn ([TECH_STACK_DECISIONS.md §4.4–4.5](TECH_STACK_DECISIONS.md#44-tailwind-css-43-expected-stack)) |
| **Originality** | patriki must not imitate Plato's visual identity: no reuse of its colors, characters, layouts, iconography or copy |

> **Labels:** **Verified** · **Recommended** · **Assumption** · **Open Question** · **Risk**.

---

## 1. Design principles

1. **Play first, chrome second.** The game and the people are the focus; UI recedes during play.
2. **Social by default.** Friends, invites, chat and rematch are always one tap away, without being noisy.
3. **Two languages, one product.** Persian (RTL) and English (LTR) are designed together; neither is a translation afterthought.
4. **Warm and playful, never childish.** Rounded geometry, lively accents, calm surfaces.
5. **Fair and transparent.** Clear turn indicators, visible clocks, "Rated" / "Unrated" labels, verifiable dice.
6. **Responsive and resilient.** Layouts adapt from small phones to wide desktops; offline, LAN and reconnecting states are designed, not accidental.
7. **Accessible.** WCAG 2.2 AA as the baseline target.

## 2. Visual identity — "Firouzeh & Saffron"

An original direction rooted in Persian material culture without cliché:

- turquoise (*firouzeh*) and saffron (*zafaran*) accents;
- pomegranate red;
- lapis blue;
- deep "ink" neutrals;
- background textures of simple **geometric tiles inspired by girih patterns**, drawn originally and used sparingly in empty states and loading screens. They never appear behind text or game boards.

### 2.1 Color system (proposed tokens)

| Scale | 50 | 100 | 200 | 300 | 400 | 500 | 600 | 700 | 800 | 900 |
|---|---|---|---|---|---|---|---|---|---|---|
| **Firouzeh** (primary) | `#E6FAF8` | `#C2F1EC` | `#8FE3DA` | `#55CFC3` | `#22B8AB` | `#0E9C91` | `#0B7F77` | `#0B655F` | `#0C504C` | `#0A3F3C` |
| **Anar** (pomegranate, danger and player accent) | `#FDECEE` | `#FAD0D5` | `#F4A3AD` | `#EC6F7E` | `#E24E60` | `#D9384A` | `#B82A3B` | `#941F2F` | `#6F1824` | `#4D111A` |
| **Zafaran** (saffron, highlight and warning) | `#FFF8E6` | `#FFECBF` | `#FFDA85` | `#FCC54A` | `#F7B32B` | `#F2A516` | `#C9840C` | `#9C640B` | `#70480C` | `#4D320B` |
| **Lajvard** (lapis, info and links) | `#EAF1FD` | `#CCDDFB` | `#9CBDF6` | `#6898EE` | `#437BE4` | `#2F6FDB` | `#2357B4` | `#1D458C` | `#183766` | `#122947` |
| **Ink** (neutral) | `#F6F7FB` | `#EBEDF4` | `#D5D8E5` | `#AEB3CA` | `#8187A6` | `#5A6082` | `#3A405F` | `#262B47` | `#1B1F36` | `#121526` |

Ink 950 (`#0B0D17`) extends the neutral scale for the dark-theme background.

Semantic tokens are CSS variables consumed by Tailwind and shadcn:

| Token | Light | Dark |
|---|---|---|
| `--background` | Paper `#F8F6F1` | Ink 950 `#0B0D17` |
| `--surface` / `--card` | `#FFFFFF` | Ink 900 `#121526` |
| `--surface-raised` | Ink 50 | Ink 800 |
| `--foreground` | Ink 900 | Ink 50 |
| `--muted-foreground` | Ink 600 | Ink 300 |
| `--primary` / `--primary-foreground` | Firouzeh 600 / white | Firouzeh 400 / Ink 950 |
| `--accent` | Zafaran 500 | Zafaran 400 |
| `--destructive` | Anar 600 | Anar 400 |
| `--success` | Firouzeh 700 | Firouzeh 300 |
| `--warning` | Zafaran 700 | Zafaran 300 |
| `--info` / links | Lajvard 600 | Lajvard 300 |
| `--border` (decorative dividers only) | Ink 100 | Ink 700 |
| `--input` (boundaries of inputs and controls) | Ink 400 | Ink 400 |
| `--ring` (focus) | Firouzeh 500 | Firouzeh 300 |

- **Player colors** (seat identity in multiplayer games): Firouzeh, Anar, Zafaran, Lajvard, plus four more hues defined in Phase 4. They are always paired with a **shape or pattern marker** so that color is never the only cue.
- **Pieces on boards** must reach ≥ 3:1 against the board color, or carry a contrasting outline. Example from the review: an Anar 500 disc on a Lajvard 700 board is only 2.02:1, while a Zafaran 500 disc reaches 4.46:1, so red discs need a light outline on dark boards.
- **Board themes** are independent of the UI theme: "Sand" (light squares `#EEE4D1`, dark `#9C7B5B`), "Firouzeh" and "Night". Each is validated for piece contrast.

### 2.2 Verified contrast

Verified by calculation with the WCAG 2.2 relative-luminance formula (SC 1.4.3 and SC 1.4.11, [S-58](SOURCES.md#5-standards-security-and-content-primary)) during the Phase 0 review. Text needs ≥ 4.5:1; large text and UI component boundaries need ≥ 3:1.

| Pairing | Theme | Colors | Ratio | Required | Result |
|---|---|---|---|---|---|
| Foreground Ink 900 on Paper | Light | `#121526` on `#F8F6F1` | 16.75:1 | 4.5:1 | Pass |
| Foreground Ink 900 on White card | Light | `#121526` on `#FFFFFF` | 18.09:1 | 4.5:1 | Pass |
| Muted Ink 600 on Paper | Light | `#3A405F` on `#F8F6F1` | 9.35:1 | 4.5:1 | Pass |
| Muted Ink 600 on White | Light | `#3A405F` on `#FFFFFF` | 10.10:1 | 4.5:1 | Pass |
| Primary btn White on Firouzeh 600 | Light | `#FFFFFF` on `#0B7F77` | 4.87:1 | 4.5:1 | Pass |
| Destructive White on Anar 600 | Light | `#FFFFFF` on `#B82A3B` | 6.12:1 | 4.5:1 | Pass |
| Success text Firouzeh 700 on White | Light | `#0B655F` on `#FFFFFF` | 6.91:1 | 4.5:1 | Pass |
| Warning text Zafaran 700 on White | Light | `#9C640B` on `#FFFFFF` | 4.95:1 | 4.5:1 | Pass |
| Info/link Lajvard 600 on White | Light | `#2357B4` on `#FFFFFF` | 6.79:1 | 4.5:1 | Pass |
| Focus ring Firouzeh 500 on Paper (3:1) | Light | `#0E9C91` on `#F8F6F1` | 3.14:1 | 3:1 | Pass |
| Foreground Ink 50 on Ink 950 | Dark | `#F6F7FB` on `#0B0D17` | 18.09:1 | 4.5:1 | Pass |
| Foreground Ink 50 on Ink 900 card | Dark | `#F6F7FB` on `#121526` | 16.90:1 | 4.5:1 | Pass |
| Muted Ink 300 on Ink 950 | Dark | `#AEB3CA` on `#0B0D17` | 9.32:1 | 4.5:1 | Pass |
| Muted Ink 300 on Ink 900 | Dark | `#AEB3CA` on `#121526` | 8.70:1 | 4.5:1 | Pass |
| Primary btn Ink 950 on Firouzeh 400 | Dark | `#0B0D17` on `#22B8AB` | 7.85:1 | 4.5:1 | Pass |
| Destructive Anar 400 text on Ink 900 | Dark | `#E24E60` on `#121526` | 4.73:1 | 4.5:1 | Pass |
| Success Firouzeh 300 on Ink 900 | Dark | `#55CFC3` on `#121526` | 9.56:1 | 4.5:1 | Pass |
| Warning Zafaran 300 on Ink 900 | Dark | `#FCC54A` on `#121526` | 11.39:1 | 4.5:1 | Pass |
| Info Lajvard 300 on Ink 900 | Dark | `#6898EE` on `#121526` | 6.30:1 | 4.5:1 | Pass |
| Focus ring Firouzeh 300 on Ink 950 (3:1) | Dark | `#55CFC3` on `#0B0D17` | 10.24:1 | 3:1 | Pass |
| Accent fill with text (Ink 900 on Zafaran 500) | Light | `#121526` on `#F2A516` | 8.76:1 | 4.5:1 | Pass |
| Accent indicator (Zafaran 700 on white) | Light | `#9C640B` on `#FFFFFF` | 4.95:1 | 3:1 | Pass |
| Input boundary (Ink 400 on white) | Light | `#8187A6` on `#FFFFFF` | 3.53:1 | 3:1 | Pass |
| Input boundary (Ink 400 on Ink 900) | Dark | `#8187A6` on `#121526` | 5.12:1 | 3:1 | Pass |
| Accent fill with text (Ink 950 on Zafaran 400) | Dark | `#0B0D17` on `#F7B32B` | 10.55:1 | 4.5:1 | Pass |

Two problems found by this check are fixed in the tokens above:

1. **Saffron (Zafaran 500) used as a standalone indicator on white is only 2.07:1.** Saffron is therefore used as a **fill with dark text** (8.76:1); standalone saffron indicators on light surfaces use Zafaran 700.
2. **Decorative borders (Ink 100) cannot identify controls** (1.17:1). Input and control boundaries use the separate `--input` token (Ink 400: ≥ 3.5:1 light, 5.1:1 dark).

### 2.3 Typography

- **Typeface:** **Vazirmatn** variable font (OFL-1.1, [LICENSE_AUDIT.md §4](LICENSE_AUDIT.md#4-fonts)) for both Persian and Latin text. Its Latin glyphs come from Roboto, so both scripts match.
  - Self-host the WOFF2 (no CDN; offline) and preload weights 400 and 700.
  - Fallback stack: `Vazirmatn, "Segoe UI", system-ui, sans-serif`.
- **Scale** (rem at 16 px; Persian line-heights are taller for comfortable reading of diacritics and dots):

| Style | Size / weight | Line height (en) | Line height (fa) |
|---|---|---|---|
| Display | 40 / 900 | 48 | 60 |
| H1 | 32 / 700 | 40 | 52 |
| H2 | 24 / 700 | 32 | 40 |
| H3 | 20 / 600 | 28 | 34 |
| Body | 16 / 400 | 24 | 28 |
| Body small | 14 / 400 | 20 | 24 |
| Caption | 12 / 500 | 16 | 20 |

- **Rules:**
  - never apply letter-spacing to Persian (it breaks cursive joining);
  - avoid `text-transform: uppercase` in shared components;
  - avoid full justification;
  - the minimum text size is 12 px (caption) and 14 px for interactive labels.
- **Numerals:**
  - `fa` shows Persian digits (۰–۹) by default through `Intl.NumberFormat('fa-IR')`, with a setting to switch to Latin digits;
  - **room codes, IP addresses and ports are always Latin**, isolated in `<bdi dir="ltr">` and set in a monospace style;
  - clocks and scores use `font-variant-numeric: tabular-nums` to prevent jitter. **Verified (measured in Edge 158 with the Vazirmatn build bundled with the decks, Fontsource 5.3.1):** Persian digits are proportional by default (0.29–0.66 em wide) and all become 0.66 em with `tnum`; Latin digits are already equal-width (0.56 em). Re-check with the font build chosen for the app.

### 2.4 Spacing, radii, elevation, breakpoints

- **Spacing** (4 px base): `0, 1=4, 2=8, 3=12, 4=16, 5=20, 6=24, 8=32, 10=40, 12=48, 16=64, 20=80` px.
- **Radii:** `xs 4 · sm 8 · md 12 · lg 16 · xl 24 · full`. Cards use `lg`, buttons `md`, chips `full`.
- **Elevation:** light theme uses soft shadows; dark theme uses lighter surfaces plus a 1 px border (shadows are invisible on dark).
- **Breakpoints:** `sm 480 · md 768 · lg 1024 · xl 1280 · 2xl 1536` px. The layout is driven by available width, not by device type.
- **Touch targets:** ≥ 44 × 44 px, which exceeds the WCAG 2.2 AA minimum of 24 × 24 px.

### 2.5 Motion and sound

- **Durations:** `fast 120 ms` (hover, press), `base 200 ms` (enter and exit), `slow 320 ms` (sheets, overlays), `play 400–600 ms` (piece drops, dice).
- **Easing:** standard `cubic-bezier(0.2, 0, 0, 1)`; spring physics only for game pieces.
- **Reduced motion:** both `prefers-reduced-motion` and an in-app setting replace movement with fades and keep state changes visible.
- **Sound:** subtle, optional, never the only signal. Assets are original or licensed (CC0 or commercial) and tracked in `assets/ASSETS.md`.

## 3. Component strategy

| Layer | Source | Examples |
|---|---|---|
| Tokens | `packages/ui/tokens.css` (CSS variables) + Tailwind preset | Colors, radii, spacing, motion |
| Primitives | shadcn/ui generated with `rtl: true` (Radix-based), owned in `packages/ui` | Button, Dialog, Sheet, Tabs, Toast, DropdownMenu, Tooltip, Avatar, Badge, Switch, Select, Skeleton |
| patriki components | `packages/ui` | `GameCard`, `PlayerChip` (avatar, name, rating, presence dot), `TurnIndicator`, `Clock`, `RoomCodeDisplay`, `QRInvite`, `ConnectionBanner`, `EmptyState`, `ErrorState`, `ResultSummary`, `ChatPanel`, `BoardFrame` |
| Board primitives | `packages/ui/board` | SVG grid, cell focus ring, highlight layers, coordinate labels (direction-neutral) |
| Game renderers | `games/<id>/renderer` | Compose board primitives with game-specific art |

Rules:

- components are **translation-agnostic** (labels via props);
- components accept `dir` from context;
- no physical CSS properties;
- every interactive component has a keyboard path and an accessible name;
- Storybook-style isolated previews (tool chosen in Phase 1) render each component in `fa`/`en` × light/dark.

## 4. Navigation structure

```mermaid
flowchart LR
    app["patriki"] --> play["Play (home hub)"]
    app --> rooms["Rooms"]
    app --> friends["Friends"]
    app --> profile["Profile"]
    play --> cont["Continue games (incl. async turns, later)"]
    play --> quick["Quick match per game"]
    play --> catalog["Game catalog (categories)"]
    play --> vsai["Play vs AI / Pass and play"]
    rooms --> public["Public rooms"]
    rooms --> create["Create room (online)"]
    rooms --> join["Join by code or scan QR"]
    rooms --> lan["LAN: host or find nearby game"]
    friends --> online["Online friends + invite"]
    friends --> requests["Requests"]
    friends --> blocked["Blocked users"]
    profile --> stats["Ratings and stats"]
    profile --> history["History and replays"]
    profile --> settings["Settings"]
    settings --> lang["Language, digits, theme"]
    settings --> a11y["Accessibility, sound"]
    settings --> privacy["Privacy, account, devices"]
    settings --> licenses["Open-source licenses"]
```

**Game categories (patriki's own):** *Duels* (1v1 strategy), *Party* (3+ players), *Classics* (board), *Cards* (future), *Quick* (short sessions). They are presented with filters plus a "Continue" row.

## 5. Layouts

### 5.1 Mobile (Android, < 768 px)

- **Bottom tab bar:** Play · Rooms · Friends · Profile. The tab order follows reading direction: in RTL the first tab sits on the right.
- **Top app bar:** context title, connection indicator, notifications (later).
- **Bottom sheets** for chat, game menu and invites. Safe-area insets are respected; Capacitor 9 enables edge-to-edge (**Verified**).
- **Portrait-first**, except where a game needs landscape (Backgammon offers a portrait layout with a stacked board, to be designed).

### 5.2 Desktop (Tauri, ≥ 1024 px)

- A **navigation rail or sidebar on the start edge** (left in LTR, right in RTL).
- Main content in the center.
- An optional **friends and activity panel on the end edge** at ≥ 1280 px.
- Keyboard shortcuts with on-screen hints; window resizes down to 360 px wide gracefully (`md`/`sm` layouts apply).

### 5.3 Game screen

```text
Mobile portrait                         Desktop / landscape
┌──────────────────────────┐            ┌────────────┬──────────────────────┬───────────┐
│ ← Leave  Chess  ● Rated ⋯│            │ Opponent   │                      │ Move list │
├──────────────────────────┤            │ chip+clock │                      │ / scores  │
│ Opponent chip   ⏱ 04:12  │            │            │       BOARD          │───────────│
│                          │            │            │   (direction-neutral)│   Chat    │
│          BOARD           │            │ You        │                      │  panel    │
│                          │            │ chip+clock │                      │           │
│ You chip        ⏱ 03:58  │            ├────────────┴──────────────────────┴───────────┤
├──────────────────────────┤            │  Resign · Offer draw · (Undo offline) · Menu    │
│ Resign  Draw  💬 Chat  ⋯ │            └─────────────────────────────────────────────────┘
└──────────────────────────┘
```

- **Persistent:**
  - a turn indicator (text plus color plus shape);
  - a mode badge (Rated / Casual / LAN / Offline);
  - a connection state.
- **Overlays:** waiting for opponent · opponent disconnected (countdown to auto-forfeit) · reconnecting · game over (result, rating change, rematch, share replay).
- **The board is direction-neutral:** chess files a–h, backgammon point numbering and Four in a Row columns do not mirror in RTL. Only surrounding chrome mirrors.

## 6. States

| State | Pattern |
|---|---|
| Loading | Skeletons for lists and cards; spinners only for operations under 1 s; staged messages for connections ("Connecting…", "Joining room…"). The whole app is never blocked |
| Empty | Girih-tile illustration, one sentence, one primary action (e.g. "No friends yet — share your invite link") |
| Error | Inline message with a human explanation, an error code (for support) and **Retry**. Toasts for transient failures. Full screen only for fatal states (e.g. "Update required") |
| Offline | A global banner: "You're offline — Play vs AI, Pass & play and LAN still work". Online-only features are visibly disabled with an explanation. Nothing silently fails |
| Reconnecting (in game) | A non-blocking top banner for up to 3 s, then an overlay with a countdown and a **Leave** option; the opponent's view shows the grace countdown |
| Permission needed (LAN) | A pre-permission explainer screen before the OS prompt (Android `ACCESS_LOCAL_NETWORK`, camera, macOS Local Network), with a recovery path if denied (open settings, use manual join) |

## 7. RTL and LTR behavior

1. Set `lang` and `dir` on `<html>` from the active locale. Switching language re-renders immediately, without a restart, including portals (dialogs, toasts and popovers inherit `dir` through the Radix `DirectionProvider`).
2. **Logical CSS only:** `ms/me/ps/pe/start/end/text-start/border-s/rounded-s` (Tailwind 4). Physical utilities (`ml-*`, `left-*`, `text-left`) are banned by lint outside an allowlist.
3. **Mirror:** navigation order, back/forward chevrons and arrows (`rtl:-scale-x-100`), drawers and sheets (start/end), progress bars, sliders, carousel direction, swipe gestures.
4. **Do not mirror:**
   - game boards;
   - clocks and time digits;
   - media and playback controls;
   - logos;
   - numeric chart axes (MVP);
   - code-like strings (room codes, IPs);
   - checkmarks and other non-directional icons.
5. **Mixed-direction text:**
   - usernames inside `<bdi>`;
   - chat messages, search and free-text inputs with `dir="auto"`;
   - Latin tokens inside Persian sentences are isolated so punctuation stays in the right place.
6. **Persian text quality:** correct ZWNJ (نیم‌فاصله) in UI strings; Persian punctuation («»، ؟ ؛); Persian `ی` and `ک` code points in authored strings; input normalization for user text (ي→ی, ك→ک).
7. **Keyboard navigation on boards** follows board geometry, not text direction (the right arrow always moves right on the board).
8. **Testing:** every screen has `fa` and `en` visual snapshots in both themes ([TESTING_STRATEGY.md](TESTING_STRATEGY.md)).

## 8. Themes

- **Default:** follow the OS appearance, with a user override (Light / Dark / System).
- **Dark theme:** ink surfaces with brighter accent steps (400s) to keep contrast; reduced pure white.
- **Light theme:** warm "paper" background, white cards, ink text.
- Game boards ship their own themes, harmonized with both UI themes and independently selectable.

## 9. Accessibility checklist (WCAG 2.2 AA target)

- Visible focus ring (2 px `--ring` + 2 px offset) on all interactive elements; logical focus order in both directions.
- Screen-reader names and descriptions in both languages; `aria-live="polite"` announcements for moves, turn changes and chat (throttled).
- Board games are keyboard-playable: cursor cells, Enter to select and confirm, Escape to cancel. Move input does not depend on drag.
- Color is never the only signal (patterns, shapes, text). Color-blind-safe player palettes.
- Respect reduced motion and the OS font scale (layouts tested at 200% text size).
- Target size ≥ 44 px; no time limits on non-game UI; in-game timers are announced and visible.

## 10. Voice, tone and terminology

- **Tone:** friendly, concise and respectful in both languages. Persian copy is written natively and reviewed by a native editor, not machine-translated.
- **Initial UI glossary** (**Recommended**; to be reviewed by a native Persian copywriter — Q-17). Persian strings use the Persian letters `ی` (U+06CC) and `ک` (U+06A9) and the zero-width non-joiner where required:

| English | Persian | Notes |
|---|---|---|
| Play (navigation) | بازی | Tab label |
| Play now (button) | همین حالا بازی کن | Imperative, friendly |
| Quick match | بازی سریع | Matchmaking entry point |
| Room | اتاق | — |
| Room code | کد اتاق | The code itself is always shown in Latin characters |
| Join | پیوستن | — |
| Invite | دعوت | — |
| Friends | دوستان | — |
| Friend request | درخواست دوستی | — |
| Block | مسدود کردن | — |
| Report | گزارش تخلف | — |
| Rated | رتبه‌ای | Mode badge |
| Casual | دوستانه | Mode badge |
| Rating | ریتینگ | Term familiar to Persian chess players; alternative «امتیاز» |
| Leaderboard | جدول رده‌بندی | — |
| Rematch | بازی دوباره | — |
| Resign | تسلیم | — |
| Offer draw | پیشنهاد تساوی | «مساوی» for the result itself |
| Your turn | نوبت شماست | — |
| Spectate | تماشا | — |
| Reconnecting… | در حال اتصال مجدد… | — |
| Offline | آفلاین | — |
| Local network (LAN) | شبکهٔ محلی | — |
| Host a game | میزبانی بازی | — |
| Settings | تنظیمات | — |
| Chess / Backgammon | شطرنج / تخته‌نرد | — |
| Four in a Row | چهار در یک ردیف | Public name (Q-05) |
| Draw & Guess | بکش و حدس بزن | Working title |
