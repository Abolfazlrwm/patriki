import { randomUUID } from 'node:crypto';
import { encodeExpression } from '@patriki/protocol';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { api, guest, integration, resetDatabase, startServer, type RunningServer } from './helpers.js';

const headers = { 'x-patriki-client': 'web' };

describe.skipIf(!integration)('Chat API: HTTP + PostgreSQL + Redis', () => {
  let server: RunningServer;
  // Isolate the registration quota between examples; keep all limits active within each test.
  beforeEach(async () => {
    await resetDatabase();
    server = await startServer({ AUTH_TEST_PASSWORD_MIN: '15', AUTH_JWT_SECRET: randomUUID() });
  });
  afterEach(async () => {
    await server.close();
  });

  async function account(handle: string) {
    const credentials = { email: `${randomUUID()}@example.invalid`, password: 'Long chat test phrase' };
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

  /** Two registered accounts with an accepted friendship. */
  async function friends() {
    const [a, b] = await Promise.all([account('Alice'), account('Bob')]);
    await api(server.url, '/social/me', { token: a.token, body: { username: 'alice', discoverable: true } });
    await api(server.url, '/social/me', { token: b.token, body: { username: 'bobby', discoverable: true } });
    await api(server.url, '/social/friends', { token: a.token, body: { peer: b.userId, action: 'request' } });
    await api(server.url, '/social/friends', { token: b.token, body: { peer: a.userId, action: 'accept' } });
    return [a, b] as const;
  }

  const send = (token: string, peer: string, body: string) =>
    api<{ id: string; createdAt: string }>(server.url, '/chat/direct', { token, body: { peer, body } });
  const history = (token: string, peer: string) =>
    api<{ id: string; senderId: string; body: string; readAt: string | null }[]>(
      server.url,
      `/chat/direct/${peer}`,
      { token },
    );
  const conversations = (token: string) =>
    api<
      {
        profile: { userId: string };
        unread: number;
        last: { body: string; mine: boolean };
      }[]
    >(server.url, '/chat/conversations', { token });

  it('delivers direct messages only between accepted friends and keeps the history ordered', async () => {
    const [a, b] = await Promise.all([account('Alice'), account('Bob')]);
    await api(server.url, '/social/me', { token: b.token, body: { username: 'bobby', discoverable: true } });
    expect((await send(a.token, a.userId, 'note to self')).status).toBe(400);
    expect((await send(a.token, b.userId, 'hello?')).status).toBe(404);
    expect((await history(a.token, b.userId)).status).toBe(404);
    const g = await guest(server.url, 'Guest');
    expect((await send(g.token, b.userId, 'from guest')).status).toBe(403);
    await api(server.url, '/social/friends', { token: a.token, body: { peer: b.userId, action: 'request' } });
    await api(server.url, '/social/friends', { token: b.token, body: { peer: a.userId, action: 'accept' } });
    const first = await send(a.token, b.userId, 'سلام بابی');
    const second = await send(b.token, a.userId, 'hi alice');
    expect(first.status).toBe(201);
    expect(second.status).toBe(201);
    const seen = await history(b.token, a.userId);
    expect(seen.status).toBe(200);
    expect(seen.body.map((m) => m.body)).toEqual(['hi alice', 'سلام بابی']);
    expect(seen.body.every((m) => m.readAt === null)).toBe(true);
    expect((await history(a.token, b.userId)).body.map((m) => m.senderId)).toEqual([b.userId, a.userId]);
    expect((await send(a.token, b.userId, '')).status).toBe(400);
    expect((await send(a.token, b.userId, 'x'.repeat(481))).status).toBe(400);
    expect((await send(a.token, b.userId, 'bell\u0007ring')).status).toBe(400);
    expect((await send(a.token, b.userId, 'override\u202etext')).status).toBe(400);
  });

  it('tracks unread counts, marks conversations read and stops at blocks or removed friendships', async () => {
    const [a, b] = await friends();
    await send(a.token, b.userId, 'one');
    await send(a.token, b.userId, 'two');
    const unread = await conversations(b.token);
    expect(unread.body).toMatchObject([
      { profile: { userId: a.userId }, unread: 2, last: { body: 'two', mine: false } },
    ]);
    expect((await conversations(a.token)).body[0]).toMatchObject({ unread: 0, last: { mine: true } });
    expect(
      (await api(server.url, `/chat/direct/${a.userId}/read`, { method: 'POST', token: b.token })).status,
    ).toBe(204);
    expect((await conversations(b.token)).body[0]?.unread).toBe(0);
    const afterRead = await history(b.token, a.userId);
    expect(afterRead.body.every((m) => m.readAt !== null)).toBe(true);
    await api(server.url, '/social/friends', {
      token: a.token,
      body: { peer: b.userId, action: 'block' },
    });
    expect((await send(a.token, b.userId, 'blocked')).status).toBe(404);
    expect((await send(b.token, a.userId, 'still blocked')).status).toBe(404);
    expect((await history(a.token, b.userId)).status).toBe(404);
    expect((await conversations(b.token)).body).toEqual([]);
  });

  it('stores each direct reaction once across concurrent retries, without collapsing unrelated messages', async () => {
    const [alice, bob] = await friends();
    const hello = encodeExpression('s.hello');
    const first = await send(alice.token, bob.userId, hello);
    const next = await send(alice.token, bob.userId, hello);
    expect(first.body.id).not.toBe(next.body.id);
    const target = first.body.id;
    const heart = encodeExpression('e.heart', target);
    const retries = await Promise.all(Array.from({ length: 5 }, () => send(bob.token, alice.userId, heart)));
    expect(retries.every((r) => r.status === 201)).toBe(true);
    expect(new Set(retries.map((r) => r.body.id)).size).toBe(1);
    const original = retries[0]?.body;
    expect(original).toBeDefined();
    await api(server.url, `/chat/direct/${bob.userId}/read`, { method: 'POST', token: alice.token });
    const repeated = await send(bob.token, alice.userId, encodeExpression('e.heart', target.toUpperCase()));
    expect(repeated.body).toEqual(original);
    expect((await conversations(alice.token)).body[0]?.unread).toBe(0);
    expect((await send(alice.token, bob.userId, heart)).status).toBe(201);
    expect((await send(bob.token, alice.userId, encodeExpression('e.clap', target))).status).toBe(201);
    expect((await send(bob.token, alice.userId, encodeExpression('e.heart', next.body.id))).status).toBe(201);
    const feed = await history(alice.token, bob.userId);
    expect(feed.body).toHaveLength(6);
    expect(feed.body.filter((m) => m.body === heart && m.senderId === bob.userId)).toHaveLength(1);
    expect((await send(bob.token, alice.userId, encodeExpression('s.bravo', randomUUID()))).status).toBe(404);
    expect((await send(bob.token, alice.userId, encodeExpression('e.clap', repeated.body.id))).status).toBe(
      404,
    );
    await api(server.url, '/social/friends', {
      token: alice.token,
      body: { peer: bob.userId, action: 'block' },
    });
    expect((await send(bob.token, alice.userId, heart)).status).toBe(404);
  });

  it('serializes linked room stickers and checks membership, room, target and closure before reuse', async () => {
    const [a, b] = await friends();
    const outside = await account('Outside');
    const direct = await send(a.token, b.userId, 'Private');
    const created = await api<{ roomId: string; code: string }>(server.url, '/rooms', {
      token: a.token,
      body: { gameId: 'connect-four', manualStart: true },
    });
    const route = `/chat/room/${created.body.roomId}`;
    const post = (token: string, body: string) =>
      api<{ id: string; createdAt: string }>(server.url, route, { token, body: { body } });
    expect(
      (await api(server.url, '/rooms/join', { token: b.token, body: { code: created.body.code } })).status,
    ).toBe(200);
    expect((await post(a.token, encodeExpression('s.hello', direct.body.id))).status).toBe(404);
    const plain = await post(a.token, 'Ready');
    const linked = encodeExpression('s.well-played', plain.body.id);
    expect((await post(outside.token, linked)).status).toBe(403);
    const batch = await Promise.all(Array.from({ length: 5 }, () => post(b.token, linked)));
    expect(batch.every((m) => m.status === 201)).toBe(true);
    expect(new Set(batch.map((m) => m.body.id)).size).toBe(1);
    expect((await post(b.token, linked)).body).toEqual(batch[0]?.body);
    expect((await post(a.token, linked)).status).toBe(201);
    const standalone = encodeExpression('s.well-played');
    const one = await post(b.token, standalone);
    const two = await post(b.token, standalone);
    expect(one.body.id).not.toBe(two.body.id);
    const feed = await api<{ body: string }[]>(server.url, route, { token: a.token });
    expect(feed.body).toHaveLength(5);
    const leave = `/rooms/${created.body.roomId}/leave`;
    await api(server.url, leave, { token: b.token, body: {} });
    expect((await post(b.token, linked)).status).toBe(403);
    await api(server.url, leave, { token: a.token, body: {} });
    expect((await post(a.token, linked)).status).toBe(404);
  });

  it('rate-limits direct messages per account', async () => {
    const [a, b] = await friends();
    const outcomes: number[] = [];
    for (let index = 0; index < 31; index += 1)
      outcomes.push((await send(a.token, b.userId, `message ${index}`)).status);
    expect(outcomes.filter((status) => status === 201)).toHaveLength(30);
    expect(outcomes.at(-1)).toBe(429);
    expect((await send(b.token, a.userId, 'from the other side')).status).toBe(201);
  });

  it('keeps room chat to current members and preserves history after the room closes', async () => {
    const [a, b] = await Promise.all([account('Alice'), account('Bob')]);
    const created = await api<{ roomId: string; code: string }>(server.url, '/rooms', {
      token: a.token,
      body: { gameId: 'connect-four', manualStart: true },
    });
    expect(created.status).toBe(201);
    const roomId = created.body.roomId;
    expect(
      (await api(server.url, '/rooms/join', { token: b.token, body: { code: created.body.code } })).status,
    ).toBe(200);
    const stranger = await account('Carol');
    expect(
      (
        await api<{ id: string }>(server.url, `/chat/room/${roomId}`, {
          token: stranger.token,
          body: { body: 'hi all' },
        })
      ).status,
    ).toBe(403);
    expect((await api(server.url, `/chat/room/${roomId}`, { token: stranger.token })).status).toBe(403);
    const hostMessage = await api<{ id: string }>(server.url, `/chat/room/${roomId}`, {
      token: a.token,
      body: { body: 'به اتاق خوش آمدید' },
    });
    expect(hostMessage.status).toBe(201);
    expect(
      (
        await api(server.url, `/chat/room/${roomId}`, {
          token: b.token,
          body: { body: 'thanks, ready when you are' },
        })
      ).status,
    ).toBe(201);
    const lobby = await api<{ body: string; sender: { profile: { displayName: string } } }[]>(
      server.url,
      `/chat/room/${roomId}`,
      { token: b.token },
    );
    expect(lobby.body.map((m) => m.body)).toEqual(['thanks, ready when you are', 'به اتاق خوش آمدید']);
    expect(lobby.body[1]?.sender.profile?.displayName).toBe('Alice');
    expect(
      (await api(server.url, `/chat/room/${roomId}`, { token: a.token, body: { body: '' } })).status,
    ).toBe(400);
    expect(
      (await api(server.url, `/chat/room/${roomId}`, { token: a.token, body: { body: 'x'.repeat(481) } }))
        .status,
    ).toBe(400);
    // The host leaving hands the room to the remaining member; the lobby chat stays usable.
    expect((await api(server.url, `/rooms/${roomId}/leave`, { token: a.token, body: {} })).status).toBe(200);
    expect(
      (await api(server.url, `/chat/room/${roomId}`, { token: b.token, body: { body: 'still here' } }))
        .status,
    ).toBe(201);
    // The last member leaving closes and empties the room: no more writes, no member reads.
    expect((await api(server.url, `/rooms/${roomId}/leave`, { token: b.token, body: {} })).status).toBe(200);
    expect(
      (await api(server.url, `/chat/room/${roomId}`, { token: b.token, body: { body: 'anyone?' } })).status,
    ).toBe(404);
    expect((await api(server.url, `/chat/room/${roomId}`, { token: b.token })).status).toBe(403);
    // Guests are room members too and may use the lobby chat.
    const g = await guest(server.url, 'Visitor');
    const rejoined = await api<{ roomId: string; code: string }>(server.url, '/rooms', {
      token: b.token,
      body: { gameId: 'connect-four', manualStart: true },
    });
    await api(server.url, '/rooms/join', { token: g.token, body: { code: rejoined.body.code } });
    expect(
      (
        await api(server.url, `/chat/room/${rejoined.body.roomId}`, {
          token: g.token,
          body: { body: 'پیام مهمان' },
        })
      ).status,
    ).toBe(201);
    expect(
      (await api(server.url, `/chat/room/${rejoined.body.roomId}`, { token: g.token })).body,
    ).toHaveLength(1);
  });

  it('exports chat messages inside the owner data export', async () => {
    const [a, b] = await friends();
    await send(a.token, b.userId, 'exported note');
    const created = await api<{ roomId: string }>(server.url, '/rooms', {
      token: a.token,
      body: { gameId: 'connect-four' },
    });
    await api(server.url, `/chat/room/${created.body.roomId}`, {
      token: a.token,
      body: { body: 'lobby note' },
    });
    const mine = await api<{ items: { kind: string; body: string }[] }>(
      server.url,
      '/users/me/export?section=messages',
      { token: a.token },
    );
    expect(mine.status).toBe(200);
    expect(mine.body.items.map((row) => row.kind)).toEqual(['direct', 'room']);
    expect(mine.body.items.map((row) => row.body)).toEqual(['exported note', 'lobby note']);
    const theirs = await api<{ items: { body: string }[] }>(server.url, '/users/me/export?section=messages', {
      token: b.token,
    });
    expect(theirs.body.items.map((row) => row.body)).toEqual(['exported note']);
  });
});
