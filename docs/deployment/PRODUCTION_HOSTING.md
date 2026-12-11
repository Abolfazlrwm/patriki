# Production hosting requirements (online play and accounts)

**Status: not hosted.** No patriki server runs anywhere public. The Windows 0.3.1 installers do
not contact any server and do not offer online play or accounts; the browser build offers online
play only when it is served together with a server you run yourself. This document lists what a
public deployment needs. It does not select a provider, create accounts or imply that the open
product decisions are resolved. The earlier, shorter blueprint is
[docs/release/PRODUCTION_DEPLOYMENT_GUIDE.md](../release/PRODUCTION_DEPLOYMENT_GUIDE.md).

## 1. What runs where

```text
Browser / desktop / mobile client
   │  HTTPS: static web build (apps/web/dist)
   │  HTTPS: /api/*        → server HTTP API (prefix stripped)
   │  WSS:   /socket.io/*  → server Socket.IO (namespace /play)
   ▼
TLS reverse proxy (one public origin)
   ▼
NestJS server (apps/server, Node.js 24, one or more instances)
   ├── PostgreSQL 18  – accounts, rooms, sessions, authoritative action log, results, ratings
   └── Redis 8        – Socket.IO adapter (Redis Streams), rate-limit counters, coordination
```

The web client calls the API **same-origin** under `/api` and opens Socket.IO on the same origin
(`apps/web/src/online/api.ts`, `apps/web/vite.config.ts`). The reverse proxy must therefore serve
the static build and forward `/api/` (removing the `/api` prefix) and `/socket.io/` (with
WebSocket upgrade) to the server, exactly as the Vite dev and preview proxies do.

The desktop (Tauri) and mobile (Capacitor) shells have no configured server origin (decision Q-08
open). Enabling online play there needs a code change: a configured, pinned HTTPS/WSS origin, a
matching `connect-src` in the Tauri CSP (`apps/desktop/src-tauri/tauri.conf.json`) and in
`CORS_ORIGINS`, and `modeAvailability()` in `apps/web/src/App.tsx` returning `online: true` for
that shell. This is deliberately not done in 0.3.1.

## 2. Server environment variables

Validated at start-up by `apps/server/src/config/config.ts`; invalid values stop the server and
the message names the variable without printing its value. Template:
[`.env.production.example`](../../.env.production.example).

| Variable | Required | Production value | Secret |
| --- | --- | --- | --- |
| `NODE_ENV` | yes | `production` | no |
| `HOST` | no (`127.0.0.1`) | address behind the proxy, never a public interface without TLS | no |
| `PORT` | no (`3317`) | internal port | no |
| `DATABASE_URL` | yes | `postgresql://…` of the application role (no DDL rights) with `sslmode=require` or stricter | **yes** |
| `DATABASE_POOL_MAX` | no (`20`) | per instance; total across instances below the PostgreSQL connection limit | no |
| `REDIS_URL` | yes | `rediss://…` with authentication | **yes** |
| `CORS_ORIGINS` | yes for browsers | exact origins, comma-separated, no wildcard (enforced) | no |
| `AUTH_JWT_SECRET` | yes | at least 32 random characters from a secret manager; rotating it signs everyone out | **yes** |
| `AUTH_TOKEN_TTL_SECONDS` | no (`3600`) | access-token lifetime | no |
| `HTTP_RATE_LIMIT_PER_MINUTE` | no (`120`) | per client address | no |
| `AUTH_GUEST_BURST` | no (`5`) | guest sign-ins per address | no |
| `AUTH_DEV_GUEST_ENABLED` | — | must be `false` (refused in production) | no |
| `AUTH_TEST_PASSWORD_MIN` | — | must be absent (refused in production; Q-11 open) | no |
| `AUTH_SENDMAIL_PATH`, `AUTH_MAIL_FROM` | — | absent until an email provider and policy are approved | no |

Never deploy `infrastructure/docker/compose.dev.yml` or its development credentials.

## 3. PostgreSQL

- PostgreSQL 18 (the schema uses `uuidv7()`), on a private network, TLS required.
- Two roles: a **migration** role that owns the schema and is used only by the deployment step,
  and an **application** role with `SELECT, INSERT, UPDATE, DELETE` on the tables and no DDL.
- Migrations: `pnpm --filter @patriki/server db:migrate` (`prisma migrate deploy`) with the
  migration role, then `pnpm --filter @patriki/server exec prisma migrate status`. Never run
  `prisma migrate dev`, `migrate reset` or `db push` against production. The server never runs
  migrations or destructive statements at start-up.
- Before every release: run `pnpm --filter @patriki/server db:check-migrations --from <previous tag>`
  against a disposable database (CI does this for `v0.3.0`), then rehearse on a restored copy of
  production.
- 0.3.0 → 0.3.1 adds **no** migrations (verified: `migrate deploy` reports no pending migrations
  and existing records are unchanged).

## 4. Redis

- Redis 8 with authentication and TLS (`rediss://`), private network.
- Used for the Socket.IO Redis Streams adapter (needed for more than one server instance),
  rate-limit counters and coordination. It is **not** the source of truth for results.
- Configure persistence (AOF or RDB) and a `maxmemory` policy that does not evict stream keys
  (`noeviction` or a dedicated instance). Losing Redis interrupts live sockets and resets limits.

## 5. Reverse proxy, TLS and WebSockets

- TLS 1.2+ only, automatic certificate renewal, HSTS on the public origin.
- Forward `/socket.io/` with `Upgrade`/`Connection` headers, long read timeouts (at least 60 s,
  above the Socket.IO ping interval) and no response buffering.
- With more than one server instance, keep sticky sessions for the Socket.IO HTTP long-polling
  fallback, or restrict clients to the WebSocket transport.
- Limit request body size at the proxy as well (the server accepts at most 16 kB of JSON).
- **Required code change before public hosting (H-1):** the server reads the client address from
  the socket (`apps/server/src/common/client-address.ts`) and Express `trust proxy` is not
  enabled. Behind a proxy every client would share the proxy's address, so the per-address rate
  limits and guest burst would apply to all users together. Add an explicit, validated
  trusted-proxy setting (proxy addresses only; never trust `X-Forwarded-For` from arbitrary
  clients) and test it before going public.

## 6. CORS and CSP

- `CORS_ORIGINS` lists only the public web origin (and, once Q-08 is decided, the desktop/mobile
  shell origins: `http://tauri.localhost`, `https://tauri.localhost`, `tauri://localhost`,
  `https://localhost`, `capacitor://localhost`). Wildcards and `null` are rejected by the server.
- The web build ships a CSP meta tag; serve it with the same CSP as an HTTP header if possible,
  plus `X-Content-Type-Options: nosniff` and `Referrer-Policy: no-referrer`.

## 7. Health checks and monitoring

- Liveness: `GET /health` → `200 {"status":"ok"}` (process up).
- Readiness: `GET /health/ready` → `200` when PostgreSQL and Redis answer within 2 s, otherwise
  `503` with `{"checks":{"database":"down|up","redis":"down|up"}}`. Route traffic only to ready
  instances. Both endpoints are exempt from rate limiting; do not expose them publicly if you can
  avoid it.
- Every failed HTTP request is logged with a server-generated `X-Request-Id` (also returned to the
  client). Logs never contain passwords or tokens; keep it that way when adding log shipping.
- Monitor: 4xx/5xx rates, latency, open sockets, PostgreSQL pool saturation and connection count,
  Redis reconnects and memory, disk, certificate expiry, failed migrations.

## 8. Backups and recovery

- PostgreSQL holds everything durable: enable encrypted automated backups with point-in-time
  recovery, define RPO/RTO with the operator, and **test a restore** before launch and regularly
  afterwards.
- Restoring old authentication rows can bring back revoked refresh grants: revoke all sessions
  after a restore before serving traffic.
- No backup or recovery guarantee is implemented or tested by the project itself.

## 9. Before public online play can be enabled

| Item | Status |
| --- | --- |
| Hosting provider, region and budget (Q-08) | open — owner decision |
| Email provider and ownership policy; password minimum length (Q-11); retention (Q-13); minimum age (Q-14) | open — product/legal decisions |
| Trusted-proxy configuration (H-1, section 5) | code change required |
| Server origin and CSP for the desktop/mobile shells (section 1) | code change required |
| Privacy notice and terms for accounts | not written |
| Abuse handling (reports, moderation tooling) | not implemented |
| Load test with the intended instance count | not done |
| Restore rehearsal and incident runbook | not done |
| Penetration test of the API and Socket.IO namespace | not done |

Online play in 0.3.1 is real and server-authoritative for 17 two-player games, but it is verified
only against a locally run server (integration tests and browser end-to-end tests).
