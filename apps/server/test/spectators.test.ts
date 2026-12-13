import { randomUUID } from 'node:crypto';
import { SessionClient } from '@patriki/net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  api,
  connectSocket,
  integration,
  resetDatabase,
  socketTransport,
  startServer,
  waitForState,
  type RunningServer,
} from './helpers.js';

const headers = { 'x-patriki-client': 'web' };
describe.skipIf(!integration)('Consenting public spectators', () => {
  let server: RunningServer;
  beforeAll(async () => {
    server = await startServer({ AUTH_TEST_PASSWORD_MIN: '15', AUTH_JWT_SECRET: randomUUID() });
  });
  beforeEach(resetDatabase);
  afterAll(async () => {
    await server.close();
  });

  async function account(displayName: string) {
    const email = `${randomUUID()}@example.invalid`;
    const password = randomUUID();
    await api(server.url, '/auth/register', { headers, body: { email, password, displayName } });
    const login = await api<{ token: string; userId: string }>(server.url, '/auth/login', {
      headers,
      body: { email, password },
    });
    expect(login.status).toBe(200);
    return login.body;
  }
  it('requires both player consents, excludes hidden and private games and revokes a blocked viewer', async () => {
    const owner = await account('Host');
    const peer = await account('Guest player');
    const observer = await account('Viewer');
    const create = (gameId: string, visibility: string) =>
      api<{ roomId: string; code: string }>(server.url, '/rooms', {
        token: owner.token,
        body: { gameId, visibility, spectators: true },
      });
    expect((await create('battleship', 'public')).status).toBe(400);
    expect((await create('connect-four', 'private')).status).toBe(400);
    const room = (await create('connect-four', 'public')).body;
    expect(
      (await api(server.url, '/rooms/join', { token: peer.token, body: { code: room.code } })).status,
    ).toBe(409);
    const joined = await api<{ sessionId: string }>(server.url, '/rooms/join', {
      token: peer.token,
      body: { code: room.code, spectators: true },
    });
    expect(joined.status).toBe(200);
    const socket = await connectSocket(server.url, owner.token);
    const client = new SessionClient(socketTransport(socket), joined.body.sessionId);
    try {
      client.join();
      await waitForState(client, (s) => s.phase === 'joined');
      client.dispatch({ type: 'drop', column: 3 });
      await waitForState(client, (s) => s.seq === 1);
      const path = `/rooms/${room.roomId}/watch`;
      expect((await api(server.url, path)).status).toBe(401);
      const live = await api(server.url, path, { token: observer.token });
      expect(live.body).toMatchObject({ seq: 1, view: { moveCount: 1 } });
      expect(Object.keys(live.body ?? {}).sort()).toEqual(['players', 'seq', 'view']);
      expect((await api(server.url, '/rooms/watchable', { token: observer.token })).body).toEqual([
        { id: room.roomId, gameId: 'connect-four' },
      ]);
      await api(server.url, '/social/friends', {
        token: peer.token,
        body: { peer: observer.userId, action: 'block' },
      });
      expect((await api(server.url, path, { token: observer.token })).status).toBe(404);
      expect((await api(server.url, '/rooms/watchable', { token: observer.token })).body).toEqual([]);
    } finally {
      client.close();
      socket.close();
    }
  });
});
