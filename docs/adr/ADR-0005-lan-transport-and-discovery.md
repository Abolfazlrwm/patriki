# ADR-0005: LAN transport and discovery

| | |
|---|---|
| **Status** | Implemented on the 0.6.0 development branch; physical hotspot qualification pending |
| **Date** | 2026-12-10 |
| **Decision IDs** | D-12, D-13 |
| **Supersedes** | — |

## Context

LAN play must work without internet, with one device hosting. WebViews cannot open listening sockets, so a native listener is required on desktop (Rust) and Android (Kotlin). No maintained, verified Socket.IO v4 server exists for Android, and Socket.IO's guarantees (ordering per connection, at-most-once delivery) are already supplemented by the patriki protocol. Android 17 requires `ACCESS_LOCAL_NETWORK` (S-19); macOS 15 applies local network privacy to outgoing connections and multicast but not to accepting incoming TCP (S-21); Capacitor blocks `ws://` from its `https://localhost` origin by default (S-17).

## Implementation amendment for 0.6.0

The original proposal below is retained for context. The implementation uses WebSocket over **pinned TLS 1.3** from the first frame, with one Rust transport for desktop and Android rather than a second implementation in Kotlin. DNS-SD is only a hint; a discovery announcement never supplies the trusted pin or membership secret. Manual entry and locally decoded QR invitations work without it. See the [current design and device matrix](../LAN.md).

## Original decision

LAN uses the **patriki session protocol over plain WebSocket text frames**. The native layer only accepts sockets and relays frames to the host's TypeScript authority. Discovery uses mDNS/DNS-SD (`_patriki._tcp`), with QR invitations and manual address entry as fallbacks (UDP beacon optional). Joiners connect through a native client bridge. Joining requires the room code or the QR join token. LAN results are never rated. Socket.IO remains the online transport (pending owner confirmation, Q-04).

## Alternatives considered

| Option | Advantages | Drawbacks | Verdict |
|---|---|---|---|
| Socket.IO server embedded natively | Same client library online and LAN | No verified Android server; `socketioxide` desktop-only and pre-1.0 | Rejected for now (revisit if a verified Android server appears) |
| WebRTC data channels with QR signaling | No native server needed | Two-way SDP exchange is clumsy; mDNS candidate resolution varies | Rejected |
| Plain WebSocket + patriki envelope | Mature servers on both platforms; same protocol as online | LAN-specific transport code | **Accepted** |

## Consequences

**Positive**

- Works offline on mixed desktop/Android networks.
- Same protocol semantics (seq, acks, resync) in every mode.

**Negative / costs**

- Platform permission and firewall flows must be designed (Android 17, macOS, Windows).
- Plaintext LAN transport in the MVP (TLS with a QR-pinned fingerprint later).

## Validation

- SP-01 (desktop host + mDNS), SP-02 (Android host + NSD + permission), SP-03 (joiner socket path).
- Manual LAN matrix per release candidate ([TESTING_STRATEGY.md §3.8](../TESTING_STRATEGY.md#38-lan-tests)).

## References

- [HYBRID_NETWORKING.md §6](../HYBRID_NETWORKING.md#6-lan-mode)
- [TECH_STACK_DECISIONS.md §11.4](../TECH_STACK_DECISIONS.md#114-lan-discovery-and-hosting-on-desktop-and-android)
- Sources S-14, S-15, S-17, S-19, S-21, S-22
