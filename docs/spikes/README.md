# Phase 1 spikes

The Phase 0 roadmap ([DEVELOPMENT_ROADMAP.md §2.1](../DEVELOPMENT_ROADMAP.md)) defined nine time-boxed spikes. Each report states the question, the success criterion, what was actually run, the evidence and the decision. A spike is only marked **Passed** when its success criterion was met by an executed experiment; reading documentation never counts.

Phase 1 ran on one machine: Windows 11 (x64, 12 logical CPUs), Node.js 24.16.0, pnpm 12.28.0, Rust 1.100.1 (MSVC), Microsoft Edge and WebView2 158.0.4370.61, Docker Desktop 29.6.2. No macOS or Linux machine, no second computer, no Android SDK, no JDK and no Android device were available, so every spike that needs them is **Blocked** or **Partially verified**, never passed.

| Spike | Topic | Status | Report |
|---|---|---|---|
| SP-01 | Tauri LAN host and mDNS on three desktop systems | Blocked (protocol layer verified in memory only) | [SP-01.md](SP-01.md) |
| SP-02 | Android LAN host, NSD and local-network permission | Blocked | [SP-02.md](SP-02.md) |
| SP-03 | Joiner socket path: WebView `ws://` or native bridge | Partially verified (Windows WebView2) | [SP-03.md](SP-03.md) |
| SP-04 | Secure token storage (OS keychain, Android Keystore) | Not executed | [SP-04.md](SP-04.md) |
| SP-05 | Local persistence and its survival | Partially verified (Windows WebView2) | [SP-05.md](SP-05.md) |
| SP-06 | Socket.IO reconnection under Android background and Doze | Blocked (server side verified) | [SP-06.md](SP-06.md) |
| SP-07 | Two server instances, Redis Streams adapter, ordering and idempotency | **Passed** (after two fixes it found) | [SP-07.md](SP-07.md) |
| SP-08 | Persian rendering and formatting parity | Partially verified (WebView2, Edge, Node.js) | [SP-08.md](SP-08.md) |
| SP-09 | Test tooling and CI topology | Partially verified | [SP-09.md](SP-09.md) |

Evidence files live in [evidence/](evidence/). The harnesses are committed so every measurement can be repeated: `apps/desktop/scripts/spike-webview2.mjs`, `apps/desktop/scripts/smoke-windows.mjs` and `apps/server/scripts/spike-sp07.mjs`.
