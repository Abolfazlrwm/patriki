import { describe, expect, it } from 'vitest';
import { chooseMove, nimSum, winningMove } from '../src/ai/index.js';
import { initialState, play, rules, viewOf } from '../src/index.js';

describe('nim AI', () => {
  it('finds the move to nim-sum zero', () => {
    const move = winningMove([3, 4, 5]);
    expect(move).not.toBeNull();
    if (!move) return;
    const piles = [3, 4, 5].map((size, pile) => (pile === move.pile ? size - move.count : size));
    expect(nimSum(piles)).toBe(0);
    expect(winningMove([1, 2, 3])).toBeNull();
  });

  it('expert always wins from a winning position and every level plays legal moves', () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      let state = initialState([3, 4, 5]);
      if (!state) throw new Error('setup');
      while (state.winner === null) {
        const level =
          state.turn === 0 ? 'expert' : ((['easy', 'medium', 'hard'] as const)[seed % 3] ?? 'easy');
        const action = chooseMove(viewOf(state), level, seed * 100 + state.log.length);
        expect(rules.validate(state, action, state.turn, { now: 0 })).toEqual({ ok: true });
        state = play(state, action).state;
      }
      expect(state.winner).toBe(0);
    }
  });
});
