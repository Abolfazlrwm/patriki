import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ResetMailer } from '../src/auth/reset-mailer.js';
import {
  api,
  integration,
  query,
  resetDatabase,
  startServer,
  testConfig,
  waitUntil,
  type RunningServer,
} from './helpers.js';

const password = 'Long initial test phrase';
const finalPassword = 'Mailbox owner chooses this phrase';
const headers = { 'x-patriki-client': 'web' };
const verified = { AUTH_VERIFIED_ACCOUNTS_ENABLED: 'true', AUTH_LOCAL_TEST_MAILBOX: 'true' };

it('requires a real mail handoff for production and separates verified accounts from the legacy sandbox', () => {
  expect(() => testConfig({ AUTH_VERIFIED_ACCOUNTS_ENABLED: 'true' })).toThrow(/mail provider/);
  expect(() => testConfig({ ...verified, NODE_ENV: 'production', AUTH_DEV_GUEST_ENABLED: 'false' })).toThrow(
    /non-production only/,
  );
  expect(() => testConfig({ ...verified, AUTH_TEST_PASSWORD_MIN: '8' })).toThrow(/not both/);
});

describe.skipIf(!integration)('Verified accounts over HTTP, PostgreSQL and Redis', () => {
  let server: RunningServer;
  let email: string;
  const post = (route: string, body: unknown) =>
    api<{ token: string; error: string }>(server.url, `/auth/${route}`, { headers, body });
  const register = () => post('register', { email, password, displayName: 'Player' });
  const receive = () => waitUntil(() => server.app.get(ResetMailer).takeTestMessage(email, 'verify'));
  beforeAll(async () => {
    server = await startServer({ ...verified, AUTH_JWT_SECRET: randomUUID() });
  });
  beforeEach(async () => {
    await resetDatabase();
    email = `${randomUUID()}@example.invalid`;
  });
  afterAll(async () => {
    await server.close();
  });

  it('requires mailbox ownership, binds the recipient’s password and consumes proof exactly once', async () => {
    expect((await register()).status).toBe(202);
    const code = await receive();
    const stored = await query<{ verification_hash: string }>(
      'SELECT verification_hash FROM email_credentials',
    );
    expect(stored[0]?.verification_hash).toMatch(/^[0-9a-f]{64}$/);
    expect(stored[0]?.verification_hash).not.toBe(code);
    expect((await post('login', { email, password })).status).toBe(401);
    expect((await post('email/verify', { code, password: 'short' })).status).toBe(400);
    const pair = await Promise.all([1, 2].map(() => post('email/verify', { code, password: finalPassword })));
    expect(pair.map((result) => result.status).sort()).toEqual([204, 401]);
    expect((await post('login', { email, password })).status).toBe(401);
    const login = await post('login', { email, password: finalPassword });
    expect(login.status).toBe(200);
    expect((await api(server.url, '/users/me', { token: login.body.token })).status).toBe(200);
  });

  it('resend does not identify registered addresses, replaces the pending code and honors expiry', async () => {
    await register();
    const first = await receive();
    for (const address of [email, `absent-${email}`]) {
      expect((await post('email/request', { email: address })).status).toBe(202);
    }
    const second = await receive();
    expect(first).not.toBe(second);
    expect((await post('email/verify', { code: first, password })).status).toBe(401);
    await query('UPDATE email_credentials SET verification_expires_at=now()');
    expect((await post('email/verify', { code: second, password })).status).toBe(401);
  });
});
