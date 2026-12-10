# Email accounts: Phase 1 implementation and API contract

**Decision:** Q-06 is closed: a registered account signs in with email and password, not a username or phone number. Offline games still work without an account. The existing development guest route remains separate. This document describes the running implementation; where the Phase 0 target differs, this contract takes precedence for Phase 1.

## Run and scope

Use test identities only. Set `AUTH_TEST_PASSWORD_MIN` explicitly (for example, `15`) in a non-production server. The example is a test fixture, **not** an answer to Q-11. Without that variable, account creation, sign-in and recovery are disabled. Setting it in production fails startup. No code marks an email verified on registration or reset. Verification policy, age eligibility and retention have not been authorized. Do not expose the sandbox to the public.

Start the database and Redis, migrate, build, then run the server **with its environment loaded** and start the web client as in [SETUP.md](../SETUP.md). Open `http://127.0.0.1:5317/#/account`. Vite forwards same-origin `/api/auth/` to the loopback server on port 3317, stripping `/api`. A deployed browser build would require the equivalent HTTPS reverse proxy. The shared native shells do not use browser storage as a substitute for a verified OS credential store; account entry is unavailable there pending [SP-04](../spikes/SP-04.md).

## HTTP contract

All operations below are `POST` requests and require `X-Patriki-Client: web`. Send bodies as JSON. Extra credential fields are rejected. The cookie flow is same-origin only; no credentialed cross-origin CORS and no form submissions. Access responses use `Cache-Control: no-store`. Non-success responses carry `error`, never a raw database error, password, digest or token. The web app translates stable error codes into English and Persian.

| Server path | Input | Success | Important negative cases |
|---|---|---|---|
| `/auth/register` | `email`, `password`, `displayName` | 202 with no credentials, including for an already registered address | 400 invalid or below configured minimum; 429 limited |
| `/auth/login` | `email`, `password` | 200 `{ userId, token, expiresAt }` plus refresh cookie | Same 401 for unknown, inactive or wrong password |
| `/auth/session/refresh` | Refresh cookie | 200, new access JWT and replacement cookie | 401 expired, revoked, missing or already rotated; reuse revokes this device family |
| `/auth/session/logout` | Refresh cookie | 204 and expired cookie, including an absent or already invalid cookie | Revokes only the supplied family |
| `/auth/session/revoke-all` | `Authorization: Bearer <access JWT>` | 204 and expired cookie | 401 missing or inactive session; 403 for a guest; subject comes only from the token |
| `/auth/password/forgot` | `email` | 202 for known and unknown addresses if handoff is configured | 503 for **all** addresses if no transport is configured; 429 on cooldown |
| `/auth/password/reset` | `code`, new `password` | 204; old password, code and all account sessions invalidated | 401 invalid, expired or already consumed code |

`expiresAt` is epoch milliseconds. Refresh secrets are not returned in JSON. The access JWT may be supplied to existing `/users/me`, room APIs and the `/play` handshake. It lives only in memory; reload clears it. **Renew session** exchanges the cookie for a new access JWT. The UI serializes exchanges across cooperating tabs using the Web Locks API where available. Concurrent renewal or retry after a lost rotation response can require a fresh login; there is deliberately no replay grace window.

## Credential and session invariants

- Normalize email by trimming and ASCII case folding both on write and lookup. No provider-specific dot/plus folding. Display name is public, not unique and not a login identifier. Passwords are exact Unicode strings, never trimmed, case-folded, logged or included in URLs. Limit inputs to 512 UTF-8 bytes without truncation; measure the sandbox minimum in Unicode code points.
- Hash with asynchronous Node 24 Argon2id v19: 64 MiB, three passes, one lane, a random 16-byte salt and 32-byte digest. Store a PHC string, compare in constant time and perform dummy work for unknown accounts. Limit concurrent hashes per process to four. Benchmark and version any parameter change before release; no new hashing dependency or native installer was added.
- Registered JWTs use the existing HS256 trust boundary with issuer, audience, subject, expiry and session ID. Lifetime is at most 15 minutes. A family lasts at most 30 days regardless of renewal. The server checks its revocation, absolute expiry and account status before accepting it. The development guest route does not issue refresh secrets.
- Refresh and reset secrets each contain 32 random bytes. Persist only SHA-256 digests. Browser cookie: `__Host-patriki-refresh`, `HttpOnly; Secure; SameSite=Strict; Path=/`, no `Domain`. Unlike the Phase 0 narrower-path proposal, the host prefix prevents a subdomain from setting a parent-domain cookie. Only session endpoints consume it. Use a dedicated origin; never log Cookie or Authorization headers.
- Transactions serialize login, rotation, reset and revocation on the credential row. Password verification happens outside the transaction and is rechecked against the stored hash under lock. A unique partial index allows one unspent grant per family. Commit reuse revocation **before** returning 401. Reset atomically checks expiry and consumes the code, writes the replacement hash and revokes every family. No authentication result changes ranking data.
- The socket gateway authenticates at the handshake, checks the token again after joining its revocation room and on valid incoming messages, schedules an expiry disconnect, and disconnects session/user rooms after revocation commits. Tokens are not copied into shared socket data. Single-instance behavior is tested; cluster failover and delayed broadcasts still need operational tests.
- Redis enforces fixed windows using an atomic increment and expiry. Keys use a keyed digest instead of raw mailboxes or addresses. Limits (attempts/window): login 8/minute per address of record and 60/minute per client IP; registration 12/10 minutes per IP; recovery requests 3/10 minutes per email and 20/10 minutes per IP; code redemption 30/10 minutes per IP; refresh/logout 120/minute per IP. The existing process-local HTTP limit also applies. Do not trust arbitrary forwarding headers; configure and load-test the deployment proxy before rollout.

## Email handoff and limits

`ResetMailer` is the delivery boundary. Without configuration, requests fail with `503 auth.mail-unavailable` before looking up the account. On a Unix host an operator may configure an absolute `AUTH_SENDMAIL_PATH` and validated `AUTH_MAIL_FROM` together to hand the bilingual message to a **local** sendmail-compatible transport. This does not choose an email provider. No shell, plaintext token log, URL token, public testing endpoint or development mailbox is used. Hand the user a short-lived code for pasting into the reset form; requesting another invalidates the old code.

Requests for known and unknown accounts receive the same acceptance response before delivery. At most eight local tasks are pending; the command has a five-second timeout. A failed handoff clears its own still-current digest. Process loss may drop a pending message: 202 means **accepted**, not delivered. A test-only in-memory mail double exercises valid, expired, failing and concurrent redemption flows; delivery to a real inbox and the Unix MTA have **not** been verified on this Windows host. Before release, verify mail routing, abuse handling and observability; design retries without retaining an unprotected recovery secret.

## Release checklist and decisions

- **Owner:** decide when email ownership must be proved and what unverified users may do. Registration or a password reset must not silently mark ownership verified. Design verification, expiry and recovery for unclaimed addresses only after approval.
- **Owner:** approve Q-11 (minimum password length), Q-13 (retention and deletion, including old refresh digests and security events), and Q-14 (minimum age). Technical expiry is enforced at use; no purge period has been chosen. Q-12 affects future usernames, not the email login implemented here.
- **Operator:** supply an approved delivery path and sender and test actual inbox delivery. Establish HTTPS, credential redaction, proxy trust, rate-limit tuning, key rotation and a compromised-password check. Choose deployment resources only after measurement. Keep the production gate closed pending review.
- **Engineering:** verify native secure storage before enabling native accounts, test simultaneous cross-instance disconnects and outage behavior, benchmark hash throughput, and run independent security and accessibility reviews. No dependency on SMS, a particular provider or native credential storage was introduced for offline games.

## Windows release checkpoint

The later Windows controlled build uses Credential Manager and a native transport rather than a browser cookie jar. The standard installer remains offline-first. [Windows review and scope](../release/SECURITY_RELEASE_REVIEW.md).
