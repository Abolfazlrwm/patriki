import { rngOrigin, type Difficulty } from '@patriki/game-sdk';
import { describe, expect, it } from 'vitest';
import { aiFactory, chooseAction } from '../src/ai/index.js';
import { initialState, play, rules, viewOf, type MemoryMatchState } from '../src/index.js';

const ctx = { now: 0 };

function turnsToClear(level: Difficulty, seed: number): number {
  let state = initialState(
    { players: 1, pairs: 12 },
    rngOrigin(seed.toString(16).padStart(64, '0')),
  ) as MemoryMatchState;
  for (let step = 0; step < 2000 && state.phase !== 'over'; step += 1) {
    const action = chooseAction(viewOf(state, { kind: 'seat', seat: 0 }), level, seed * 31 + step);
    expect(rules.validate(state, action, 0, ctx)).toEqual({ ok: true });
    state = play(state, action, 0).state;
  }
  expect(state.phase).toBe('over');
  return state.turns;
}

describe('memory match AI', () => {
  it('always plays legal moves and better memory clears the board in fewer turns', () => {
    const average = (level: Difficulty) => {
      let total = 0;
      for (let seed = 1; seed <= 20; seed += 1) total += turnsToClear(level, seed);
      return total / 20;
    };
    const easy = average('easy');
    const medium = average('medium');
    const hard = average('hard');
    const expert = average('expert');
    expect(medium).toBeLessThan(easy);
    expect(hard).toBeLessThan(medium);
    expect(expert).toBeLessThanOrEqual(hard);
    // Perfect memory needs at most about two turns per pair.
    expect(expert).toBeLessThan(24);
  });

  it('continues after a miss and honours cancellation', async () => {
    const state = initialState({ players: 2, pairs: 8 }, rngOrigin('8'.repeat(64))) as MemoryMatchState;
    expect(chooseAction({ ...viewOf(state, { kind: 'seat', seat: 0 }), phase: 'review' }, 'hard', 1)).toEqual(
      { type: 'continue' },
    );
    const controller = new AbortController();
    controller.abort();
    await expect(
      aiFactory.create('easy').chooseAction({
        observation: viewOf(state, { kind: 'seat', seat: 0 }),
        seat: 0,
        seed: 1,
        budget: { timeMs: 50 },
        signal: controller.signal,
      }),
    ).rejects.toThrow();
  });
});
