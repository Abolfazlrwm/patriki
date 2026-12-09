# Conceptual Database and Backend Design

| | |
|---|---|
| **Status** | Phase 0 conceptual model. **No executable migrations.** The Prisma schema is written in Phase 1 (skeleton) and Phase 3 (online core). |
| **Stores** | PostgreSQL 18 (source of truth) · Redis 8 (ephemeral, reconstructable) · client `LocalStore` (offline/LAN, [HYBRID_NETWORKING.md](HYBRID_NETWORKING.md)) |

> **Labels:** **Verified** · **Recommended** · **Assumption** · **Open Question** · **Risk**.

---

## 1. Conventions (Recommended)

- **Primary keys:** UUIDv7 (time-ordered; good index locality). Whether PostgreSQL 18's built-in `uuidv7()` is used or IDs are generated in the app is decided in Phase 1 (**Assumption:** `uuidv7()` is available in PG 18).
- **Time:** `timestamptz` everywhere, in UTC. Clients localize, including Solar Hijri display for `fa`.
- **Case-insensitive identifiers:** `username` and `email` are unique on a normalized lower-case form (unique index on `lower(...)` or `citext`). Usernames are normalized to Unicode NFC and must not contain bidi control or invisible characters ([SECURITY.md](SECURITY.md) S-H6).
- **Soft delete for users:** `deletedAt` + anonymization job. Hard deletes only for ephemeral rows.
- **Append-only ledgers** (`GameAction`, `RatingHistory`, `XpLedger`, `AuditLog`, `ModerationAction`) are never updated in place.
- **Idempotency:** natural unique keys (`MatchResult.sessionId`, `GameAction(sessionId, actionId)`, `XpLedger(userId, sourceKey)`) make retries safe.
- **JSONB** only for game-specific config, action payloads and snapshots. Its size is capped by the application (e.g. action payload ≤ 4 KiB, snapshot ≤ 256 KiB).
- **Enums:** PostgreSQL enums via Prisma for stable state machines (status columns).

## 2. Entity-relationship overview

```mermaid
erDiagram
    USER ||--|| USER_PROFILE : has
    USER ||--|| USER_SETTINGS : has
    USER ||--o{ AUTH_SESSION : "signs in via"
    USER ||--o{ FRIEND_REQUEST : sends
    USER ||--o{ FRIENDSHIP : "is part of"
    USER ||--o{ BLOCKED_USER : blocks
    GAME ||--o{ ROOM : "is played in"
    GAME ||--o{ GAME_SESSION : defines
    USER ||--o{ ROOM : hosts
    ROOM ||--o{ ROOM_MEMBER : contains
    USER ||--o{ ROOM_MEMBER : joins
    ROOM ||--o{ INVITATION : "invites to"
    ROOM ||--o{ GAME_SESSION : starts
    GAME_SESSION ||--|{ GAME_PLAYER : seats
    USER ||--o{ GAME_PLAYER : plays
    GAME_SESSION ||--o{ GAME_ACTION : logs
    GAME_SESSION ||--o| MATCH_RESULT : "ends with"
    USER ||--o{ RATING : holds
    MATCH_RESULT ||--o{ RATING_HISTORY : produces
    ACHIEVEMENT ||--o{ USER_ACHIEVEMENT : "is unlocked as"
    USER ||--o{ USER_ACHIEVEMENT : earns
    USER ||--o{ CHAT_MESSAGE : sends
    USER ||--o{ REPORT : files
    REPORT ||--o{ MODERATION_ACTION : "may lead to"
```

## 3. Entities

### Identity and accounts

#### User
- **Purpose:** the account and credential holder.
- **Fields:**
  - `id`, `username` (unique, 3–20 characters from an allowed set of Persian letters, Latin letters, digits and `_`; Open Question Q-12 on the exact policy);
  - `email` (unique, nullable if phone-based login is chosen — Q-06), `emailVerifiedAt`;
  - `passwordHash` (Argon2id PHC string including parameters);
  - `role` (`user`/`moderator`/`admin`), `status` (`active`/`suspended`/`banned`/`deleted`);
  - `createdAt`, `updatedAt`, `lastLoginAt`, `deletedAt`.
- **Relationships:** 1–1 `UserProfile`, 1–1 `UserSettings`, 1–n `AuthSession`.
- **Indexes:** unique `lower(username)`, unique `lower(email)`; partial index on `status <> 'active'`.
- **Retention:** soft-deleted and anonymized after a 30-day grace period. Credentials are erased immediately on deletion.

#### UserProfile
- **Purpose:** public presentation.
- **Fields:** `userId` (PK/FK), `displayName` (≤ 32, not unique), `avatarKind`/`avatarRef`, `bio` (≤ 160, moderated), `countryCode?`, `level`, `xp` (denormalized from the ledger), `createdAt`.
- **Indexes:** trigram index on `displayName` for friend search (Phase 3; `pg_trgm`).
- **Retention:** account lifetime.

#### UserSettings
- **Purpose:** synced preferences.
- **Fields:**
  - `userId` (PK);
  - `locale` (`fa`/`en`), `digitStyle` (`persian`/`latin`), `theme`;
  - `soundOn`, `musicOn`, `reducedMotion`;
  - privacy: `allowFriendRequests` (`everyone`/`friends_of_friends`/`nobody`), `showOnlineStatus`, `allowSpectators`;
  - `notificationPrefs` (JSONB).
- **Retention:** account lifetime. Local-only device settings stay in `LocalStore`.

#### AuthSession (added)
- **Purpose:** one row per signed-in device; holds the refresh-token family.
- **Fields:**
  - `id`, `userId`, `refreshTokenHash` (SHA-256 of the current token), `familyId`, `previousTokenHash` (for reuse detection);
  - `platform`, `deviceLabel`, `appVersion`, `ipHash` (salted), `userAgent?`;
  - `createdAt`, `lastUsedAt`, `idleExpiresAt`, `absoluteExpiresAt`, `revokedAt`, `revokeReason`.
- **Indexes:** unique `refreshTokenHash`; `(userId, revokedAt)`.
- **Retention:** deleted 30 days after expiry or revocation.

#### VerificationToken (added)
- **Purpose:** email verification and password reset.
- **Fields:** `id`, `userId`, `kind`, `tokenHash`, `expiresAt` (≤ 30 min for reset), `usedAt`.
- **Retention:** purged daily after expiry.

### Social graph

#### Friendship
- **Purpose:** a mutual friendship.
- **Fields:** `userLowId`, `userHighId` (canonical ordering; check `userLowId < userHighId`), `createdAt`.
- **Indexes:** PK `(userLowId, userHighId)`; index `(userHighId)`.
- **Retention:** until unfriended or blocked (hard delete).

#### FriendRequest
- **Purpose:** a pending or decided request.
- **Fields:** `id`, `fromUserId`, `toUserId`, `status` (`pending`/`accepted`/`declined`/`cancelled`/`expired`), `createdAt`, `respondedAt`.
- **Indexes:**
  - **partial unique** `(least(from,to), greatest(from,to)) WHERE status='pending'` (hand-written SQL in the migration);
  - `(toUserId, status)`.
- **Retention:** decided requests purged after 90 days.

#### BlockedUser
- **Purpose:** a one-directional block. It also hides presence, prevents invites, matchmaking pairing and DMs, and filters chat.
- **Fields:** `blockerId`, `blockedId`, `createdAt`, `reason?`.
- **Indexes:** PK `(blockerId, blockedId)`; index `(blockedId)`.
- **Retention:** until unblocked.

### Catalog, rooms and invitations

#### Game
- **Purpose:** server-side catalog and feature flags.
- **Fields:** `id` (text, e.g. `chess`), `enabled`, `onlineEnabled`, `rankedEnabled`, `currentEngineVersion`, `supportedEngineMajors` (int[]), `minClientVersion` (per platform, JSONB), `defaultConfig` (JSONB), `updatedAt`.
- **Retention:** permanent.

#### Room
- **Purpose:** the durable record of a lobby. Live state lives in Redis.
- **Fields:**
  - `id`, `code` (6 characters), `hostUserId`, `gameId`;
  - `visibility` (`public`/`friends`/`private`), `status` (`open`/`in_game`/`closed`), `maxPlayers`;
  - `config` (JSONB), `rated`, `createdAt`, `closedAt`, `expiresAt`.
- **Indexes:** **partial unique** `code WHERE status <> 'closed'`; `(visibility, status, gameId)` for the public room list.
- **Retention:** closed rooms purged after 30 days unless referenced by reports.

#### RoomMember
- **Purpose:** membership history (live membership lives in Redis).
- **Fields:** `roomId`, `userId`, `role` (`host`/`player`/`spectator`), `joinedAt`, `leftAt`, `kickedBy?`.
- **Indexes:** PK `(roomId, userId, joinedAt)`; `(userId, joinedAt desc)`.
- **Retention:** same as Room.

#### Invitation
- **Purpose:** a direct invite to a room or rematch.
- **Fields:** `id`, `roomId`, `fromUserId`, `toUserId`, `status` (`pending`/`accepted`/`declined`/`expired`/`cancelled`), `createdAt`, `expiresAt` (default 10 min), `respondedAt`.
- **Indexes:** `(toUserId, status)`; partial unique `(roomId, toUserId) WHERE status='pending'`.
- **Retention:** 30 days.

### Game sessions and results

#### GameSession
- **Purpose:** one online match.
- **Fields:**
  - `id`, `gameId`, `engineVersion`, `stateVersion`, `roomId?`, `source` (`room`/`matchmaking`/`rematch`/`tournament`);
  - `rated`, `ratingPool?` (e.g. `chess:blitz`), `status` (`waiting`/`active`/`paused`/`finished`/`aborted`);
  - `config` (JSONB), `clock` (JSONB), `seedCommitment`, `seed` (set **only after the end**; null during play);
  - `lastSeq`, `checkpointSeq`, `checkpoint` (JSONB snapshot);
  - `startedAt`, `endedAt`, `createdAt`.
- **Indexes:** `(status, gameId)`; `(endedAt desc)`; partial index on `status IN ('active','paused')` for recovery and correspondence deadline scans.
- **Retention:** rated sessions 2 years (Q-13); casual 180 days; then summaries only.

#### GamePlayer
- **Purpose:** a seat in a session.
- **Fields:**
  - `sessionId`, `seat`, `userId?` (null for bots), `kind` (`human`/`bot`), `botLevel?`, `team?`;
  - `ratingBefore?`, `rdBefore?`;
  - `rank?`, `score?`, `outcome?` (`win`/`loss`/`draw`/`aborted`);
  - `joinedAt`, `leftAt`, `leftReason?`.
- **Indexes:** PK `(sessionId, seat)`; unique `(sessionId, userId)`; `(userId, sessionId)` for history.
- **Retention:** follows GameSession.

#### GameAction
- **Purpose:** append-only authoritative log for turn-based sessions.
- **Fields:** `sessionId`, `seq`, `actionId` (client UUID), `seat`, `type`, `payload` (JSONB ≤ 4 KiB), `createdAt`.
- **Indexes:** PK `(sessionId, seq)` (the **ordering guarantee**); unique `(sessionId, actionId)` (**idempotency**).
- **Retention:** kept with rated sessions for replays (2 years); casual 180 days. Draw & Guess strokes are **not** stored here.

#### MatchResult
- **Purpose:** the immutable, verified outcome.
- **Fields:** `sessionId` (PK, so finalization is idempotent), `outcome`, `placements` (JSONB), `reasonKey`, `rated`, `durationMs`, `moveCount`, `verifiedBy` (`server`), `createdAt`.
- **Indexes:** PK; `(createdAt desc)`.
- **Retention:** as GameSession; aggregated stats kept indefinitely.

#### GameHistory (view)
- **Purpose:** per-user history for profile screens.
- **Definition:** a SQL view joining `GamePlayer` + `MatchResult` + `GameSession`, filtered by `userId`. It becomes a denormalized table only if measured as slow.
- **Indexes:** backed by `GamePlayer(userId, sessionId)` and `MatchResult(createdAt)`.

### Ratings and progression

#### Rating
- **Purpose:** the current Glicko-2 state per pool.
- **Fields:** `userId`, `pool`, `rating` (default 1500), `rd` (default 350), `volatility` (default 0.06), `gamesPlayed`, `lastRatedAt`, `updatedAt`.
- **Indexes:** PK `(userId, pool)`; leaderboard index `(pool, rating desc) WHERE gamesPlayed >= 10 AND rd < 110` (thresholds are an **Assumption**, to be tuned).
- **Retention:** account lifetime.

#### RatingHistory (added)
- **Purpose:** audit trail and charts.
- **Fields:** `id`, `userId`, `pool`, `sessionId`, `ratingBefore`/`After`, `rdBefore`/`After`, `volBefore`/`After`, `createdAt`.
- **Indexes:** `(userId, pool, createdAt desc)`; unique `(userId, sessionId)`.
- **Retention:** 2 years, then monthly aggregates.

#### Achievement
- **Purpose:** achievement definitions.
- **Fields:** `id` (key), `gameId?`, `nameKey`, `descriptionKey`, `icon`, `criteria` (JSONB), `xp`, `hidden`, `active`.
- **Retention:** permanent.

#### UserAchievement
- **Purpose:** unlocks and progress.
- **Fields:** `userId`, `achievementId`, `progress` (JSONB), `unlockedAt?`, `sourceSessionId?`.
- **Indexes:** PK `(userId, achievementId)`.
- **Retention:** account lifetime.

#### XpLedger (reserved, Phase 5)
- **Purpose:** append-only XP grants.
- **Fields:** `id`, `userId`, `amount`, `sourceKind`, `sourceKey` (e.g. `session:<id>`), `createdAt`.
- **Indexes:** unique `(userId, sourceKey)`.
- **Retention:** account lifetime.

### Chat and moderation

#### ChatMessage
- **Purpose:** room, session and (future) direct messages.
- **Fields:** `id`, `channelKind` (`room`/`session`/`dm`), `channelId`, `senderId`, `body` (≤ 500 characters, NFC), `clientMsgId`, `createdAt`, `deletedAt?`, `moderation` (`visible`/`hidden`/`flagged`).
- **Indexes:** `(channelKind, channelId, createdAt desc)`; unique `(senderId, clientMsgId)`.
- **Retention:** room and session chat 30 days (longer if attached to an open report); DMs Q-13.

#### Report
- **Purpose:** a user report.
- **Fields:** `id`, `reporterId`, `targetUserId`, `contextKind` (`chat`/`session`/`profile`/`drawing`/`room`), `contextId`, `reason` (enum), `details` (≤ 1,000), `evidence` (JSONB snapshot, e.g. message text), `status` (`open`/`triaged`/`actioned`/`dismissed`), `createdAt`, `resolvedAt`, `resolverId`.
- **Indexes:** `(status, createdAt)`; `(targetUserId, createdAt desc)`.
- **Retention:** 1 year after resolution (legal review, Q-13).

#### ModerationAction (added)
- **Purpose:** enforcement history.
- **Fields:** `id`, `targetUserId`, `moderatorId`, `kind` (`warn`/`mute`/`suspend`/`ban`/`hide_content`/`rename`), `reason`, `reportId?`, `expiresAt?`, `createdAt`, `revokedAt?`.
- **Indexes:** `(targetUserId, createdAt desc)`; partial index on active sanctions.
- **Retention:** 2 years.

#### AuditLog (added)
- **Purpose:** privileged actions (admin, moderator, security events).
- **Fields:** `id`, `actorId?`, `action`, `targetKind`, `targetId`, `metadata` (JSONB), `ipHash`, `createdAt`.
- **Indexes:** `(createdAt desc)`; `(actorId, createdAt)`.
- **Retention:** 1–2 years (Q-13).

### Future (shapes reserved, not built in the MVP)

- **Notification:** `id`, `userId`, `kind`, `payload`, `readAt`, `createdAt`.
- **DeviceToken:** `id`, `userId`, `platform`, `provider`, `token`, `createdAt`, `lastSeenAt`.
- **Tournament**, **TournamentEntry**, **TournamentRound:** Phase 6+.
- **Outbox:** `id`, `topic`, `payload`, `createdAt`, `processedAt`. Introduced with the first external side effects.

## 4. PostgreSQL vs Redis responsibilities

| Data | PostgreSQL | Redis | Rebuild path if Redis is lost |
|---|---|---|---|
| Users, profiles, settings, auth sessions | ✔ (truth) | Revocation fan-out (pub/sub), short-lived denylist of revoked session ids | Clients re-authenticate on next refresh |
| Friendships, requests, blocks | ✔ | Optional cache of friend id sets | Re-read |
| Presence (online, in game, last seen) | `lastSeenAt` (coarse) | ✔ keys with TTL refreshed by heartbeats | Repopulates as clients reconnect |
| Rooms | Durable row | ✔ live seats, ready flags, settings; `roomcode:<code>` with TTL | Open rooms re-created from rows or closed |
| Matchmaking queues | — | ✔ sorted sets per `(game, pool)` | Clients re-queue (the UI handles `QUEUE_LOST`) |
| Session state | `GameAction` log + periodic checkpoint | ✔ current snapshot, dedupe window, recent event batches, per-session lock | Load checkpoint + replay actions after `checkpointSeq` |
| Timers (turn clocks, grace, deadlines) | Deadlines derivable from the session | ✔ delayed jobs (BullMQ or sorted set) | Recovery scan of active sessions reschedules |
| Draw & Guess strokes | — | ✔ capped list per round (TTL) | Lost; the round continues without the old strokes |
| Chat | ✔ messages | Pub/sub via the Socket.IO adapter | — |
| Leaderboards | ✔ `Rating` (truth) | ✔ cached sorted sets refreshed every few minutes | Recompute |
| Rate limits | — | ✔ counters / token buckets | Reset (acceptable) |
| Socket.IO adapter | — | ✔ Redis Streams | Clients resync by seq |

## 5. Data retention

**Open Question Q-13:** the final retention periods need a privacy and legal review for the target jurisdictions.

| Data class | Default proposal |
|---|---|
| Rated sessions, actions and replays | 2 years |
| Casual sessions and actions | 180 days |
| Room and session chat | 30 days (frozen with open reports) |
| Draw & Guess drawings | Not stored after the round (only report evidence snapshots) |
| Reports and moderation | 1–2 years |
| Auth sessions | 30 days after expiry or revocation |
| IP data | Salted hashes only; 90 days |
| Deleted accounts | Anonymized after 30 days; aggregated statistics retained without personal data |

## 6. Transaction boundaries

| Operation | Transaction scope | Concurrency control |
|---|---|---|
| Registration | `User` + `UserProfile` + `UserSettings` (+ `VerificationToken`) | Unique indexes on username and email |
| Login / refresh rotation | Revoke the old token hash + insert the new hash in one `AuthSession` update (compare-and-swap on `refreshTokenHash`) | Reuse of an old token revokes the family |
| Accept friend request | Update `FriendRequest` + insert `Friendship` | Partial unique index; idempotent |
| Block user | Insert `BlockedUser` + delete `Friendship` + cancel pending requests and invitations | Single transaction |
| Start session | Insert `GameSession` + `GamePlayer` rows; update `Room.status` | Room row lock |
| Append action | Single `INSERT GameAction` (PK and unique) | Ordering through `(sessionId, seq)`; idempotency through `actionId` |
| Checkpoint | Update `GameSession.checkpoint`/`checkpointSeq` where `checkpointSeq < :seq` | Monotonic guard |
| Finalize match | Insert `MatchResult` + update `GamePlayer` + lock `Rating` rows in `userId` order + insert `RatingHistory` (+ later `XpLedger`/`UserAchievement`) | Idempotent on the `MatchResult` PK; deterministic lock order avoids deadlocks |
| Moderation action | Insert `ModerationAction` + update `User.status` + insert `AuditLog` | Single transaction |

Redis updates are **not** part of PostgreSQL transactions. The rule is: **write PostgreSQL first, then Redis**. If the Redis write fails, the cache is rebuilt from PostgreSQL.

## 7. Authentication and backend security

### 7.1 Authentication strategy

- **MVP credentials:** username or email plus password. **Open Question Q-06:** phone/SMS OTP is common for Persian-speaking audiences in Iran but depends on provider availability and cost. The design keeps `User.email` nullable and supports adding a `phone` credential later.
- **Later:** passkeys (WebAuthn availability in the Tauri webviews and Android needs verification), OAuth providers (availability per region, Q-08) and, for iOS, Sign in with Apple if other social logins exist.
- **Email verification** is required before rated play, friend requests and chat. Unverified accounts may play casual games.

### 7.2 Password hashing

- **Algorithm:** Argon2id with OWASP minimums **m = 19 MiB, t = 2, p = 1** (**Verified:** OWASP Password Storage Cheat Sheet). **Recommended start:** m = 64 MiB, t = 3, p = 1, tuned to roughly 150–300 ms per hash on production hardware, with parameters stored in the PHC string and **re-hashing on login** when parameters change.
- **Library:** `argon2` (MIT, 0.45) or `@node-rs/argon2` (MIT, 2.2). Choose in Phase 3 by benchmark; both are **Verified** on npm.
- **Password policy:**
  - **Verified (NIST SP 800-63B-4):** passwords used as a single factor require at least 15 characters (8 with MFA); verifiers should support at least 64 and check blocklists.
  - **Recommended:** a minimum of 12 characters plus a breached and common-password blocklist and no composition rules. **Open Question Q-11:** adopt NIST's 15.
  - Hash computation runs in a worker pool so the event loop is not blocked.
- **Optional pepper** (an HMAC key from the secret store) is decided in Phase 3.

### 7.3 Session management and refresh tokens

- **Access token:** a JWT signed with EdDSA (Ed25519) through `jose` (MIT), valid for 15 minutes. Claims: `sub`, `sid` (`AuthSession` id), `role`, `iat`, `exp`, `aud`, `iss`. Keys rotate with a `kid` header.
- **Refresh token:** an opaque 256-bit random value (base64url) bound to one `AuthSession`. It is **rotated on every use**, and only its hash is stored:
  - presenting an *already rotated* token **revokes the whole session family** (reuse detection) and is logged as a security event;
  - idle expiry 30 days, absolute expiry 90 days.
- **Client storage** (D-24):
  - desktop: the OS keychain;
  - Android: Keystore-backed storage;
  - browser target: an `HttpOnly; Secure; SameSite=Strict` cookie scoped to `/v1/auth/refresh`.
  - Access tokens live **in memory only**.
- **Device management:** the user can list sessions and revoke them. Password change revokes all other sessions.

### 7.4 Authorization

- **Roles:** `user`, `moderator`, `admin` (admin endpoints under `/v1/admin`, additionally protected by IP allowlisting or MFA before launch).
- **Resource policies:** NestJS guards plus policy functions (owner checks, room membership, seat ownership, block relationships, privacy settings).
- **Default deny:** every controller and gateway handler declares its policy, and CI fails on handlers without a policy decorator (lint rule, Phase 3).

### 7.5 WebSocket authentication

- The JWT goes in the Socket.IO handshake `auth` payload. Middleware rejects invalid tokens and binds `socket.data.userId` and `socket.data.sid`.
- Per-event authorization: room and session membership; actor = seat of `socket.data.userId`.
- Revocation (logout, ban, password change) is published through Redis, and every instance disconnects the affected sockets.
- `connectionStateRecovery.skipMiddlewares = false`, so recovered sockets are re-authenticated (**Verified** risk in the Socket.IO docs).
- Tokens never appear in URLs or logs.

### 7.6 Rate limiting

Values are initial proposals, tuned with load tests in Phase 3.

| Surface | Limit |
|---|---|
| `POST /auth/login` | 5 per minute per IP and per account; exponential backoff; generic error messages |
| `POST /auth/register` | 3 per hour per IP |
| `POST /auth/refresh` | 30 per hour per session |
| Password reset request | 3 per hour per account and IP |
| Search and friend requests | 30 per minute / 20 per day |
| Socket connections | ≤ 10 concurrent per user; ≤ 30 per IP (proxy) |
| `session.action` | Token bucket 10/s, burst 20 per socket |
| `chat.send` | 5 per 10 s; duplicate-message suppression |
| Draw & Guess stroke batches | 30/s for the drawer only; payload ≤ 8 KiB |
| Room code join attempts | 10 per minute per user and IP |

Implementation: `@nestjs/throttler` (MIT, 6.8 — **Verified**) with Redis storage for REST, and custom token buckets in a gateway interceptor for socket events. Repeated violations increment strikes and lead to disconnection and temporary cooldowns.

### 7.7 Input validation

- Zod schemas in `packages/protocol` for every REST body, query and socket event. NestJS validates them through a Standard Schema pipe. Schemas are **strict**: unknown keys are rejected.
- Strings are normalized to NFC; lengths are bounded; control characters are rejected; **bidi override and isolate characters are rejected in usernames and display names**; numbers are range-checked; JSON depth is limited (≤ 8); payload sizes are capped.
- Game actions are additionally validated by the game's `actionSchema` and `rules.validate`.
- Output encoding: React escapes by default. User text is rendered inside `<bdi>` or with `dir="auto"` to contain bidi effects ([UI_GUIDELINES.md](UI_GUIDELINES.md)).
