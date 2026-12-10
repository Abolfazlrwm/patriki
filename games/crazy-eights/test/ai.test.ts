import { rngOrigin, type Difficulty } from '@patriki/game-sdk';
import { describe, expect, it } from 'vitest';
import { aiFactory, chooseAction } from '../src/ai/index.js';
import {
  handPoints,
  initialState,
  isOver,
  play,
  rules,
  viewOf,
  type CrazyEightsState,
} from '../src/index.js';

const ctx = { now: 0 };
const seed = (n: number) => n.toString(16).padStart(64, '0');

function game(levels: readonly Difficulty[], n: number, timeMs = 60): CrazyEightsState {
  let state = initialState({ players: levels.length }, rngOrigin(seed(n))) as CrazyEightsState;
  while (!isOver(state)) {
    const seat = state.turn;
    const action = chooseAction(
      viewOf(state, { kind: 'seat', seat }),
      seat,
      levels[seat] ?? 'easy',
      n * 31 + state.log.length,
      timeMs,
    );
    expect(rules.validate(state, action, seat, ctx)).toEqual({ ok: true });
    state = play(state, action, seat).state;
  }
  return state;
}

const rankOf = (state: CrazyEightsState, seat: number) => {
  const points = state.hands.map(handPoints);
  return 1 + points.filter((value) => value < (points[seat] ?? 0)).length;
};

describe('crazy eights AI', () => {
  it('plays complete legal games at every level and with four players', () => {
    for (const level of ['easy', 'medium', 'hard', 'expert'] as const) {
      expect(isOver(game([level, 'medium'], 2, 30))).toBe(true);
    }
    expect(isOver(game(['easy', 'medium', 'hard', 'expert'], 5, 30))).toBe(true);
  }, 60_000);

  it('medium and hard finish ahead of easy more often than not', () => {
    let wins = 0;
    let games = 0;
    for (let n = 1; n <= 12; n += 1) {
      const level: Difficulty = n % 2 === 0 ? 'medium' : 'hard';
      const strongSeat = n % 4 < 2 ? 0 : 1;
      const levels: Difficulty[] = strongSeat === 0 ? [level, 'easy'] : ['easy', level];
      const final = game(levels, 100 + n);
      wins += Number(rankOf(final, strongSeat) === 1);
      games += 1;
    }
    expect(wins).toBeGreaterThan(games / 2);
  }, 60_000);

  it('names its strongest suit with an eight', () => {
    const base = initialState({ players: 2 }, rngOrigin(seed(1))) as CrazyEightsState;
    // Hand: eight of clubs plus three spades; top card is a heart that nothing else matches.
    const state: CrazyEightsState = {
      ...base,
      hands: [
        [7, 40, 41, 42],
        [0, 1],
      ],
      discard: [26 + 4],
      suit: 2,
      turn: 0,
    };
    const action = chooseAction(viewOf(state, { kind: 'seat', seat: 0 }), 0, 'medium', 1);
    expect(action).toEqual({ type: 'play', card: 7, suit: 3 });
  });

  it('honours cancellation and offers four levels', async () => {
    expect(aiFactory.difficulties).toEqual(['easy', 'medium', 'hard', 'expert']);
    const controller = new AbortController();
    controller.abort();
    const state = initialState({ players: 2 }, rngOrigin(seed(1))) as CrazyEightsState;
    await expect(
      aiFactory.create('expert').chooseAction({
        observation: viewOf(state, { kind: 'seat', seat: 0 }),
        seat: 0,
        seed: 1,
        budget: { timeMs: 50 },
        signal: controller.signal,
      }),
    ).rejects.toThrow();
  });
});
