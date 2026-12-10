import { describe, expect, it } from 'vitest';
import { aiFactory, chooseCell } from '../src/ai/index.js';
import { initialState, play, rules, viewOf, type Disc, type ReversiState } from '../src/index.js';

function game(dark: 'easy' | 'medium' | 'hard' | 'expert', light: typeof dark, seed: number): ReversiState {
  let state = initialState();
  if (!state) throw new Error('setup');
  while (!state.over) {
    const level = state.turn === 0 ? dark : light;
    const cell = chooseCell(viewOf(state), level, seed + state.log.length, 300);
    expect(rules.validate(state, { type: 'place', cell }, state.turn, { now: 0 })).toEqual({ ok: true });
    state = play(state, { type: 'place', cell }).state;
  }
  return state;
}

describe('reversi AI', () => {
  it('plays complete legal games and the stronger level wins more discs on average', () => {
    let margin = 0;
    for (let seed = 1; seed <= 3; seed += 1) {
      const a = game('hard', 'easy', seed * 17);
      const b = game('easy', 'hard', seed * 31);
      const count = (state: ReversiState, disc: Disc) => state.board.filter((value) => value === disc).length;
      margin += count(a, 1) - count(a, 2) + (count(b, 2) - count(b, 1));
    }
    expect(margin).toBeGreaterThan(0);
  });

  it('prefers a corner when one is available at medium and above', async () => {
    const board = Array<Disc>(64).fill(0);
    board[9] = 2;
    board[18] = 1;
    board[27] = 2;
    board[36] = 1;
    let state = initialState();
    if (!state) throw new Error('setup');
    state = { ...state, board, turn: 0 };
    const action = await aiFactory
      .create('medium')
      .chooseAction({ observation: viewOf(state), seat: 0, seed: 1, budget: { timeMs: 300 } });
    expect(action.cell).toBe(0);
  });
});
