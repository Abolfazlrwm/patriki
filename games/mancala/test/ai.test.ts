import { describe, expect, it } from 'vitest';
import { choosePit } from '../src/ai/index.js';
import { initialState, play, rules, viewOf, type MancalaState } from '../src/index.js';

function game(
  first: 'easy' | 'medium' | 'hard' | 'expert',
  second: typeof first,
  seed: number,
): MancalaState {
  let state = initialState();
  if (!state) throw new Error('setup');
  while (!state.over) {
    const pit = choosePit(viewOf(state), state.turn === 0 ? first : second, seed + state.log.length, 300);
    expect(rules.validate(state, { type: 'sow', pit }, state.turn, { now: 0 })).toEqual({ ok: true });
    state = play(state, { type: 'sow', pit }).state;
  }
  return state;
}

describe('mancala AI', () => {
  it('plays legal complete games and hard outscores easy', () => {
    let margin = 0;
    for (let seed = 1; seed <= 6; seed += 1) {
      const a = game('hard', 'easy', seed);
      const b = game('easy', 'hard', seed + 100);
      margin += (a.board[6] ?? 0) - (a.board[13] ?? 0) + ((b.board[13] ?? 0) - (b.board[6] ?? 0));
    }
    expect(margin).toBeGreaterThan(0);
  });

  it('takes the extra turn from the opening position at medium and above', () => {
    const state = initialState();
    if (!state) throw new Error('setup');
    expect(choosePit(viewOf(state), 'medium', 1)).toBe(2);
  });
});
