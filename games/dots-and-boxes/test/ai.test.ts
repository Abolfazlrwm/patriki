import { describe, expect, it } from 'vitest';
import { chooseLine } from '../src/ai/index.js';
import { initialState, play, rules, viewOf, type DotsAndBoxesState } from '../src/index.js';

function game(
  first: 'easy' | 'medium' | 'hard' | 'expert',
  second: typeof first,
  seed: number,
): DotsAndBoxesState {
  let state = initialState({ rows: 4, columns: 4 });
  if (!state) throw new Error('setup');
  while (rules.activeSeats(state).length > 0) {
    const line = chooseLine(viewOf(state), state.turn === 0 ? first : second, seed + state.log.length);
    expect(rules.validate(state, { type: 'line', line }, state.turn, { now: 0 })).toEqual({ ok: true });
    state = play(state, { type: 'line', line }).state;
  }
  return state;
}

describe('dots-and-boxes AI', () => {
  it('takes an available box at medium and avoids giving a third side when it can', () => {
    let state = initialState({ rows: 2, columns: 2 });
    if (!state) throw new Error('setup');
    for (const line of [0, 2, 6]) state = play(state, { type: 'line', line }).state;
    expect(chooseLine(viewOf(state), 'medium', 1)).toBe(7);
  });

  it('plays complete legal games; hard beats easy over several seeds', () => {
    let hard = 0;
    let easy = 0;
    for (let seed = 1; seed <= 10; seed += 1) {
      const a = game('hard', 'easy', seed);
      const b = game('easy', 'hard', seed * 13);
      const score = (state: DotsAndBoxesState, seat: number) =>
        state.boxes.filter((owner) => owner === seat).length;
      hard += score(a, 0) + score(b, 1);
      easy += score(a, 1) + score(b, 0);
    }
    expect(hard).toBeGreaterThan(easy);
  });
});
