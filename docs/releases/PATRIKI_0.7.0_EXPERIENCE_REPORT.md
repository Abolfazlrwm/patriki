# Patriki 0.7.0 — Play Pavilion experience review

**For review, not a release.** [PR 9](https://github.com/Abolfazlrwm/patriki/pull/9) is on `feat/0.7.0-expressive-experience`. The implementation and platform checks below refer to [a682d72e4ac40783d3385e9dfdd240bd68ffcb4e](https://github.com/Abolfazlrwm/patriki/commit/a682d72e4ac40783d3385e9dfdd240bd68ffcb4e). The report and review sheets are a separate documentation change.

`main` was `b8be0b1659cf27231604e3fed91a619f8be50c82` (the commit behind `v0.5.0`). The LAN work was not on main. To preserve it without merging it, this branch includes the descendant [PR 8](https://github.com/Abolfazlrwm/patriki/pull/8) head `9e4b99c3142d487ed30657a4bcf1f23a64a43ba5` and targets that branch. The baseline pictures are from that LAN branch, not a published 0.6.0 package. No `v0.6.0` tag was present at inspection. Do not treat this as authorization to merge either PR, tag, distribute installers or host a service.

<div dir="rtl" lang="fa">

## خلاصهٔ فارسی

«ایوان بازی» ظاهر خانه، فهرست، میزهای بازی، گفت‌وگو و صفحهٔ نتیجه را یکپارچه می‌کند. برای هر ۳۰ بازی بازخورد تصویری در بخش نمایش اضافه شده است. ۲۸ استیکر ناری، ۱۲ ایموجی، ۹ قطعهٔ موسیقی و ۲۱ افکت روی دستگاه کار می‌کنند. برای فعال کردن موسیقی به بخش «استودیوی صدا» در تنظیمات بروید. برای کم کردن حرکت، پویانمایی تزئینی را خاموش کنید. ترجیح کاهش حرکت سیستم‌عامل همیشه مقدم است.

در آزمون ویندوز دو نمونهٔ واقعی برنامه روی یک رایانه با شبکهٔ محلی بازی کردند. این آزمون به معنی آزمایش دو دستگاه فیزیکی روی هات‌اسپات نیست. واکنش‌ها امتیاز یا نوبت را عوض نمی‌کنند. واکنش به نتیجهٔ اتاق آنلاین بسته‌شده فقط روی همان دستگاه نمایش داده می‌شود. برنامه در مرحلهٔ بازبینی است، نه انتشار عمومی.

</div>

## Starting point and design decisions

The shared React application already had hash navigation, persisted Zustand settings, bilingual resources, light and dark themes, buttons, cards, turn indicators and a falling disc. The catalog used initials. Each lazy game supplied a DOM, SVG or canvas renderer. There was no central score player. Tauri and Capacitor use the same frontend but expose different platform services. In particular, LAN requires a native adapter; the desktop online entry opens a trusted operator, not an embedded public server.

The design keeps those boundaries. The UI package owns tokens, illustrations, card surfaces and motion primitives. The web experience layer owns the audio director, expression controls, result feedback and presentation of existing records. Each game renderer maps its own events to motion. This change does not add a game, alter engine rules, change AI decisions, add a database migration or change rating or matchmaking policy.

### Visual system and screens

- Light paper and dark ink themes use semantic colors, the existing Persian font, two elevation levels, pill, tile and stage radii and three motion durations: 120, 280 and 620 ms. The six illustration palettes are tabletop green, strategy violet, berry cards, blue arcade, amber puzzles and plum party. A shelf is an art choice, not a replacement for overlapping catalog filters.
- The illustrated home, category and favorite cards, search, details and match header share thirty game emblems. Mode badges use words and shapes. Player medallions, turn text, connection status and readiness labels remain visible without relying on color alone.
- The account and social panels, direct conversations, room creation, invitations, queue, roster, local pairing and reconnection retain their existing service gates. Loading indicators, empty states, errors, dialog focus and result panels use the same visual vocabulary. There are no sample players or artificial rankings.
- Classic, Ocean and Warm wood change the table surround only. They do not recolor competing pieces or move hit targets. Local milestones read completed games, distinct titles and wins from the device record. The existing Four in a Row ranking pool is read only when expanded; it is not a new global ranking system.

![Before and after the home redesign, English catalog and Persian dark home](experience-070/pavilion.webp)

## Motion audit: 30 renderers

The shared `useBoardMotion` hook reads committed event batches, not pointer guesses. A repeated sequence does not replay; a gap, hidden document, unmount or reduced motion clears effects. It applies at most 12 events from a batch, 24 piece animations and 12 simultaneous ornaments. Hit targets are not animated. A new batch can cancel an unfinished piece movement. The board already contains the accepted position; no promise or animation callback can submit, delay or score a move.

The following is a code inventory. The all-games browser test opens, starts and exits each game. It does not exercise every event below to completion.

| Game | Renderer feedback |
| --- | --- |
| Four in a Row | Column fall, landing bounce and impact ring, staggered marks on the winning four |
| Tic-Tac-Toe | Drawn marks and winning stroke |
| Chess | Piece and castling travel, legal selection and capture, check and end feedback |
| Checkers | Jump path, captured cells and crown ring |
| Reversi | Placed disc settles; affected discs flip in sequence |
| Gomoku | Stone placement and winning line accents |
| Go | Placement, captures and pass feedback |
| Hex | Cell fill, swap and connecting chain |
| Quoridor | Pawn travel and wall placement |
| Backgammon | Rolling dice and a traveling checker between points, bar or home |
| Ludo | Die roll, stepped token path, capture burst and arrival home |
| Mancala | Sowing trail and last pit; fallback to the known landing when needed |
| Dominoes | Played tile and draw feedback |
| Battleship | Cell impact, miss and completed ship accents on the projected board |
| Dots and Boxes | Drawn edge and stamps for claimed boxes |
| Crazy Eights | Played card and stock flip |
| Hearts | Trick cards, exchange and score changes |
| Klondike Solitaire | Waste, stock recycling, pile travel and foundations |
| FreeCell | Reserve, column and foundation transfers |
| Memory Match | Card turns, matched pair burst and miss feedback |
| Mastermind | New guess row and score pegs |
| Sudoku | Digit entry and clearing |
| Minesweeper | Flag, reveal wave and mine impact |
| 2048 | Tile travel and merge feedback checked against the actual new board and spawn |
| Hangman | Letter feedback and drawn strokes |
| Nim | Removal and remaining pile feedback |
| Rock Paper Scissors | Reveal feedback, not a prediction of a hidden choice |
| Snake | Apple, collision and score effects; no constant sound on timer ticks |
| Light Cycles | Round win and draw feedback, without changing the simulation clock |
| Breakout | Brick impacts, ball loss and level clearance |

Wins, losses and draws have different seals and musical endings. Wins use a short decorative burst rather than a blocking overlay. The summary uses authoritative placements and localized names. A rematch retains its audio scene; a finished local session is counted once, not again when the next game starts.

![Nine running games in the production web build](experience-070/boards.webp)

## Conversation and reactions

The original pomegranate character is called `Nari`. All 28 SVG stickers are local, with four filters:

- Feelings: Happy, Laughing, Giggles, Surprised, Wow, Rainy mood, Frustrated, Grumpy, Thinking, Oops, A little slip.
- Greetings: Hello, Sending care, Good game, Respect, Take a bow, Let’s play.
- At the table: Studying the board, Well played, Rematch?, One more round, Nice move, Right on target, Your deal.
- Celebrate: Congratulations, Celebrate, Victory, Champion.

The 12 emoji are Smile, Heart, Applause, Thinking, Sparkles, Joy, Wave, Surprise, Leaf, On target, Trophy and Thumbs up. The picker pairs platform glyphs with translated captions. Display names accept emoji under the existing rules; account handles keep their existing validation. Embedded text emoji still depend on system fonts.

Direct messages between accepted friends and chat in open rooms carry bounded text markers on the existing authorized channel. The parser only recognizes local IDs. Unsupported input stays text, not a URL or HTML. Linked reactions only group with an original in the current feed and count a sender once per expression. No extra lookup is made to follow a supplied message ID. An older text client may display the marker. Room chat refresh is not an instant delivery guarantee.

In a live LAN match the separate `lan.react` and `lan.reaction` frames carry an allowed reaction, not a game action. The host supplies the seat and serial and limits bursts per seat. No replay or ranking entry is made. Use matching client versions for LAN reactions; mixed versions were not qualified. On-device play and the summary of a closed online room use local celebrations. They do not reopen the chat or send a message to the other player.

![Two test accounts, online lobby and match, native Windows LAN and direct chat](experience-070/social.webp)

## Music, effects and preferences

Music is off by default. In Settings, open Sound studio, enable music or effects, set master, music and effects volume, or mute everything. Game music can follow the arrangement, keep the Pavilion theme or be silent. Individual games can also be quiet. Settings persist with the existing device preferences. The preview button exercises the actual effect path.

The director creates a Web Audio device only after interaction, loads synthesis on demand, fades tracks in sequence and limits effects to five concurrent groups. It handles page visibility, platform pause, interrupted audio, delayed resumes and missing audio support. The local score stops at match end. A session and sequence guard prevents replayed snapshots from retriggering action sounds. The home score is not restarted between rounds.

| Original arrangement | Use | Loop length in seconds, rounded |
| --- | --- | ---: |
| `pavilion` | Home and global theme | 21.82 |
| `table` | Tabletop games | 25.26 |
| `strategy` | Strategy | 28.24 |
| `cards` | Cards | 18.64 |
| `arcade` | Arcade | 16.55 |
| `puzzle` | Puzzles | 26.67 |
| `party` | Party | 19.59 |
| `gravity` | Four in a Row | 22.86 |
| `dice` | Backgammon and Ludo | 19.20 |

The 21 synthesized cues are `tap`, `open`, `join`, `notice`, `sticker`, `move`, `drop`, `capture`, `check`, `flip`, `roll`, `deal`, `card`, `score`, `impact`, `puzzle`, `reject`, `begin`, `win`, `lose` and `draw`. Cues are shared across matching actions. Not every game has an independent soundtrack or a unique sound per move.

![English and Persian sound controls, sticker picker, narrow screen and victory](experience-070/studio.webp)

## Origins and licenses

The pavilion, mascot, medallions, board emblems, seals, sticker paths, CSS, music motifs and effects were authored for Patriki under the repository’s Apache-2.0 license. Music uses oscillators and envelopes, not sampled songs. No asset subscription, remote artwork, sticker download or animation library was added. Emoji are Unicode text rendered by the host system, not redistributed font files. The existing `@fontsource-variable/vazirmatn` 5.3.0 package is OFL-1.1; see the [third-party notices](../../THIRD_PARTY_NOTICES.txt). The Four in a Row renderer now uses the internal UI workspace dependency.

## Verification and evidence

The implementation head passed all 13 reported GitHub checks across [workspace CI](https://github.com/Abolfazlrwm/patriki/actions/runs/49202247529), [desktop](https://github.com/Abolfazlrwm/patriki/actions/runs/49202247553) and [Android](https://github.com/Abolfazlrwm/patriki/actions/runs/49202247506). Counts below are separate suites. Local subsets, screenshots and repeated checks are not additional workspace tests.

| Command or workflow step | Observed result |
| --- | --- |
| `pnpm install --frozen-lockfile` in the existing setup action | Installed for the CI jobs. No new external audio or animation dependency. |
| `pnpm run format:check`, `pnpm run lint`, `pnpm run typecheck`, `pnpm run deps:check` | Passed. No dependency violations across 626 modules and 1,710 dependencies. |
| `pnpm run test` with `TEST_REQUIRE_SERVICES=true` | 473 passed, 0 failed, no skips reported in 37 Vitest summaries. 39 successful task graph entries. Includes the 24 LAN game transitions, reconnect, reactions, audio, storage and tile movement checks. |
| `pnpm run build` | 39 successful tasks including the web and server builds. See the bundle warning below. |
| `pnpm run i18n:check`, `pnpm run registry:check`, `pnpm run version:check`, `pnpm run installer:check` | Passed. 31 English/Persian resource pairs, 1,299 keys, 47 matching version declarations and the WiX directory isolation check. |
| `pnpm run licenses:check` and `pnpm audit --audit-level high` | Passed. Notices current; audit reported no known vulnerabilities at the time of this run. |
| Server `pnpm exec prisma validate` and `pnpm run db:check-migrations --from` with `v0.3.0` and `v0.3.1` | Passed fresh and upgraded schema comparisons, 11 migrations in total. Seeded user, credential, profile, session, room, membership and catalog records survived. |
| Web `pnpm exec playwright test` with live test services | Chromium: 42 passed in 56.8 seconds, 0 failed, no skips or retries reported as flaky. Includes all 30 game starts, keyboard and touch controls, pass-and-play privacy, theme contrast, real audio scheduling, two-account chat and synchronized online play. |
| `bash tools/release/online-qualification/qualify-stack.sh browser` | One separate browser scenario passed. Isolated HTTPS, two verified mailbox owners, public and ranked results, reconnect, duplicate acknowledgement and invalid column rejection. Database evidence: 14 distinct actions, two results, no public rating writes and two ranked writes. This is not public hosting. |
| `bash tools/release/qualify-lan-namespaces.sh` | Passed native encrypted transport, discovery, blocked discovery fallback, manual entry, validation, seat recovery, aligned boards and four separate Hearts seat projections. Four isolated network namespaces are not four physical devices. |
| `node tools/docs-qa/run-all.mjs` | Passed on the source head. Documentation is checked separately again when these sheets are added. |

### Local review and corrections

- Built with `vite build` in a new isolated output directory. Started `vite preview` on a free loopback port, using test PostgreSQL and a separate Redis instance. In Edge, ran the `app.spec.ts` and `experience.spec.ts` Playwright suites with the review preview URL, two workers, `TEST_AUTH_E2E=true` and no retries. **23 passed in 37.2 seconds**. The local test accounts are disposable; they do not prove commercial mail delivery.
- The four review sheets are screenshots of running software, cropped and resized with captions. The home comparison uses the LAN branch as its left panel. The current web captures use the production build. A separate run used two browser contexts, accepted a friendship, sent a mixed Persian and emoji message, replied with a heart and stickers, joined the same room, synchronized a disc with reduced motion on one side and received the confirmed result. The room code is masked. The LAN panels use real Windows binaries from the verified CI package, not a browser mock.
- Checked 19 page captures with English light and Persian dark layouts, including a 390 by 844 CSS pixel viewport. There was no document width overflow in those captures and no page exception was recorded by the English capture listener. The compact chat and live online match also had no horizontal overflow. This is a sample, not a full device or screen reader audit.
- The initial dependency check caught a type import cycle. The instrument module now owns the cue types. A real audio source test found an extra home score start on rematch. A separate reproduction counted two completed games after one result and one unfinished rematch. The screen now owns the audio scene, and records are keyed by the authority session, not the next render key.
- A reaction could reach both WebViews but sit below the window. Moving it out of the animated route and checking its viewport intersection fixed this. In the final Windows capture its lower edge was about 781 CSS pixels in an 800 pixel viewport. The first local native runs also hit `EPERM` cleaning up temporary profiles after exit. The driver now retries only bounded sharing errors, checks the exit code and verifies removal. The repeated local run left neither test process nor temporary WebView profile.
- Visual review found an unfilled player placeholder on the winning screen. The result explanation now receives names from the final placements, verified in English and Persian. Light warning and dark error contrast were corrected. The first production contrast test rejected the minified shorthand for white; it now checks both supported hex forms at the same threshold.
- Local command time limits interrupted an early concurrent dependency and type check. Both were rerun successfully and the unchanged CI rules passed. An earlier lint failure in the test observer was fixed without a suppression. These earlier failures are not counted as passes.

### Accessibility and performance

- System reduced motion overrides the local decorative switch. Both CSS and renderer animations honor it. Tests check focus restoration after Escape, RTL dialog bounds, cleanup of route and board motion, and a new legal move while a previous disc animation is deliberately paused. Input never waits for cosmetic completion.
- The browser checks 48 semantic color pairs, including filled buttons, against a minimum contrast of 4.5:1. Examples: light body text against the page 13.02:1, light warning against raised surface 5.49:1, dark body against the page 16.43:1 and dark error against raised surface 5.06:1. This does not certify every board, image, text size or combination of accessibility tools.
- Edge `159.0.4402.55` rendered the nine arrangements and all 21 cues through real Web Audio buffers in a separate measurement. The stereo output device was not evaluated. All buffers contained finite nonzero signals, with first and last samples at zero. Individual music peaks were 0.270–0.416 and individual cue peaks 0.158–0.339. This measures isolated buffers, not subjective loudness or every simultaneous mix.
- The music cache holds at most two scores. The two largest measured mono sample buffers together used 4,842,356 bytes at 22,050 Hz, excluding browser overhead. The dedicated instrument and sticker modules were not fetched before the first interaction in the local development resource check. The production build reported instrument code at 4.49 kB (1.98 kB compressed) and sticker art at 7.46 kB (3.06 kB compressed).
- Vite still warns about the main bundle: 580.27 kB minified, 172.27 kB compressed in the CI web build. The warning threshold was not changed. Frame time, device battery use, memory under stress and sustained listening on hardware have not been qualified.

## Platform matrix

| Platform | Verified on this implementation | Not established by the check |
| --- | --- | --- |
| Windows | `pnpm run build:desktop` produced NSIS and MSI. Hosted runner verified fresh installation, restart, offline play, reinstall, removal, upgrade from 0.3.1, saved preferences and path isolation. MSI suite reported zero failures. Two installed WebViews exchanged a guest sticker with no board change, completed seven agreed moves while browser networking was offline, then completed a second game using the displayed QR image. | No physical hotspot, camera scan, Windows 10 or hardware audio qualification. The additional local two-process run used an extracted executable, not an additional installation. |
| Linux | Ubuntu 22.04 CI built AppImage, Debian and RPM bundles. Installed the Debian package, played an offline match, opened the trusted operator picker and completed two online matches with two installed WebKit clients. The boards agreed at every turn, game two recovered the same seat and both apps quit normally. | No physical Linux device review. AppImage and RPM were built, not installed. |
| macOS | Mounted the disk image, installed a private copy, opened a native window, finished an offline match and quit. Separate native LAN bridge tests passed on a private alias. | Not two physical Macs or a native online UI qualification. |
| Android | The unsigned debug APK job completed. The shared React UI also ran at mobile browser dimensions. | No phone installation, native sound, camera, touch hardware or cross-device LAN verification. |
| iOS | No iOS-specific change or support claim. | No build, installation or functional test. |

The Windows artifact archive digest and both internal installer digests were independently checked with SHA-256 against the GitHub artifact metadata and the staged manifest. These are **unsigned CI review artifacts**, not public downloads or promises of reproducible binary hashes. The local check read the MSI payload without running the installer and verified executable version 0.7.0.

| Build output | Bytes | SHA-256 |
| --- | ---: | --- |
| `patriki_0.7.0_x64-setup.exe` | 2,367,553 | `53fe93fd1b8ce39b8caebfa2c7bc21b1bd6858b945aff6356a8f2047a083c96c` |
| `patriki_0.7.0_x64_en-US.msi` | 3,043,328 | `ae51323b9d5dcd3291a635379a3804c49e80576461f9cd085bf60ffbfdea81f5` |

## Windows driver follow-up

The [documentation rerun on `33af9e2`](https://github.com/Abolfazlrwm/patriki/actions/runs/49203785958/job/151367177980) exposed a Windows test driver race. When the LAN host launched, its WebView2 startup marker already existed but was still locked. The LAN driver raised `EBUSY` before it could exercise the two clients. This was a failed check, not an installation pass.

The two Windows test drivers now share a single reader. A missing or busy marker means “not ready yet” within the original startup deadline. Unexpected read errors propagate. The checks for an isolated profile, a matching live browser, the actual UI, both boards and a clean exit remain in place. This follow-up changes the test fixture, CI and documentation, not the packaged application.

- `node --test apps/desktop/scripts/webview2-readiness.test.mjs`: 3 passed, 0 failed, 0 skipped. The Windows desktop workflow runs these checks before its build.
- Local Windows check with an exclusive file handle: a real `EBUSY` left the reader pending. The next sample returned the completed marker after the handle was released.
- `node apps/desktop/scripts/lan-windows.mjs` against the verified extracted 0.7.0 payload: the sticker reached the host without a turn, both manual and QR image games finished, both apps exited and no test profiles remained. This local rerun was not an installer test or a test of two physical devices.

## Remaining review

Before distribution, listen on speakers and headphones, exercise mobile interruptions and real device pairs, check a wider range of assistive technology and profile the main bundle on low-end devices. Confirm the LAN branch dependency with the owner. There is no new hosted service, schema change, signing step, tag or release in this work.
