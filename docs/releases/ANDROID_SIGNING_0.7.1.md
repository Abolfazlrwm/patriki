# Patriki 0.7.1 — Android signing and device handoff

**Status: blocked, no release signing identity supplied.** The [build report](PATRIKI_0.7.1_ANDROID_BUILD_REPORT.md) concerns unsigned inspection bytes only. No production key was created or recovered, no certificate was verified against an installation, and no release was published. The [0.7.0 snapshot](PATRIKI_0.7.1_RELEASE_SNAPSHOT.md) identifies the preserved baseline.

## Identity before installation

- Keep the app ID `io.github.abolfazlrwm.patriki`, the bundled `https://localhost` origin and the same authorized signing lineage. Version `0.7.1` uses code `701`. An APK digest is not a certificate fingerprint. The public 0.7.0 APK was unsigned and cannot be an installed upgrade baseline. Do not assume a privately signed or debug build has the same signer.
- Ask the owner for an approved reference app signing certificate SHA-256 from the existing distribution channel or an independently verified installed copy. Under Play App Signing the upload certificate may not match the app signing certificate. Do not substitute one for the other. If no previous production identity exists, the owner must decide how to establish and protect the first one separately.
- The optional local tool accepts one existing signer. It deliberately does not implement rotation, an alternate signer, signing in CI, a remote signing service or store delivery. No credentials belong in a PR, repository, issue, ticket, build archive, console transcript or chat.

## Private local procedure for the authorized owner

1. Use an isolated trusted checkout of the reviewed source, Python 3.11 or later, JDK 21, SDK 37, Android build tools, the pinned NDK, Rust and the four targets in [setup](../SETUP.md). Keep the signing vault closed during install and compilation. Build with a frozen workspace lock, `pnpm mobile:sync`, then `./gradlew assembleRelease --no-daemon` in the Android project. Do not use a debug APK. Check the exact source, package identity, R8 mapping and digest in a fresh build directory.
2. From the repository root, run the unsigned check below with the trusted SDK build tools directory as the second argument. `BUILD_TOOLS` is a path, not a credential. On Windows use the appropriate Gradle wrapper and Python launcher. Do not use a WebView with debugging enabled.

   ```bash
   APK=apps/mobile/android/app/build/outputs/apk/release/app-release-unsigned.apk
   python3 -B tools/release/verify-android.py "$APK" "$BUILD_TOOLS"
   ```

3. Only on a trusted signing workstation, configure `JAVA_HOME` and inject these inputs into a short-lived private process using your approved secret manager. Do not type secret values into shell arguments or log the environment.

   | Input name | Required value |
   | --- | --- |
   | `PATRIKI_ANDROID_KEYSTORE` | Absolute path to the existing owner-managed store outside the checkout |
   | `PATRIKI_ANDROID_KEY_ALIAS` | Existing release alias, never a debug alias |
   | `PATRIKI_ANDROID_STORE_PASSWORD` | Store unlock value from private custody |
   | `PATRIKI_ANDROID_KEY_PASSWORD` | Signing entry unlock value from private custody |
   | `PATRIKI_ANDROID_CERT_SHA256` | Independently approved public certificate SHA-256, 64 hexadecimal digits or colon-separated byte pairs |

4. Run the explicit local mode only on the reviewed output. It checks the DER public certificate before signing. Android SDK verification must then recognize a single matching signer with both v2 and v3 signatures. The verifier compares the uncompressed entries, checks alignment again and refuses to overwrite an existing destination. No key is generated. Do not set any signing inputs in the current GitHub workflows.

   ```bash
   python3 -B tools/release/verify-android.py "$APK" "$BUILD_TOOLS" --sign-local
   ```

5. Close the signing environment. Independently run the SDK command `apksigner verify --verbose --print-certs` with the resulting APK path on a trusted host. Compare the public certificate digest against the independent source again. Record only the public fingerprint, artifact digest, version, date and custody approval. The internal signed output, if successful, belongs in the ignored `release/0.7.1-signed-internal/` directory. Do not distribute this as a store release.
6. With owner approval, install only the verified signed build on a disposable physical phone. Confirm the Android system reports the expected app and version, then launch it, change settings, play offline, exit and restart. For an upgrade use an existing compatible signed installation, run the in-place update, then verify saved language, theme, favorites and results. A signer mismatch is a stop condition. Never uninstall a user's copy to make the update appear to pass. Follow [device qualification](PATRIKI_0.7.1_FINAL_QUALIFICATION_REPORT.md) before requesting release approval.

## Backup, recovery and rotation

Keep two independently encrypted, access-controlled copies of the original signing store in separate locations when export is permitted. Store unlock data separately. For managed hardware keys follow the provider's recovery controls instead of exporting a private key. Maintain a restricted inventory of authorized custodians, signer fingerprint and distribution channel. Use two-person approval for recovery. Rehearse restoration into an isolated signing environment and compare only the public certificate and a verified internal build. This procedure has **not** been rehearsed here.

If the key is lost or compromised, freeze signing. Notify the owner, follow the existing channel's recovery rules, assess affected devices and Android versions, and obtain a reviewed migration and rollback plan. A new key is not an upgrade path. Signing lineage changes and store upload-key resets are distinct operations. The current tool rejects changes to the pinned signer. Neither procedure is authorized by this PR.

## Distribution boundary

PR checks run without credentials. They retain an unsigned release-mode inspection artifact and an integrity file. The release workflow must not accept the unsigned 0.7.1 payload on tag push. Before distribution the owner must approve a protected signed-artifact path through the existing publisher, recheck checksums after signing, qualify the final bytes and authorize a new release decision. Do not remove the unsigned guard or repurpose the 0.7.0 release exception.

<div dir="rtl" lang="fa">

## راهنمای مالک و نصب اندروید

این نسخه هنوز امضای تولید ندارد. فایل عمومی اندروید ۰٫۷٫۰ هم بدون امضا بوده است و نمی‌توان از آن برای اثبات ارتقای نصب موجود استفاده کرد. اثرانگشت گواهی امضای برنامه را از مرجع مستقل و مجاز بگیرید. اثرانگشت فایل و گواهی یکی نیستند. کلید بارگذاری فروشگاه لزوماً کلید امضای برنامه نیست.

کلید اصلی را بیرون از مخزن و گذرواژه‌ها را در سامانهٔ امن جداگانه نگه دارید. فقط روی رایانهٔ مجاز و با متغیرهای جدول بالا، پس از ساخت و کنترل بستهٔ Release، مسیر امضای محلی را اجرا کنید. کلید یا گذرواژه را در گفتگو، گزارش یا PR نفرستید. تأیید ابزار SDK، تطبیق اثرانگشت، آزمون نصب و بازگشت به برنامه روی گوشی واقعی لازم‌اند. اگر امضا با نصب قبلی متفاوت است، متوقف شوید و داده‌های کاربر را حذف نکنید.

برای پشتیبان‌گیری دو نسخهٔ رمزگذاری‌شده در محل‌های مستقل و با دسترسی محدود نگه دارید و بازیابی را روی محیط جداگانه بیازمایید. در صورت مفقودشدن یا افشای کلید، امضا را متوقف کنید و طبق سیاست کانال توزیع با تأیید مالک ادامه دهید. هیچ کلید جایگزینی در این مرحله ایجاد نشده است. این روش برای فروشگاه یا تغییر هویت امضا تأیید نشده است.

</div>
