import { describe, expect, it } from 'vitest';
import { aiFactory, chooseMove } from '../src/ai/index.js';
import { initialState, play, rules, stateFromFen, viewOf, type ChessState } from '../src/index.js';

const sq = (name: string) => (8 - Number(name[1])) * 8 + (name.charCodeAt(0) - 97);

describe('chess AI', () => {
  it('finds mate in one at medium and above', () => {
    const state = stateFromFen('6k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1');
    for (const level of ['medium', 'hard', 'expert'] as const) {
      expect(chooseMove(viewOf(state), level, 1, 1500)).toEqual({
        type: 'move',
        from: sq('a1'),
        to: sq('a8'),
      });
    }
  });

  it('captures a hanging queen at medium', () => {
    const state = stateFromFen('4k3/8/8/3q4/8/8/8/3RK3 w - - 0 1');
    expect(chooseMove(viewOf(state), 'medium', 1, 1000)).toEqual({
      type: 'move',
      from: sq('d1'),
      to: sq('d5'),
    });
  });

  it('plays only legal moves within the time budget and never edits the view', async () => {
    let state: ChessState | null = initialState();
    if (!state) throw new Error('setup');
    for (let ply = 0; ply < 16 && !state.ending; ply += 1) {
      const view = viewOf(state);
      const before = JSON.stringify(view);
      const started = Date.now();
      const action = await aiFactory
        .create(ply % 2 === 0 ? 'hard' : 'easy')
        .chooseAction({ observation: view, seat: state.turn, seed: ply, budget: { timeMs: 300 } });
      expect(Date.now() - started).toBeLessThan(3000);
      expect(JSON.stringify(view)).toBe(before);
      expect(rules.validate(state, action, state.turn, { now: 0 })).toEqual({ ok: true });
      state = play(state, action).state;
    }
  });
});
