# Conceptual Database and Backend Design

> For current account, room, queue, database and socket behavior, see the [0.4.0 online contract](ONLINE_PLATFORM.md) and [qualification report](releases/PATRIKI_0.4.0_FINAL_RELEASE_REPORT.md). The earlier phase descriptions below are historical.

| | |
|---|---|
| **Status** | Phase 0 conceptual model. **No executable migrations.** The Prisma schema is written in Phase 1 (skeleton) and Phase 3 (online core) |
| **Stores** | PostgreSQL 18 (source of truth) · Redis 8 (ephemeral, rebuildable) · client `LocalStore` (offline and LAN, [HYBRID_NETWORKING.md](HYBRID_NETWORKING.md)) |
| **Related** | [ADR-0004](adr/ADR-0004-stateless-online-session-authority.md) (stateless authority), [ADR-0006](adr/ADR-0006-verified-competition-and-glicko-2.md) (ratings), [SECURITY.md](SECURITY.md) |

> **Labels:** **Verified** · **Recommended** · **Assumption** · **Open Question** · **Risk** ([conventions](PROJECT_PLAN.md#label-conventions)).

---

## 1. Conventions (Recommended)

- **Primary keys:** UUIDv7 (time-ordered, good index locality). **Verified:** PostgreSQL 18 provides `uuidv7()` natively ([S-43](SOURCES.md#4-frameworks-and-tooling-primary)), so it is used as the column default.
- **Time:** `timestamptz` everywhere, in UTC. Clients localize, including Solar Hijri display for `fa`.
- **Case-insensitive identifiers:** `username` and `email` are unique on a normalized lower-case form. Usernames are normalized to Unicode NFC and must not contain bidi control or invisible characters ([SECURITY.md](SECURITY.md) S-H6).
- **Soft delete for users:** `deletedAt` plus an anonymization job. Hard deletes only for ephemeral rows.
- **Append-only ledgers** (`GameAction`, `RatingHistory`, `XpLedger`, `ModerationAction`, `AuditLog`) are never updated in place.
- **Idempotency:** natural unique keys make retries safe (`MatchResult.sessionId`, `GameAction(sessionId, actionId)`, `XpLedger(userId, sourceKey)`, `ChatMessage(senderId, clientMsgId)`).
- **JSONB** only for game-specific config, action payloads and snapshots. The application caps sizes (action payload ≤ 4 KiB, snapshot ≤ 256 KiB).
- **Enums:** PostgreSQL enums (through Prisma) for stable state machines.
- **Personal-data classification:**
  - **P0**: no personal data;
  - **P1**: pseudonymous (user IDs, display names, gameplay);
  - **P2**: directly identifying or sensitive (email, IP-derived data, chat text, reports).
  P2 data has the shortest retention and is excluded from analytics exports.

## 2. Entity-relationship overview

The 26 entities fall into three areas, drawn separately so each diagram stays readable. `USER` appears in every diagram as the shared anchor. `GameHistory` is a view over `GameSession`, `GamePlayer` and `MatchResult`, so it is not drawn. Entity details are in §3.

### 2.1 Identity and social graph

```mermaid
erDiagram
    USER ||--|| USER_PROFILE : has
    USER ||--|| USER_SETTINGS : has
    USER ||--o{ AUTH_SESSION : "signs in via"
    USER ||--o{ VERIFICATION_TOKEN : "verifies with"
    USER ||--o{ FRIEND_REQUEST : "sends or receives"
    USER ||--o{ FRIENDSHIP : "is part of"
    USER ||--o{ BLOCKED_USER : "blocks or is blocked"
```

### 2.2 Rooms, game sessions and ratings

```mermaid
erDiagram
    GAME ||--o{ ROOM : "is played in"
    GAME ||--o{ GAME_SESSION : defines
    USER ||--o{ ROOM : hosts
    ROOM ||--o{ ROOM_MEMBER : contains
    USER ||--o{ ROOM_MEMBER : joins
    ROOM ||--o{ INVITATION : "invites to"
    USER ||--o{ INVITATION : "sends or receives"
    ROOM |o--o{ GAME_SESSION : starts
    GAME_SESSION ||--|{ GAME_PLAYER : seats
    USER |o--o{ GAME_PLAYER : plays
    GAME_SESSION ||--o{ GAME_ACTION : logs
    GAME_SESSION ||--o| MATCH_RESULT : "ends with"
    USER ||--o{ RATING : holds
    MATCH_RESULT ||--o{ RATING_HISTORY : produces
    USER ||--o{ RATING_HISTORY : "has rating changes"
```

### 2.3 Progression, chat and moderation

```mermaid
erDiagram
    GAME |o--o{ ACHIEVEMENT : "may scope"
    ACHIEVEMENT ||--o{ USER_ACHIEVEMENT : "is unlocked as"
    USER ||--o{ USER_ACHIEVEMENT : earns
    USER ||--o{ XP_LEDGER : "accrues (Phase 5)"
    USER ||--o{ CHAT_MESSAGE : sends
    ROOM |o--o{ CHAT_MESSAGE : "is channel of"
    GAME_SESSION |o--o{ CHAT_MESSAGE : "is channel of"
    USER ||--o{ REPORT : "files or is reported in"
    REPORT |o--o{ MODERATION_ACTION : "may lead to"
    USER ||--o{ MODERATION_ACTION : "receives or performs"
    USER |o--o{ AUDIT_LOG : "acts in"
```

## 3. Entities

### 3.0 Entity summary

| Entity | Owner module | Personal data | Default retention | Phase |
|---|---|---|---|---|
| User | `auth` | P2 | Account lifetime; anonymized 30 days after deletion | 3 |
| UserProfile | `users` | P1 | Account lifetime | 3 |
| UserSettings | `users` | P1 | Account lifetime | 3 |
| AuthSession | `auth` | P2 | 30 days after expiry or revocation | 3 |
| VerificationToken | `auth` | P1 | Purged daily after expiry | 3 |
| Friendship | `social` | P1 | Until unfriended or blocked | 3 |
| FriendRequest | `social` | P1 | Decided requests: 90 days | 3 |
| BlockedUser | `social` | P1 | Until unblocked | 3 |
| Game | `catalog` | P0 | Permanent | 3 |
| Room | `rooms` | P1 | Closed rooms: 30 days | 3 |
| RoomMember | `rooms` | P1 | As Room | 3 |
| Invitation | `rooms` | P1 | 30 days | 3 |
| GameSession | `sessions` | P1 | Rated: 2 years; casual: 180 days | 3 |
| GamePlayer | `sessions` | P1 | As GameSession | 3 |
| GameAction | `sessions` | P1 | As GameSession | 3 |
| MatchResult | `sessions` | P1 | As GameSession; aggregates kept | 3 |
| GameHistory (view) | `history` | P1 | — (derived) | 3 |
| Rating | `ratings` | P1 | Account lifetime | 3 |
| RatingHistory | `ratings` | P1 | 2 years, then monthly aggregates | 3 |
| Achievement | `progression` | P0 | Permanent | 5 |
| UserAchievement | `progression` | P1 | Account lifetime | 5 |
| XpLedger | `progression` | P1 | Account lifetime | 5 (reserved) |
| ChatMessage | `chat` | P2 | 30 days (frozen while reported) | 3 |
| Report | `moderation` | P2 | 1 year after resolution | 3 |
| ModerationAction | `moderation` | P2 | 2 years | 3 |
| AuditLog | `moderation` | P2 | 1–2 years | 3 |

All retention periods are proposals pending Q-13 (§5).

### 3.1 Identity and accounts

#### User

| Aspect | Design |
|---|---|
| Purpose | The account and credential holder |
| Key fields | `id`; `username` (unique, 3–20 characters — exact policy Q-12); `email` (unique registered credential — Q-06), `emailVerifiedAt`; `passwordHash` (Argon2id PHC string including parameters); `role` (`user`/`moderator`/`admin`); `status` (`active`/`suspended`/`banned`/`deleted`); `createdAt`, `updatedAt`, `lastLoginAt`, `deletedAt` |
| Relationships | 1–1 UserProfile, 1–1 UserSettings; 1–n AuthSession, VerificationToken, GamePlayer, Rating, ChatMessage, Report (as reporter and as target) |
| Indexes and constraints | Unique `lower(username)`; unique `lower(email)`; partial index on `status <> 'active'` |
| Retention | Account lifetime. Soft-deleted and anonymized after a 30-day grace period; credentials erased immediately on deletion |
| Personal data | P2 (email, credentials) |

#### UserProfile

| Aspect | Design |
|---|---|
| Purpose | Public presentation of a player |
| Key fields | `userId` (PK, FK); `displayName` (≤ 32, not unique); `avatarKind`, `avatarRef`; `bio` (≤ 160, moderated); `countryCode?`; `level`, `xp` (denormalized from XpLedger); `createdAt` |
| Relationships | 1–1 with User |
| Indexes and constraints | Trigram index on `displayName` for friend search (`pg_trgm`, Phase 3) |
| Retention | Account lifetime; anonymized with the User |
| Personal data | P1 |

#### UserSettings

| Aspect | Design |
|---|---|
| Purpose | Preferences that follow the user across devices |
| Key fields | `userId` (PK); `locale` (`fa`/`en`), `digitStyle` (`persian`/`latin`), `theme`; `soundOn`, `musicOn`, `reducedMotion`; privacy: `allowFriendRequests` (`everyone`/`friends_of_friends`/`nobody`), `showOnlineStatus`, `allowSpectators`; `notificationPrefs` (JSONB) |
| Relationships | 1–1 with User |
| Indexes and constraints | PK only |
| Retention | Account lifetime. Device-only settings stay in `LocalStore` |
| Personal data | P1 |

#### AuthSession

| Aspect | Design |
|---|---|
| Purpose | One row per signed-in device; holds the refresh-token family |
| Key fields | `id`, `userId`; `refreshTokenHash` (SHA-256 of the current token), `familyId`, `previousTokenHash` (reuse detection); `platform`, `deviceLabel`, `appVersion`, `ipHash` (salted), `userAgent?`; `createdAt`, `lastUsedAt`, `idleExpiresAt`, `absoluteExpiresAt`, `revokedAt`, `revokeReason` |
| Relationships | n–1 User |
| Indexes and constraints | Unique `refreshTokenHash`; index `(userId, revokedAt)` |
| Retention | Deleted 30 days after expiry or revocation |
| Personal data | P2 (IP-derived hash, user agent) |

#### VerificationToken

| Aspect | Design |
|---|---|
| Purpose | Email verification and password reset |
| Key fields | `id`, `userId`, `kind` (`verify_email`/`reset_password`), `tokenHash`, `expiresAt` (≤ 30 minutes for resets), `usedAt` |
| Relationships | n–1 User |
| Indexes and constraints | Unique `tokenHash`; index `(userId, kind)` |
| Retention | Purged daily after expiry or use |
| Personal data | P1 |

### 3.2 Social graph

#### Friendship

| Aspect | Design |
|---|---|
| Purpose | A mutual friendship |
| Key fields | `userLowId`, `userHighId` (canonical ordering), `createdAt` |
| Relationships | n–1 User (twice); created by accepting a FriendRequest |
| Indexes and constraints | PK `(userLowId, userHighId)`; check `userLowId < userHighId`; index `(userHighId)` |
| Retention | Until unfriended or blocked (hard delete) |
| Personal data | P1 |

#### FriendRequest

| Aspect | Design |
|---|---|
| Purpose | A pending or decided friend request |
| Key fields | `id`, `fromUserId`, `toUserId`, `status` (`pending`/`accepted`/`declined`/`cancelled`/`expired`), `createdAt`, `respondedAt` |
| Relationships | n–1 User (sender and recipient); acceptance creates a Friendship |
| Indexes and constraints | **Partial unique** on `(least(from,to), greatest(from,to)) WHERE status = 'pending'` (hand-written SQL); index `(toUserId, status)`; check `fromUserId <> toUserId` |
| Retention | Decided requests purged after 90 days |
| Personal data | P1 |

#### BlockedUser

| Aspect | Design |
|---|---|
| Purpose | A one-directional block. It also hides presence and prevents invitations, matchmaking pairings, direct messages and chat visibility |
| Key fields | `blockerId`, `blockedId`, `createdAt`, `reason?` |
| Relationships | n–1 User (twice); creating a block removes Friendship and cancels pending FriendRequest and Invitation rows |
| Indexes and constraints | PK `(blockerId, blockedId)`; index `(blockedId)`; check `blockerId <> blockedId` |
| Retention | Until unblocked |
| Personal data | P1 |

### 3.3 Catalog, rooms and invitations

#### Game

| Aspect | Design |
|---|---|
| Purpose | Server-side game catalog and feature flags |
| Key fields | `id` (text, e.g. `chess`); `enabled`, `onlineEnabled`, `rankedEnabled`; `currentEngineVersion`, `supportedEngineMajors` (int[]); `minClientVersion` (per platform, JSONB); `defaultConfig` (JSONB); `updatedAt` |
| Relationships | 1–n Room, GameSession, Achievement (optional) |
| Indexes and constraints | PK `id` |
| Retention | Permanent |
| Personal data | P0 |

#### Room

| Aspect | Design |
|---|---|
| Purpose | The durable record of a lobby. Live state (seats, ready flags) lives in Redis |
| Key fields | `id`, `code` (6 characters), `hostUserId`, `gameId`; `visibility` (`public`/`friends`/`private`); `status` (`open`/`in_game`/`closed`); `maxPlayers`, `config` (JSONB), `rated`; `createdAt`, `closedAt`, `expiresAt` |
| Relationships | n–1 Game; n–1 User (host); 1–n RoomMember, Invitation, GameSession |
| Indexes and constraints | **Partial unique** `code WHERE status <> 'closed'`; index `(visibility, status, gameId)` for the public room list |
| Retention | Closed rooms purged after 30 days unless referenced by a Report |
| Personal data | P1 |

#### RoomMember

| Aspect | Design |
|---|---|
| Purpose | Membership history of a room |
| Key fields | `roomId`, `userId`, `role` (`host`/`player`/`spectator`), `joinedAt`, `leftAt`, `kickedBy?` |
| Relationships | n–1 Room; n–1 User |
| Indexes and constraints | PK `(roomId, userId, joinedAt)`; index `(userId, joinedAt desc)` |
| Retention | As Room |
| Personal data | P1 |

#### Invitation

| Aspect | Design |
|---|---|
| Purpose | A direct invitation to a room or a rematch |
| Key fields | `id`, `roomId`, `fromUserId`, `toUserId`, `status` (`pending`/`accepted`/`declined`/`expired`/`cancelled`), `createdAt`, `expiresAt` (default 10 minutes), `respondedAt` |
| Relationships | n–1 Room; n–1 User (sender and recipient) |
| Indexes and constraints | Index `(toUserId, status)`; partial unique `(roomId, toUserId) WHERE status = 'pending'` |
| Retention | 30 days |
| Personal data | P1 |

### 3.4 Game sessions and results

#### GameSession

| Aspect | Design |
|---|---|
| Purpose | One online match under server authority |
| Key fields | `id`, `gameId`, `engineVersion`, `stateVersion`; `roomId?`, `source` (`room`/`matchmaking`/`rematch`/`tournament`); `rated`, `ratingPool?` (e.g. `chess:blitz`); `status` (`waiting`/`active`/`paused`/`finished`/`aborted`); `config` (JSONB), `clock` (JSONB, includes mode `realtime`/`correspondence`); `seedCommitment` (public from the start); `seedRevealed` (set **only after the end**, [ADR-0009](adr/ADR-0009-deterministic-cryptographic-randomness.md)); `lastSeq`, `checkpointSeq`, `checkpoint` (JSONB snapshot, server-only, contains the RNG state); `startedAt`, `endedAt`, `createdAt` |
| Relationships | n–1 Game; n–1 Room (optional); 1–n GamePlayer, GameAction; 1–0..1 MatchResult |
| Indexes and constraints | Index `(status, gameId)`; index `(endedAt desc)`; partial index on `status IN ('active','paused')` for recovery and correspondence-deadline scans |
| Retention | Rated: 2 years; casual: 180 days; afterwards summaries only (Q-13) |
| Personal data | P1 |

#### GamePlayer

| Aspect | Design |
|---|---|
| Purpose | A seat in a session |
| Key fields | `sessionId`, `seat`, `userId?` (null for bots), `kind` (`human`/`bot`), `botLevel?`, `team?`; `ratingBefore?`, `rdBefore?`; `rank?`, `score?`, `outcome?` (`win`/`loss`/`draw`/`aborted`); `joinedAt`, `leftAt`, `leftReason?` |
| Relationships | n–1 GameSession; n–1 User (optional) |
| Indexes and constraints | PK `(sessionId, seat)`; unique `(sessionId, userId)`; index `(userId, sessionId)` for history |
| Retention | As GameSession |
| Personal data | P1 |

#### GameAction

| Aspect | Design |
|---|---|
| Purpose | Append-only authoritative action log for turn-based sessions |
| Key fields | `sessionId`, `seq`, `actionId` (client-generated UUID), `seat`, `type`, `payload` (JSONB ≤ 4 KiB), `createdAt` |
| Relationships | n–1 GameSession |
| Indexes and constraints | PK `(sessionId, seq)`, which is the **ordering guarantee**; unique `(sessionId, actionId)`, which is the **idempotency guarantee** |
| Retention | Kept with rated sessions for replays (2 years); casual 180 days. Draw & Guess strokes are **not** stored here |
| Personal data | P1 |

#### MatchResult

| Aspect | Design |
|---|---|
| Purpose | The immutable, server-verified outcome |
| Key fields | `sessionId` (PK, making finalization idempotent), `outcome`, `placements` (JSONB), `reasonKey`, `rated`, `durationMs`, `moveCount`, `verifiedBy` (`server`), `createdAt` |
| Relationships | 1–1 GameSession; 1–n RatingHistory |
| Indexes and constraints | PK; index `(createdAt desc)` |
| Retention | As GameSession; aggregated statistics kept indefinitely without personal data |
| Personal data | P1 |

#### GameHistory (view)

| Aspect | Design |
|---|---|
| Purpose | Per-user match history for profile screens |
| Key fields | A SQL view over GamePlayer + MatchResult + GameSession filtered by `userId`. It becomes a denormalized table only if measured as slow |
| Relationships | Derived |
| Indexes and constraints | Backed by `GamePlayer(userId, sessionId)` and `MatchResult(createdAt)` |
| Retention | Derived from source tables |
| Personal data | P1 |

### 3.5 Ratings and progression

#### Rating

| Aspect | Design |
|---|---|
| Purpose | Current Glicko-2 state per rating pool |
| Key fields | `userId`, `pool`, `rating` (default 1500), `rd` (default 350), `volatility` (default 0.06), `gamesPlayed`, `lastRatedAt`, `updatedAt` |
| Relationships | n–1 User; changes recorded in RatingHistory |
| Indexes and constraints | PK `(userId, pool)`; leaderboard index `(pool, rating desc) WHERE gamesPlayed >= 10 AND rd < 110` (thresholds are an **Assumption**, to be tuned) |
| Retention | Account lifetime |
| Personal data | P1 |

#### RatingHistory

| Aspect | Design |
|---|---|
| Purpose | Audit trail, charts, and rollback after abuse investigations |
| Key fields | `id`, `userId`, `pool`, `sessionId`; `ratingBefore`/`After`, `rdBefore`/`After`, `volBefore`/`After`; `createdAt` |
| Relationships | n–1 User; n–1 MatchResult |
| Indexes and constraints | Index `(userId, pool, createdAt desc)`; unique `(userId, sessionId)` |
| Retention | 2 years, then monthly aggregates |
| Personal data | P1 |

#### Achievement

| Aspect | Design |
|---|---|
| Purpose | Achievement definitions |
| Key fields | `id` (key), `gameId?`, `nameKey`, `descriptionKey`, `icon`, `criteria` (JSONB), `xp`, `hidden`, `active` |
| Relationships | n–1 Game (optional); 1–n UserAchievement |
| Indexes and constraints | PK `id` |
| Retention | Permanent |
| Personal data | P0 |

#### UserAchievement

| Aspect | Design |
|---|---|
| Purpose | Unlocks and progress per user |
| Key fields | `userId`, `achievementId`, `progress` (JSONB), `unlockedAt?`, `sourceSessionId?` |
| Relationships | n–1 User; n–1 Achievement |
| Indexes and constraints | PK `(userId, achievementId)` |
| Retention | Account lifetime |
| Personal data | P1 |

#### XpLedger (reserved, Phase 5)

| Aspect | Design |
|---|---|
| Purpose | Append-only XP grants |
| Key fields | `id`, `userId`, `amount`, `sourceKind`, `sourceKey` (e.g. `session:<id>`), `createdAt` |
| Relationships | n–1 User |
| Indexes and constraints | Unique `(userId, sourceKey)` |
| Retention | Account lifetime |
| Personal data | P1 |

### 3.6 Chat and moderation

#### ChatMessage

| Aspect | Design |
|---|---|
| Purpose | Room and session chat (direct messages later) |
| Key fields | `id`, `channelKind` (`room`/`session`/`dm`), `channelId`, `senderId`, `body` (≤ 500 characters, NFC), `clientMsgId`, `createdAt`, `deletedAt?`, `moderation` (`visible`/`hidden`/`flagged`) |
| Relationships | n–1 User (sender); belongs to a Room or GameSession channel |
| Indexes and constraints | Index `(channelKind, channelId, createdAt desc)`; unique `(senderId, clientMsgId)` |
| Retention | Room and session chat: 30 days (frozen while attached to an open report); direct messages per Q-13 |
| Personal data | P2 (free text) |

#### Report

| Aspect | Design |
|---|---|
| Purpose | A user report about another user or content |
| Key fields | `id`, `reporterId`, `targetUserId`, `contextKind` (`chat`/`session`/`profile`/`drawing`/`room`), `contextId`, `reason` (enum), `details` (≤ 1,000), `evidence` (JSONB snapshot, e.g. message text or drawing frame), `status` (`open`/`triaged`/`actioned`/`dismissed`), `createdAt`, `resolvedAt`, `resolverId` |
| Relationships | n–1 User (reporter, target, resolver); 1–n ModerationAction |
| Indexes and constraints | Index `(status, createdAt)`; index `(targetUserId, createdAt desc)` |
| Retention | 1 year after resolution (legal review, Q-13) |
| Personal data | P2 |

#### ModerationAction

| Aspect | Design |
|---|---|
| Purpose | Enforcement history |
| Key fields | `id`, `targetUserId`, `moderatorId`, `kind` (`warn`/`mute`/`suspend`/`ban`/`hide_content`/`rename`), `reason`, `reportId?`, `expiresAt?`, `createdAt`, `revokedAt?` |
| Relationships | n–1 User (target and moderator); n–1 Report (optional) |
| Indexes and constraints | Index `(targetUserId, createdAt desc)`; partial index on active sanctions (`revokedAt IS NULL AND (expiresAt IS NULL OR expiresAt > now())`, implemented as a query predicate) |
| Retention | 2 years |
| Personal data | P2 |

#### AuditLog

| Aspect | Design |
|---|---|
| Purpose | Privileged actions (admin, moderator) and security events |
| Key fields | `id`, `actorId?`, `action`, `targetKind`, `targetId`, `metadata` (JSONB), `ipHash`, `createdAt` |
| Relationships | n–1 User (actor, optional) |
| Indexes and constraints | Index `(createdAt desc)`; index `(actorId, createdAt)` |
| Retention | 1–2 years (Q-13) |
| Personal data | P2 |

### 3.7 Future (shapes reserved, not built in the MVP)

| Entity | Key fields | Introduced |
|---|---|---|
| Notification | `id`, `userId`, `kind`, `payload`, `readAt`, `createdAt` | Phase 5 |
| DeviceToken | `id`, `userId`, `platform`, `provider`, `token`, `createdAt`, `lastSeenAt` | Phase 5 (provider per Q-08) |
| Outbox | `id`, `topic`, `payload`, `createdAt`, `processedAt` | With the first external side effects |
| Tournament, TournamentEntry, TournamentRound | — | Post-beta |

## 4. PostgreSQL vs Redis responsibilities

| Data | PostgreSQL | Redis | Rebuild path if Redis is lost |
|---|---|---|---|
| Users, profiles, settings, auth sessions | ✔ (truth) | Revocation fan-out (pub/sub); short-lived denylist of revoked session IDs | Clients re-authenticate on next refresh |
| Friendships, requests, blocks | ✔ | Optional cache of friend ID sets | Re-read |
| Presence (online, in game, last seen) | `lastSeenAt` (coarse) | ✔ keys with TTL refreshed by heartbeats | Repopulates as clients reconnect |
| Rooms | Durable row | ✔ live seats, ready flags, settings; `roomcode:<code>` with TTL | Open rooms re-created from rows or closed |
| Matchmaking queues | — | ✔ sorted sets per `(game, pool)` | Clients re-queue (the UI handles `QUEUE_LOST`) |
| Session state | `GameAction` log + periodic checkpoint | ✔ current snapshot, dedupe window, recent event batches, per-session lock | Load the checkpoint and replay actions after `checkpointSeq` |
| Timers (turn clocks, grace, deadlines) | Deadlines derivable from the session | ✔ delayed jobs (BullMQ or sorted set) | A recovery scan of active sessions reschedules them |
| Draw & Guess strokes | — | ✔ capped list per round (TTL) | Lost; the round continues without old strokes |
| Chat | ✔ messages | Pub/sub through the Socket.IO adapter | — |
| Leaderboards | ✔ `Rating` (truth) | ✔ cached sorted sets refreshed every few minutes | Recompute |
| Rate limits | — | ✔ counters and token buckets | Reset (acceptable) |
| Socket.IO adapter | — | ✔ Redis Streams | Clients resync by `seq` |

## 5. Data retention

**Open Question Q-13:** final retention periods need a privacy and legal review for the target jurisdictions.

| Data class | Default proposal |
|---|---|
| Rated sessions, actions and replays | 2 years |
| Casual sessions and actions | 180 days |
| Room and session chat | 30 days (frozen while a report is open) |
| Draw & Guess drawings | Not stored after the round (only report evidence snapshots) |
| Reports and moderation | 1–2 years |
| Auth sessions | 30 days after expiry or revocation |
| IP-derived data | Salted hashes only; 90 days |
| Deleted accounts | Anonymized after 30 days; aggregated statistics retained without personal data |

## 6. Transaction boundaries

| Operation | Transaction scope | Concurrency control |
|---|---|---|
| Registration | User + UserProfile + UserSettings (+ VerificationToken) | Unique indexes on username and email |
| Login / refresh rotation | Revoke the old token hash and store the new hash in one AuthSession update (compare-and-swap on `refreshTokenHash`) | Reuse of an old token revokes the whole family |
| Accept friend request | Update FriendRequest + insert Friendship | Partial unique index; idempotent |
| Block user | Insert BlockedUser + delete Friendship + cancel pending requests and invitations | Single transaction |
| Start session | Insert GameSession + GamePlayer rows; update `Room.status` | Room row lock |
| Append action | Single `INSERT GameAction` | Ordering through `(sessionId, seq)`; idempotency through `actionId` |
| Checkpoint | Update `GameSession.checkpoint`/`checkpointSeq` where `checkpointSeq < :seq` | Monotonic guard |
| Finalize match | Insert MatchResult + update GamePlayer + lock Rating rows in `userId` order + insert RatingHistory (+ later XpLedger/UserAchievement) + set `seedRevealed` | Idempotent on the MatchResult PK; deterministic lock order avoids deadlocks |
| Moderation action | Insert ModerationAction + update `User.status` + insert AuditLog | Single transaction |

Redis updates are **not** part of PostgreSQL transactions. The rule: **write PostgreSQL first, then Redis.** If the Redis write fails, the cache is rebuilt from PostgreSQL.

## 7. Authentication and backend security

### 7.1 Authentication strategy

**Phase 1 implementation:** Q-06 is closed, email and password only. The registered identity has a one-to-one `email_credentials` row keyed by user ID, a unique normalized email, Argon2id digest, nullable verification timestamp, and a unique nullable recovery digest with paired expiry. `auth_sessions` links a device family to its user, expiry and revocation; `refresh_grants` holds current and spent digests. All three have ownership foreign keys. A partial unique index prevents two current grants. Guest and game records are preserved by the additive migration. Redis holds expiring attempt counters, never the authoritative password or token record. Q-13 still governs eventual deletion. See [actual API, transaction boundaries and deviations](phase-1/EMAIL_ACCOUNTS.md). The following Phase 0 sections are **targets**, not a description of the running server.

- **MVP credentials (owner decision Q-06):** email plus password; no phone or username authentication.
- **Later:** passkeys (WebAuthn availability in Tauri WebViews and on Android needs verification), OAuth providers (availability per region, Q-08) and, for iOS, Sign in with Apple if other social logins exist.
- **Email verification:** the earlier proposal to distinguish casual from social and rated play is not approved. Scope and timing require an owner decision.

### 7.2 Password hashing

- **Algorithm:** Argon2id. **Verified (OWASP, S-50):** minimum m = 19 MiB, t = 2, p = 1 (OWASP lists equivalent alternatives such as m = 46 MiB, t = 1). **Recommended start:** m = 64 MiB, t = 3, p = 1, tuned to roughly 150–300 ms per hash on production hardware. Parameters are stored in the PHC string and passwords are **re-hashed on login** when parameters change.
- **Library:** `argon2` (MIT, 0.45) or `@node-rs/argon2` (MIT, 2.2), chosen by benchmark in Phase 3. Hashing runs in a worker pool so the event loop is not blocked.
- **Policy:**
  - **Verified (NIST SP 800-63B-4, S-51):** passwords used as a single factor must have at least 15 characters (8 if used only within MFA); verifiers should allow at least 64 characters; candidate passwords must be checked against a blocklist of common and compromised values.
  - **Recommended:** 12-character minimum + blocklist + no composition rules.
  - **Open Question Q-11:** adopt NIST's 15-character minimum instead.
- **Optional pepper** (an HMAC key from the secret store), decided in Phase 3.

### 7.3 Session management and refresh tokens

- **Access token:**
  - a JWT signed with EdDSA (Ed25519) through `jose` (MIT), valid for 15 minutes;
  - claims `sub`, `sid` (AuthSession ID), `role`, `iat`, `exp`, `aud`, `iss`;
  - keys rotate with a `kid` header.
- **Refresh token:**
  - an opaque 256-bit random value (base64url) bound to one AuthSession, **rotated on every use**; only its hash is stored;
  - presenting an *already rotated* token revokes the whole family (reuse detection) and logs a security event;
  - idle expiry 30 days, absolute expiry 90 days.
- **Client storage (D-24):**
  - desktop: OS keychain;
  - Android: Keystore-backed storage;
  - browser target: an `HttpOnly; Secure; SameSite=Strict` cookie scoped to `/v1/auth/refresh`;
  - access tokens are kept **in memory only**.
- **Device management:** users can list and revoke sessions; a password change revokes all other sessions.

### 7.4 Authorization

- **Roles:** `user`, `moderator`, `admin`. Admin endpoints live under `/v1/admin` and are additionally protected (IP allowlisting or MFA) before launch.
- **Resource policies:** NestJS guards plus policy functions (owner checks, room membership, seat ownership, block relationships, privacy settings).
- **Default deny:** every controller and gateway handler declares its policy. A Phase 3 lint rule fails CI for handlers without a policy decorator.

### 7.5 WebSocket authentication

- The JWT is sent in the Socket.IO handshake `auth` payload. Middleware rejects invalid tokens and binds `socket.data.userId` and `socket.data.sid`.
- **Per-event authorization:** room and session membership checks; the actor is the seat of `socket.data.userId`, never a payload field.
- **Revocation** (logout, ban, password change) is published through Redis, and every instance disconnects the affected sockets.
- `connectionStateRecovery.skipMiddlewares = false`, so recovered sockets are re-authenticated (S-37).
- Tokens never appear in URLs or logs.

### 7.6 Rate limiting

Initial proposals, tuned by load tests in Phase 3:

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
| Draw & Guess stroke batches | 30/s for the current drawer only; payload ≤ 8 KiB |
| Room code join attempts | 10 per minute per user and IP |

**Implementation:**

- REST uses `@nestjs/throttler` (MIT, 6.8 — S-07) with Redis storage.
- Socket events use token buckets in a gateway interceptor.
- Repeated violations add strikes and lead to disconnection and temporary cooldowns.

### 7.7 Input validation

- Zod schemas in `packages/protocol` cover every REST body, query and socket event. NestJS validates them through its Standard Schema support (S-27).
- Schemas are **strict**: unknown keys are rejected.
- Strings:
  - normalized to NFC with bounded lengths;
  - control characters rejected;
  - **bidi override and isolate characters rejected in usernames and display names**.
- Numbers are range-checked, JSON depth is limited (≤ 8) and payload sizes are capped.
- Game actions are additionally validated by the game's `actionSchema` and `rules.validate`.
- **Output encoding:** React escapes by default. User text is rendered inside `<bdi>` or with `dir="auto"` to contain bidi effects ([UI_GUIDELINES.md §7](UI_GUIDELINES.md#7-rtl-and-ltr-behavior)).

## Phase 1 implementation status

`apps/server/prisma/schema.prisma` implements a subset of this design (P1-22, P1-23): `users` (no credential columns until Q-06, Q-11 and Q-12 are decided), `user_profiles`, `games`, `rooms`, `room_members`, `game_sessions`, `game_players`, `game_actions`, `match_results`, `ratings`, `rating_history` and `audit_log`, in snake_case, with UUIDv7 keys from PostgreSQL 18. Migrations: `20261210063927_init` and the data migration `20261210064101_catalog_connect_four`.

- Ordering and idempotency are enforced as designed: primary key `(session_id, seq)` and unique `(session_id, action_id)`; an action is stored only when `last_seq` advances from `seq − 1` (P1-37).
- Room codes are unique for the table's lifetime; the partial unique index of §3.3 needs a hand-written migration later.
- No rating is written in Phase 1: every session has `rated = false` (P1-28).
- Not created yet: user settings, refresh-token sessions, friends, chat, reports and moderation.
