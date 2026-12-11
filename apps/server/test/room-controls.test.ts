import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  api,
  guest,
  integration,
  query,
  resetDatabase,
  startServer,
  type Guest,
  type RunningServer,
} from './helpers.js';

type Room = { roomId: string; code: string; sessionId: string | null };
describe.skipIf(!integration)('Room discovery and host controls', () => {
  let server: RunningServer;
  let a: Guest;
  let b: Guest;
  let c: Guest;
  beforeAll(async () => {
    server = await startServer();
  });
  beforeEach(async () => {
    await resetDatabase();
    [a, b, c] = await Promise.all(['Alice', 'Bob', 'Carol'].map((n) => guest(server.url, n))).then(
      ([a, b, c]) => {
        if (!a || !b || !c) throw new Error('missing players');
        return [a, b, c] as const;
      },
    );
  });
  afterAll(async () => {
    await server.close();
  });
  const create = (visibility: string, gameId = 'go') =>
    api<Room>(server.url, '/rooms', { token: a.token, body: { gameId, visibility, manualStart: true } });
  const join = (who: Guest, code: string) =>
    api<Room>(server.url, '/rooms/join', { token: who.token, body: { code } });
  const control = (who: Guest, id: string, body: unknown) =>
    api(server.url, `/rooms/${id}/control`, { token: who.token, body });
  it('paginates only unexpired public rooms and never exposes a private or blocked room', async () => {
    const one = (await create('public')).body;
    const two = (await create('public')).body;
    await create('private');
    await create('public', 'hex');
    const list = (after = '') =>
      api<{ rooms: Room[]; next: string | null }>(server.url, `/rooms?gameId=go&limit=1${after}`, {
        token: c.token,
      });
    const first = (await list()).body;
    expect(first.rooms.map((r) => r.roomId)).toEqual([one.roomId]);
    expect((await list(`&after=${first.next}`)).body.rooms.map((r) => r.roomId)).toEqual([two.roomId]);
    await query('UPDATE rooms SET expires_at=now() WHERE id=$1', [two.roomId]);
    expect((await join(c, two.code)).status).toBe(404);
    expect((await list()).body.next).toBeNull();
    await query('INSERT INTO user_blocks(blocker_id, blocked_id) VALUES($1,$2)', [a.userId, c.userId]);
    expect((await list()).body.rooms).toEqual([]);
    expect((await join(c, one.code)).status).toBe(404);
  });
  it('requires an invitation even with a code; allows only the owner to kick, transfer or start ready players', async () => {
    const r = (await create('invite')).body;
    expect((await join(b, r.code)).status).toBe(404);
    expect((await control(a, r.roomId, { type: 'invite', peer: b.userId })).status).toBe(404);
    await query(
      'INSERT INTO friendships(low_id, high_id, requester_id, accepted_at) VALUES(least($1::uuid,$2::uuid),greatest($1::uuid,$2::uuid),$1,now())',
      [a.userId, b.userId],
    );
    expect((await control(a, r.roomId, { type: 'invite', peer: b.userId })).status).toBe(204);
    expect((await api(server.url, '/rooms/mine', { token: b.token })).body).toMatchObject({
      invites: [{ code: r.code }],
    });
    expect((await join(b, r.code)).body.sessionId).toBeNull();
    expect((await control(b, r.roomId, { type: 'kick', peer: a.userId })).status).toBe(403);
    expect((await control(a, r.roomId, { type: 'kick', peer: b.userId })).status).toBe(204);
    expect((await join(b, r.code)).status).toBe(404);
    await control(a, r.roomId, { type: 'invite', peer: b.userId });
    expect((await join(b, r.code)).status).toBe(200);
    await control(a, r.roomId, { type: 'transfer', peer: b.userId });
    expect((await control(a, r.roomId, { type: 'start' })).status).toBe(403);
    expect((await control(b, r.roomId, { type: 'start' })).status).toBe(409);
    for (const who of [a, b])
      expect((await control(who, r.roomId, { type: 'ready', ready: true })).status).toBe(204);
    expect((await control(b, r.roomId, { type: 'start' })).status).toBe(204);
    const mine = await api<{ rooms: Room[] }>(server.url, '/rooms/mine', { token: a.token });
    expect(mine.body.rooms[0]?.sessionId).toBeTruthy();
    expect(await query('SELECT count(*)::int AS n FROM game_sessions WHERE room_id=$1', [r.roomId])).toEqual([
      { n: 1 },
    ]);
  });
});
