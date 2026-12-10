import { rngOrigin, type Difficulty } from '@patriki/game-sdk';
import { describe, expect, it } from 'vitest';
import { aiFactory, chooseAction } from '../src/ai/index.js';
import { initialState, play, rules, viewOf, type BackgammonState } from '../src/index.js';

const ctx = { now: 0 };

function duel(levels: readonly [Difficulty, Difficulty], seed: number): 0 | 1 {
  let state: BackgammonState | null = initialState(null, rngOrigin(seed.toString(16).padStart(64, '0')));
  if (!state) throw new Error('setup');
  for (let step = 0; step < 3000 && state.winner === null; step += 1) {
    const seat: 0 | 1 = state.turn;
    const action = chooseAction(
      viewOf(state, { kind: 'seat', seat }),
      seat,
      levels[seat] ?? 'easy',
      seed * 131 + step,
    );
    expect(rules.validate(state, action, seat, ctx)).toEqual({ ok: true });
    state = play(state, action, seat).state;
  }
  if (state.winner === null) throw new Error('game did not finish');
  return state.winner;
}

describe('backgammon AI', () => {
  it('plays complete legal games at every level', () => {
    for (const level of aiFactory.difficulties) duel([level, level], level.length);
  }, 60_000);

  it('hard beats easy and medium over the same dice played from both seats', () => {
    const tally = (strong: Difficulty, weak: Difficulty, seeds: number) => {
      let wins = 0;
      for (let seed = 1; seed <= seeds; seed += 1) {
        wins += Number(duel([strong, weak], seed) === 0) + Number(duel([weak, strong], seed) === 1);
      }
      return wins / (seeds * 2);
    };
    expect(tally('hard', 'easy', 10)).toBeGreaterThan(0.6);
    expect(tally('hard', 'medium', 10)).toBeGreaterThan(0.5);
  }, 120_000);

  it('honours cancellation', async () => {
    const state = initialState(null, rngOrigin('9'.repeat(64)));
    if (!state) throw new Error('setup');
    const controller = new AbortController();
    controller.abort();
    await expect(
      aiFactory.create('hard').chooseAction({
        observation: viewOf(state, { kind: 'seat', seat: state.turn }),
        seat: state.turn,
        seed: 1,
        budget: { timeMs: 50 },
        signal: controller.signal,
      }),
    ).rejects.toThrow();
  });
});
