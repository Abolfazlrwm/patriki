import { SignJWT } from 'jose';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  api,
  guest,
  integration,
  query,
  resetDatabase,
  startServer,
  TEST_SECRET,
  type RunningServer,
} from './helpers.js';

describe.skipIf(!integration)('HTTP API (PostgreSQL 18 + Redis)', () => {
  let server: RunningServer;

  beforeAll(async () => {
    server = await startServer();
  });
  afterAll(async () => {
    await server.close();
  });
  beforeEach(async () => {
    await resetDatabase();
  });

  it('reports liveness and readiness', async () => {
    expect(await api(server.url, '/health')).toMatchObject({ status: 200, body: { status: 'ok' } });
    expect(await api(server.url, '/health/ready')).toMatchObject({
      status: 200,
      body: { status: 'ready', checks: { database: 'up', redis: 'up' } },
    });
  });

  it('issues independent diagnostic IDs and does not echo a supplied ID', async () => {
    const a = await api(server.url, '/users/me', { headers: { 'x-request-id': 'caller-value' } });
    const b = await api(server.url, '/health');
    expect(a.status).toBe(401);
    expect(a.headers.get('x-request-id')).toMatch(/^[0-9a-f-]{36}$/);
    expect(a.headers.get('x-request-id')).not.toBe(b.headers.get('x-request-id'));
  });

  it('sends security headers and no framework banner', async () => {
    const { headers } = await api(server.url, '/health');
    expect(headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(headers.get('x-content-type-options')).toBe('nosniff');
    expect(headers.get('x-frame-options')).toBe('SAMEORIGIN');
    expect(headers.get('x-powered-by')).toBeNull();
  });

  it('allows only configured CORS origins', async () => {
    const allowed = await api(server.url, '/games', { headers: { origin: 'tauri://localhost' } });
    expect(allowed.headers.get('access-control-allow-origin')).toBe('tauri://localhost');
    const denied = await api(server.url, '/games', { headers: { origin: 'https://evil.example' } });
    expect(denied.headers.get('access-control-allow-origin')).toBeNull();
  });

  it('lists only enabled online games (connect-four among them), never offline-only games', async () => {
    const { status, body } = await api<{ games: { id: string; players: unknown }[] }>(server.url, '/games');
    expect(status).toBe(200);
    expect(body.games).toContainEqual(
      expect.objectContaining({ id: 'connect-four', players: { min: 2, max: 2 }, rankable: true }),
    );
    expect(body.games).toHaveLength(17);
    expect(body.games.map((game) => game.id)).not.toContain('ludo');
  });

  it('issues a guest token, audits it and protects /users/me', async () => {
    const alice = await guest(server.url, '  علی‌رضا ');
    expect(alice.displayName).toBe('علی‌رضا');
    expect(alice.token.split('.')).toHaveLength(3);

    expect(await api(server.url, '/users/me')).toMatchObject({
      status: 401,
      body: { error: 'auth.required' },
    });
    expect(await api(server.url, '/users/me', { token: 'not.a.token' })).toMatchObject({
      status: 401,
      body: { error: 'auth.invalid' },
    });
    const me = await api(server.url, '/users/me', { token: alice.token });
    expect(me).toMatchObject({
      status: 200,
      body: { id: alice.userId, kind: 'guest', displayName: 'علی‌رضا' },
    });

    const audit = await query<{ action: string; metadata: unknown }>(
      'SELECT action, metadata FROM audit_log',
    );
    expect(audit.map((row) => row.action)).toEqual(['auth.guest.issued']);
    expect(JSON.stringify(audit)).not.toContain(alice.token);
  });

  it('rejects forged, expired and wrong-audience tokens', async () => {
    const alice = await guest(server.url, 'Alice');
    const sign = (secret: string, claims: { audience?: string; expiresAt?: number }) =>
      new SignJWT({})
        .setProtectedHeader({ alg: 'HS256' })
        .setSubject(alice.userId)
        .setIssuer('patriki')
        .setAudience(claims.audience ?? 'patriki-api')
        .setIssuedAt(Math.floor(Date.now() / 1000) - 7200)
        .setExpirationTime(claims.expiresAt ?? Math.floor(Date.now() / 1000) + 600)
        .sign(new TextEncoder().encode(secret));
    const forged = await sign('another-secret-that-is-also-long-enough', {});
    const expired = await sign(TEST_SECRET, { expiresAt: Math.floor(Date.now() / 1000) - 60 });
    const otherAudience = await sign(TEST_SECRET, { audience: 'someone-else' });
    for (const token of [forged, expired, otherAudience]) {
      expect(await api(server.url, '/users/me', { token })).toMatchObject({
        status: 401,
        body: { error: 'auth.invalid' },
      });
    }
    // An unsigned token ("alg": "none") must never be accepted.
    const header = Buffer.from(JSON.stringify({ alg: 'none', typ: 'JWT' })).toString('base64url');
    const payload = Buffer.from(
      JSON.stringify({ sub: alice.userId, iss: 'patriki', aud: 'patriki-api', exp: 9999999999 }),
    ).toString('base64url');
    expect(await api(server.url, '/users/me', { token: `${header}.${payload}.` })).toMatchObject({
      status: 401,
    });
  });

  it('validates input and never leaks internals in errors', async () => {
    for (const displayName of ['', 'x'.repeat(33), 'evil\u202egnp', 'zero\u200bwidth']) {
      const response = await api(server.url, '/auth/guest', { body: { displayName } });
      expect(response.status, JSON.stringify(displayName)).toBe(400);
      expect(response.body).toMatchObject({ error: 'request.invalid' });
    }
    expect(
      (await api(server.url, '/auth/guest', { body: { displayName: 'Bob', isAdmin: true } })).status,
    ).toBe(400);
    expect(
      (
        await api(server.url, '/auth/guest', {
          body: '{"displayName":',
          headers: { 'content-type': 'application/json' },
        })
      ).status,
    ).toBe(400);
    const missing = await api(server.url, '/no/such/route');
    expect(missing).toMatchObject({ status: 404, body: { error: 'not-found' } });
    expect(Object.keys(missing.body as object)).toEqual(['error']);
  });

  it('rejects request bodies over the size limit', async () => {
    const response = await api(server.url, '/auth/guest', {
      body: { displayName: 'x', padding: 'y'.repeat(20_000) },
    });
    expect(response).toMatchObject({ status: 413, body: { error: 'request.too-large' } });
  });

  it('creates and joins rooms by code, with membership checks', async () => {
    const alice = await guest(server.url, 'Alice');
    const bob = await guest(server.url, 'Bob');
    const carol = await guest(server.url, 'Carol');
    const created = await api<{ roomId: string; code: string; seat: number; sessionId: null }>(
      server.url,
      '/rooms',
      {
        token: alice.token,
        body: { gameId: 'connect-four' },
      },
    );
    expect(created).toMatchObject({ status: 201, body: { seat: 0, sessionId: null } });
    expect(created.body.code).toMatch(/^[ABCDEFGHJKMNPQRSTUVWXYZ23456789]{6}$/);

    expect(await api(server.url, `/rooms/${created.body.roomId}`, { token: carol.token })).toMatchObject({
      status: 404,
    });
    expect(
      await api(server.url, '/rooms', { token: alice.token, body: { gameId: 'no-such-game' } }),
    ).toMatchObject({
      status: 404,
      body: { error: 'game.not-found' },
    });
    expect(await api(server.url, '/rooms/join', { token: bob.token, body: { code: '!!' } })).toMatchObject({
      status: 400,
      body: { error: 'room.code-invalid' },
    });

    const joined = await api<{ seat: number; sessionId: string }>(server.url, '/rooms/join', {
      token: bob.token,
      body: { code: created.body.code.toLowerCase() },
    });
    expect(joined).toMatchObject({ status: 200, body: { seat: 1 } });
    expect(joined.body.sessionId).toMatch(/^[0-9a-f-]{36}$/);
    // Joining again is idempotent; a third player finds the room full.
    expect(
      await api(server.url, '/rooms/join', { token: bob.token, body: { code: created.body.code } }),
    ).toMatchObject({
      body: { seat: 1, sessionId: joined.body.sessionId },
    });
    expect(
      await api(server.url, '/rooms/join', { token: carol.token, body: { code: created.body.code } }),
    ).toMatchObject({
      status: 409,
      body: { error: 'room.full' },
    });

    const view = await api(server.url, `/rooms/${created.body.roomId}`, { token: alice.token });
    expect(view).toMatchObject({
      status: 200,
      body: {
        status: 'in_game',
        members: [
          { seat: 0, displayName: 'Alice' },
          { seat: 1, displayName: 'Bob' },
        ],
      },
    });
    const [session] = await query<{ status: string; seed_revealed: string | null; rated: boolean }>(
      'SELECT status, seed_revealed, rated FROM game_sessions',
    );
    expect(session).toEqual({ status: 'active', seed_revealed: null, rated: false });
  });

  it('serves an empty leaderboard until rated online play exists', async () => {
    expect(await api(server.url, '/leaderboards/connect-four')).toMatchObject({
      status: 200,
      body: { pool: 'connect-four', entries: [] },
    });
  });
});

describe.skipIf(!integration)('HTTP limits and switches', () => {
  it('rate-limits guest sign-ins and general requests per address', async () => {
    await resetDatabase();
    const server = await startServer({ AUTH_GUEST_BURST: '2', HTTP_RATE_LIMIT_PER_MINUTE: '5' });
    try {
      const statuses: number[] = [];
      for (let attempt = 0; attempt < 3; attempt += 1) {
        statuses.push(
          (await api(server.url, '/auth/guest', { body: { displayName: `Guest ${attempt}` } })).status,
        );
      }
      expect(statuses).toEqual([201, 201, 429]);
      // The general limit is counted per route and address: the sixth request in a minute is refused.
      const games: number[] = [];
      for (let attempt = 0; attempt < 6; attempt += 1) games.push((await api(server.url, '/games')).status);
      expect(games).toEqual([200, 200, 200, 200, 200, 429]);
      expect(await api(server.url, '/games')).toMatchObject({ status: 429, body: { error: 'rate-limited' } });
      // Health checks are exempt so orchestrators keep working under load.
      expect((await api(server.url, '/health')).status).toBe(200);
    } finally {
      await server.close();
    }
  });

  // Regression (SP-07): a query through the non-transactional client inside the room-join
  // transaction made every pooled connection wait for another one. With a two-connection pool and
  // many concurrent joins this starved until the transactions expired.
  it('starts many rooms concurrently with a tiny connection pool', async () => {
    await resetDatabase();
    const server = await startServer({ DATABASE_POOL_MAX: '2' });
    try {
      const pairs = await Promise.all(
        Array.from({ length: 12 }, async (_, index) => {
          const host = await guest(server.url, `Host ${index}`);
          const visitor = await guest(server.url, `Visitor ${index}`);
          const room = await api<{ code: string }>(server.url, '/rooms', {
            token: host.token,
            body: { gameId: 'connect-four' },
          });
          return { visitor, code: room.body.code };
        }),
      );
      const started = Date.now();
      const joins = await Promise.all(
        pairs.map(({ visitor, code }) =>
          api<{ sessionId: string | null }>(server.url, '/rooms/join', {
            token: visitor.token,
            body: { code },
          }),
        ),
      );
      expect(joins.map((join) => join.status)).toEqual(pairs.map(() => 200));
      expect(joins.every((join) => typeof join.body.sessionId === 'string')).toBe(true);
      expect(Date.now() - started).toBeLessThan(10_000);
    } finally {
      await server.close();
    }
  });

  it('hides the guest sign-in unless it is enabled', async () => {
    const server = await startServer({ AUTH_DEV_GUEST_ENABLED: 'false' });
    try {
      expect(await api(server.url, '/auth/guest', { body: { displayName: 'Mallory' } })).toMatchObject({
        status: 404,
        body: { error: 'not-found' },
      });
    } finally {
      await server.close();
    }
  });
});
