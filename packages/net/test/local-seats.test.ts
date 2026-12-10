import {
  definition as rockPaperScissors,
  type RockPaperScissorsView,
} from '@patriki/game-rock-paper-scissors';
import type { ServerMessage } from '@patriki/protocol';
import { describe, expect, it } from 'vitest';
import { LocalAuthority, SessionClient } from '../src/index.js';
import { SEED, twoHumans, waitFor } from './helpers.js';

function seatClient(
  authority: LocalAuthority<unknown, unknown, unknown, RockPaperScissorsView, never>,
  seat: number,
) {
  const transport = authority.connectSeat(seat);
  const received: ServerMessage[] = [];
  transport.onMessage((message) => received.push(message));
  const client = new SessionClient<RockPaperScissorsView>(transport, authority.sessionId);
  client.join();
  return { client, received };
}

describe('local hidden-information pass-and-play (per-seat connections)', () => {
  // The rules are erased to `unknown` here; the session validates every action at runtime.
  const create = () =>
    new LocalAuthority({
      definition: rockPaperScissors,
      players: twoHumans,
      seed: SEED,
      config: { bestOf: 1 },
    }) as unknown as LocalAuthority<unknown, unknown, unknown, RockPaperScissorsView, never>;

  it('shows each seat only its own secret and lets a seat act only while it is active', async () => {
    const authority = create();
    const a = seatClient(authority, 0);
    const b = seatClient(authority, 1);
    await waitFor(a.client, (state) => state.phase === 'joined');
    await waitFor(b.client, (state) => state.phase === 'joined');
    expect(a.client.state.yourSeat).toBe(0);
    expect(b.client.state.yourSeat).toBe(1);

    a.client.dispatch({ type: 'choose', choice: 'rock' });
    await waitFor(b.client, (state) => state.view?.chosen[0] === true);
    expect(a.client.state.view?.yourChoice).toBe('rock');
    expect(b.client.state.view?.yourChoice).toBeNull();
    expect(JSON.stringify(b.received)).not.toContain('"rock"');

    // Seat 0 already chose; it is no longer active and cannot act for seat 1.
    a.client.dispatch({ type: 'choose', choice: 'paper' });
    await waitFor(a.client, (state) => state.lastRejection !== null);
    expect(a.client.state.lastRejection?.code).toBe('turn.not-yours');

    b.client.dispatch({ type: 'choose', choice: 'paper' });
    const final = await waitFor(b.client, (state) => state.status === 'finished');
    expect(final.view?.rounds).toHaveLength(1);
    expect(JSON.stringify(final.view?.rounds)).toContain('"rock"');
    expect(final.result?.placements).toEqual(
      expect.arrayContaining([expect.objectContaining({ seat: 1, rank: 1 })]),
    );
    authority.dispose();
  });

  it('detaching one seat view keeps the game running; the seat can reattach and resume', async () => {
    const authority = create();
    const a = seatClient(authority, 0);
    const b = seatClient(authority, 1);
    await waitFor(b.client, (state) => state.phase === 'joined');
    a.client.close();
    b.client.dispatch({ type: 'choose', choice: 'scissors' });
    await waitFor(b.client, (state) => state.seq === 1 && state.pendingActionId === null);
    const again = seatClient(authority, 0);
    const joined = await waitFor(again.client, (state) => state.phase === 'joined');
    expect(joined.seq).toBe(1);
    expect(joined.view?.chosen).toEqual([false, true]);
    expect(joined.view?.yourChoice).toBeNull();
    expect(() => authority.connectSeat(2)).toThrow();
    authority.dispose();
  });
});
