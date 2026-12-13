import { SessionClient } from '@patriki/net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  connectSocket,
  guest,
  integration,
  query,
  resetDatabase,
  socketTransport,
  startedRoom,
  startServer,
  waitForState,
  type RunningServer,
} from './helpers.js';

describe.skipIf(!integration)('Two independent online authority instances', () => {
  let first: RunningServer;
  let second: RunningServer;
  beforeAll(async () => {
    first = await startServer();
    second = await startServer();
  });
  afterAll(async () => {
    await Promise.all([first.close(), second.close()]);
  });
  beforeEach(resetDatabase);

  it('delivers each committed move and one verified result to players on different nodes', async () => {
    const alice = await guest(first.url, 'Alice');
    const bob = await guest(second.url, 'Bob');
    const sessionId = await startedRoom(first.url, alice, bob);
    const sockets = await Promise.all([
      connectSocket(first.url, alice.token),
      connectSocket(second.url, bob.token),
    ]);
    const clients = sockets.map((socket) => new SessionClient(socketTransport(socket), sessionId));
    try {
      for (const client of clients) client.join();
      await Promise.all(clients.map((client) => waitForState(client, (state) => state.phase === 'joined')));
      for (const [turn, column] of [3, 4, 3, 4, 3, 4, 3].entries()) {
        const actor = clients[turn % 2];
        if (!actor) throw new Error('Missing player');
        expect(actor.dispatch({ type: 'drop', column })).not.toBeNull();
        await Promise.all(clients.map((client) => waitForState(client, (state) => state.seq === turn + 1)));
      }
      expect(clients.map((client) => client.state.status)).toEqual(['finished', 'finished']);
      const results = await query('SELECT move_count,verified_by FROM match_results WHERE session_id=$1', [
        sessionId,
      ]);
      expect(results).toEqual([{ move_count: 7, verified_by: 'server' }]);
    } finally {
      for (const client of clients) client.close();
      for (const socket of sockets) socket.close();
    }
  });
});
