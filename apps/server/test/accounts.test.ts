import { randomUUID } from 'node:crypto';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountsService } from '../src/auth/accounts.service.js';
import { ResetMailer } from '../src/auth/reset-mailer.js';
import { loadConfig } from '../src/config/config.js';
import {
  api,
  connectSocket,
  guest,
  integration,
  query,
  resetDatabase,
  startServer,
  testConfig,
  waitUntil,
  type RunningServer,
} from './helpers.js';

const password = 'یک گذرواژهٔ آزمایشی با فاصله';
const other = 'A different long test passphrase!';
const headers = { 'x-patriki-client': 'web' };
const cookieOf = (response: { headers: Headers }) => response.headers.get('set-cookie')?.split(';')[0] ?? '';

describe.skipIf(!integration)('Email accounts (real HTTP, PostgreSQL, Redis and Socket.IO)', () => {
  let server: RunningServer;
  let email: string;
  const post = (route: string, body?: unknown, cookie?: string) =>
    api<{ token: string; userId: string; error: string }>(server.url, `/auth/${route}`, {
      method: 'POST',
      headers: cookie ? { ...headers, cookie } : headers,
      body,
    });
  const register = () => post('register', { email, password, displayName: 'نیکا' });
  const login = () => post('login', { email, password });
  beforeAll(async () => {
    server = await startServer({ AUTH_TEST_PASSWORD_MIN: '15', AUTH_JWT_SECRET: randomUUID() });
  });
  beforeEach(async () => {
    await resetDatabase();
    email = `${randomUUID()}@example.invalid`;
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });
  afterAll(async () => {
    await server.close();
  });

  it('fails closed by default and refuses sandbox policy in production', () => {
    expect(testConfig().auth.sandboxMin).toBeUndefined();
    expect(() =>
      loadConfig({
        NODE_ENV: 'production',
        DATABASE_URL: testConfig().databaseUrl,
        REDIS_URL: testConfig().redisUrl,
        AUTH_JWT_SECRET: randomUUID(),
        AUTH_TEST_PASSWORD_MIN: '15',
      }),
    ).toThrow(/must not be enabled in production/);
  });
  it('requires a non-simple request, strict fields, and configured password policy', async () => {
    expect(
      (await api(server.url, '/auth/register', { body: { email, password, displayName: 'Nika' } })).status,
    ).toBe(403);
    expect((await post('register', { email, password, displayName: 'Nika', role: 'admin' })).status).toBe(
      400,
    );
    expect(await post('register', { email, password: 'short', displayName: 'Nika' })).toMatchObject({
      status: 400,
      body: { error: 'auth.password-policy' },
    });
  });
  it('registers a canonical email once, stores salted Argon2id and preserves the first credential', async () => {
    const first = await register();
    const duplicate = await post('register', {
      email: `  ${email.toUpperCase()}  `,
      password: other,
      displayName: 'Other',
    });
    expect([first.status, duplicate.status]).toEqual([202, 202]);
    expect(duplicate.body).toEqual(first.body);
    const rows = await query<{ email: string; password_hash: string; email_verified_at: Date | null }>(
      'SELECT email,password_hash,email_verified_at FROM email_credentials',
    );
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      email,
      email_verified_at: null,
    });
    expect(rows[0]?.password_hash).toMatch(/^\$argon2id\$v=19\$m=65536,t=3,p=1\$/);
    const wrong = await post('login', { email, password: other });
    const missing = await post('login', { email: `absent-${email}`, password: other });
    expect(wrong).toMatchObject({ status: 401, body: missing.body });
    const signed = await login();
    expect(signed.status).toBe(200);
    expect(signed.headers.get('set-cookie')).toMatch(/HttpOnly; Secure; SameSite=Strict/);
    expect(signed.headers.get('cache-control')).toBe('no-store');
    expect(signed.body).not.toHaveProperty('refresh');
    expect(await api(server.url, '/users/me', { token: signed.body.token })).toMatchObject({
      status: 200,
      body: { kind: 'registered', displayName: 'نیکا' },
    });
    const grants = await query<{ digest: string }>('SELECT digest FROM refresh_grants');
    expect(grants[0]?.digest).toMatch(/^[0-9a-f]{64}$/);
  });
  it('serializes concurrent refreshes, commits reuse revocation and disconnects the live socket', async () => {
    await register();
    const signed = await login();
    const socket = await connectSocket(server.url, signed.body.token);
    try {
      const renew = () => post('session/refresh', undefined, cookieOf(signed));
      const pair = await Promise.all([renew(), renew()]);
      expect(pair.map((r) => r.status).sort()).toEqual([200, 401]);
      const winner = pair.find((r) => r.status === 200);
      if (!winner) throw new Error('missing rotated session');
      expect((await post('session/refresh', undefined, cookieOf(winner))).status).toBe(401);
      expect((await api(server.url, '/users/me', { token: winner.body.token })).status).toBe(401);
      await waitUntil(() => !socket.connected);
      await expect(connectSocket(server.url, signed.body.token)).rejects.toThrow();
    } finally {
      socket.close();
    }
  });
  it('revokes one device without revoking another, then signs all devices out', async () => {
    await register();
    const one = await login();
    const two = await login();
    expect((await post('session/logout', undefined, cookieOf(one))).status).toBe(204);
    expect((await api(server.url, '/users/me', { token: one.body.token })).status).toBe(401);
    expect((await api(server.url, '/users/me', { token: two.body.token })).status).toBe(200);
    expect(
      (await api(server.url, '/auth/session/revoke-all', { method: 'POST', headers, token: two.body.token }))
        .status,
    ).toBe(204);
    expect((await post('session/refresh', undefined, cookieOf(two))).status).toBe(401);
  });
  it('does not let guests manage registered sessions, or anonymous requests revoke them', async () => {
    const devGuest = await guest(server.url, 'Guest');
    expect(
      (await api(server.url, '/auth/session/revoke-all', { method: 'POST', headers, token: devGuest.token }))
        .status,
    ).toBe(403);
    expect((await post('session/revoke-all')).status).toBe(401);
  });

  it('checks account status and absolute expiry on both access and renewal', async () => {
    await register();
    const one = await login();
    await query("UPDATE users SET status='suspended'");
    expect((await api(server.url, '/users/me', { token: one.body.token })).status).toBe(401);
    expect((await post('session/refresh', undefined, cookieOf(one))).status).toBe(401);
    await query("UPDATE users SET status='active'");
    await query('UPDATE auth_sessions SET expires_at=now()');
    expect((await api(server.url, '/users/me', { token: one.body.token })).status).toBe(401);
    expect((await post('session/refresh', undefined, cookieOf(one))).status).toBe(401);
  });
  it('returns the same unavailable response for all addresses without a mail transport', async () => {
    await register();
    for (const address of [email, `missing-${email}`]) {
      expect(await post('password/forgot', { email: address })).toMatchObject({
        status: 503,
        body: { error: 'auth.mail-unavailable' },
      });
    }
  });
  it('accepts reset requests privately, consumes a code once and invalidates every old session', async () => {
    await register();
    const signed = await login();
    const mail = server.app.get(ResetMailer);
    vi.spyOn(mail, 'configured', 'get').mockReturnValue(true);
    const capture = vi.spyOn(mail, 'send').mockResolvedValue(undefined);
    for (const address of [`missing-${email}`, email])
      expect((await post('password/forgot', { email: address })).status).toBe(202);
    const code = await waitUntil(() => capture.mock.calls[0]?.[1]);
    expect(capture.mock.calls[0]?.[0]).toBe(email);
    const rows = await query<{ reset_hash: string }>('SELECT reset_hash FROM email_credentials');
    expect(rows[0]?.reset_hash).not.toBe(code);
    const results = await Promise.all([
      post('password/reset', { code, password: other }),
      post('password/reset', { code, password: other }),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([204, 401]);
    expect((await login()).status).toBe(401);
    expect((await post('login', { email, password: other })).status).toBe(200);
    expect((await api(server.url, '/users/me', { token: signed.body.token })).status).toBe(401);
    expect((await post('session/refresh', undefined, cookieOf(signed))).status).toBe(401);
  });
  it('ignores expired recovery codes and invalidates failed delivery', async () => {
    await register();
    const mail = server.app.get(ResetMailer);
    vi.spyOn(mail, 'configured', 'get').mockReturnValue(true);
    const send = vi
      .spyOn(mail, 'send')
      .mockResolvedValueOnce(undefined)
      .mockRejectedValue(new Error('test transport unavailable'));
    await post('password/forgot', { email });
    const code = await waitUntil(() => send.mock.calls[0]?.[1]);
    await query('UPDATE email_credentials SET reset_expires_at=now()');
    expect((await post('password/reset', { code, password: other })).status).toBe(401);
    await post('password/forgot', { email });
    await waitUntil(() => send.mock.calls.length === 2);
    await server.app.get(AccountsService).onModuleDestroy();
    expect(await query('SELECT reset_hash FROM email_credentials')).toEqual([{ reset_hash: null }]);
  });
  it('throttles repeated sign-in attempts independently of whether the address exists', async () => {
    for (let i = 0; i < 8; i++) expect((await post('login', { email, password })).status).toBe(401);
    expect((await post('login', { email, password })).status).toBe(429);
  });
});
