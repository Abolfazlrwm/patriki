import type { Difficulty } from '@patriki/game-sdk';
import { describe, expect, it } from 'vitest';
import { aiFactory, chooseAction } from '../src/ai/index.js';
import { initialState, play, rules, viewOf, type HexState } from '../src/index.js';

const ctx = { now: 0 };

function duel(levels: readonly [Difficulty, Difficulty], seed: number): 0 | 1 {
  let state = initialState({ size: 7 }) as HexState;
  while (state.winner === null) {
    const seat = state.turn;
    const action = chooseAction(
      viewOf(state, { kind: 'seat', seat }),
      seat,
      levels[seat] ?? 'easy',
      seed * 97 + state.moves,
      400,
    );
    expect(rules.validate(state, action, seat, ctx)).toEqual({ ok: true });
    state = play(state, action, seat).state;
  }
  return state.winner;
}

describe('hex AI', () => {
  it('blocks an immediate threat and completes its own connection', () => {
    let state = initialState({ size: 7 }) as HexState;
    // Red (seat 0) has column 0 rows 0-5; red to move should win at row 6.
    for (let row = 0; row < 6; row += 1) {
      state = play(state, { type: 'place', cell: row * 7 }, 0).state;
      state = play(state, { type: 'place', cell: row * 7 + 4 }, 1).state;
    }
    expect(chooseAction(viewOf(state, { kind: 'seat', seat: 0 }), 0, 'hard', 1)).toEqual({
      type: 'place',
      cell: 42,
    });
    // Blue to move must block that cell.
    const blueToMove = { ...state, turn: 1 as const };
    expect(chooseAction(viewOf(blueToMove, { kind: 'seat', seat: 1 }), 1, 'medium', 1)).toEqual({
      type: 'place',
      cell: 42,
    });
  });

  it('plays legal games, and stronger levels win more often from both colours', () => {
    let hard = 0;
    let medium = 0;
    for (let seed = 1; seed <= 3; seed += 1) {
      hard += Number(duel(['hard', 'easy'], seed) === 0) + Number(duel(['easy', 'hard'], seed) === 1);
      medium += Number(duel(['medium', 'easy'], seed) === 0) + Number(duel(['easy', 'medium'], seed) === 1);
    }
    expect(hard).toBeGreaterThanOrEqual(5);
    expect(medium).toBeGreaterThanOrEqual(4);
  }, 60_000);

  it('honours cancellation', async () => {
    const state = initialState({ size: 9 }) as HexState;
    const controller = new AbortController();
    controller.abort();
    await expect(
      aiFactory.create('expert').chooseAction({
        observation: viewOf(state, { kind: 'seat', seat: 0 }),
        seat: 0,
        seed: 1,
        budget: { timeMs: 50 },
        signal: controller.signal,
      }),
    ).rejects.toThrow();
  });
});
