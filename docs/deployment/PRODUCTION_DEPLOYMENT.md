# Running a Patriki online server

**No public server is operated by this project.** The self-host stack serves the shared web application, the NestJS API and Socket.IO from one origin. The offline desktop library stays local. Do not enable public accounts just because the containers start.

## Start on a private machine

Use Docker with Compose v2 and enough space for a Linux Node build. Choose a dedicated Compose project and volume. Do not reuse the development or test database. From the repository root on a Linux host:

```sh
export PATRIKI_SECRETS_DIR=/secure/patriki-secrets
export PATRIKI_ORIGIN=https://games.example.org
export PATRIKI_SITE_PORT=14517
# One time only. Use your secret manager if available. Never overwrite existing credentials.
mkdir -m 700 "$PATRIKI_SECRETS_DIR" || exit 1
for key in db_owner db_api redis_password jwt_key; do
  openssl rand -hex 32 > "$PATRIKI_SECRETS_DIR/$key" || exit 1
done
docker compose -f infrastructure/docker/compose.online.yml up --build -d
curl -fsS http://127.0.0.1:14517/api/health/ready
```

Replace the example origin with the HTTPS origin the operator actually controls. For a loopback smoke test without account cookies, use `http://127.0.0.1:14517`. Secret files must be readable by their assigned container users, but inaccessible to other host users. On a shared machine, use orchestrator-managed secret mounts and restrict Docker administration. Never print secret files or include them in a build context.

PostgreSQL 18 stores accounts, sessions, relationships, notifications, rooms, game actions and results. Only the one-shot migrator receives the database owner credential. The API logs in with a separate, non-superuser DML role. After each migration the owner removes access to Prisma migration bookkeeping and limits the action, verified-result, rating-history and audit ledgers to reads and inserts. The bootstrap role script runs only when initializing a new database; provision equivalent grants explicitly for an existing one. Redis 8 is password protected and private to the data network. It handles live presence, expiring queue indexes, limits, fan-out and snapshots; losing it is not permission to recreate accounts or ratings. Only the site port binds to host loopback.

## TLS, proxy and mail

Terminate TLS at an operator-controlled proxy. For example, with an existing Caddy installation and approved DNS/TLS configuration:

```caddyfile
games.example.org {
    reverse_proxy 127.0.0.1:14517
}
```

The site proxy strips `/api/` and forwards `/socket.io/` with WebSocket upgrade. Do not expose PostgreSQL, Redis, Prisma Studio or the raw application port. Set `PATRIKI_ORIGIN` exactly (no trailing slash). Liveness is `/api/health`; readiness is `/api/health/ready` and requires both data services. HTTP error logs must not contain cookies, codes, authorization headers, email addresses or bodies. Keep request and proxy log retention bounded.

The API trusts no forwarding header by default. Set `TRUSTED_PROXY_IPS` only to known immediate proxy IP literals. At each public edge, overwrite forwarded client headers rather than accepting client-supplied ones. If there are two proxies, configure the site proxy’s real-IP handling for **only** the outer proxy before enabling per-client limits; otherwise requests may share a quota. Never set blanket proxy trust.

Verified accounts default to off. To enable them after the operator approves its account policy, mount a protected relay configuration for `msmtp` in the API image, set `AUTH_VERIFIED_ACCOUNTS_ENABLED=true`, `AUTH_SENDMAIL_PATH=/usr/bin/msmtp` and the authorized `AUTH_MAIL_FROM` address. Configure the relay’s TLS trust, sender authorization and quotas, and test a real inbox. Mailbox handoff is not proof of delivery. No production provider, domain or signing certificate is supplied. Do not use the test mailbox or development guests in production.

## Migrate, back up and recover

Before an upgrade, stop writes. Use `pg_dump --format=custom` with an operator-controlled PostgreSQL credential and store the archive **outside** the image or repository, encrypted and access controlled. Include the application version, migration history, DB version and separately protected configuration. Restore a copy to a fresh isolated PostgreSQL 18 database using `pg_restore --exit-on-error --no-owner`. Recreate roles/grants, compare counts and representative account, match and rating records, and exercise login and resume before switching traffic. Run `prisma migrate deploy` as the migrator, never `migrate reset` or `db push`. Application startup does not reset the database. `docker compose down --volumes` deletes permanent data: never use it for an upgrade. A successful fresh install is not a backup recovery guarantee.

Start with one authority instance. Database locks and unique constraints protect ordered moves, transitions and verified results; the Redis Streams adapter distributes socket messages. Version-only hints trigger reconstruction on another authority; a two-instance game is covered by integration tests. This is not a guarantee of cross-region operation or production-scale capacity. Test sticky session routing and recovery before adding instances. Monitor readiness, DB pool saturation, queue age, Redis memory, credential handoff failures, error rates and time to acknowledge moves. Rehearse failover and restore with disposable data. No public capacity or uptime is promised.
