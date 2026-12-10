import { describe, expect, it } from 'vitest';
import { aiFactory, choosePath } from '../src/ai/index.js';
import { initialState, play, rules, viewOf, type CheckersAction, type CheckersState } from '../src/index.js';

describe('checkers AI', () => {
  it('plays only legal moves in AI games and hard beats easy more often', async () => {
    let hard = 0;
    let easy = 0;
    for (let seed = 1; seed <= 2; seed += 1) {
      let state: CheckersState | null = initialState();
      if (!state) throw new Error('setup');
      while (!state.over && state.log.length < 160) {
        const level: 'hard' | 'easy' = (state.turn === 0) === (seed % 2 === 1) ? 'hard' : 'easy';
        const action: CheckersAction = await aiFactory.create(level).chooseAction({
          observation: viewOf(state),
          seat: state.turn,
          seed: seed * 1000 + state.log.length,
          budget: { timeMs: 120 },
        });
        expect(rules.validate(state, action, state.turn, { now: 0 })).toEqual({ ok: true });
        state = play(state, action).state;
      }
      const material = (seat: 0 | 1) =>
        state?.board.filter((piece) => (seat === 0 ? piece === 1 || piece === 2 : piece === 3 || piece === 4))
          .length ?? 0;
      const hardSeat = seed % 2 === 1 ? 0 : 1;
      if (state.winner === hardSeat || material(hardSeat) > material(hardSeat === 0 ? 1 : 0)) hard += 1;
      if (state.winner === (hardSeat === 0 ? 1 : 0)) easy += 1;
    }
    expect(hard).toBeGreaterThan(easy);
  });

  it('takes a double jump when available', () => {
    const state = initialState();
    if (!state) throw new Error('setup');
    const board = Array(64).fill(0) as CheckersState['board'][number][];
    board[56] = 1;
    board[49] = 3;
    board[35] = 3;
    board[7] = 3;
    const view = viewOf({ ...state, board });
    expect(choosePath(view, 'medium', 1, 200)).toEqual([56, 42, 28]);
  });
});
