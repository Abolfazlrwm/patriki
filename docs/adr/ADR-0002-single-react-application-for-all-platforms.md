# ADR-0002: One React application for browser, desktop and Android

| | |
|---|---|
| **Status** | Proposed (Phase 0); awaiting owner approval with the Phase 0 sign-off |
| **Date** | 2026-12-10 |
| **Decision IDs** | D-04 |
| **Supersedes** | — |

## Context

The confirmed stack uses Tauri 2 for desktop and Capacitor for Android, both hosting web content. Poly Arena (reference B) shows the cost of the opposite approach: Angular, Flutter and Electron clients forced its wire contracts to be duplicated in Dart ([REFERENCE_PROJECTS.md §B.1](../REFERENCE_PROJECTS.md#b1-cross-platform-architecture-verified)).

## Decision

A single React + Vite application in `apps/web` is the only UI codebase. `apps/desktop` (Tauri) and `apps/mobile` (Capacitor) contain native shells and plugins only and consume `apps/web/dist`. Platform differences sit behind `PlatformServices` interfaces whose implementation is chosen **at build time** through a Vite alias, so each bundle ships one native bridge.

## Alternatives considered

| Option | Advantages | Drawbacks | Verdict |
|---|---|---|---|
| Separate UI per platform | Native look per platform | Triple UI work; contract duplication (the Poly Arena lesson) | Rejected |
| Runtime platform detection with all adapters bundled | Simpler build | Larger bundles; Tauri code shipped to Android and vice versa | Rejected |
| One app + build-time adapter alias | One UI; small bundles; testable adapters | Requires discipline at the platform boundary | **Accepted** |

## Consequences

**Positive**

- One UI codebase, one design system and one set of tests.
- iOS stays possible through Capacitor.

**Negative / costs**

- Native features need explicit plugins and spikes.
- Three WebView engines on desktop (WebView2, WKWebView, WebKitGTK) must all be tested.

## Validation

- Phase 1 builds all four targets in CI from the same commit.
- A bundle analysis shows exactly one platform adapter per build.

## References

- [ARCHITECTURE.md §4](../ARCHITECTURE.md#4-client-architecture)
- [TECH_STACK_DECISIONS.md §6](../TECH_STACK_DECISIONS.md#6-platforms)

## Windows qualification addendum

The normal Windows distribution reuses the same React renderer without enabling account entry. A separate Windows-only `account-lab` Cargo feature exposes a fixed-operation native adapter for controlled tests. The adapter owns the refresh exchange and Credential Manager slot; it is not a raw keychain, filesystem or HTTP client for the WebView. The release build has no account endpoint. This avoids weakening CORS, persisting tokens in ordinary settings or injecting Windows APIs into game rules. Other shells retain their existing adapters. See [Windows security review](../release/SECURITY_RELEASE_REVIEW.md).
