import { rngOrigin } from '@patriki/game-sdk';
import { describe, expect, it } from 'vitest';
import { aiFactory, chooseShot } from '../src/ai/index.js';
import { initialState, play, rules, viewOf, type BattleshipState } from '../src/index.js';

function shotsToWin(level: 'easy' | 'medium' | 'hard' | 'expert', seed: number): number {
  const origin = rngOrigin(seed.toString(16).padStart(64, '0'));
  let state: BattleshipState | null = initialState(null, origin);
  if (!state) throw new Error('setup');
  state = play(play(state, { type: 'ready' }, 0).state, { type: 'ready' }, 1).state;
  let shots = 0;
  while (state.phase === 'battle') {
    if (state.turn === 0) {
      const cell = chooseShot(viewOf(state, { kind: 'seat', seat: 0 }), 0, level, seed * 7 + shots);
      expect(rules.validate(state, { type: 'fire', cell }, 0, { now: 0 })).toEqual({ ok: true });
      state = play(state, { type: 'fire', cell }, 0).state;
      shots += 1;
    } else {
      // The opponent fires at cells it has not tried, never sinking anything in time.
      const tried = new Set<number>(state.shots[1]);
      const cell: number = Array.from({ length: 100 }, (_, c) => c).find((c) => !tried.has(c)) ?? 0;
      state = play(state, { type: 'fire', cell }, 1).state;
    }
    if (state.phase === 'over' && state.winner === 1) return 100;
  }
  return shots;
}

describe('battleship AI', () => {
  it('needs fewer shots at higher levels (average over seeds)', () => {
    const average = (level: 'easy' | 'medium' | 'hard') => {
      let total = 0;
      for (let seed = 1; seed <= 6; seed += 1) total += shotsToWin(level, seed);
      return total / 6;
    };
    const easy = average('easy');
    const medium = average('medium');
    const hard = average('hard');
    expect(medium).toBeLessThan(easy);
    expect(hard).toBeLessThanOrEqual(medium);
  });

  it('readies during placement and only reads its own view', async () => {
    const state = initialState(null, rngOrigin('1'.repeat(64)));
    if (!state) throw new Error('setup');
    const view = viewOf(state, { kind: 'seat', seat: 1 });
    expect(
      await aiFactory
        .create('hard')
        .chooseAction({ observation: view, seat: 1, seed: 1, budget: { timeMs: 50 } }),
    ).toEqual({ type: 'ready' });
  });
});
