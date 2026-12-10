# Release decisions and consequences

The Windows-first scope does not reopen the game identifier, Apache-2.0 or email/password decision. Public accounts fail closed while policy and delivery are unresolved.

| ID | State | Consequence or option for the owner |
|---|---|---|
| Q-02 | Open | Author relationship; no reference code/assets incorporated. No local game blocker. |
| Q-03 | Open | UNO-like catalog item deferred; do not license or announce it. |
| Q-04 | Open | Native LAN transport approval and two-device tests precede exposure. |
| Q-05 | Closed | `connect-four`, presented as Four in a Row; no trademark clearance implied. |
| Q-06 | Closed | Email + password; no SMS or mandatory phone number. |
| Q-07 | Open | Content sources for future social/word games; not required for this board game. |
| Q-08 | Open | Audience, jurisdiction, hosts and stores. Controls privacy review, delivery and endpoint selection. |
| Q-09 | Open | Budget/process for signing. Options: managed signing or organization-held protected key. Until approved, unsigned internal handoff only. |
| Q-10 | Open | Draw & Guess order; not in release. |
| Q-11 | Open | Minimum production password length; evaluate a long single-factor minimum and compromised-password checks. The lab fixture of 15 is not a decision. |
| Q-12 | Open | Username rules; public display names are not login identifiers. |
| Q-13 | Open | Decide purpose and periods separately for accounts, spent grants, audit logs, gameplay and backups; design erasure and restore procedures. Expiry is not deletion. |
| Q-14 | Open | Minimum age, jurisdictions and consent path. No live registration before legal/product approval. |
| Q-15 | Open | Stockfish licensing/use only for a possible later chess release. |
| Q-16 | Open for production | Current implementation uses Redis as approved. Hosting/licensing decision remains; do not silently substitute Valkey. |
| Q-17 | Open | Persian editorial review before wider distribution. |
| Q-18 | Open | Staffing affects delivery and incident coverage, not architecture. |

**Email ownership:** require proof before any sign-in, or allow limited unverified access while withholding identity-dependent features. Each option needs collision, recovery and abuse rules. Neither is implemented as release policy. **Delivery:** choose an operated MTA or a provider behind the existing boundary, establish sender identity, failure monitoring, quotas and real-inbox tests. No provider selected. Offline distribution never requires sending mail.
