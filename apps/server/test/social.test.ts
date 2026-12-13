import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { RedisService } from '../src/redis/redis.service.js';
import { api, guest, integration, query, resetDatabase, startServer, type RunningServer } from './helpers.js';

const headers = { 'x-patriki-client': 'web' };
describe.skipIf(!integration)('Social API: HTTP + PostgreSQL + Redis', () => {
  let server: RunningServer;
  beforeAll(async () => {
    server = await startServer({ AUTH_TEST_PASSWORD_MIN: '15', AUTH_JWT_SECRET: randomUUID() });
  });
  afterAll(async () => {
    await server.close();
  });
  beforeEach(resetDatabase);
  async function account(handle: string) {
    const credentials = { email: `${randomUUID()}@example.invalid`, password: 'Long social test phrase' };
    expect(
      (await api(server.url, '/auth/register', { body: { ...credentials, displayName: handle }, headers }))
        .status,
    ).toBe(202);
    const login = await api<{ token: string; userId: string }>(server.url, '/auth/login', {
      headers,
      body: credentials,
    });
    expect(login.status).toBe(200);
    return login.body;
  }
  const save = (token: string, body: unknown) => api(server.url, '/social/me', { token, body });
  const act = (token: string, peer: string, action: string) =>
    api(server.url, '/social/friends', { token, body: { peer, action } });
  const find = (token: string, handle: string) =>
    api<{ presence: string | null }>(server.url, `/social/profiles/${handle}`, { token });
  it('limits profile writes to the acting account, canonicalizes handles, and hides private profiles', async () => {
    const [a, b] = await Promise.all([account('Alice'), account('Bob')]);
    expect(
      (
        await save(a.token, {
          username: 'PLAYER_A',
          bio: 'بازیکن',
          favorites: ['go', 'chess'],
          avatar: 'moon',
        })
      ).status,
    ).toBe(200);
    expect((await save(b.token, { username: 'player_a' })).status).toBe(409);
    expect((await save(b.token, { userId: a.userId, displayName: 'Incorrect' })).status).toBe(400);
    expect((await save(b.token, { favorites: ['not-a-game'] })).status).toBe(400);
    expect((await find(b.token, 'player_a')).status).toBe(404);
    expect((await find(a.token, 'player_a')).status).toBe(200);
    const g = await guest(server.url, 'Guest');
    expect((await save(g.token, { username: 'guest' })).status).toBe(403);
    expect((await api(server.url, '/social/me', { token: a.token })).body).toMatchObject({
      profile: { username: 'player_a', favorites: ['go', 'chess'], bio: 'بازیکن' },
    });
  });
  it('serializes requests, enforces who can accept, scopes notifications, and respects bilateral blocking', async () => {
    const [a, b] = await Promise.all([account('Alice'), account('Bob')]);
    await save(b.token, { username: 'bobby', discoverable: true });
    expect((await act(a.token, a.userId, 'request')).status).toBe(400);
    const duplicates = await Promise.all([1, 2].map(() => act(a.token, b.userId, 'request')));
    expect(duplicates.map((r) => r.status)).toEqual([204, 204]);
    const notices = await api<{ id: string }[]>(server.url, '/social/notifications', { token: b.token });
    expect(notices.body).toHaveLength(1);
    const mark = `/social/notifications/${notices.body[0]?.id}/read`;
    expect((await api(server.url, mark, { method: 'POST', token: a.token })).status).toBe(404);
    expect((await api(server.url, mark, { method: 'POST', token: b.token })).status).toBe(204);
    expect((await act(a.token, b.userId, 'accept')).status).toBe(403);
    expect((await act(b.token, a.userId, 'cancel')).status).toBe(403);
    expect((await act(b.token, a.userId, 'accept')).status).toBe(204);
    expect((await api(server.url, '/social/friends', { token: a.token })).body).toMatchObject({
      friends: [{ state: 'friends', profile: { userId: b.userId } }],
    });
    expect((await act(b.token, a.userId, 'block')).status).toBe(204);
    expect((await find(a.token, 'bobby')).status).toBe(404);
    await act(a.token, b.userId, 'unblock');
    expect((await act(a.token, b.userId, 'request')).status).toBe(404);
    expect((await api(server.url, '/social/friends', { token: a.token })).body).toEqual({
      friends: [],
      blocks: [],
    });
    await act(b.token, a.userId, 'unblock');
    expect((await act(a.token, b.userId, 'request')).status).toBe(204);
    expect((await act(b.token, a.userId, 'reject')).status).toBe(204);
  });
  it('only shows presence to an accepted friend with consent and an active server session', async () => {
    const [a, b] = await Promise.all([account('Alice'), account('Bob')]);
    await save(b.token, { username: 'bobby', discoverable: true, sharePresence: true });
    await api(server.url, '/social/heartbeat', { token: b.token, body: {} });
    expect((await find(a.token, 'bobby')).body.presence).toBeNull();
    await act(a.token, b.userId, 'request');
    await act(b.token, a.userId, 'accept');
    expect((await find(a.token, 'bobby')).body.presence).toBe('online');
    const sessions = await query<{ id: string }>('SELECT id FROM auth_sessions WHERE user_id=$1', [b.userId]);
    await server.app
      .get(RedisService)
      .client.set(`patriki:presence:${b.userId}:${sessions[0]?.id}`, String(Date.now() - 60_000), { EX: 30 });
    expect((await find(a.token, 'bobby')).body.presence).toBe('away');
    await api(server.url, '/auth/session/revoke-all', { token: b.token, headers, method: 'POST' });
    expect((await find(a.token, 'bobby')).body.presence).toBe('offline');
  });
});
