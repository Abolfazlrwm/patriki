# Patriki 0.7.0 — release evidence and decision

[English installation](RELEASE_NOTES_0.7.0.md) · [نصب فارسی](RELEASE_NOTES_0.7.0.fa.md) · [Release procedure](RELEASE_WORKFLOW_0.7.0.md) · [GitHub release record](https://github.com/Abolfazlrwm/patriki/releases/tag/v0.7.0)

## Scope of the decision

The owner authorized a desktop software release with disclosed limitations, not certification of a phone or hotspot. The [earlier independent qualification](PATRIKI_0.7.0_FINAL_QUALIFICATION_REPORT.md) remains a historical record of its original heads. This document adds stabilization evidence and separately records what must still pass on the final commit. An approval to run the gates is not evidence of passing them. No new game, public service, production data change or new migration is part of the release.

<div dir="rtl" lang="fa">

## محدودهٔ تأیید

انتشار نرم‌افزار دسکتاپ با اعلام محدودیت‌ها مجاز است؛ این تصمیم تأیید گوشی یا هات‌اسپات واقعی نیست. آزمون‌های ویندوز روی رایانهٔ موقت، آزمون مک با برنامهٔ کپی‌شده از تصویر و آزمون لینوکس با بستهٔ دبیان انجام شده‌اند. ساخت اندروید بهینه اما بدون امضا و غیرقابل نصب است. گوشی، دوربین، قطع واقعی وای‌فای و کیفیت شنیداری تأیید نشده‌اند. سرور عمومی وجود ندارد. سوابق نهایی ساخت، اندازه و هش هر فایل فقط با برچسب دقیق همان نسخه معتبرند.

</div>

## Software release gates

The first line below is the minimum original workflow gate, not a claim of publication. The second records the specific owner authorization for 0.7.0 only. **Conditional approval:** the integrated PR, exact main checks, manual main rehearsal, payload inspection and tag workflow must all pass before public delivery. The unsigned Android package is limited to technical inspection. Physical LAN acceptance remains **NOT VERIFIED**.

```text
RELEASE_DECISION: READY_FOR_PRERELEASE
OFFICIAL_RELEASE: v0.7.0
```

## Source record

- [Pre-release snapshot](PATRIKI_0.7.0_PRE_RELEASE_SNAPSHOT.md): original main and peeled `v0.5.0` at `b8be0b1659cf27231604e3fed91a619f8be50c82`. No `v0.6.0` release existed. The LAN feature is integrated via [PR 8](https://github.com/Abolfazlrwm/patriki/pull/8), original tip `9e4b99c3142d487ed30657a4bcf1f23a64a43ba5`. [PR 9](https://github.com/Abolfazlrwm/patriki/pull/9) originally targeted the LAN branch at head `5c99306ca96117e577511df7402b352b0ceb31ca`.
- The first complete stabilization run on `f5172c2b11a96735b11301ae01385ce47897857a` passed all 13 checks. The [CI run](https://github.com/Abolfazlrwm/patriki/actions/runs/49278304515), [desktop run](https://github.com/Abolfazlrwm/patriki/actions/runs/49278304364) and [Android run](https://github.com/Abolfazlrwm/patriki/actions/runs/49278304470) were PR checks, not release binaries.

- [PR 8 merge](https://github.com/Abolfazlrwm/patriki/commit/e5a58d8fbb3473b74e1a8a854371956d85d018cd) on 2026-12-14: `e5a58d8fbb3473b74e1a8a854371956d85d018cd`. Both parents and the LAN head tree were verified. All 126 changed paths matched the reviewed blobs and all 13 PR checks passed. PR 9 was then moved to that main branch. The 147 paths at its software tip still matched the original PR 9 delta; no LAN commit was duplicated or removed.
- Linux qualification initially failed at [the new package comparison](https://github.com/Abolfazlrwm/patriki/actions/runs/49306400635/job/151711932726). The [diagnostic run](https://github.com/Abolfazlrwm/patriki/actions/runs/49333204231/job/151807776123) localized the failure to the `rpm2cpio` and `cpio` extraction pipeline, not the version check. The first failed run's archive `16762516727` matched the Actions archive digest and all three enclosed checksums. Independent extraction found matching ELF build IDs. The DEB and RPM programs differed at the three-byte Tauri package marker, not the GNU build ID. Neither failed job was counted as a pass.
- The replacement checks RPM metadata, package digests and the declared executable SHA-256, extracts with `bsdtar`, then requires x86-64 ELF headers and the same build ID in all three Linux payloads. On `ad9da088146062ad427e69f8fba2d9fd97c412ef` the [Linux job](https://github.com/Abolfazlrwm/patriki/actions/runs/49334502608/job/151812675690) passed with build ID `2a20751f42a089c364c4313443983414c089e6a5`. [Workspace and browser](https://github.com/Abolfazlrwm/patriki/actions/runs/49334502180), [desktop](https://github.com/Abolfazlrwm/patriki/actions/runs/49334502608) and [Android](https://github.com/Abolfazlrwm/patriki/actions/runs/49334502048) passed all 13 checks on this software tip, including 475 workspace and 44 browser tests. These were before the base change; the new base requires its own fresh checks.
- The manifest verifier accepted a control set of seven files and rejected an extra file, changed byte, altered manifest and missing file. This is a verifier regression check, not evidence that a release has been uploaded.

- After changing the PR base, [Playwright setup](https://github.com/Abolfazlrwm/patriki/actions/runs/49339453116/job/151830308126) on `1ce6e3c641696f7e2d8b3f6ec200b26619ba5e87` failed before checkout: the runner could not bind Redis on host port 56418. No browser test passed in that job. CI now requests runner-assigned loopback ports for each PostgreSQL and Redis container. Health checks, disposable database names, mandatory services and all test assertions remain in effect. This change does not affect operator or local development ports.

## Stabilization against the qualification findings

| Area | Change and evidence |
| --- | --- |
| Repeated reactions | Under the existing participant or room transaction lock, the same sender, target and expression return the original row. A target must be an original message in the authorized conversation. A repeat does not change unread state. Plain messages and standalone stickers can repeat. Seven chat tests passed including the concurrent write regression. No historical rows were deleted. |
| Accessibility | Separate bilingual labels for the celebration filter and sticker, placement feedback attached to the board, regression checks with and without motion. No rules, AI or rating changes. |
| Delivery | Production Vite source maps disabled. React and game messages grouped separately. Settings, About and operator picker deferred. The music synthesizer and original sticker art remain lazy. |
| Performance | Local Edge, five sequential cold loopback samples: entry script 580,273 to 261,059 bytes. Total startup JavaScript 704,506 to 695,511 decoded bytes, 215,899 to 200,731 bytes compressed with gzip level 6. Requests 31 to 5. Median observed startup 1,031 to 757 ms. This small local sample is not a device performance guarantee. |
| Sound | Edge 159.0.4402.55, offline Web Audio render of all 9 arrangements and 21 effects. Finite, non-silent individual buffers, peak absolute values 0.4161 and 0.3241 respectively, zero difference at sampled first and last frames. Not evidence of listening quality or maximum mixed output. Music off by default. Mute, settings persistence, motion preference and background behavior covered by automated tests. |
| Native distribution | Only verified release assets are eligible. The old debug APK is excluded. The four Android libraries and QR code paths are checked. The desktop installation tests use disposable profiles. |

## PR evidence, not a substitute for the tag run

- [475 workspace tests](https://github.com/Abolfazlrwm/patriki/actions/runs/49278304515/job/151614198969), 39 successful tasks, and [44 Chromium tests](https://github.com/Abolfazlrwm/patriki/actions/runs/49278304515/job/151614199093). No passing count here includes earlier runs. Type checking, formatting, ESLint, package boundaries, translations, 47 version declarations, installer template, license and dependency checks, builds and documentation passed on the indicated source. Dependency audit is not a penetration test.
- [Prisma](https://github.com/Abolfazlrwm/patriki/actions/runs/49278304515/job/151614199301) compared fresh and upgraded schemas on temporary databases. All 11 migrations from 0.5.0 applied. No new migration was pending; seeded user, account, profile, session, room, membership and game records matched. No schema drift. This is not a guarantee about arbitrary production data or a backup restoration test.
- [Offline native network](https://github.com/Abolfazlrwm/patriki/actions/runs/49278304515/job/151614199322) used four isolated network namespaces without a default route, including discovery, fallback with multicast blocked and private seat projections. [Physical test procedure](../LAN.md). [Play Pavilion experience](PATRIKI_0.7.0_EXPERIENCE_REPORT.md) covers original artwork, animation methods, music and accessibility.

## Platform matrix

| Target | Evidence on the stabilization source | Limits |
| --- | --- | --- |
| Windows x64 | [NSIS and MSI](https://github.com/Abolfazlrwm/patriki/actions/runs/49278304364/job/151614198204) installed, launched, upgraded from published 0.3.1 and 0.5.0, uninstalled. Registration, shortcuts, coexistence and stale folder covered. Both 0.5.0 paths reused an isolated ordinary-user profile and verified Persian, dark appearance, favorite, recent result, statistics, new mute preference after restart, LAN entry and Go AI. | No LAN credentials to migrate from 0.5.0. No released 0.6.0 baseline. No trusted Authenticode configured. SmartScreen may warn. Windows 10, high DPI and missing WebView2 not separately certified. |
| Linux x86-64 | [Debian installed](https://github.com/Abolfazlrwm/patriki/actions/runs/49278304364/job/151614198797), offline play, two native clients, two games with all moves checked, reconnect, no rating writes, normal quit. | RPM and AppImage built, not separately installed. Desktop environments and drivers vary. |
| macOS | [Apple silicon DMG](https://github.com/Abolfazlrwm/patriki/actions/runs/49278304364/job/151614198651) mounted, copied, launched, offline match finished, normal quit. LAN native processes tested using a private alias. | No Developer ID signing or notarization. No physical pair, Intel hardware or Gatekeeper certification. |
| Android | [Release variant](https://github.com/Abolfazlrwm/patriki/actions/runs/49278304470/job/151614198314) built with R8; SDK 26 minimum, target 37, code 700. Checked non-debug packaging, permissions, QR chunks, JNI, alignment and no maps. ABIs: `arm64-v8a`, `armeabi-v7a`, `x86_64`, `x86`. | **Unsigned inspection artifact only. Not installable.** No keystore or credentials. No device, upgrade, camera, rotation, foreground or real permission flow test. Android 17 and later require local-network permission. |
| iOS | No release build | Unsupported. |

Physical Windows ↔ Android in either direction and the remaining real Wi-Fi pairings are **NOT VERIFIED**. Two native processes on one machine are not two devices. Permission prompts, hotspot isolation, phone sleep, audio hardware and recovery from real Wi-Fi loss require separate device acceptance. Do not claim full hardware qualification. There is no public Patriki game service.

## Reproduction and publication record

The [workflow guide](RELEASE_WORKFLOW_0.7.0.md) defines the manual main rehearsal, tag approval, build identity, seven-file allowlist and independent public verification. The [test guide](../TESTING.md) and [qualification commands](PATRIKI_0.7.0_FINAL_QUALIFICATION_REPORT.md) describe the test environment. The stabilization run adds:

```text
node tools/release/check-version.mjs v0.7.0
node tools/release/check-wix-template.mjs
node --test apps/desktop/scripts/webview2-readiness.test.mjs
pnpm --filter @patriki/server db:check-migrations --from v0.5.0
pnpm mobile:sync
(cd apps/mobile/android && ./gradlew assembleDebug assembleRelease --no-daemon)
node tools/docs-qa/run-all.mjs
```

The current release report is a build input. It cannot contain its own Git hash, a future tag object or checksums of later builds. For the immutable source, final workflow run, exact file sizes and SHA-256 values, use the [tagged release record](https://github.com/Abolfazlrwm/patriki/releases/tag/v0.7.0) and its `SHA256SUMS.txt`. Use only matching tagged artifacts, never a PR or rehearsal archive. The release page is authoritative only after public downloads have been verified.
