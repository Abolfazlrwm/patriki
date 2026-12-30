# Patriki 0.7.1 — final qualification report

**PR READY — RELEASE BLOCKED.** [PR 10](https://github.com/Abolfazlrwm/patriki/pull/10) is open for review. No merge, tag, public release, production data change or server deployment. The [stable desktop release remains 0.7.0](https://github.com/Abolfazlrwm/patriki/releases/tag/v0.7.0). Do not install or distribute the unsigned Android build. Technical success does not substitute for physical testing or key custody.

[Preserved inputs](PATRIKI_0.7.1_RELEASE_SNAPSHOT.md) · [Android build report](PATRIKI_0.7.1_ANDROID_BUILD_REPORT.md) · [Signing and recovery](ANDROID_SIGNING_0.7.1.md) · [English notes](RELEASE_NOTES_0.7.1.md) · [یادداشت فارسی](RELEASE_NOTES_0.7.1.fa.md)

<div dir="rtl" lang="fa">

## جمع‌بندی برای مالک

درخواست ۱۰ آمادهٔ بازبینی است، اما انتشار مسدود است. شناسهٔ برنامه ثابت مانده و نسخهٔ اندروید ۰٫۷٫۱ با کد ۷۰۱ در حالت Release ساخته شده است. امضای تولید در دسترس نبود. فایل بدون امضا فقط برای بررسی داخلی است. ارتقای واقعی هر دو نصب‌کنندهٔ ویندوز از ۰٫۷٫۰ با حساب موقت روی رانر ویندوز آزموده شد. این کار به داده‌های شخصی کاربر دست نزد.

موفقیت کنترل‌های خودکار، آزمون گوشی یا شنیدن صدا محسوب نمی‌شود. برای ادامه، مالک باید هویت معتبر امضای برنامه و اثرانگشت عمومی مستقل را در محیط خصوصی تأمین کند. پس از آن نصب و ارتقای سازگار، هات‌اسپات آفلاین در هر دو جهت، مجوزها، دوربین، اتصال مجدد و ارزیابی با بلندگو و هدفون لازم‌اند. هیچ کلید، رمز، تصویر دعوت‌نامه یا اطلاعات شبکه را در گفتگو یا PR قرار ندهید.

</div>

## Source, checks and evidence boundaries

The following tables record the tested software revision before the documentation handoff. They are not hashes of a future tag. The PR timeline carries the check IDs for subsequent documentation commits; each rebuild needs its own receipt. Never mix different runs or silently reuse an old installer.

| Item | Observed value |
| --- | --- |
| Base | `main` at `70233c0bed47ea1ffb978d1b8955fde7fc8f030d`, also the peeled target of `v0.7.0` |
| Prior annotated object | `aa3fa1f8d8c91d94fac56367f1f458674e4fd220` — release ID `482067501`; eight original asset IDs, sizes and digests matched the previously downloaded public files |
| Branch | `release/0.7.1-signing-device-qualification` |
| Tested source | [`e33064fd32c6f3932e55d708c7dbafc0a9386d29`](https://github.com/Abolfazlrwm/patriki/commit/e33064fd32c6f3932e55d708c7dbafc0a9386d29) |
| GitHub PR checkout | `ac2eae84f2be3e5879c0979104afa5461048b6ab`, matching source tree `fc8b2e121d065e42d9ba70d071973259335e518f`. A synthetic checkout is not a main merge. |
| CI | [49369543006](https://github.com/Abolfazlrwm/patriki/actions/runs/49369543006), [desktop 49369543089](https://github.com/Abolfazlrwm/patriki/actions/runs/49369543089), [Android 49369542952](https://github.com/Abolfazlrwm/patriki/actions/runs/49369542952). All 13 jobs succeeded, attempt 1. |
| Final release identity | No 0.7.1 merge SHA, tag, release URL or published artifact. The report grants no release approval. |

## Verified in CI

- [Vitest](https://github.com/Abolfazlrwm/patriki/actions/runs/49369543006/job/151938321977): 475 passed in 37 workspace test summaries, 39 successful tasks. [Playwright](https://github.com/Abolfazlrwm/patriki/actions/runs/49369543006/job/151938322349): 46 passed. No failed or skipped cases reported in either summary. [Android policy](https://github.com/Abolfazlrwm/patriki/actions/runs/49369542952/job/151938322912): seven Python tests passed. The latter test parser and rejection paths, not actual signing.
- [Quality](https://github.com/Abolfazlrwm/patriki/actions/runs/49369543006/job/151938322166): frozen install, formatting, ESLint, TypeScript, package boundaries, registry of 30 games, 31 language pairs with 1,305 keys, 47 version declarations and WiX template check passed. [Documentation](https://github.com/Abolfazlrwm/patriki/actions/runs/49369543006/job/151938322370) passed. [Dependency and license checks](https://github.com/Abolfazlrwm/patriki/actions/runs/49369543006/job/151938322277) reported no known dependency issues in that run. This is not a penetration test.
- [Prisma and migration tests](https://github.com/Abolfazlrwm/patriki/actions/runs/49369543006/job/151938322185) passed on disposable databases. Compared fresh installs and upgrades from 0.3.0, 0.3.1, 0.5.0 and 0.7.0. The 11 migrations from 0.7.0 were current, with no new migration, no drift and preserved seeded user, credential, profile, session, room, membership and game rows. This is not production restoration evidence.
- [Isolated online regression](https://github.com/Abolfazlrwm/patriki/actions/runs/49369543006/job/151938322105): two mailbox deliveries via the private test stack, two clients and two completed server results, 14 unique actions, zero public rating writes and two ranked rating writes. No hosted public service was created.

## Platform matrix

| Platform | Evidence and scope | Missing or blocked |
| --- | --- | --- |
| Windows x64 | [CI runner](https://github.com/Abolfazlrwm/patriki/actions/runs/49369543089/job/151938324414): NSIS and MSI fresh installation, launch, shutdown, uninstall and original 0.7.0 upgrades. Pinned 0.3.1 and 0.5.0 checks retained. Standard-user WebView before and after both 0.7.0 upgrades preserved Persian, dark theme, Hex favorite, game record, recent result, table finish, reduced motion, volume, mute, effects and per-game music. Confirmed new favorite and Go AI after restart, shortcuts and separate install directories. | Both unsigned; no trusted signing or timestamp verification, no SmartScreen reputation claim. No Windows 10 or physical hotspot certification. |
| Android | [Release variant](https://github.com/Abolfazlrwm/patriki/actions/runs/49369542952/job/151938322912): R8, four native ABIs, version 701, permission list, QR chunks, release settings and container checks. | **BUILT BUT NOT INSTALLED.** No authorized production signer or verified signer fingerprint. No phone launch, update, uninstall or store qualification. |
| macOS | [Hosted Apple silicon](https://github.com/Abolfazlrwm/patriki/actions/runs/49369543089/job/151938324404): DMG verified, mounted and copied, version and architecture checked, real window, offline two-player result, normal quit. Four bridge processes used an isolated alias. | No authorized Apple identity, Developer ID signing, notarization, stapling or Gatekeeper acceptance. Not a consumer-device test. |
| Linux x86-64 | [Ubuntu runner](https://github.com/Abolfazlrwm/patriki/actions/runs/49369543089/job/151938324106): all three ELF build IDs matched. Installed DEB completed a seven-move game and two native clients completed two online matches with peer recovery, 14 unique moves and two results; normal quit. | RPM and AppImage verified by extraction, not independently installed. No physical cross-device LAN run. |
| iOS | No release pipeline tested | Not a release target. |

## Physical hardware — NOT TESTED

The available host inventory identified Windows 11 Pro x64, build 26300, model `82SF`. This is environment metadata, not a physical test. No authorized Android device, device model, Android OS version, working local ADB link or matching release signer was available. No physical hotspot was created, upstream connectivity was not changed and no personal installation was modified. No physical screenshots, camera scans, listening sign-off or signal-loss logs exist. The following rows are **not** successful test cases.

| ID | Devices and planned host | Network and input | Game and acceptance observation needed | Actual outcome, recovery and errors |
| --- | --- | --- | --- | --- |
| A | Windows host, Android guest | Private hotspot, upstream off; discovery, full IP pairing, leave and rejoin by camera QR | Four in a Row, compare all 42 cells after each of seven moves and terminal result | NOT TESTED; no usable phone. Recovery and error observations unavailable. |
| B | Android host, Windows guest | Reverse roles, no upstream, manual and QR image plus discovery | Four in a Row, host authority, out-of-turn and invalid move handling, duplicate delivery and guest departure | NOT TESTED; no signed Android app. No recovery or error evidence. |
| C | Both hosting directions | Turn off guest Wi-Fi after move three, then reconnect within 90 seconds | Same seat, exact board, turn, no duplicate move or result; also check expired lease separately | NOT TESTED; no physical Wi-Fi interruption. |
| D | Both roles, two devices | Trusted local network only | Chess or Checkers, then Crazy Eights with two players. Verify private hands without recording them. Hearts needs four seats. | NOT TESTED; not replaced by a simulator. |
| E | Terminate each host in turn | Guest remains on private network | Room ends, no reassignment, no automatic host migration | NOT TESTED on hardware; no crash or recovery claim. |

Use two disposable profiles and authorized hardware. Record exact build hashes, model, OS version, hotspot provider, upstream status, connection method, game, move sequence, observed boards, result, elapsed reconnect time and redacted errors. Use columns 4, 5, 4, 5, 4, 5, 4 counted from the left for the basic win. Check roster names at both ends. Repeat with multicast unavailable. Do not retain room codes, QR data, pairing values, Wi-Fi identifiers, real names or private hands in shared evidence. See [LAN instructions](../LAN.md) and [راهنمای فارسی](../LAN.fa.md).

### Android permission, QR and lifecycle checklist

On a disposable signed build, verify first use on API 37 or later, denial, permission recovery in Settings and another interface check. Also test a supported earlier Android version. Test the external camera chooser and fallback, refusal or cancellation, low light, image rotation, saved image selection, corrupt input, host-code fallback and app resume. Test network changes, app background and foreground, screen rotation, session restart, and termination while hosting. Check settings and favorites survive an authorized same-signer upgrade. The publicly unsigned baseline cannot supply that proof. **All physical items are NOT TESTED.**

## Simulation and software evidence

- [Offline LAN job](https://github.com/Abolfazlrwm/patriki/actions/runs/49369543006/job/151938321558): native peers on an isolated network without an internet route. DNS-SD, manual admission with multicast blocked, invalid actions, duplicate retry, recovered seat and four private Hearts views were exercised. On the Windows runner two separate installed processes with offline WebViews played full games with manual and QR image admission. A displayed image is not a phone camera.
- The Edge browser used a test-only Capacitor bridge at 390 by 844 CSS pixels. It verified explicit consent, denial, retry, clearing stale choices, rejection of an invalid photo, separate inputs and RTL/LTR layout. No native permission manager ran. The screenshots below are the actual browser UI with this fixture, not phone evidence. No real pairing value was present.

![Browser simulation only: English explanation, Persian denial and QR alternatives](qualification-071/lan-permissions.webp)

### Audio

The browser rendered nine tracks and 21 cues through Web Audio. Each isolated buffer was finite and non-silent, with quiet ends and peak below full scale. Tests also covered gesture gating, volume and mute persistence, game transitions, repeated events, visibility lifecycle, interruptions and reduced motion. These checks cannot approve pleasantness, simultaneous output levels, distortion, driver behavior or real Android focus handling. **Speakers and headphones: NOT TESTED.** OS sound device entries do not establish an attached headset or a human listener. No output hardware model or human rating was recorded.

For human approval, use the [inventory](PATRIKI_0.7.0_EXPERIENCE_REPORT.md) as a listening sheet. Record tester, host OS, output model, volume and anomalies for each track and cue on speakers and headphones. Check repeated loops, fades, volume jumps, effects only, music only, master mute, per-game silence, a rematch, a reconnect, window switching, phone interruption and resume, then restart to verify saved preferences. Do not treat a waveform check as a listening test.

## Privacy and operational boundaries

The host remains authoritative; no engine, ranking, protocol or database schema was replaced. Reviewed the LAN room, platform adapter, host and native transport. Invitations remain in memory, expire after ten minutes or when play starts and can be replaced. Manual admission uses an identity prefix and short code; QR carries the full certificate pin and temporary bearer value. TLS 1.3 pinning, input limits, rate controls and the 90-second seat lease remain in place. An invitation image may be retained by the system camera or picker. Keep it private. The device UI has no permission to turn on a hotspot.

Signing inspection was limited to configured inputs, repository and release-environment secret counts, project metadata and eligible Windows code signing entries. No private key or credential was requested or committed. No approved release credentials were available. See [Windows setup](CODE_SIGNING_SETUP.md). For macOS the owner needs an approved Developer ID Application identity and a protected Apple notarization account. Check nested code, sign the bundle and image, submit and wait, staple and verify the ticket and test Gatekeeper on a clean host before claiming trust.

## Internal artifact evidence — software revision only

These are **not released assets**. The four Actions ZIP digests and the seven binary digests were checked independently. Programs inside the Linux packages matched the expected architecture and GNU build ID. Windows and Apple formats and the Android content were also checked. Rebuilt files can differ even for a documentation follow-up. Use the manifest attached to that exact run, not the table below, to check any other build.

| Internal build file | Bytes | SHA-256 |
| --- | ---: | --- |
| `patriki_0.7.1_x64-setup.exe` | 2,359,499 | `44f82bb21a9fa799018e62b15bf5e054f1716a46fe5c5559979a13f7c245d7f8` |
| `patriki_0.7.1_x64_en-US.msi` | 3,035,136 | `c596a6632f86fd07cc17c748dde48b51ab26065024f9b1e6983321e709e0216a` |
| `patriki_0.7.1_amd64.deb` | 2,998,134 | `83a2e661d5d33afb1afddb07cbe140ab67a6aad2824dfc8386c007f0587f44f1` |
| `patriki-0.7.1-1.x86_64.rpm` | 3,002,909 | `1d3a0af472986e1e773bd22629f30b4c1ed5dc2a2613c7552b465a5e4943ae3a` |
| `patriki_0.7.1_amd64.AppImage` | 81,471,992 | `afc3c2acd59747bcae3e1b3d5d263ecfc4116a0fb485e670b7f25a866a3dab86` |
| `patriki_0.7.1_aarch64.dmg` | 2,846,488 | `42f9bc48c772dff97b2ee2a1b46112168c25667c51b32d3b8de02419eb014134` |
| `patriki_0.7.1_android_release_unsigned.apk` | 14,473,237 | `d5447fa6a178c1fbcf2baea2f30e4c516445ee4e72212e08c5ca7d11d8d4e01f` |

## Reproduction and non-passing attempts

Use the linked jobs for pinned images, SDK setup and disposable service configuration. The CI jobs execute the following in the appropriate root, server, web or Android working directory:

```text
pnpm install --frozen-lockfile
pnpm run format:check
pnpm run lint
pnpm run typecheck
pnpm run deps:check
pnpm run registry:check
pnpm run i18n:check
pnpm run version:check
pnpm run installer:check
pnpm run test
pnpm run licenses:check
pnpm audit --audit-level high
pnpm exec prisma validate
pnpm run db:check-migrations --from v0.3.0
pnpm run db:check-migrations --from v0.3.1
pnpm run db:check-migrations --from v0.5.0
pnpm run db:check-migrations --from v0.7.0
pnpm run build
pnpm exec playwright test
bash tools/release/qualify-lan-namespaces.sh
bash tools/release/online-qualification/qualify-stack.sh browser
pnpm run build:desktop
./tools/release/qualify-nsis-standard-user.ps1
./tools/release/qualify-windows-040.ps1 -Root (Resolve-Path .).Path
pnpm run mobile:sync
python3 -B tools/release/test_android_release.py -v
./gradlew assembleDebug assembleRelease --no-daemon
node tools/docs-qa/run-all.mjs
```

Local Windows checks used Node 24.16.0, pnpm 12.28.0 and Edge 159.0.4402.55. Forty-two focused LAN and audio tests and four focused browser checks passed; these overlap CI and are not added to its totals. Local review initially flagged spelling in the snapshot, a synchronous state update and unsafe typing in a test. Corrected those before pushing. The first focused browser run had three passes and one failure: the new test combined the two legitimate `puzzle` names as one. It now checks distinct track and cue namespaces and requires all 30 signals. No assertion was removed. Native builds ran on GitHub, not on a local Android SDK.

## Remaining release gates

1. Obtain independently approved signer continuity and an installable signed release APK. Do not generate a substitute identity. No production signer fingerprint exists in this report.
2. Complete the signed phone and physical hotspot tests, or explicitly retain the unavailability exception without claiming device certification. Record human listening separately.
3. Review delivery of the signed APK through the protected single publisher. The current tag assembly rejects the unsigned 0.7.1 payload. Do not bypass the block or inherit the special 0.7.0 approval.
4. Recheck the final PR, merged source, signing evidence, all jobs, exact release packages and anonymous downloads only when authorized gates pass. No tag or public release was used to test this branch.
