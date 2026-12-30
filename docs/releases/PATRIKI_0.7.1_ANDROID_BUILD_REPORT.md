# Patriki 0.7.1 — Android build report

**BUILT BUT NOT INSTALLED. Production signing: BLOCKED.** This is a qualification record for [PR 10](https://github.com/Abolfazlrwm/patriki/pull/10), not a public download. The [signing guide](ANDROID_SIGNING_0.7.1.md) covers owner inputs, preservation of identity, backup and recovery. See [full qualification](PATRIKI_0.7.1_FINAL_QUALIFICATION_REPORT.md) for the physical test matrix.

## Exact engineering build

- Source head `e33064fd32c6f3932e55d708c7dbafc0a9386d29`, synthetic PR checkout `ac2eae84f2be3e5879c0979104afa5461048b6ab`, identical tree `fc8b2e121d065e42d9ba70d071973259335e518f`. Base `70233c0bed47ea1ffb978d1b8955fde7fc8f030d`. Not a release commit or tag.
- [Android run 49369542952, job 151938322912](https://github.com/Abolfazlrwm/patriki/actions/runs/49369542952/job/151938322912), hosted Linux, JDK 21, Android SDK 37, NDK `27.2.12479018`, Capacitor 9, AGP 9.4.1. Frozen installation, `pnpm mobile:sync`, `./gradlew assembleDebug assembleRelease --no-daemon` in the Android project. The debug variant is a regression check, not a delivery file.
- [Actions artifact 16798873078](https://github.com/Abolfazlrwm/patriki/actions/runs/49369542952/artifacts/16798873078): archive SHA-256 `604b043795b822eba2656029c8b500a5d7adeeec23f95e3071f2f237d823927d`. Actions retention is limited.
- `patriki_0.7.1_android_release_unsigned.apk` — 14,473,237 bytes, SHA-256 `d5447fa6a178c1fbcf2baea2f30e4c516445ee4e72212e08c5ca7d11d8d4e01f`. Archive digest, extracted manifest and APK SHA-256 independently matched. This hash is **not** a signing certificate fingerprint. Rebuilds must be checked against their own manifests.

## Verified in CI and by archive inspection

| Area | Result |
| --- | --- |
| Identity | `io.github.abolfazlrwm.patriki`; name `0.7.1`, code `701`; API 26 minimum, target 37. The bundled origin remains `https://localhost`. |
| Release content | Non-debug variant, R8 mapping present outside the APK. ZIP integrity checked on 585 entries. WebView debugging, native bridge logging, input capture override and mixed content disabled. No packaged source maps, detected development endpoint, signing store or test marker in the checked locations. This is a bounded content check, not proof about every string. |
| Permissions | Required Android system permissions: `INTERNET`, `CHANGE_WIFI_MULTICAST_STATE`, `ACCESS_LOCAL_NETWORK`. The system camera intent is visible through a query, not a broad camera or storage permission. The file provider is restricted to the application's external pictures directory. |
| Native code | Checked `arm64-v8a`, `armeabi-v7a`, `x86_64` and `x86` ELF class, machine and JNI methods. Checked 16 KB alignment of 64-bit load segments and `zipalign -c -P 16 4`. Actual device page size and behavior not tested. |
| Signature | The Android SDK verifier recognized the expected missing signature. This is not a successful signing test. No production certificate fingerprint is available. |
| Automated coverage | Seven Python policy regressions passed without keys. The browser test covered explanation, denial, retry, reset of stale selections, invalid photos and separate inputs in both languages. It did not exercise the native OS. |

## Confirmed issues addressed

The previous production web bundle included the desktop development origin in an adapter allowlist, not an active game endpoint. The origin is now supplied only by Vite development mode. A regression check rejects development port literals in packaged web assets. The old LAN screen enumerated interfaces on mount, a failed refresh could leave an earlier selection usable, and the same capture input did not independently expose the file picker. Android now explains the request before an explicit check, clears stale state and offers a separate saved-photo path. The pinned chooser resolves an external camera intent before opening it. An explicit visibility query supports that path. No direct camera permission was added.

## Not verified on a real phone

No authorized release keystore or paired device was available. No signature was produced, and no launch, upgrade, uninstall, device permission prompt, live camera capture, poor-light scan, background transition, rotation, Wi-Fi recovery or speaker test was performed. Neither Play Store readiness nor Android ↔ Windows compatibility is asserted. Do not try to install an unsigned inspection artifact or erase an existing installation. Use the [owner handoff](ANDROID_SIGNING_0.7.1.md) first.

<div dir="rtl" lang="fa">

## خلاصهٔ فارسی

بستهٔ Release با شناسهٔ ثابت برنامه، نسخهٔ ۰٫۷٫۱ و کد ۷۰۱ برای چهار معماری ساخته و کنترل شد. هش فایل با خروجی همان اجرا مطابقت داشت. بررسی SDK نشان داد امضا وجود ندارد؛ اثرانگشت ناشر در دسترس نیست. فایل فقط برای بررسی داخلی است و قابل نصب نیست. تست مرورگر برای پیام‌های مجوز، جای دوربین، نصب، ارتقا، شبکه و صدای گوشی واقعی را نمی‌گیرد.

</div>
