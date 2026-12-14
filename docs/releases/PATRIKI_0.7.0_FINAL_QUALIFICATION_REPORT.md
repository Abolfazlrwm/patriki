# Patriki 0.7.0 — final qualification of LAN and Experience

**NOT READY FOR RELEASE. Physical LAN acceptance: NOT VERIFIED.**

Snapshot: 2026-12-14 08:44 UTC. This is an independent, local QA report on two open pull requests, not authority to merge, tag or distribute a release. The primary missing evidence is a physical Windows and Android pair on one isolated hotspot, with each device hosting in turn. The automated checks are green; the device gate is not.

<div dir="rtl" lang="fa">

## جمع‌بندی برای مالک پروژه

هر دو درخواست باز و در زمان بررسی بدون تعارض بودند. هر ۱۳ بررسی برای هر شاخه موفق شد. روی یک رایانهٔ ویندوزی، دو نمونهٔ واقعی برنامه با ورود دستی و تصویر QR دو بازی را تمام کردند. این آزمایش جای گوشی واقعی، هات‌اسپات بدون اینترنت، دوربین و بازگشت پس از قطع وای‌فای را نمی‌گیرد. کیفیت شنیداری هم با بلندگو یا هدفون ارزیابی نشده است. فایل‌های الزامی انتشار نیز هنوز کامل نیستند. اولویت بعدی آزمون فیزیکی است؛ پس از تأیید مالک ابتدا درخواست ۸ و سپس درخواست ۹ بررسی شود. هیچ ادغام یا انتشاری انجام نشد.

</div>

## 1. Source and evidence boundaries

Repository: [Patriki on GitHub](https://github.com/Abolfazlrwm/patriki). Public, default branch `main`. The local tracked tree matched PR 9 at the start. Two unrelated untracked folders were excluded. The review did not change product code, Git references, release assets, CI policies, production data or installed software. The report and its four media files are local outputs, not part of the commits under test.

```text
main / v0.5.0 (peeled)  b8be0b1659cf27231604e3fed91a619f8be50c82
  └─ 11 commits · PR 8  9e4b99c3142d487ed30657a4bcf1f23a64a43ba5  feat/0.6.0-offline-lan
       └─ 14 · PR 9     5c99306ca96117e577511df7402b352b0ceb31ca  feat/0.7.0-expressive-experience
```

- [PR 8](https://github.com/Abolfazlrwm/patriki/pull/8): `main` → `feat/0.6.0-offline-lan` in base-to-head notation. Base `b8be0b1659cf27231604e3fed91a619f8be50c82`, head `9e4b99c3142d487ed30657a4bcf1f23a64a43ba5`.
- [PR 9](https://github.com/Abolfazlrwm/patriki/pull/9): `feat/0.6.0-offline-lan` → `feat/0.7.0-expressive-experience` in base-to-head notation. Base `9e4b99c3142d487ed30657a4bcf1f23a64a43ba5`, head `5c99306ca96117e577511df7402b352b0ceb31ca`. **PR 9 does not target main.**
- Both open, non-draft, `MERGEABLE` and `CLEAN`. No automatic merge, formal review or unresolved inline thread was reported. No reviewer sign-off is inferred. No branch protection change was attempted.
- Remote tags and releases: `v0.3.0`, `v0.3.1`, `v0.4.0` and [v0.5.0](https://github.com/Abolfazlrwm/patriki/releases/tag/v0.5.0), all pre-releases. No `v0.6.0` or `v0.7.0` tag or release was seen. The reported historical release asset IDs and digests were unchanged on repeat inspection. Existing pre-release downloads were not replaced.

## 2. Dependency and content audit

Each pair has the earlier commit as its merge base. Left/right differences are `0/11` for main to LAN, `0/14` for LAN to Experience and `0/25` for main to Experience. There is no divergent main-side commit at this snapshot. These are graph and tree comparisons, not a trial merge.

| Comparison | Changed paths | Added | Modified | Deleted | Lines added / removed |
| --- | ---: | ---: | ---: | ---: | ---: |
| Main to PR 8 | 126 | 19 | 107 | 0 | 5,483 / 232 |
| PR 8 to PR 9 | 131 | 20 | 111 | 0 | 7,207 / 459 |
| Main to PR 9 | 194 | 39 | 155 | 0 | 12,615 / 616 |

All 11 LAN commits and all 19 added paths are in the Experience ancestry. All 126 LAN paths remain different from main. Of those, 63 are unchanged since PR 8 and 63 are edited again, including 42 package manifests. The latter are **not** a second LAN implementation. Overlap includes the room controller and UI, reaction frames, catalog presentation, arcade controls, translations, installer tests and version metadata. The native Rust transport, Android plugin and application permission integration persist. No changes to the game engine or AI directories, server source, Prisma migrations or publishing workflow were found in the combined diff. The older LAN application is not byte-identical to PR 9.

All 25 non-merge commits produced distinct stable patch IDs. A tree-wide comparison of Git blob IDs found no duplicate file involving a changed or added path and no case-only collisions on either tip. This rules out exact copies in the checked set, not all semantically similar code. Diff whitespace checks passed for all three comparisons.

PR 8 adds `jsqr` 1.4.0 and `qrcode-generator` 2.0.4 to the web lockfile and a Rust transport with its own lockfile. PR 9 adds an internal Four in a Row dependency on `@patriki/ui`. The only desktop Cargo lock change in PR 9 is the app version. The internal `patriki-lan` crate remains 0.6.0 on both branches, separate from the application version. Both isolated builds used the frozen workspace lock. No Prisma schema upgrade is introduced by these PRs.

## 3. Recommended integration order

1. Keep the PRs separate. PR 8 is independently integrable against the inspected main. Do not authorize a physical-device release on that basis. After owner approval, prefer a normal merge commit for PR 8 and retain its branch while PR 9 still targets it.
2. Fetch and verify the new main, confirm it contains the exact PR 8 tip, and recheck the PR 9 base. Change the base of PR 9 to main if needed. Confirm the review diff contains only its 14 commits and intended content against the new base. Run all checks and the hardware matrix on that result. No history rewrite is necessary.
3. If PR 8 is squashed or rebased, the original LAN tip is not guaranteed to be an ancestor. Changing only the base could show the LAN patches again. Compare content and patch IDs and prepare an owner-approved, fresh integration branch based on main if necessary. Never force-update the reviewed branches.
4. Merging PR 9 first **as configured** would update the LAN branch, not main. It would not drop the LAN ancestry, but it would expand PR 8 to include the experience work and invalidate its reviewed head. Retargeting PR 9 directly to today’s main would deliver both changes together. Neither approach preserves the intended independent review.

## 4. Exact CI provenance

Each PR exposed 13 completed successful checks. The 26 job IDs in the PR summaries matched the check runs queried by SHA. All six workflow runs reported the correct PR head and base, successful conclusion and attempt 1. Actions checked out synthetic PR merge commits. I compared their GitHub commit parents and tree IDs to the local head trees; these were equivalent source trees, not identical commit objects. A future real merge or package build needs separate qualification.

| PR | Actions checkout | Matching head tree | Green |
| --- | --- | --- | --- |
| 8 | `1b6de44d774f357d15e2c5e502e40744f781d7da` | `c8f59a43c6a7c9332cce2e79c648a1ff8ba087c5` | 13/13 |
| 9 | `d96edd2d34b544dc1cb439d15cbf9ebeca0c19a8` | `2dd34102143cdac6110bccace1540e91b2429d34` | 13/13 |

| Job: exact head | PR 8 | PR 9 |
| --- | --- | --- |
| Debug APK (unsigned) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744070/job/151047510528) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584437/job/151373038348) |
| Offline LAN (four isolated network namespaces) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744069/job/151047510473) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584440/job/151373038832) |
| Tauri build (windows-latest) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744073/job/151047510637) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584443/job/151373038563) |
| Tauri build (macos-latest) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744073/job/151047510960) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584443/job/151373038910) |
| Tauri build (ubuntu-22.04) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744073/job/151047510825) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584443/job/151373039019) |
| Format, lint, types, boundaries | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744069/job/151047510541) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584440/job/151373038959) |
| Unit and integration tests | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744069/job/151047510464) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584440/job/151373038823) |
| Prisma schema and migrations | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744069/job/151047510223) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584440/job/151373038900) |
| Self-host images, database roles and readiness | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744069/job/151047510516) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584440/job/151373038850) |
| Build packages, web and server | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744069/job/151047510455) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584440/job/151373038834) |
| Licenses and known vulnerabilities | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744069/job/151047510480) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584440/job/151373038967) |
| Playwright (Chromium) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744069/job/151047510736) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584440/job/151373038802) |
| Documentation QA | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744069/job/151047510436) | [Pass](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584440/job/151373038469) |

| Evidence | PR 8 | PR 9 |
| --- | --- | --- |
| Workspace: 37 Vitest summaries each | 455 passed, 0 failed, 0 skips reported | 473 passed, 0 failed, 0 skips reported |
| Chromium | 37 passed in 34.3 s | 42 passed in 58.3 s |
| Separate HTTPS and test mailbox scenario | 1 passed in 17.3 s | 1 passed in 15.8 s |
| Dependency graph | 612 modules, 1,649 edges, no violation | 629 modules, 1,718 edges, no violation |
| English and Persian | 31 pairs, 1,177 keys | 31 pairs, 1,299 keys |
| Version and package checks | 47 declarations: 0.6.0; Android 600 | 47 declarations: 0.7.0; Android 700 |
| Production builds | 39 successful tasks | 39 successful tasks |
| Prisma | Fresh and both upgrade comparisons passed | Fresh and both upgrade comparisons passed |

No browser failures, skips or flaky results were reported in those final summaries. The self-host scenario used the isolated test mail stack, not public SMTP or a public production service. It checked two verified mailbox owners, two server results, 14 distinct actions, zero public rating writes and two ranked writes on each branch. Both upgrade jobs start from **0.3.0 and 0.3.1**, not 0.5.0 or 0.6.0. They report 11 migrations, retained fixture records and no schema drift. The quality jobs include strict typing, formatting, lint, localization, registry, versions and installer template validation. CI green does not imply the separate release workflow was run.

## 5. Physical LAN and Android gate

**NOT VERIFIED on physical devices.** No authorized pair, device model, OS build, mobile SDK, Java or ADB available for this run was established. No physical device was opened or paired, no software was installed, no user Wi-Fi was switched and no firewall setting was changed. The browser and isolated service stack do not satisfy hardware acceptance.

| Pair | Physical host and guest, both directions | What was actually measured instead |
| --- | --- | --- |
| Windows and Android | Not tested; mandatory blocker | Two native Windows clients on one machine; Android archive inspection only |
| Windows and Windows | Not tested on separate PCs | Local WebView2 pair and CI pair on single hosts |
| Android and Android | Not tested | Both PRs built an APK; no Android runtime |
| Linux and Windows | Not tested | Linux network namespaces and independent desktop jobs |
| macOS and Windows | Not tested | Separate macOS offline UI and private local alias transport checks |

The Windows retest extracted the 0.7.0 executable from the verified PR 9 MSI payload without installation. Its version was 0.7.0. Two real Tauri processes used isolated profiles on one virtual interface. A guest sent a sticker with an empty board and no turn change. With the WebViews set offline, the native transport carried seven matching moves and an unranked result. A second game used the displayed QR **image**, not a camera. The guest used reduced motion; the boards were compared at every move. Both processes exited, and no temporary WebView profile remained. This is not loss of the host’s real internet connection.

CI additionally exercised separate network namespaces without a default route, service discovery, blocked discovery fallback, rejection of an incorrect invitation and certificate pin, recovery of the same seat, retries, distinct Hearts hands and host shutdown. See `tools/release/qualify-lan.mjs:66-131` and `apps/web/src/lan/room.test.ts:56-126,182-262`. Wrong or expired admission was covered with test fixtures. A physical wrong-code entry, radio reset and mixed-version pairing were not verified.

### Required owner-supervised run

Record the signed-off binary digests, model, OS build, WebView version, test time, network type and host role. Record no account credentials, unlock codes, IP addresses, Wi-Fi passwords, QR images or invitation text. Use a private isolated network with two authorized physical devices. Test Windows hosting, then Android hosting. For each direction use independent rooms for discovery, QR capture and manual IP/port plus the full pairing code. Repeat manual entry with multicast unavailable. Reject an incorrect code before admission. Disconnect upstream internet without breaking local connectivity. Compare both boards after each legal move and the terminal result; repeat with guest Wi-Fi turned off and on during play, verify same-seat recovery inside the 90-second window and one final result. Check host exit and expiry, then four-player Hearts with private hands. Test permission denial and re-grant, return from background, rotation, audio focus, reduced motion and battery over a longer run. These are pending instructions, not results.

### Android artifacts, not device tests

Both binary manifests identify `io.github.abolfazlrwm.patriki`, minimum API 26 and target/compile API 37. Both declare local-network, multicast and internet permissions. The shared native library is present for `arm64-v8a`, `armeabi-v7a`, `x86` and `x86_64`. `LanPlugin.java:36-54,75-98` requests local-network permission on API 37 and manages the multicast lock. `LanScreen.tsx:469-486` uses an image input with a rear-camera hint and local decoding, not an independent live scanner. No `CAMERA` permission was in the merged manifests. This does not prove that an OS picker will or will not offer capture. Verify the actual picker on hardware.

The job is named “Debug APK (unsigned)”. Both APKs are debuggable and contain the APK signing block marker; that marker is not a signature validation or a trusted publisher identity. I did not validate signing keys. The APKs contain **147 and 150 web source maps**, respectively. Do not present either as a production Android distribution. Model, Android runtime, permissions, camera, foreground/background, rotation, actual gameplay, upgrade compatibility and power impact are untested.

## 6. Audio: measured behavior versus listening quality

**Audio signals and controls tested. Audible quality not verified.** The measurements use the actual production Web Audio module on Windows 11 Pro x64, build 26300, Edge 159.0.4402.55 in headless mode. No speakers, headphones, microphone or external device were accessed. This cannot establish musical taste, hardware distortion, audio focus, acceptable loudness or fatigue during extended play.

The instrument module rendered nine mono scores at 22,050 Hz. Each score was also rendered through a looping buffer source twice. Both cycles matched sample for sample, the boundary step was zero and no individual buffer contained a non-finite or full-scale sample. The quiet span is the time below an absolute sample threshold of 0.0001 at the two ends combined, not necessarily an audible gap. RMS is a digital amplitude, not a listening level.

| Arrangement | Seconds | Peak | RMS | Quiet span, ms | Cycle error |
| --- | --- | --- | --- | --- | --- |
| `pavilion` | 21.82 | 0.389 | 0.0444 | 57 | 0 |
| `table` | 25.26 | 0.416 | 0.0425 | 74 | 0 |
| `strategy` | 28.24 | 0.412 | 0.0412 | 196 | 0 |
| `cards` | 18.64 | 0.270 | 0.0423 | 56 | 0 |
| `arcade` | 16.55 | 0.401 | 0.0464 | 52 | 0 |
| `puzzle` | 26.67 | 0.393 | 0.0421 | 184 | 0 |
| `party` | 19.59 | 0.383 | 0.0420 | 55 | 0 |
| `gravity` | 22.86 | 0.380 | 0.0401 | 161 | 0 |
| `dice` | 19.20 | 0.388 | 0.0432 | 54 | 0 |

Each effect was rendered in a one-second, 48 kHz offline window. All 21 completion callbacks ran. End time is the last sample above the threshold, measured from the start of that window. No isolated effect reached full scale.

| Cue | End, ms | Peak | Cue | End, ms | Peak | Cue | End, ms | Peak |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| `tap` | 48 | 0.164 | `capture` | 151 | 0.166 | `impact` | 95 | 0.169 |
| `open` | 153 | 0.168 | `check` | 239 | 0.168 | `puzzle` | 209 | 0.169 |
| `join` | 263 | 0.169 | `flip` | 120 | 0.167 | `reject` | 183 | 0.166 |
| `notice` | 306 | 0.169 | `roll` | 256 | 0.170 | `begin` | 382 | 0.169 |
| `sticker` | 196 | 0.170 | `deal` | 164 | 0.168 | `win` | 779 | 0.324 |
| `move` | 93 | 0.163 | `card` | 127 | 0.166 | `lose` | 702 | 0.169 |
| `drop` | 201 | 0.173 | `score` | 263 | 0.169 | `draw` | 547 | 0.169 |

- Four offline mix samples used `gravity` plus five simultaneous cues: `drop/move/capture/win/sticker` and `win/begin/join/puzzle/score`. Peaks at the normal enabled levels were 0.178 and 0.202; at all gains set to one they were 0.565 and 0.626. Zero clipped samples in these four mixes does not prove that every live combination is distortion-free.
- Prioritize human listening for the short arcade loop (16.55 seconds), the 161–196 ms quiet spans in `gravity`, `puzzle` and `strategy`, and the higher peak of `win` (0.324 against about 0.17 for most effects). These are review candidates, not findings that the tracks sound unpleasant. The repeating arrangements have a clear technical structure, but no subjective rating was assigned.
- On first load there was no audio context and no playback. Music was off, effects on. A real user gesture enabled the browser output graph. Observed gain targets for master, music and effects were 0.20, 0.40 and 0.60. Disabling each bus zeroed its own target; master mute stopped the loop. Muting Chess did not mute Four in a Row. The application remained playable with the audio API unavailable.
- Closed and reopened a private persistent Edge profile: the three volumes, both enable switches, mute, per-game silence and Warm wood persisted. No playback before input. A tab switch was attempted but this headless browser never set `document.hidden` and emitted no visibility event. Real background suspension and resume in a desktop window, Android interruption and native audio output remain **untested**. The director’s automated lifecycle tests are not substitutes.
- Source: `apps/web/src/experience/audio.ts:68-219,244-313`, `MatchFeedback.tsx:87-122`, `App.tsx:105-134`. The old score fades before the next starts, with a 95 ms stop boundary and 160 ms fade-in. The sustained run observed 94 ramps and no overlapping score schedules. It did not measure perceived smoothness. The reconnect restored the same board with no new score start or oscillator start during the observed recovery interval.

## 7. Thirty renderers and game integrity

The table is a **local production web interaction matrix**, not 30 end-to-end network qualifications. Source line is the committed-event hook in `games/<id>/src/renderer/Board.tsx` on PR 9. AI, same-device, LAN and online columns are manifest capabilities. There are 30 games, 23 AI titles, 24 same-device titles, 24 LAN titles and 17 online titles. The six single-player titles have no LAN seat. No game was counted by title alone.

Each row was exercised with normal motion, system reduced motion and the application animation switch off. The three numbers count observed board Web Animation calls, not total frames, game actions or CSS transitions. Each final case had a changed view or canvas activity, no active board or overlay left on exit, no observed moving button transform, and no overlay intercepting input. All 60 motion-suppressed cases recorded zero board animation calls. In normal mode the 30 samples produced 140 calls. Random deals and turn sequences can vary.

| Game ID | Line | AI | Local | LAN | Online | Exercised behavior | Normal / system / off |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `backgammon` | 86 | Yes | Yes | Yes | Yes | Legal checker transfer; not every roll or bearing-off case | 2 / 0 / 0 |
| `battleship` | 33 | Yes | Yes | Yes | Yes | Shuffle, ready, target action; placement exception below | 1 / 0 / 0 |
| `breakout` | 26 | No | No | No | No | Active canvas, launch and impact cues | 2 / 0 / 0 |
| `checkers` | 28 | Yes | Yes | Yes | Yes | Move; separate double jump and crown | 1 / 0 / 0 |
| `chess` | 42 | Yes | Yes | Yes | Yes | Three moves including capture; separate special cases | 5 / 0 / 0 |
| `connect-four` | 91 | Yes | Yes | Yes | Yes | Seven discs, landing and win; rapid column test | 18 / 0 / 0 |
| `crazy-eights` | 32 | Yes | Yes | Yes | No | Legal card play; suit selection when required | 1 / 0 / 0 |
| `dominoes` | 101 | Yes | Yes | Yes | Yes | Legal tile or draw as available | 1 / 0 / 0 |
| `dots-and-boxes` | 35 | Yes | Yes | Yes | Yes | Three line inputs | 3 / 0 / 0 |
| `freecell` | 32 | No | No | No | No | Top card to a reserve cell | 1 / 0 / 0 |
| `go` | 44 | Yes | Yes | Yes | Yes | Three stone placements | 3 / 0 / 0 |
| `gomoku` | 22 | Yes | Yes | Yes | Yes | Five in a row through nine moves | 14 / 0 / 0 |
| `hangman` | 60 | No | Yes | Yes | No | Word handover, miss and hit | 3 / 0 / 0 |
| `hearts` | 33 | Yes | Yes | Yes | No | Selection, exchange and play against AI | 3 / 0 / 0 |
| `hex` | 36 | Yes | Yes | Yes | Yes | Two cells | 4 / 0 / 0 |
| `klondike` | 35 | No | No | No | No | Stock draw | 1 / 0 / 0 |
| `ludo` | 144 | Yes | Yes | Yes | No | Roll and token movement | 2 / 0 / 0 |
| `mancala` | 34 | Yes | Yes | Yes | Yes | Sow and landing | 5 / 0 / 0 |
| `mastermind` | 61 | Yes | Yes | Yes | Yes | Four entries and a scored guess | 2 / 0 / 0 |
| `memory-match` | 46 | Yes | Yes | Yes | No | Two flips | 4 / 0 / 0 |
| `merge-2048` | 61 | No | No | No | No | Six slides | 17 / 0 / 0 |
| `minesweeper` | 48 | No | No | No | No | Reveal wave | 21 / 0 / 0 |
| `nim` | 22 | Yes | Yes | Yes | Yes | Take from a pile | 1 / 0 / 0 |
| `quoridor` | 31 | Yes | Yes | Yes | Yes | Move pawn | 1 / 0 / 0 |
| `reversi` | 45 | Yes | Yes | Yes | Yes | Four placements and flips | 8 / 0 / 0 |
| `rock-paper-scissors` | 35 | Yes | Yes | Yes | Yes | Choice and round reveal | 2 / 0 / 0 |
| `snake` | 56 | Yes | Yes | Yes | No | Live steering, ticks and impact | 2 / 0 / 0 |
| `sudoku` | 23 | No | No | No | No | Enter, clear, enter | 4 / 0 / 0 |
| `tic-tac-toe` | 34 | Yes | Yes | Yes | Yes | Five moves and win; separate draw | 6 / 0 / 0 |
| `tron` | 63 | Yes | Yes | Yes | No | Light Cycles steering and round feedback | 2 / 0 / 0 |

### What the matrix establishes

- `packages/ui/src/components/BoardMotion.ts:57-59,423-468` consumes only the next committed batch. Repeated sequences are ignored. A gap, hidden page, unmount or reduced motion clears effects. It limits events and objects. `GameScreen.tsx:452-471` records local completion by session ID. A previously paused cosmetic drop did not prevent the next accepted action in the existing Playwright test.
- Six additional cases passed: both pieces moved on castling, check and checkmate were separately observed, an eight-ply checkers sequence ended in a double jump and crown, a nine-mark Tic-Tac-Toe game drew, and rapid Enter presses filled a column. The seventh press on a full column did not add a disc; the measured column button rectangle drift was 0 CSS px. The extra cases returned to the catalog without active board motion. The observed chess mate included impact, prize and burst cues.
- **Cosmetic defect, low:** during Battleship placement the fleet actually changed, but the expected shuffle ring did not. `games/battleship/src/renderer/Board.tsx:45,88,112-148` requests an anchor in a placement view that has neither the motion root nor the named anchor. A separate check found zero of each and zero active ornaments. The battle action did animate. Add a non-interactive placement anchor and a regression case in a later approved patch. This is not a failed move.
- The first ad hoc sweep had 12 failed cases out of 90. It assumed final board markup in two setup phases, expected short instead of long chess notation, confused the suit indicator with the choice buttons and missed a possible domino draw. Corrected only the temporary selectors and setup sequence; repeated all three modes for the five affected titles and Breakout with a longer live sample. All 18 repeat cases passed. Final matrix: 90 distinct cases, not 108 new tests. No repository test was altered.
- Only representative actions were driven. There is no claim of every promotion, rapid input sequence, puzzle finish, replay, reconnect or timing permutation for each of the 30 games. The separate network and replay evidence below covers named scenarios only. It cannot prove perfect synchronization across every physical device.

![Production browser: actual chess, checkers, game boards and Persian victory](qualification-070/gameplay.webp)

[Recorded Four in a Row match: 35 actual frames over 5.124 seconds, with the final frame held for reading](qualification-070/match.webp). This is a browser capture of real input and state changes, not a native frame-rate benchmark.

## 8. Accounts, stickers, reconnect and results

All tests used disposable accounts on loopback PostgreSQL and Redis. Credentials were generated in memory. The local service ran in test mode, not a public operator. Verified email delivery is separately covered by the isolated CI mailbox scenario, not by these local accounts.

| Test | Observed outcome | Scope |
| --- | --- | --- |
| Inventory and fallback | 28 distinct local SVG bodies with labels; 12 emoji inserted into a mixed Persian message | Four layout samples for the picker, one two-account composer scenario |
| Direct chat | Each of two accepted friends saw all 28 sticker IDs; all 28 still appeared on reopening the thread | 28 UI sends split between two fresh accounts |
| Room chat | Both members saw all 28 sticker IDs before start | 28 UI sends, no unintended match start |
| Same reaction twice | One visible heart count; **two stored messages** with one distinct sender and marker | Presentation grouping, not storage idempotency |
| Block | After one player blocked the other, the other client lost the message feed and composer on refresh | Local UI; CI also tests denied writes and membership boundaries |
| Reconnect | Browser networking off after move three, visible reconnect state, restored board and turn, one new sticker visible after reconnect and another polling cycle | Two independent browser contexts, reduced motion on one side |
| Match integrity | Seven matching board projections, seven distinct stored sequences, one server-confirmed decisive result, no rating write | A casual Four in a Row match; not ranked sticker proof |
| Native LAN reaction | A guest sticker appeared on the host with no disc or turn change, followed by two complete games | Windows pair on one machine; in-memory tests also check reaction delivery after recovery |

The first sticker delivery harness stopped on the English name “Celebrate”, shared by the filter and a sticker. The second watcher also matched a read acknowledgement instead of the send response. Scoping the selector to the sticker grid and the response to the exact message route resolved the harness failures. The final fresh pair produced 31 direct records (one text, two reactions, 28 stickers) and 28 room records. Action, result and rating-history totals stayed at 17, 5 and 0 throughout this final delivery run. In the earlier online match the respective totals changed from 10, 4 and 0 to 17, 5 and 0. Counts are for the isolated test instance, not real users.

`Expressions.tsx:352-370` groups a sender’s reaction inside the current feed page. The repeat test was two intentional selections, not a duplicated transport packet. Duplicate writes are **not** ruled out. A decision is needed on whether repeated choices should be independent messages, a toggle or a single durable reaction. Do not silently change the database contract. The duplicate English control name also merits a distinct translated filter label. These are not evidence of duplicate game actions.

![Real browser friends and room chat, masked invitation, and Windows guest LAN views](qualification-070/network.webp)

## 9. Visual and accessibility QA

The production build ran in four independent Edge contexts. This is viewport and scale emulation, not a phone or physical high-DPI monitor. Each context visited the home, library, category, empty, invalid game, settings, board, quick dialog, sticker panel, emoji panel and result states. All 44 sampled states had the expected direction and theme, no measured document width overflow or off-screen dialog, and no unlabelled controls flagged by the basic DOM check. A delayed real game module displayed a loading status and subsequently loaded. The online test also covered profile, friends, room, chat, win and loss; the native pair supplied the LAN lobby.

| Locale and theme | CSS viewport | Device scale | Keyboard and focus |
| --- | --- | ---: | --- |
| English light | 1100 by 800 | 1 | Pass |
| Persian dark | 390 by 844 | 2 | Pass |
| Persian light | 800 by 600 | 1 | Pass |
| English dark | 360 by 560 | 2 | Pass |

Tab revealed the skip link with a 3 px focus outline. Enter reached main. Escape closed dialogs and restored focus in both picker levels. Arrow keys, Enter and Space placed discs and the result received focus. The browser suite checked the theme color pairs at a minimum of 4.5:1. This is not WCAG certification, a physical touch test or a screen reader pass. The narrow picker scrolls; every last item was not examined with an assistive device.

All displayed filters were selected: Board 12, Strategy 14, Cards 4, Arcade 3, Party 10, Puzzle 7, Casual 13 and Classic 21. The All filter showed 30 titles and Favorites initially showed zero. The categories overlap, so these counts must not be added together. No empty Sports filter appeared. The English and Persian resource checks covered both PRs.

![Actual UI states: desktop home, Persian library, sound settings, mobile dialog, loading and error](qualification-070/visual.webp)

## 10. Performance and resource observations

Host: Windows 11 Pro build 26300 x64, 12 logical processors, about 16 GB memory. Existing Node 24.16.0, pnpm 12.28.0, Docker 29.6.2, Edge 159.0.4402.55. Vite production preview on loopback. Samples are specific to this host and automation, not platform targets.

- CI web entry chunk grew from 536.59 kB (157.90 kB compressed) to 580.27 kB (172.27 kB compressed). Vite’s 500 kB advisory remains. Local entry was 580,273 bytes. Each of four cold contexts requested 31 initial JS resources totaling 704,506 decoded bytes, including 30 translation resources. Neither instrument nor sticker artwork chunk was requested before interaction. CI reports 4.49 kB and 7.46 kB respectively for those chunks.
- Browser navigation to a visible home action and ready fonts: 447, 427, 455 and 413 ms. Browser `first-contentful-paint`: 912, 392, 424 and 368 ms. These are distinct measurements, not native process startup. Setup through visible game surface in the final normal-motion sweep took 374–1,139 ms, median 469.5 ms, including route, selection, automation and in some cases setup actions.
- Sustained session: 250.582 seconds, two contexts for the online portion, then five cycles across nine titles, 45 game starts and 15 completed local rounds. Included music, effects, chat, reactions, an online game, network interruption and rematches. Eight more keyboard and pointer benchmark rounds were measured separately. The Four in a Row record showed ten completed local games after five two-game cycles. No page errors, external web origins, background API reads during local play or API calls during the six-second final idle interval were observed in the instrumented page.
- Browser metrics after garbage collection at the catalog: 7.93 MiB before the game cycles, then 9.74, 10.04, 10.25, 10.35 and 10.32 MiB, ending at 10.32 MiB. The largest uncollected checkpoint was 11.41 MiB. After warm-up the same 1,304 DOM nodes and 373 JS listeners remained at each collected checkpoint versus 1,288 and 230 before the first cycle. No board, ornaments, running animations or active effect voices remained at the catalog checkpoints. The additional retained listeners and heap deserve a longer run; this sample does not prove a leak or prove absence of leaks.
- One real-time audio context, 94 scheduled loop starts, 94 stops after mute, no observed overlapping schedules, no live effect voices after mute. The five-group audio limit is not a five-oscillator limit. Five main-thread long tasks were observed, worst 93 ms. A gain set to zero is not equivalent to destroying the context.

### CPU and frames

A separate headless run summed CPU-time differences for processes that appeared at both endpoints of each interval. Eight browser processes were present at both ends. Percent is normalized to one logical core, **not** whole-machine CPU or GPU utilization. Startup and automation overhead are included. Do not infer relative music power cost from dissimilar workloads.

| Scenario | Wall seconds | Browser CPU seconds | One-core equivalent | Renderer CPU seconds |
| --- | --- | --- | --- | --- |
| `home-no-gesture` | 8.52 | 1.037 | 12.2% | 0.007 |
| `catalog-music` | 8.51 | 0.349 | 4.1% | 0.094 |
| `four-music-eight-rounds` | 11.03 | 9.459 | 85.8% | 4.650 |
| `arcade` | 6.43 | 2.922 | 45.5% | 1.449 |
| `home-muted` | 8.50 | 0.469 | 5.5% | 0.291 |

| Game | Frame intervals | Browser callbacks/s | Worst sample p95, ms | Gaps over 50 ms | Full canvas paints per sample |
| --- | --- | --- | --- | --- | --- |
| `snake` | 950 | 60.0 | 16.8 | 0 | 11 |
| `tron` | 944 | 59.7–60.0 | 16.9 | 0 | 40–41 |
| `breakout` | 962 | 60.0 | 16.9 | 0 | 79–83 |

Five intervals per title, roughly 3.1–3.2 seconds each. These measure browser animation callback cadence during short runs and separately count matching canvas background fills. They do not imply that every game advances its simulation at 60 Hz. Steering and launches were exercised. Touch-to-photon latency, full process memory, native GPU frame time, hour-long stress and mobile battery impact were not measured.

## 11. Social boundaries, privacy and regression checks

This is a functional qualification with a scoped review of existing safeguards, not a penetration test, a guarantee of confidentiality on every device or an assertion that dependencies are permanently safe.

| Area | Evidence checked | Limit of the result |
| --- | --- | --- |
| Sticker rendering | The local ID set and parser in `packages/protocol/src/expressions.ts:1-76` map to React components, not remote image sources. The 28 displayed SVG bodies were distinct and labelled. No image element, script, foreign object or link attribute was found in that inventory. | The local browser observers found no external HTTP asset origins in the measured journeys. This is not a complete network audit. Emoji glyphs depend on system fonts. |
| Message boundaries | `apps/server/src/modules/chat/chat.controller.ts:13-82` and `chat.service.ts:47-69,137-174` retain validation, friendship and membership checks. The existing integration suite includes removal, blocking, rate limits and room visibility. The live two-account UI lost access after blocking. | Room chat is membership-based. Do not infer that a direct-message block is a universal mute for every other surface. No external account or public service was used. |
| Local reactions | `packages/net/src/lan/lan-host.ts:116-129,450-470` and `apps/web/src/lan/room.ts:109-129` keep reactions apart from actions and counters. The existing room test at `apps/web/src/lan/room.test.ts:182-207` checked invalid metadata, ignored pre-match input, three accepted reactions from an eight-event burst and an unchanged game hash and action log. | A distinct accepted reaction is not a move. Recovery tests cover current clients, not compatibility with older clients or all network faults. |
| Account, session and rating regression | Neither PR changes `apps/server/src` or the Prisma schema. Current CI includes `accounts`, `verified-accounts`, `online`, `distributed-game`, `matchmaking`, `multigame`, `spectators` and `chat` server suites. Verified games and social messages use separate paths. | The custom played game was casual. No local ranking change was seen; the separate CI ranked game wrote two official records. No physical ranked client was tested. |
| Resource limits | UI tests exercised cleanup. The renderer and sound director bound effects. `ChatPanel.tsx:71,105` refreshes visible conversations and open threads on 8 and 4 second intervals; `RoomChat.tsx:53` uses 3 seconds. The recorded page showed no API polling after leaving the online views. | Long idle periods, Android background use, adverse networks and battery drain are not qualified. |
| Private evidence | The live winner, loser, lobby, account, phone-sized and chat captures were reviewed. Only synthetic names appear in the selected sheets. The online code was masked at capture; the native sheets exclude host sharing controls, QR and pairing values. Tests used ephemeral identities and separated WebView profiles. | No sensitive values are included here. Review of the selected output does not certify every historical log, crash report or user-generated screen capture. |
| Dependencies and licenses | Both exact CI snapshots passed. The local full npm registry audit returned zero advisories at all five reported levels. The local license checker covered 613 installed packages, 170 in the production closure, and confirmed the notices. | Not a separate Rust or Gradle advisory audit. No signing keys were read. |

The app still needs a configured operator for internet play. The inspected native LAN path does not require an account or a public service. `apps/desktop/src-tauri/src/lib.rs:10-15` scopes the native LAN operation to the main window. The Android bridge checks the local origin before handling its requests. No native permissions were expanded during this review.

## 12. Platform support and build evidence

“Installed” below means a hosted CI machine unless explicitly stated otherwise. Viewing an archive, opening a browser or testing an extracted application is not counted as a fresh installation. The separate host and guest columns in the LAN guides describe implementation, not completed hardware validation.

| Platform | Built / examined | Installed, launched and exercised | Unverified |
| --- | --- | --- | --- |
| Windows | Both NSIS and MSI on both heads. PR 9 MSI and extracted executable were `NotSigned` in Windows. The NSIS PE certificate table was empty. | Hosted CI: installation, launch and shutdown, reinstall, removal, saved data after 0.3.1 upgrade, MSI/NSIS directory isolation, stale location handling and zero MSI test failures. Installed NSIS pair played with manual and QR image entry. Local Windows 11: extracted PR 9 application pair only. | No new local installation, no physical second PC, no direct 0.5.0 or 0.6.0 upgrade test, no Windows 10 or missing-runtime qualification. |
| Linux | AMD64 Debian, RPM and AppImage for both PRs. | Ubuntu 22.04 CI installed Debian, played an offline seven-move match, opened the operator picker and checked two real installed WebKit clients. Two online matches, identical boards, 14 distinct moves, recovery in the second match, two results, no rating writes; normal shutdown. | RPM and AppImage not installed. No physical mixed-OS LAN. |
| macOS | Apple silicon disk image for both PRs. | CI mounted the image, installed a private copy, verified a native window, offline two-player outcome and normal quit. A separate private alias tested native LAN transport and Hearts projections. | No physical pair or macOS online UI verification. No distribution signing or notarization claim. |
| Android | Debug APK assembled for both PRs, four native ABIs and bundled web entry confirmed. | **Not installed or launched.** No actual gameplay or permission outcome. | All phone tests listed in section 5. No store build. |
| Browser | Vite production web app, local Edge and GitHub Chromium. | Local and online controls, 30 games, test accounts, chat and reconnect. CI also tested HTTPS and mailbox delivery. | No native LAN adapter in the browser. No public operator deployment or general cross-browser certification. |
| iOS | No qualified artifact. | No installation, launch, offline or online test. | No support claim. |

### Independent archive and product checks

Downloaded eight **Actions artifact archives** from the six exact head runs and computed SHA-256 in memory. All eight matched the GitHub artifact digest. All 12 desktop products matched the exact filename set and the internal `SHA256SUMS.txt` entries. The APK archives each had a single APK and **no separate inner checksum manifest**. Their APK hashes below were computed independently; the enclosing ZIP digest was verified. These are review builds, not release downloads. Identical source trees do not guarantee identical binary hashes. The prior experience report covers a different implementation build, so its installer hashes must not be reused.

| PR | Platform | Actions archive ID | ZIP bytes | Verified SHA-256 |
| --- | --- | --- | --- | --- |
| 8 | Windows | [16671907937](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744073/artifacts/16671907937) | 5,123,224 | `584c91b6e477bd167c212dc0fe1267b246f2a0a7b7c81921f4158c7c4c28c742` |
| 8 | Linux | [16671753893](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744073/artifacts/16671753893) | 86,696,980 | `c2de03eecf56eda2649bccd8b72c846632def3566b7dcd5b3b1ac39a7f8a3ff1` |
| 8 | macOS | [16671674062](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744073/artifacts/16671674062) | 2,797,467 | `99678058e540cdc2d8fa6a415d84d210372765b315446cc0150d0219920644c7` |
| 8 | Android | [16671702618](https://github.com/Abolfazlrwm/patriki/actions/runs/49103744070/artifacts/16671702618) | 12,760,138 | `c3b9c43e0e39d7e72826a5a3e057e074240312c68ffa16c1bdbe42ccdec04247` |
| 9 | Windows | [16714437430](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584443/artifacts/16714437430) | 5,193,107 | `8ff100759b7e4c7f7239bfbf132bc9d843fdd2c404370aef6dd236ce2f2a8413` |
| 9 | Linux | [16714701052](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584443/artifacts/16714701052) | 86,801,964 | `7b8f4fae6bff1438f5c931d5a1439909ccd07e36988ddff581f0f2d1ed093a9e` |
| 9 | macOS | [16714707105](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584443/artifacts/16714707105) | 2,834,389 | `63c277ca7cdaa89610aaaf8de52c199c71da66b1fc0640ad1735f597ba299488` |
| 9 | Android | [16714960653](https://github.com/Abolfazlrwm/patriki/actions/runs/49205584437/artifacts/16714960653) | 12,889,015 | `6b18bf1b6a2ae33341d1a0d9d5949f04f470c030cc4f27da7770abc28a3bbeec` |

| PR | Contained file | Bytes | Computed SHA-256 |
| --- | --- | --- | --- |
| 8 | `patriki_0.6.0_x64-setup.exe` | 2,332,434 | `349147e676a85ba6f06fc78c3efb2110bc9d403b9d37ae2d9604b6e3c4c5fcb8` |
| 8 | `patriki_0.6.0_x64_en-US.msi` | 3,010,560 | `095201b58a47f4f6346270905d7ddb1b12dc450927f54ff9127df878476d53e0` |
| 8 | `patriki_0.6.0_amd64.AppImage` | 81,443,320 | `2932105169d5d508ab8bf70acc835049e944888367698707cd7fdaa675f774ab` |
| 8 | `patriki_0.6.0_amd64.deb` | 2,972,216 | `9fcd2092f8db8ea8df2a253c47965a2b914ac3ec669bdb2feba09abe94ed625c` |
| 8 | `patriki-0.6.0-1.x86_64.rpm` | 2,977,039 | `b517a571ba6ca88683f581019821cc5a9d27646447c2c670b192b6a0c61b0bd7` |
| 8 | `patriki_0.6.0_aarch64.dmg` | 2,820,231 | `006c3fcd0ddba47f2304e2e3b191a203930407fd4f8091241a612bb421d157ab` |
| 8 | `app-debug.apk` | 19,705,902 | `bea0ee4a2dcddcc675965a4e8b64ee4c9ee81e95af2e2768ef1746ec250e1c54` |
| 9 | `patriki_0.7.0_x64-setup.exe` | 2,367,462 | `e33d35b2052202c6b7ba9585fad4588c0652c5f54123f1a9dd8c46d4534ea778` |
| 9 | `patriki_0.7.0_x64_en-US.msi` | 3,043,328 | `cd6c23c3d1e040fcb303cc3f4de0cb5c0be27e28f8dc25ee8f5fd8dc0b7b57d5` |
| 9 | `patriki_0.7.0_amd64.AppImage` | 81,476,088 | `f175562e36a908a9691157ece31379b3716a550658f234c220ba966581a9b62c` |
| 9 | `patriki_0.7.0_amd64.deb` | 3,007,020 | `92f8a939bd37fa506492f691fec00b206c216ffefb20b1e910c38a29dc93e44d` |
| 9 | `patriki-0.7.0-1.x86_64.rpm` | 3,011,811 | `0c496e5976c9e1d8210dbd00383d5dfee3aa660a40f04de4d26cda9cf66b87b6` |
| 9 | `patriki_0.7.0_aarch64.dmg` | 2,856,540 | `3011cb5fb6bddf7991d8e0789225682fcbd89237fabc9779c3038948c9e89a40` |
| 9 | `app-debug.apk` | 19,835,548 | `cd79291d32e18025f986afa148a30d811e89ed62205b617cdbcd2b0ab00871a1` |

The artifact links may require repository access and expire under CI retention. No link here represents a newly published GitHub Release. A trusted Windows publisher has not been established; expect SmartScreen warnings for unsigned builds.

## 13. Release workflow and documentation consistency

1. `README.md:5-27` and `README.fa.md:7-26` correctly identify the last pre-release and outstanding physical tests, but the development banner describes 0.6.0 and does not describe the 0.7.0 experience. The Windows 0.3.1 paragraphs are historical, not current capability evidence. The English description of Android as not a release target needs to distinguish the debug attachment from an end-user release build.
2. [English LAN](../LAN.md) and [Persian LAN](../LAN.fa.md) agree on native-only local play, manual fallback, foreground host, the 24 eligible games and the hardware caveat. The [setup guide](../SETUP.md) lists JDK 21 and SDK 37. Add its missing connection to the LAN guide’s pinned NDK and four Rust targets before directing builders there. Document the actual camera chooser observed on each authorized device.
3. The [experience review](PATRIKI_0.7.0_EXPERIENCE_REPORT.md) explains themes, audio controls, stickers, licensing, builds and limitations. It is development evidence, not release notes. The [English](RELEASE_NOTES_0.5.0.md) and [Persian](RELEASE_NOTES_0.5.0.fa.md) 0.5.0 notes describe a test APK, not qualification for either newer version. The [testing guide](../TESTING.md) and [operator guide](../deployment/PRODUCTION_DEPLOYMENT.md) are useful but do not prove a publicly available service.
4. `.github/workflows/release.yml:41-60` checks version, annotated tag and main ancestry, nonempty English and Persian release notes, and a separate final release report with the approved decision marker on tag pushes. No `RELEASE_NOTES_0.7.0.md`, `RELEASE_NOTES_0.7.0.fa.md` or `PATRIKI_0.7.0_FINAL_RELEASE_REPORT.md` exists on the reviewed head. The equivalent three 0.6.0 files are absent on PR 8 if a separate release is intended. This **qualification report is not that approval file**. No positive marker was added.
5. `release.yml:180-262` depends on validation, CI, Windows, desktop Unix and Android. It stages a debug APK for inclusion. `tools/release/publish-prerelease.sh` is the single pre-release publisher and would check the downloads. No workflow was dispatched, no tag was made and none of those publication steps ran during this review. Do not infer a successful release dry run from PR CI.

## 14. Findings requiring owner action

Severity below is a release risk, not a CVSS score. A missing mandatory test is a blocker even when no code failure has been shown. No confirmed critical product defect requiring a code patch was isolated in these exercises.

| Priority | Evidence and location | Impact | Recommended next action |
| --- | --- | --- | --- |
| Blocker | Physical matrix in section 5, especially Windows and Android | Core offline hotspot claim is unproven. | Obtain two authorized devices and repeat both directions, discovery, manual fallback, QR, loss and recovery with build evidence. |
| Blocker | `.github/workflows/release.yml:41-60`; missing bilingual notes and approval report | Release validation would stop. Heads are not on main. | Resolve the actual remaining gates, then prepare accurate notes and obtain the owner’s decision. Do not change the workflow to bypass missing evidence. |
| High | Android debug flags, source maps and attachment step in section 13 | A debugging build could be mistaken for a consumer release. | Decide if Android is explicitly test-only or a distribution target. For distribution, use the approved signing process, remove development maps, confirm install and upgrades on real phones and check the final APK. |
| High | Installed desktop upgrade coverage is from 0.3.1 only | Upgrade from the actual 0.5.0 baseline and any 0.6.0 pilot is not established. | Use authorized disposable Windows hosts to check current-version NSIS and MSI paths, saved history, favorites, language, audio and removal. |
| Medium | Audio analysis and lifecycle limits, section 6 | Long sessions, interruptions and driver behavior could differ from measured buffers. | Listen with speakers and headphones, switch windows and apps, interrupt and resume on mobile and assess repeated loops. |
| Medium | Vite warning, limited soak and elevated retained listener baseline, section 10 | Initial load and low-end memory or power may be worse on devices. | Measure longer runs with device tools, compare retained objects and defer nonessential language resources only after profiling. |
| Medium | `Expressions.tsx:352-370` and two database rows for an intentional repeated choice | One visible count can consume more than one stored message and part of the history window. | Decide repeat semantics and acceptance criteria before changing persistence. No server or schema redesign was attempted. |
| Low | `Expressions.tsx:99-114` and English translation entries for the filter and sticker | Two accessible buttons named “Celebrate” cause ambiguity. | Give the category and sticker distinct contextual accessible names in both languages. |
| Low | `games/battleship/src/renderer/Board.tsx:45,112-148` | Shuffle changes placement without the intended decorative ring. | Anchor the placement state and cover both motion preferences in a focused regression test. |
| Low | `README.md`, `README.fa.md`, `docs/SETUP.md` | Mixed historical and current descriptions may confuse testers. | Separate historical builds, current development, operator requirements and physical qualification status. |

## 15. Commands, inputs and limitations of reproduction

The following are the commands and execution forms used. Run them from a matching checkout with pre-existing dependencies, not against production. Variables in angle brackets or uppercase shell variables denote local runtime paths, IDs or private ephemeral settings. Secret values and temporary invitation strings are intentionally omitted. The checks below do not install software. The existing hosted setup performed its own frozen installation.

### Repository and hosted evidence

```text
git remote get-url origin
git status --porcelain=v1 --branch --untracked-files=normal
git ls-remote --symref origin HEAD refs/heads/* refs/tags/*
git show -s --format=%H %T %cI %s <sha>
git merge-base <base> <head>
git rev-list --left-right --count <base>...<head>
git diff --shortstat <base> <head>
git diff --name-status --no-renames <base> <head>
git diff --check <base> <head>
git ls-tree -r -z <sha>
git log --no-merges --pretty=medium -p --no-ext-diff <main>..<experience> | git patch-id --stable
gh repo view Abolfazlrwm/patriki --json nameWithOwner,defaultBranchRef,visibility,url
gh pr view <8-or-9> --repo Abolfazlrwm/patriki --json number,state,url,title,isDraft,isCrossRepository,headRefName,headRefOid,headRepositoryOwner,baseRefName,baseRefOid,mergeable,mergeStateStatus,reviewDecision,mergedAt,closedAt,autoMergeRequest,changedFiles,additions,deletions,statusCheckRollup
gh api repos/Abolfazlrwm/patriki/branches/main
gh api repos/Abolfazlrwm/patriki/releases?per_page=100
gh api repos/Abolfazlrwm/patriki/commits/<head>/check-runs?per_page=100
gh api repos/Abolfazlrwm/patriki/git/commits/<checkout>
gh api repos/Abolfazlrwm/patriki/actions/runs?head_sha=<head>&per_page=100
gh api repos/Abolfazlrwm/patriki/actions/runs/<run-id>
gh api repos/Abolfazlrwm/patriki/actions/jobs/<job-id>
gh api --allow-escape-sequences repos/Abolfazlrwm/patriki/actions/jobs/<job-id>/logs
gh api repos/Abolfazlrwm/patriki/actions/runs/<run-id>/artifacts
gh api --allow-escape-sequences repos/Abolfazlrwm/patriki/actions/artifacts/<artifact-id>/zip
```

The last command’s binary stdout was consumed in memory, never printed. GitHub GraphQL read `reviewThreads` and `reviews` for both PRs. The repository’s `main`, head refs and tag refs were read remotely and compared with available Git objects. This avoided moving any branch or tag. Python used `hashlib.sha256` and `zipfile` to check archive and product bytes and read the APK manifest. A read-only Windows Installer database handle and `expand.exe -F:<file-id> <cabinet> <scratch>` extracted the test executable, followed by `Get-AuthenticodeSignature` on that executable and the MSI. This did not register an installation.

### Local tests actually run

```text
node --version
pnpm -v
node tools/release/check-version.mjs
node tools/i18n/check-parity.mjs
node tools/licenses/check-licenses.mjs --check-notices
pnpm audit --registry=https://registry.npmjs.org --json
node --test apps/desktop/scripts/webview2-readiness.test.mjs

# apps/web
node ../../node_modules/vitest/vitest.mjs run --no-cache
node node_modules/vite/bin/vite.js build --outDir <QA>/vite
node node_modules/vite/bin/vite.js preview --outDir <QA>/vite --host 127.0.0.1 --port 7173 --strictPort
node node_modules/@playwright/test/cli.js test --config <QA>/qualification.config.cjs
node --input-type=module -

# apps/server: a new memory-backed test database only
node node_modules/prisma/build/index.js validate
node node_modules/prisma/build/index.js migrate deploy
node ../../node_modules/typescript/bin/tsc -p tsconfig.build.json --outDir <server-QA> --pretty false
node --import <local-workspace-resolution-hook> <server-QA>/main.js

# Windows test directory and adapter selected via the driver's environment
node --input-type=module -
```

- `<QA>` was the ignored workspace path `.cache/q070-9ec213cccf`; `<server-QA>` was the matching private output under `apps/server/.cache`. Existing Docker images were pinned to the development digests, without pulling. PostgreSQL 18.7 and Redis 8 ran in new, separately labelled, auto-removing containers with loopback-only dynamic host ports, in-memory data and no user volume. Existing services and production databases were not selected. Prisma applied the existing 11 migrations only to the fresh scratch database. No migration was authored.
- The web build used the checked-out TypeScript sources. The server used an isolated compiler output and a temporary ESM emit for 33 internal workspace packages. An initial scratch launch found module-format and dependency-resolution issues; one diagnostic also had a duplicate import. These were harness errors, not changes to the repository. The run used a process-local module resolver for already installed SDK dependencies. Server readiness and the proxy through the live preview both succeeded. No production settings or credentials were used.
- Local results: 47 web Vitest tests passed with cache disabled, 3 Windows startup marker tests passed, 42 existing Playwright tests passed on Edge in about 1.2 minutes with two workers, no retries, live services enabled and traces off. Local Edge and web tests overlap CI; do not add them to CI totals. The production preview used the repository proxy to the local test server at port 3317. The separate service stack in hosted CI was not exposed publicly.
- The additional scripts were one-off Node module programs on standard input, not new checked-in test files or a single packaged command. They used the existing Playwright dependency and the actual compiled site, browser contexts with separate storage, the original Windows driver with screenshot observations added in memory, and standard Web Audio and browser performance counters. Sections 6–10 describe their exact parameters and measured outputs. The additional matrices count observations, not new Vitest cases. For reproduction use the relevant UI and controls, not the historical private profile, credentials or old generated paths.
- For movement, the observer called the original `Element.animate`, sampled event and overlay counts and checked the route after exit. The draw used cells `0,1,2,4,3,5,7,6,8`. Chess castling used `e2e4 e7e5 g1f3 b8c6 f1c4 g8f6 e1g1`; mate used `f2f3 e7e5 g2g4 d8h4`. The double jump and crown ended with the legal path `28,42,60`. Four in a Row used zero-based columns `3,4,3,4,3,4,3`. The browser network interruption came after the third accepted move. It was not a Wi-Fi test.
- For scheduling, the observers called the original Web Audio methods, counted loop starts, stops, fades and effect nodes, and used an offline context for the buffer checks. For the soak, collect the catalog heap and DOM counters after each of five cycles: Four in a Row, Chess, Reversi, Tic-Tac-Toe, 2048, Sudoku, Snake, Light Cycles and Breakout. CPU used `SystemInfo.getProcessInfo` for the private headless browser only. No other user browser was driven.

### Hosted commands checked in the exact job logs

```text
pnpm install --frozen-lockfile
pnpm run format:check
pnpm run lint
pnpm run typecheck
pnpm run test
pnpm run deps:check
pnpm run i18n:check
pnpm run registry:check
pnpm run version:check
pnpm run installer:check
pnpm run licenses:check
pnpm audit --audit-level high
pnpm run build
pnpm exec prisma validate
pnpm run db:check-migrations --from v0.3.0
pnpm run db:check-migrations --from v0.3.1
pnpm exec playwright test
bash tools/release/qualify-lan-namespaces.sh
bash tools/release/online-qualification/qualify-stack.sh browser
pnpm run build:desktop
./tools/release/qualify-nsis-standard-user.ps1
./tools/release/qualify-windows-040.ps1 -Root (Resolve-Path .).Path
pnpm run mobile:sync
./gradlew assembleDebug --no-daemon
node tools/docs-qa/run-all.mjs
```

CI uses the server working directory for Prisma and migration comparison, the web working directory for Playwright, and the Android project for Gradle. `TEST_REQUIRE_SERVICES=true` is set for the integration job. Use the linked job definitions and logs for platform setup, OS-specific steps and prerequisites. The local review did not install a JDK, Android SDK or more software.

## 16. Visual evidence and handling

- [Layout, sound controls, picker, loading and error views](qualification-070/visual.webp)
- [Actual games, special moves and results](qualification-070/gameplay.webp)
- [Online chat, masked lobby and native Windows LAN guest](qualification-070/network.webp)
- [Animated browser match capture](qualification-070/match.webp)

These are new, local screenshots of the reviewed implementation. Contact sheets are cropped and scaled for readability, with captions and sensitive fields excluded. The recording uses the real frame times and an additional hold at the end, without sound. No public test server, device recording or design mockup was used. The stored media do not imply a hardware pass.

## 17. Final recommendation

**NOT READY FOR RELEASE.** Keep both PRs open. Authorize the physical matrix and listening review first. Resolve the Android distribution decision, validate current-version upgrades and prepare the required bilingual release documents only when the missing evidence exists. After owner approval, integrate PR 8 before retargeting PR 9 and repeat qualification on the integrated main and its exact artifacts. No merge, tag, release, binary publication, deployment or infrastructure change was made by this qualification.
