import type { Difficulty } from '@patriki/game-sdk';
import { describe, expect, it } from 'vitest';
import { aiFactory, chooseAction } from '../src/ai/index.js';
import { initialState, play, rules, viewOf, type QuoridorState } from '../src/index.js';

const ctx = { now: 0 };

function duel(levels: readonly [Difficulty, Difficulty], seed: number): 0 | 1 | null {
  let state = initialState() as QuoridorState;
  while (state.winner === null && !state.drawn) {
    const seat = state.turn;
    const action = chooseAction(
      viewOf(state, { kind: 'seat', seat }),
      seat,
      levels[seat] ?? 'easy',
      seed * 53 + state.moves,
      300,
    );
    expect(rules.validate(state, action, seat, ctx)).toEqual({ ok: true });
    state = play(state, action, seat).state;
  }
  return state.winner;
}

describe('quoridor AI', () => {
  it('plays legal moves to a finish and the hard level beats easy from both sides', () => {
    let wins = 0;
    for (let seed = 1; seed <= 3; seed += 1) {
      wins += Number(duel(['hard', 'easy'], seed) === 0) + Number(duel(['easy', 'hard'], seed) === 1);
    }
    expect(wins).toBeGreaterThanOrEqual(5);
  }, 60_000);

  it('takes a winning step when one is available', () => {
    const state = { ...(initialState() as QuoridorState), pawns: [13, 76] as [number, number] };
    expect(chooseAction(viewOf(state, { kind: 'seat', seat: 0 }), 0, 'medium', 1)).toEqual({
      type: 'move',
      to: 4,
    });
  });

  it('honours cancellation', async () => {
    const state = initialState() as QuoridorState;
    const controller = new AbortController();
    controller.abort();
    await expect(
      aiFactory.create('hard').chooseAction({
        observation: viewOf(state, { kind: 'seat', seat: 0 }),
        seat: 0,
        seed: 1,
        budget: { timeMs: 50 },
        signal: controller.signal,
      }),
    ).rejects.toThrow();
  });
});
