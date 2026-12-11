# Online platform contracts (0.4.0 candidate)

This is the implemented contract, not a promise of hosted infrastructure. Browser requests use the same HTTPS origin under `/api`; the gateway removes that prefix. Desktop opens a separate, unprivileged WebView pinned to the selected origin. Android opens the site in a browser tab. No client supplies a participant ID, outcome or rating. Local settings, offline results and AI need no server.

## Accounts and social HTTP

Account POST requests require `x-patriki-client: web`. Cookies are used only for renewal and logout. Authenticated gameplay and social routes require a bearer access token. Registered sessions additionally require a live unrevoked database family. The production server refuses the guest and password-policy lab settings. Returns are generic on registration, verification resend and password recovery; codes and password hashes are never returned.

| Request (paths shown without `/api`) | Contract |
|---|---|
| `POST /auth/register`, `/auth/email/request` | Email/password/display name for registration; email only for resend. Accepted, not proof of delivery. |
| `POST /auth/email/verify`, `/auth/password/reset` | One-time code and newly chosen password. Verify consumes proof in a transaction before enabling sign-in. |
| `POST /auth/login`, `/auth/session/refresh`, `/auth/session/logout` | Short-lived access, single-use refresh rotation, family revocation on reuse. |
| `POST /auth/session/revoke-all`, `/auth/session/:id/revoke` | Only the authenticated account may revoke its devices. |
| `GET /users/me/export` | `section` and optional `after`; owner-only, no-store, at most 100 rows per page. No credentials, hidden game views or opponent actions. |
| `POST /auth/account/delete` | Requires current password and `confirm: true`. Leave open rooms and active matches first. |
| `GET/POST /social/me`, `GET /social/profiles/:username` | Own preferences, server favorites and recent results. Exact handle lookup requires discovery consent or an accepted friend. Handle is not a login identifier. |
| `GET/POST /social/friends` | Command is `{peer, action}`; request, accept, reject, cancel, remove, block or unblock. A canonical ordered SQL pair prevents double relationships. Blocks are directional; either direction stops further contacts. |
| `POST /social/heartbeat` | Empty object. Session-bound Redis marker expires after 90 seconds. Away after 45 seconds without fresh contact; in-game requires an active database game. No client-supplied presence claim. |
| `GET /social/notifications`, `POST /social/notifications/:id/read` | Owner-only, descending ID cursor `before`, up to 50 notices. Older than 30 days is not returned; an hourly sweep removes expired notices. |

A deletion removes live credentials, session families, profile, relationships, blocks, notifications and current ratings. Completed seats and checkpoint player labels are anonymized without changing the board, actions, placements or verified result. A pseudonymous user tombstone, historical rating ledgers and audit events remain. Finished-state reads use PostgreSQL, not stale Redis snapshots. Already-delivered views, bounded caches and backup retention are not retroactively erased. The operator must set and disclose its retention and restore policy.

## Rooms, spectators and queues

| Request | Contract |
|---|---|
| `GET /games`, `POST /rooms`, `POST /rooms/join` | Server-enabled game definitions; `gameId`, optional `visibility`, `manualStart`, `spectators`. Join by `code`. Private/auto-start defaults preserve older clients. |
| `GET /rooms` | Public, open, unexpired rooms only. Filters `gameId`, `after`, `limit` (1–50); returns `next`. Blocked players cannot discover or enter a blocked room. |
| `GET /rooms/mine`, `GET /rooms/:roomId` | Own active rooms, valid invitations or a member-only room view. After restart, sign in again and resume from this list. |
| `POST /rooms/:roomId/control` | `ready`, `start`, `transfer`, `kick`, `invite`, `visibility`; only a member sets its own ready flag. Other commands require the current host and an open room; all seats must be ready for manual start. |
| `POST /rooms/:roomId/leave` | Releases a waiting seat; leaving an active two-player game is a server-confirmed resignation. Open rooms expire after an hour. Friend invitations last at most ten minutes. |
| `GET /rooms/watchable`, `GET /rooms/:roomId/watch` | Signed-in, read-only live public Four in a Row only. Both players consent. Every read checks blocks and visibility; spectators do not join the socket action channel. |
| `POST /matchmaking`, `/matchmaking/poll`, `/matchmaking/cancel` | One ticket per active account; game and `rated` select the pool, not the result. Redis orders expiring tickets; DB locks and membership checks decide the match. Poll can rebuild the transient index. |

The queue expires after two minutes. The eligible oldest ticket is preferred, subject to blocks, device validity, availability and the rating window. Ranked Four in a Row requires verified mailbox ownership, two unique human seats and at least one committed drop by each. Ratings use the previous rating/deviation/volatility of both players in the same transaction as the result; draws score one half. Abandonments and non-queue games are not rated. This prevents client-submitted scores, not human collusion or multiple accounts.

## Socket.IO, storage and recovery

The `/play` namespace accepts authenticated WebSocket handshakes and validated protocol envelopes. `session.join` obtains the seat from database membership. `session.action` carries a bounded legal action, action ID and base sequence. `session.resync` requests a filtered snapshot. The server applies the engine, commits the next sequence and action once, then broadcasts only each viewer’s allowed state. No client result endpoint exists.

PostgreSQL is authoritative; Redis carries presence, rate limits, queue indexes, snapshots and cross-node **version hints**, not personal game views. On a missed hint, the next authenticated transport heartbeat checks durable versions. New seats have a two-minute reconnect lease. The sweep claims expiry transactionally: one expired seat forfeits, all expired seats abort without a winner or rating. Existing pre-migration games with no lease retain the old policy. Database rows, not the in-memory post-recovery log tail, supply result counts and rated eligibility. One split-node game is tested; this is not a guarantee of arbitrary scale or cross-region latency.
