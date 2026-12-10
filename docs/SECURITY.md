# Security Report and Risk Register

| | |
|---|---|
| **Status** | Phase 0 threat assessment. Controls are implemented in Phases 1–6; each risk lists its phase. |
| **Scope** | Clients (Tauri desktop, Capacitor Android, browser), the online platform (NestJS, Socket.IO, PostgreSQL, Redis), LAN mode, offline mode, the CI/CD supply chain |
| **Evidence** | Findings marked **Verified** come from the reference audits ([REPOSITORY_AUDIT.md](REPOSITORY_AUDIT.md), [REFERENCE_PROJECTS.md](REFERENCE_PROJECTS.md)) or official documentation |

> **Labels:** **Verified** · **Recommended** · **Assumption** · **Open Question** · **Risk**.
> **Severity scale:**
>
> - **Critical:** systemic compromise of accounts, ranking integrity or infrastructure; blocks any public release.
> - **High:** serious harm to users or integrity; must be fixed before public online launch.
> - **Medium:** limited impact or requires preconditions; fix before general availability.
> - **Low:** hardening.

---

## 1. Threat model

| Actor | Goal | Capability |
|---|---|---|
| Cheating player | Win unfairly, inflate rating, see hidden information | Modified client, scripted socket client, replayed messages |
| Abusive user | Harass others, spam chat, post offensive drawings, evade blocks | Multiple accounts, automation |
| Account attacker | Take over accounts | Credential stuffing, phishing, token theft from devices |
| LAN intruder | Join or disrupt a local game, eavesdrop | Same Wi-Fi network |
| Supply-chain attacker | Run code in builds or users' machines | Malicious or compromised npm, Cargo or Gradle dependencies; CI token misuse |
| Infrastructure attacker | Data theft or denial of service | Internet-facing endpoints |

```mermaid
flowchart LR
    subgraph untrusted["Untrusted"]
        c["Any client (desktop, Android, browser, scripts)"]
        lanpeer["LAN peers"]
    end
    subgraph semi["Trusted only for its own device"]
        local["Local authority (offline)"]
        host["LAN host authority"]
    end
    subgraph trusted["Trusted"]
        srv["Server authority + modules"]
        db[("PostgreSQL")]
        rd[("Redis")]
    end
    c -->|"TLS, JWT, zod validation, rate limits"| srv
    lanpeer -->|"join code or token, validation, limits"| host
    srv --> db
    srv --> rd
```

**Core principle:** only the server is trusted for competitive integrity. LAN hosts and offline devices are trusted for their own unranked games only.

## 2. Risk register

### Critical

| ID | Area | Risk | Mitigation | Phase | Verification |
|---|---|---|---|---|---|
| S-C1 | WebSocket events / game action manipulation | **Actor spoofing:** a handler trusts `playerId`/`roomId` from the payload, so a client acts for another player. **Verified** in Poly Arena (`game-logic.gateway.ts` L51–99) | Actor derived only from `socket.data` (authenticated); protocol schemas forbid identity fields; membership and seat checks in the shared pipeline; a `@Actor()` decorator is the only way to obtain identity | 3 | Gateway tests with forged payloads; e2e "impersonation" test |
| S-C2 | Ranking manipulation | Ratings from client-reported results, non-authoritative modes or self-reported values. **Verified** in PlotaGame (`hello.rating` accepted, L297) | Ratings only from server-finalized sessions ([HYBRID_NETWORKING.md §8](HYBRID_NETWORKING.md#8-result-verification-and-ranking-separation)); no result-submission endpoint; LAN and offline always unrated; idempotent finalization | 3 | Integration tests: no code path writes `Rating` outside finalization (architecture test) |
| S-C3 | Tokens / local storage | Refresh-token theft from insecure storage (`localStorage`, unencrypted preferences) leads to persistent account takeover | Tokens in OS secure storage only (D-24); access tokens in memory; rotation with reuse detection revoking the family; device list with revoke; short access TTL | 1 (spike) / 3 | Storage audit test per platform; refresh-reuse integration test |
| S-C4 | Secrets | Server secrets (JWT keys, DB credentials, updater and Android signing keys) leaked in the repo, CI logs or client bundles | GitHub secret scanning + push protection; secrets only in CI environments with required reviewers; no server secrets in client builds (build-time env allowlist); JWT keys with `kid` rotation; signing keys never on developer laptops for release builds | 1 | CI step scanning bundles for key patterns; quarterly key-rotation drill |

### High

| ID | Area | Risk | Mitigation | Phase |
|---|---|---|---|---|
| S-H1 | Password storage | Weak hashing. **Verified:** PlotaGame uses PBKDF2 with 60,000 iterations, below the OWASP figure of 600,000 | Argon2id (≥ m 19 MiB, t 2, p 1; target m 64 MiB, t 3), PHC strings, re-hash on login, hashing in a worker pool | 3 |
| S-H2 | Authentication | Credential stuffing and brute force; username enumeration | Per-IP and per-account rate limits, progressive delays, breached-password blocklist, generic errors, login anomaly logging; later MFA and passkeys | 3 |
| S-H3 | WebSocket events / rate limiting | Flooding or oversized messages exhaust the server; amplified broadcasts. **Verified:** no rate limiting in OPL or PlotaGame; unbounded stroke relay in Playhouse (`drawing.py` L90–94) | `maxHttpBufferSize` ≈ 32 KiB; per-event schemas with size caps; token buckets; strike-based disconnects; per-IP connection caps at the proxy; bounded stroke logs | 3 |
| S-H4 | Room access | Guessable room codes or IDs. **Verified:** OPL uses 4 characters with `Math.random`, Poly Arena digits with `Math.random`, Playhouse Python `random` | 6-character CSPRNG codes; private rooms need membership or an invitation; join-attempt rate limits; codes expire with the room; membership check before any room event | 3 |
| S-H5 | Hidden information | Broadcasting authority state leaks secrets (Draw & Guess word, card hands, Mafia roles) | Per-viewer `view()` and event visibility; spectator views public only; leak tests in the conformance kit; correct guesses intercepted server-side | 2–4 |
| S-H6 | Input validation | Malformed input crashes handlers; injection; Unicode spoofing in names (bidi overrides, invisible characters, homoglyph impersonation) | Strict zod schemas; guarded handlers (OPL pattern); NFC normalization; reject bidi and invisible characters in identifiers; confusable-name checks for staff and reserved names; Prisma parameterized queries only (`$queryRaw` tagged templates) | 1–3 |
| S-H7 | Dependency vulnerabilities / supply chain | Malicious or compromised packages; build scripts running at install; unpinned CI tools. **Verified:** PlotaGame downloads `linuxdeploy` from `continuous` unpinned and uses tag-pinned actions | pnpm `minimumReleaseAge` (3 days), `blockExoticSubdeps`, explicit `allowBuilds`; lockfile review; Renovate with grouped updates and pre-release ignore (TR-06); OSV-Scanner or `pnpm audit` in CI; `cargo audit`/`cargo deny`; Gradle dependency verification; SHA-pinned actions; CycloneDX SBOM per release | 1 |
| S-H8 | Desktop IPC | XSS in the webview reaches privileged Tauri commands (filesystem, sockets) | Strict CSP (no remote scripts, no `unsafe-eval`); minimal capabilities per window; no `shell` plugin; fs scopes limited to app data and user-picked files; consider the isolation pattern; all command inputs validated in Rust | 1–2 |
| S-H9 | Chat abuse | Harassment, spam, illegal content, offensive drawings; abuse of minors | Report, block and mute; profanity filter (fa/en); rate limits; moderation queue with evidence snapshots; age policy (Q-14); host kick; new-account restrictions; drawing reports with frame capture | 3–4 |
| S-H10 | Update and distribution integrity | Unsigned or debug-signed builds; tampered updates. **Verified:** Poly Arena release APK signed with debug keys; PlotaGame unsigned and ad-hoc signed | Release keystore (Play App Signing); Authenticode and notarization (Q-09); Tauri updater signature verification with offline-held keys; checksums and attestations | 6 |
| S-H11 | Transport security | Plaintext online traffic or downgraded TLS | HTTPS and WSS only; HSTS for the web target; TLS 1.2+ at the proxy; certificate pinning **not** planned (operational risk), re-evaluate later | 3 |
| S-H12 | Game action manipulation / fairness | **Predictable randomness:** a non-cryptographic PRNG (or a seed visible to clients) lets a player predict dice, shuffles or word choices. Found in the Phase 0 review of this plan's first SDK draft (sfc32) | Deterministic ChaCha20 stream (`@noble/ciphers`) keyed by a 256-bit authority secret; commitment published at start and secret revealed at the end; RNG state excluded from every view and event (conformance leak test); non-cryptographic PRNGs only for AI noise ([ADR-0009](adr/ADR-0009-deterministic-cryptographic-randomness.md)) | 2–4 |

### Medium

| ID | Area | Risk | Mitigation | Phase |
|---|---|---|---|---|
| S-M1 | LAN trust | Plaintext LAN traffic can be observed; a malicious host can cheat; rogue devices may try to join | Join code or token required; no credentials over LAN; LAN results unrated; UI notes that LAN chat is unencrypted; host kick and ban; validation and limits identical to online; future TLS with QR-pinned fingerprint | 2 |
| S-M2 | Local storage tampering | Editing local history, stats or snapshots | Local data treated as unverified; snapshots validated (schema + hash) and discarded if corrupt; never uploaded as verified | 1–2 |
| S-M3 | Game action replay / duplicates | Replayed or duplicated actions alter state | `actionId` idempotency window + database unique constraint; `seq` ordering; rejections do not mutate state | 2–3 |
| S-M4 | Timing manipulation | Clients lie about time to gain clock advantage | Server-side clocks only; client timestamps ignored; `serverNow` for display | 3 |
| S-M5 | Socket.IO recovery bypass | `skipMiddlewares: true` lets blocked users resume without checks. **Verified** in OPL config and the Socket.IO docs caution | `skipMiddlewares: false`; revocation list checked on recovery | 3 |
| S-M6 | CORS and origins | Reflecting any origin (`origin: true` in OPL, `*` in Playhouse) enables cross-site abuse of cookies | Explicit allowlist: the web domain, `http://tauri.localhost`, `https://tauri.localhost`, `tauri://localhost`, `https://localhost` (Capacitor); credentials only for the web refresh cookie route | 3 |
| S-M7 | Privacy / presence | Presence and activity leak to blocked users or strangers | Privacy settings; block-aware presence fan-out; friends-only presence by default (**Recommended**) | 3 |
| S-M8 | Logging | Tokens or PII in logs | Pino redaction lists; no tokens in URLs; IP hashing; log retention limits | 1 |
| S-M9 | Matchmaking abuse | Win-trading, smurfing, queue dodging | Detection heuristics (repeated pairs, rating swings), abandon = loss after grace, new-account provisional ratings (high RD) | 3–5 |
| S-M10 | Content licensing as a security-adjacent risk | Malicious or offensive content in third-party word and question lists | Curated, reviewed content only; no runtime fetching from third-party APIs (unlike Playhouse) | 4 |
| S-M11 | Android permissions | Over-broad permissions erode trust and fail Play review | Request `ACCESS_LOCAL_NETWORK` and camera just in time with rationale; no location or background permissions in the MVP | 2 |

### Low

| ID | Area | Risk | Mitigation | Phase |
|---|---|---|---|---|
| S-L1 | Web target | Clickjacking | CSP `frame-ancestors 'none'` | 3 |
| S-L2 | Server | Version and stack disclosure | `helmet` (MIT, 9.0), generic error bodies | 3 |
| S-L3 | Debug builds | WebView debugging enabled in release | Capacitor `webContentsDebuggingEnabled: false` and Tauri devtools disabled in release; release CI asserts both | 2 |
| S-L4 | QR invites | Screenshots of QR codes reused later | Short-lived join tokens, rotation, host approval option | 2 |
| S-L5 | Third-party CDN | Scripts loaded from CDNs without SRI (**Verified** in Playhouse) | No CDN scripts; everything bundled | 1 |

## 3. Secure development lifecycle (Recommended)

| Control | Tooling | Gate |
|---|---|---|
| Static analysis | GitHub CodeQL (JS/TS, Kotlin, Rust where supported), ESLint security rules | Required on PR |
| Dependency scanning | OSV-Scanner or `pnpm audit`, `cargo audit`/`cargo deny`, Dependabot or Renovate | High and critical fail the PR (with a waiver process) |
| Secret scanning | GitHub secret scanning + push protection | Required |
| License policy | Allowlist check (see [LICENSE_AUDIT.md §8](LICENSE_AUDIT.md#8-license-policy-for-patriki)) | Required |
| SBOM and provenance | CycloneDX (`@cyclonedx/cyclonedx-npm`, Apache-2.0) + GitHub artifact attestations | Release |
| Security tests | Authorization matrix tests, forged-payload tests, rate-limit tests, leak tests, fuzzing of protocol schemas (fast-check) | CI |
| Review | Security checklist on PRs touching auth, gateways, sessions or platform plugins; threat-model update per phase | Phase gate |
| Penetration test | External or independent test before public launch | Phase 6 |

## 4. Incident readiness (before public launch)

- Ability to revoke all sessions for a user and globally (JWT key rotation plus refresh-family revocation).
- A kill switch per game and feature (catalog flags) and per client version (`minClientVersion`).
- Audit log for staff actions; documented contact for vulnerability reports (`SECURITY.md` policy section added in Phase 6).

## 5. Standards alignment (Recommended)

| Area | Reference used for requirements and reviews |
|---|---|
| Web and API security | OWASP Application Security Verification Standard (ASVS), latest release at Phase 3 start; OWASP Top 10 |
| Mobile app security | OWASP Mobile Application Security Verification Standard (MASVS) for the Android app |
| Passwords and authenticators | NIST SP 800-63B-4 ([S-51](SOURCES.md#5-standards-security-and-content-primary)) and the OWASP Password Storage Cheat Sheet ([S-50](SOURCES.md#5-standards-security-and-content-primary)) |
| Accessibility (a safety and inclusion requirement) | WCAG 2.2 AA ([UI_GUIDELINES.md](UI_GUIDELINES.md)) |
| Supply chain | SLSA-style provenance through GitHub artifact attestations; CycloneDX SBOMs |

Version numbers of OWASP standards are fixed when Phase 3 starts and recorded in a decision record, so requirements do not drift during implementation.

## Phase 1 implementation status

Controls implemented and tested in Phase 1 (evidence in [PHASE_1_REPORT.md](PHASE_1_REPORT.md)):

- **Identity:** HS256 access tokens (issuer, audience, expiry, algorithm pinned); forged, expired, wrong-audience and unsigned tokens are refused. Registered email/password sessions now coexist with development guests. Passwords use Argon2id. Recovery and renewal use random secrets stored only as digests; reset revokes all existing families. Both sandbox and guest modes are refused in production.
- **Authority:** seats come from the database membership; a seat field in a message fails strict validation; spoofed turns are rejected; retries are idempotent; results are verified and stored only by the server; ratings are never written from LAN or offline play.
- **Input and transport:** strict zod schemas, 16 KiB JSON bodies, 32 KiB WebSocket frames, WebSocket transport only, per-address HTTP limits, per-connection token buckets and disconnection after repeated violations; display names are NFC-normalized without direction-changing or invisible characters.
- **Headers and origins:** helmet with `default-src 'none'`, an exact CORS allowlist and no framework banner; the desktop shell has a strict CSP and a single capability.
- **Operations:** configuration validated at start-up without echoing secrets; errors return stable codes without stack traces; an append-only audit log records sign-ins, rooms and results; secrets stay out of the repository (`.env` is ignored).
- **Supply chain:** exact pins, a three-day release-age rule, reviewed install scripts, a license policy with notices, and `pnpm audit` in CI.

Open: email ownership policy, production mail delivery, retention and password policy, secure storage on devices ([SP-04](spikes/SP-04.md)), LAN trust on real networks, code signing (Q-09), and multi-instance rate limiting.

**Q-06 risk review.** High: accepting unverified addresses publicly could allow account pre-registration; the sandbox is off by default and cannot be activated in production. High: password or refresh theft; the server uses salted asynchronous Argon2id and shared sign-in limits; the browser receives an opaque rotating cookie tied to database-backed revocation. Medium: delivery outages and account lockout under repeated attempts; return enumeration-safe responses, limit work and require operator monitoring before launch. Medium: passive clients during cluster outages; multi-instance revocation and failover still require tests. Q-13 is open; secret expiry is not a PII deletion policy. [Authentication controls and negative tests](phase-1/EMAIL_ACCOUNTS.md).
