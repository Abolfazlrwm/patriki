import { rngOrigin, type Difficulty } from '@patriki/game-sdk';
import { describe, expect, it } from 'vitest';
import { aiFactory, chooseCode } from '../src/ai/index.js';
import { initialState, play, rules, viewOf, type MastermindState } from '../src/index.js';

const ctx = { now: 0 };

function guessesToSolve(level: Difficulty, seed: number): number {
  let state = initialState(
    { players: 1, colors: 6, pegs: 4, maxGuesses: 12 },
    rngOrigin(seed.toString(16).padStart(64, '0')),
  ) as MastermindState;
  while (state.phase !== 'over') {
    const code = chooseCode(
      viewOf(state, { kind: 'seat', seat: 0 }),
      level,
      seed * 13 + state.guesses.length,
    );
    const action = { type: 'guess' as const, code };
    expect(rules.validate(state, action, 0, ctx)).toEqual({ ok: true });
    state = play(state, action, 0).state;
  }
  return state.solved ? state.guesses.length : 13;
}

describe('mastermind AI', () => {
  it('levels differ: consistent guessing beats random, minimax solves in at most 7 guesses', () => {
    const average = (level: Difficulty, seeds: number) => {
      let total = 0;
      for (let seed = 1; seed <= seeds; seed += 1) total += guessesToSolve(level, seed);
      return total / seeds;
    };
    const easy = average('easy', 8);
    const medium = average('medium', 20);
    const hard = average('hard', 20);
    expect(medium).toBeLessThan(easy);
    expect(hard).toBeLessThanOrEqual(medium + 0.3);
    for (let seed = 1; seed <= 10; seed += 1) {
      expect(guessesToSolve('hard', seed)).toBeLessThanOrEqual(7);
      expect(guessesToSolve('expert', seed)).toBeLessThanOrEqual(7);
    }
  }, 60_000);

  it('sets a valid code when it is the code-maker and honours cancellation', async () => {
    const state = initialState(
      { players: 2, colors: 8, pegs: 5, maxGuesses: 12 },
      rngOrigin('7'.repeat(64)),
    ) as MastermindState;
    const action = await aiFactory.create('hard').chooseAction({
      observation: viewOf(state, { kind: 'seat', seat: 0 }),
      seat: 0,
      seed: 3,
      budget: { timeMs: 100 },
    });
    expect(rules.validate(state, action, 0, ctx)).toEqual({ ok: true });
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
