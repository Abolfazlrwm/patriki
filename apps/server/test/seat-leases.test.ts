import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { AuthorityService } from '../src/modules/sessions/authority.service.js';
import { SessionStore } from '../src/modules/sessions/session-store.js';
import {
  guest,
  integration,
  query,
  resetDatabase,
  startedRoom,
  startServer,
  type RunningServer,
} from './helpers.js';

describe.skipIf(!integration)('Persisted reconnect grace', () => {
  let server: RunningServer;
  beforeAll(async () => {
    server = await startServer();
  });
  beforeEach(resetDatabase);
  afterAll(async () => {
    await server.close();
  });

  it('renews only an existing seat and resolves a single expired seat once under concurrent sweepers', async () => {
    const first = await guest(server.url, 'First');
    const second = await guest(server.url, 'Second');
    const session = await startedRoom(server.url, first, second);
    const store = server.app.get(SessionStore);
    const authority = server.app.get(AuthorityService);
    await query("UPDATE game_players SET reconnect_until=now() + interval '5 seconds' WHERE session_id=$1", [
      session,
    ]);
    expect(await store.seatOf(session, second.userId)).toBe(1);
    await query('UPDATE game_players SET reconnect_until=now() WHERE user_id=$1', [first.userId]);
    await authority.heartbeat(first.userId, [session]);
    expect(await store.seatOf(session, first.userId)).toBeNull();
    await Promise.all([authority.resolveTimeouts(), authority.resolveTimeouts()]);
    expect(
      await query('SELECT outcome,rated,move_count FROM match_results WHERE session_id=$1', [session]),
    ).toEqual([{ outcome: 'decisive', rated: false, move_count: 1 }]);
    expect(
      await query('SELECT seat,outcome FROM game_players WHERE session_id=$1 ORDER BY seat', [session]),
    ).toEqual([
      { seat: 0, outcome: 'loss' },
      { seat: 1, outcome: 'win' },
    ]);
  });

  it('recovers an abandonment after a restart without selecting a winner or changing a rating', async () => {
    const first = await guest(server.url, 'First');
    const second = await guest(server.url, 'Second');
    const session = await startedRoom(server.url, first, second);
    await query('UPDATE game_players SET reconnect_until=now() WHERE session_id=$1', [session]);
    await server.close();
    server = await startServer();
    await server.app.get(AuthorityService).resolveTimeouts();
    expect(
      await query(
        "SELECT status,checkpoint#>>'{snapshot,status}' AS snapshot_status FROM game_sessions WHERE id=$1",
        [session],
      ),
    ).toEqual([{ status: 'aborted', snapshot_status: 'aborted' }]);
    expect(
      await query('SELECT outcome,rated,reason_key FROM match_results WHERE session_id=$1', [session]),
    ).toEqual([{ outcome: 'aborted', rated: false, reason_key: 'core.abandoned' }]);
    expect(
      await query('SELECT count(*)::int AS n FROM rating_history WHERE session_id=$1', [session]),
    ).toEqual([{ n: 0 }]);
  });
});
