import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { api, guest, integration, query, resetDatabase, startServer, type RunningServer } from './helpers.js';

const headers = { 'x-patriki-client': 'web' };
describe.skipIf(!integration)('Personal data boundaries', () => {
  let server: RunningServer;
  beforeAll(async () => {
    server = await startServer({ AUTH_TEST_PASSWORD_MIN: '15', AUTH_JWT_SECRET: randomUUID() });
  });
  beforeEach(resetDatabase);
  afterAll(async () => {
    await server.close();
  });
  async function register(displayName: string) {
    const email = `${randomUUID()}@example.invalid`;
    const password = randomUUID();
    await api(server.url, '/auth/register', { headers, body: { email, password, displayName } });
    const login = await api<{ token: string; userId: string }>(server.url, '/auth/login', {
      headers,
      body: { email, password },
    });
    return { ...login.body, email, password };
  }
  it('exports only owner data and never includes password, reset or refresh material', async () => {
    const a = await register('Alice');
    const b = await register('Bob');
    const profile = await api(server.url, '/users/me/export?section=profile', { token: a.token });
    expect(profile.headers.get('cache-control')).toBe('no-store');
    const serialized = JSON.stringify(profile.body);
    expect(serialized).toContain(a.email);
    for (const hidden of [b.email, a.password, 'passwordHash', 'resetHash', 'tokens', 'digest'])
      expect(serialized).not.toContain(hidden);
    const devices = await api<{ items: { id: string }[] }>(server.url, '/users/me/export?section=devices', {
      token: a.token,
    });
    const path = `/auth/session/${devices.body.items[0]?.id}/revoke`;
    expect((await api(server.url, path, { token: b.token, headers, method: 'POST' })).status).toBe(404);
    expect((await api(server.url, path, { token: a.token, headers, method: 'POST' })).status).toBe(204);
    expect((await api(server.url, '/users/me', { token: a.token })).status).toBe(401);
  });
  it('requires a password, refuses active matches and preserves the opponent’s result while unlinking the deleted seat', async () => {
    const actor = await register('DistinctEraseName');
    const peer = await guest(server.url, 'Peer');
    const created = await api<{ roomId: string; code: string }>(server.url, '/rooms', {
      token: actor.token,
      body: { gameId: 'connect-four' },
    });
    const joined = await api<{ sessionId: string }>(server.url, '/rooms/join', {
      token: peer.token,
      body: { code: created.body.code },
    });
    const erase = (password: string) =>
      api(server.url, '/auth/account/delete', {
        token: actor.token,
        headers,
        body: { password, confirm: true },
      });
    expect((await erase(randomUUID())).status).toBe(401);
    expect((await erase(actor.password)).status).toBe(409);
    expect(
      (await api(server.url, `/rooms/${created.body.roomId}/leave`, { token: actor.token, body: {} })).status,
    ).toBe(200);
    expect((await erase(actor.password)).status).toBe(204);
    expect((await api(server.url, '/users/me', { token: actor.token })).status).toBe(401);
    expect(
      await query('SELECT user_id,display_name,outcome FROM game_players WHERE session_id=$1 ORDER BY seat', [
        joined.body.sessionId,
      ]),
    ).toEqual([
      { user_id: null, display_name: '—', outcome: 'loss' },
      { user_id: peer.userId, display_name: 'Peer', outcome: 'win' },
    ]);
    const snapshot = JSON.stringify(
      await query('SELECT checkpoint FROM game_sessions WHERE id=$1', [joined.body.sessionId]),
    );
    expect(snapshot).not.toContain('DistinctEraseName');
    expect(snapshot).not.toContain(actor.userId);
    expect(
      await query('SELECT count(*)::int AS n FROM email_credentials WHERE user_id=$1', [actor.userId]),
    ).toEqual([{ n: 0 }]);
    expect(
      await query('SELECT count(*)::int AS n FROM auth_sessions WHERE user_id=$1', [actor.userId]),
    ).toEqual([{ n: 0 }]);
  });
});
