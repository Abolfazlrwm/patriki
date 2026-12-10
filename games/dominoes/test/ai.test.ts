import { rngOrigin, type Difficulty } from '@patriki/game-sdk';
import { describe, expect, it } from 'vitest';
import { aiFactory, chooseAction } from '../src/ai/index.js';
import { initialState, isOver, play, rules, viewOf, type DominoesState } from '../src/index.js';

const ctx = { now: 0 };

/** Plays a whole game between two AI levels and returns the winner seat (or null for a draw). */
function duel(levels: readonly [Difficulty, Difficulty], seed: number): 0 | 1 | null {
  let state: DominoesState | null = initialState(null, rngOrigin(seed.toString(16).padStart(64, '0')));
  if (!state) throw new Error('setup');
  for (let step = 0; step < 200 && !isOver(state); step += 1) {
    const seat: 0 | 1 = state.turn;
    const action = chooseAction(
      viewOf(state, { kind: 'seat', seat }),
      seat,
      levels[seat] ?? 'easy',
      seed * 31 + step,
    );
    expect(rules.validate(state, action, seat, ctx)).toEqual({ ok: true });
    state = play(state, action, seat).state;
  }
  expect(isOver(state)).toBe(true);
  const status = rules.status(state);
  if (status.phase !== 'finished') return null;
  const winner = status.result.placements.filter((placement) => placement.rank === 1);
  if (winner.length !== 1) return null;
  return winner[0]?.seat === 1 ? 1 : 0;
}

describe('dominoes AI', () => {
  it('always plays legal actions to the end of the game at every level', () => {
    for (const level of aiFactory.difficulties) {
      for (let seed = 1; seed <= 5; seed += 1) duel([level, level], seed);
    }
  });

  it('levels are ordered: hard beats medium and easy, expert beats easy, over the same deals played from both seats', () => {
    const tally = (strong: Difficulty, weak: Difficulty, seeds: number) => {
      let wins = 0;
      let losses = 0;
      for (let seed = 1; seed <= seeds; seed += 1) {
        const first = duel([strong, weak], seed);
        const second = duel([weak, strong], seed);
        wins += Number(first === 0) + Number(second === 1);
        losses += Number(first === 1) + Number(second === 0);
      }
      return { wins, losses };
    };
    const hard = tally('hard', 'easy', 60);
    expect(hard.wins).toBeGreaterThan(hard.losses * 1.5);
    const medium = tally('hard', 'medium', 60);
    expect(medium.wins).toBeGreaterThan(medium.losses);
    const expert = tally('expert', 'easy', 12);
    expect(expert.wins).toBeGreaterThan(expert.losses);
  });

  it('draws only when nothing fits and honours cancellation', async () => {
    const state = initialState(null, rngOrigin('7'.repeat(64)));
    if (!state) throw new Error('setup');
    const view = viewOf(state, { kind: 'seat', seat: state.turn });
    expect(chooseAction(view, state.turn, 'medium', 1)).toEqual({
      type: 'play',
      tile: state.lead,
      end: 'left',
    });
    const controller = new AbortController();
    controller.abort();
    await expect(
      aiFactory.create('hard').chooseAction({
        observation: view,
        seat: state.turn,
        seed: 1,
        budget: { timeMs: 50 },
        signal: controller.signal,
      }),
    ).rejects.toThrow();
  });
});
