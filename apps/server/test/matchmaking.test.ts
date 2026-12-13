import { randomUUID } from 'node:crypto';
import { SessionClient } from '@patriki/net';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { ResetMailer } from '../src/auth/reset-mailer.js';
import {
  api,
  connectSocket,
  integration,
  query,
  resetDatabase,
  socketTransport,
  startServer,
  waitForState,
  waitUntil,
  type RunningServer,
} from './helpers.js';

const headers = { 'x-patriki-client': 'web' };
type Receipt = {
  state: 'idle' | 'waiting' | 'matched';
  room?: { roomId: string; sessionId: string; seat: number };
};
describe.skipIf(!integration)('Matchmaking and authoritative ratings', () => {
  let server: RunningServer;
  beforeAll(async () => {
    server = await startServer({
      AUTH_VERIFIED_ACCOUNTS_ENABLED: 'true',
      AUTH_LOCAL_TEST_MAILBOX: 'true',
      AUTH_JWT_SECRET: randomUUID(),
    });
  });
  beforeEach(resetDatabase);
  afterAll(async () => {
    await server.close();
  });
  async function player(displayName: string) {
    const email = `${randomUUID()}@example.invalid`;
    const password = randomUUID();
    await api(server.url, '/auth/register', { headers, body: { email, password, displayName } });
    const code = await waitUntil(() => server.app.get(ResetMailer).takeTestMessage(email, 'verify'));
    expect((await api(server.url, '/auth/email/verify', { headers, body: { code, password } })).status).toBe(
      204,
    );
    const login = await api<{ token: string; userId: string }>(server.url, '/auth/login', {
      headers,
      body: { email, password },
    });
    expect(login.status).toBe(200);
    return login.body;
  }
  const enter = (token: string, gameId = 'connect-four', rated = true) =>
    api<Receipt>(server.url, '/matchmaking', { token, body: { gameId, rated } });
  const poll = (token: string) => api<Receipt>(server.url, '/matchmaking/poll', { token, method: 'POST' });
  it('matches two verified players once and computes both ratings from the stored decisive game', async () => {
    const a = await player('Alice');
    const b = await player('Bob');
    expect((await enter(a.token)).body.state).toBe('waiting');
    expect((await enter(a.token)).body.state).toBe('waiting');
    const matched = await enter(b.token);
    expect(matched.body.state).toBe('matched');
    const sessionId = matched.body.room?.sessionId;
    if (!sessionId) throw new Error('missing matched session');
    expect((await poll(a.token)).body.room?.sessionId).toBe(sessionId);
    const sockets = await Promise.all([
      connectSocket(server.url, a.token),
      connectSocket(server.url, b.token),
    ]);
    const clients = sockets.map((s) => new SessionClient(socketTransport(s), sessionId));
    try {
      clients.forEach((c) => c.join());
      await Promise.all(clients.map((c) => waitForState(c, (s) => s.phase === 'joined')));
      for (const [i, column] of [3, 4, 3, 4, 3, 4, 3].entries()) {
        const mover = clients.find((c) => c.state.yourSeat === i % 2);
        if (!mover) throw new Error('missing seat');
        await waitForState(mover, (s) => s.seq === i);
        expect(mover.dispatch({ type: 'drop', column })).not.toBeNull();
        await waitForState(mover, (s) => s.seq === i + 1 && s.pendingActionId === null);
      }
      expect(
        await query('SELECT rated,verified_by,move_count FROM match_results WHERE session_id=$1', [
          sessionId,
        ]),
      ).toEqual([{ rated: true, verified_by: 'server', move_count: 7 }]);
      const changes = await query<{ rating_before: number; rating_after: number }>(
        'SELECT rating_before,rating_after FROM rating_history WHERE session_id=$1 ORDER BY rating_after',
        [sessionId],
      );
      expect(changes).toHaveLength(2);
      expect(changes.map((x) => x.rating_before)).toEqual([1500, 1500]);
      expect(changes[0]?.rating_after).toBeLessThan(1500);
      expect(changes[1]?.rating_after).toBeGreaterThan(1500);
      expect((await poll(a.token)).body.state).toBe('idle');
      expect(
        await query(
          "SELECT count(*)::int AS n FROM notifications WHERE subject_id=$1 AND kind='match.result'",
          [sessionId],
        ),
      ).toEqual([{ n: 2 }]);
    } finally {
      clients.forEach((c) => c.close());
      sockets.forEach((s) => s.close());
    }
  });
  it('honors cancellation, expiry, eligibility, blocks and revocation without creating a match', async () => {
    const a = await player('Alice');
    const b = await player('Bob');
    expect((await enter(a.token, 'go', true)).status).toBe(409);
    expect((await enter(a.token, 'go', false)).body.state).toBe('waiting');
    expect((await enter(a.token, 'hex', false)).status).toBe(409);
    expect(
      (await api<Receipt>(server.url, '/matchmaking/cancel', { token: a.token, method: 'POST' })).body.state,
    ).toBe('idle');
    await enter(a.token, 'go', false);
    await api(server.url, '/social/friends', { token: a.token, body: { peer: b.userId, action: 'block' } });
    expect((await enter(b.token, 'go', false)).body.state).toBe('waiting');
    await api(server.url, '/auth/session/revoke-all', { token: a.token, headers, method: 'POST' });
    await api(server.url, '/social/friends', { token: b.token, body: { peer: a.userId, action: 'unblock' } });
    await query('UPDATE queue_tickets SET expires_at=now() WHERE user_id=$1', [b.userId]);
    expect((await poll(b.token)).body.state).toBe('idle');
    expect(await query('SELECT count(*)::int AS n FROM game_sessions')).toEqual([{ n: 0 }]);
  });
});
