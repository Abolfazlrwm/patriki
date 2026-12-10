import { rngOrigin, type Difficulty } from '@patriki/game-sdk';
import { describe, expect, it } from 'vitest';
import { aiFactory, chooseAction, choosePass } from '../src/ai/index.js';
import { initialState, play, QUEEN_OF_SPADES, rules, viewOf, type HeartsState } from '../src/index.js';

const ctx = { now: 0 };
const seed = (n: number) => n.toString(16).padStart(64, '0');

function game(levels: readonly Difficulty[], n: number, timeMs = 40): HeartsState {
  let state = initialState({ target: 50 }, rngOrigin(seed(n))) as HeartsState;
  let guard = 0;
  while (state.phase !== 'over' && guard < 2000) {
    guard += 1;
    const seat = rules.activeSeats(state)[0] ?? 0;
    const action = chooseAction(
      viewOf(state, { kind: 'seat', seat }),
      seat,
      levels[seat] ?? 'easy',
      n * 17 + guard,
      timeMs,
    );
    expect(rules.validate(state, action, seat, ctx)).toEqual({ ok: true });
    state = play(state, action, seat).state;
  }
  return state;
}

describe('hearts AI', () => {
  it('passes the queen of spades and other dangerous cards', () => {
    const hand = [QUEEN_OF_SPADES, 0, 1, 2, 3, 4, 14, 15, 16, 27, 28, 29, 40];
    expect(choosePass(hand, 'medium')).toContain(QUEEN_OF_SPADES);
    expect(choosePass(hand, 'hard')).toHaveLength(3);
  });

  it('plays legal complete games at every level', () => {
    const final = game(['expert', 'hard', 'medium', 'easy'], 3, 20);
    expect(final.phase).toBe('over');
  }, 120_000);

  it('medium and hard score fewer points than easy players over several games', () => {
    let strong = 0;
    let weak = 0;
    for (let n = 1; n <= 4; n += 1) {
      const final = game(['hard', 'easy', 'medium', 'easy'], 50 + n);
      strong += (final.scores[0] ?? 0) + (final.scores[2] ?? 0);
      weak += (final.scores[1] ?? 0) + (final.scores[3] ?? 0);
    }
    expect(strong).toBeLessThan(weak);
  }, 120_000);

  it('honours cancellation and offers four levels', async () => {
    expect(aiFactory.difficulties).toEqual(['easy', 'medium', 'hard', 'expert']);
    const controller = new AbortController();
    controller.abort();
    const state = initialState({ target: 50 }, rngOrigin(seed(1))) as HeartsState;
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
