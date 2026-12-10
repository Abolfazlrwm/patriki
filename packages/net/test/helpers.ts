import { definition } from '@patriki/game-connect-four';
import type { GamePlayer } from '@patriki/game-sdk';
import type { SessionClient, SessionClientState } from '../src/index.js';

export const connectFour = definition;
export const SEED = '1f'.repeat(32);

export const twoHumans: readonly GamePlayer[] = [
  { seat: 0, ref: 'local:host', kind: 'human', displayName: 'Host' },
  { seat: 1, ref: 'local:guest', kind: 'human', displayName: 'Guest' },
];

/** A fixed game in which seat 0 wins vertically in column 3 on move 7. */
export const WINNING_MOVES = [3, 4, 3, 4, 3, 4, 3];
/** A 22-move game that seat 1 wins with its last move. */
export const LONG_MOVES = [6, 3, 6, 3, 0, 2, 4, 3, 3, 6, 6, 2, 3, 2, 4, 1, 4, 1, 2, 1, 6, 0];

/** Lets queued microtasks and zero-delay timers run until `predicate` holds. */
export async function waitFor<V>(
  client: SessionClient<V>,
  predicate: (state: SessionClientState<V>) => boolean,
  maxTurns = 2000,
): Promise<SessionClientState<V>> {
  for (let turn = 0; turn < maxTurns; turn += 1) {
    if (predicate(client.state)) return client.state;
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
  throw new Error(`Condition not reached; last state: ${JSON.stringify(client.state)}`);
}

export const tick = () => new Promise<void>((resolve) => setTimeout(resolve, 0));
