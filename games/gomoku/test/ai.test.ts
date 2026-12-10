import { describe, expect, it } from 'vitest';
import { aiFactory, choosePoint } from '../src/ai/index.js';
import { initialState, play, rules, SIZE, viewOf, type GomokuState } from '../src/index.js';

const at = (row: number, column: number) => row * SIZE + column;
function playAll(cells: readonly number[]): GomokuState {
  let state = initialState();
  if (!state) throw new Error('setup');
  for (const cell of cells) state = play(state, { type: 'place', cell }).state;
  return state;
}

describe('gomoku AI', () => {
  it('completes its own five and blocks an open four at every level', () => {
    const own = playAll([at(7, 3), at(0, 0), at(7, 4), at(0, 2), at(7, 5), at(0, 4), at(7, 6), at(14, 14)]);
    const block = playAll([at(7, 3), at(0, 0), at(7, 4), at(0, 2), at(7, 5), at(0, 4), at(7, 6)]);
    for (const level of ['easy', 'medium', 'hard', 'expert'] as const) {
      expect([at(7, 2), at(7, 7)]).toContain(choosePoint(viewOf(own), level, 3, 400));
      expect([at(7, 2), at(7, 7)]).toContain(choosePoint(viewOf(block), level, 3, 400));
    }
  });

  it('plays legal moves in AI-versus-AI games within the budget', async () => {
    let state = initialState();
    if (!state) throw new Error('setup');
    for (let ply = 0; ply < 24 && rules.activeSeats(state).length > 0; ply += 1) {
      const level: 'hard' | 'easy' = ply % 2 === 0 ? 'hard' : 'easy';
      const started = Date.now();
      const action = await aiFactory
        .create(level)
        .chooseAction({ observation: viewOf(state), seat: state.turn, seed: ply, budget: { timeMs: 300 } });
      expect(Date.now() - started).toBeLessThan(2500);
      expect(rules.validate(state, action, state.turn, { now: 0 })).toEqual({ ok: true });
      state = play(state, action).state;
    }
  });

  it('hard beats easy more often than easy beats hard', () => {
    let hard = 0;
    let easy = 0;
    for (let seed = 1; seed <= 3; seed += 1) {
      let state = initialState();
      if (!state) throw new Error('setup');
      while (rules.activeSeats(state).length > 0 && state.log.length < 120) {
        const level: 'hard' | 'easy' = state.turn === 0 ? 'hard' : 'easy';
        state = play(state, {
          type: 'place',
          cell: choosePoint(viewOf(state), level, seed * 1000 + state.log.length, 250),
        }).state;
      }
      if (state.winner === 0) hard += 1;
      if (state.winner === 1) easy += 1;
    }
    expect(hard).toBeGreaterThan(easy);
  });
});
