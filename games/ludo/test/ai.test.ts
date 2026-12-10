import { rngOrigin, type Difficulty } from '@patriki/game-sdk';
import { describe, expect, it } from 'vitest';
import { aiFactory, chooseAction } from '../src/ai/index.js';
import { initialState, isOver, play, rules, viewOf, type LudoState } from '../src/index.js';

const ctx = { now: 0 };

/** Plays a whole game and returns the winning seat (or null when it ended at the action limit). */
function game(levels: readonly Difficulty[], seed: number): number | null {
  let state: LudoState | null = initialState(
    { players: levels.length },
    rngOrigin(seed.toString(16).padStart(64, '0')),
  );
  if (!state) throw new Error('setup');
  while (!isOver(state)) {
    const seat: number = state.turn;
    const action = chooseAction(
      viewOf(state, { kind: 'seat', seat }),
      seat,
      levels[seat] ?? 'easy',
      seed * 17 + state.log.length,
    );
    expect(rules.validate(state, action, seat, ctx)).toEqual({ ok: true });
    state = play(state, action, seat).state;
  }
  return state.winner;
}

describe('ludo AI', () => {
  it('finishes legal 2-, 3- and 4-player games at every level', () => {
    for (const level of aiFactory.difficulties) {
      expect(game([level, level], 1)).not.toBeNull();
      expect(game([level, level, level], 2)).not.toBeNull();
      expect(game([level, level, level, level], 3)).not.toBeNull();
    }
  }, 60_000);

  it('levels are ordered against easy, and expert beats medium, over the same seeds from both seats', () => {
    const rate = (strong: Difficulty, weak: Difficulty, seeds: number) => {
      let wins = 0;
      for (let seed = 1; seed <= seeds; seed += 1)
        wins += Number(game([strong, weak], seed) === 0) + Number(game([weak, strong], seed) === 1);
      return wins / (seeds * 2);
    };
    expect(rate('medium', 'easy', 50)).toBeGreaterThan(0.58);
    expect(rate('hard', 'easy', 50)).toBeGreaterThan(0.6);
    expect(rate('expert', 'easy', 50)).toBeGreaterThan(0.68);
    expect(rate('expert', 'medium', 50)).toBeGreaterThan(0.5);
  }, 60_000);

  it('rolls when it must roll and honours cancellation', async () => {
    const state = initialState({ players: 2 }, rngOrigin('4'.repeat(64)));
    if (!state) throw new Error('setup');
    expect(chooseAction(viewOf(state, { kind: 'seat', seat: 0 }), 0, 'hard', 1)).toEqual({ type: 'roll' });
    const controller = new AbortController();
    controller.abort();
    await expect(
      aiFactory.create('hard').chooseAction({
        observation: viewOf(state, { kind: 'seat', seat: 0 }),
        seat: 0,
        seed: 1,
        budget: { timeMs: 50 },
        signal: controller.signal,
      }),
    ).rejects.toThrow();
  });
});
