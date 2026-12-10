import { rngOrigin, type Difficulty } from '@patriki/game-sdk';
import { runConformance } from '@patriki/game-sdk/testing';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en.json' with { type: 'json' };
import fa from '../src/i18n/fa.json' with { type: 'json' };
import {
  definition,
  ERROR_CODES,
  initialState,
  play,
  rules,
  serializer,
  SIZE,
  viewOf,
  type SnakeState,
} from '../src/index.js';

const ctx = { now: 0 };
const seed = (n: number) => n.toString(16).padStart(64, '0');
const start = (bots: (Difficulty | null)[] = [null], n = 1): SnakeState => {
  const state = initialState({ bots }, rngOrigin(seed(n)));
  if (!state) throw new Error('setup');
  return state;
};
const tick = (state: SnakeState, turns: { snake: number; dir: 'up' | 'down' | 'left' | 'right' }[] = []) =>
  play(state, { type: 'tick', turns }, 0).state;
const cell = (x: number, y: number) => y * SIZE + x;

describe('snake rules', () => {
  it('moves one cell per tick and turns, but never reverses', () => {
    let state = start();
    const head = state.snakes[0]?.body[0] ?? 0;
    state = tick(state);
    expect(state.snakes[0]?.body[0]).toBe(head + 1);
    expect(rules.validate(state, { type: 'tick', turns: [{ snake: 0, dir: 'left' }] }, 0, ctx)).toMatchObject(
      { code: ERROR_CODES.reverse },
    );
    state = tick(state, [{ snake: 0, dir: 'up' }]);
    expect(state.snakes[0]?.body[0]).toBe(head + 1 - SIZE);
    expect(state.snakes[0]?.body).toHaveLength(3);
  });

  it('grows and scores when eating an apple, and places a new one', () => {
    const base = start();
    const head = base.snakes[0]?.body[0] ?? 0;
    const state: SnakeState = { ...base, apples: [head + 1] };
    const next = play(state, { type: 'tick', turns: [] }, 0);
    expect(next.state.snakes[0]?.body).toHaveLength(4);
    expect(next.state.snakes[0]?.apples).toBe(1);
    expect(next.state.apples).toHaveLength(1);
    expect(next.state.apples[0]).not.toBe(head + 1);
    expect(next.events).toContainEqual({ type: 'apple.eaten', data: { snake: 0, score: 10 } });
    expect(viewOf(next.state, { kind: 'seat', seat: 0 }).tickMs).toBeLessThan(
      viewOf(state, { kind: 'seat', seat: 0 }).tickMs,
    );
  });

  it('crashes into walls and its own body; solo results count apples', () => {
    const base = start();
    const wall: SnakeState = {
      ...base,
      snakes: [
        {
          ...(base.snakes[0] ?? { dir: 'right', alive: true, apples: 0, bot: null, body: [] }),
          body: [cell(SIZE - 1, 5), cell(SIZE - 2, 5), cell(SIZE - 3, 5)],
          dir: 'right',
        },
      ],
    };
    const crashed = tick(wall);
    expect(crashed.over).toBe(true);
    expect(rules.status(crashed)).toMatchObject({
      phase: 'finished',
      result: { reasonKey: 'snake.result.crashed', stats: { won: false, score: 0 } },
    });
    // A loop: head at (5,5) moving down into its own body.
    const self: SnakeState = {
      ...base,
      snakes: [
        {
          body: [cell(5, 5), cell(6, 5), cell(6, 6), cell(5, 6), cell(4, 6)],
          dir: 'left',
          alive: true,
          apples: 21,
          bot: null,
        },
      ],
    };
    const bitten = tick(self, [{ snake: 0, dir: 'down' }]);
    expect(bitten.over).toBe(true);
    expect(rules.status(bitten)).toMatchObject({
      result: { reasonKey: 'snake.result.goal', stats: { won: true } },
    });
    expect(rules.validate(bitten, { type: 'tick', turns: [] }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.finished,
    });
  });

  it('decides two-snake games by survival, then score', () => {
    const base = start([null, null]);
    expect(base.shared).toBe(true);
    // Shared keyboard: seat 0 may steer snake 1.
    expect(rules.validate(base, { type: 'tick', turns: [{ snake: 1, dir: 'up' }] }, 0, ctx)).toEqual({
      ok: true,
    });
    const versus = start([null, 'medium']);
    expect(versus.shared).toBe(false);
    expect(rules.validate(versus, { type: 'tick', turns: [{ snake: 1, dir: 'up' }] }, 0, ctx)).toMatchObject({
      code: ERROR_CODES.notYours,
    });
    expect(rules.activeSeats(versus)).toEqual([0]);
    const headOn: SnakeState = {
      ...base,
      snakes: [
        { body: [cell(5, 5), cell(4, 5)], dir: 'right', alive: true, apples: 2, bot: null },
        { body: [cell(7, 5), cell(8, 5)], dir: 'left', alive: true, apples: 1, bot: null },
      ],
      apples: [cell(0, 0), cell(0, 1)],
    };
    const both = tick(headOn);
    expect(both.snakes.every((snake) => !snake.alive)).toBe(true);
    expect(rules.status(both)).toMatchObject({
      result: {
        reasonKey: 'snake.result.score',
        placements: [
          { seat: 0, rank: 1 },
          { seat: 1, rank: 2 },
        ],
      },
    });
    const one: SnakeState = {
      ...headOn,
      snakes: [
        { body: [cell(SIZE - 1, 2), cell(SIZE - 2, 2)], dir: 'right', alive: true, apples: 0, bot: null },
        { body: [cell(7, 9), cell(8, 9)], dir: 'left', alive: true, apples: 0, bot: null },
      ],
    };
    expect(rules.status(tick(one))).toMatchObject({
      result: {
        reasonKey: 'snake.result.survivor',
        placements: [
          { seat: 0, rank: 2 },
          { seat: 1, rank: 1 },
        ],
      },
    });
  });

  it('computer snakes play legally and better levels survive longer and eat more', () => {
    const outcome = (level: Difficulty, n: number) => {
      let state = start([null, level], n);
      // The human snake circles safely in the bottom-left corner forever.
      const loop = ['up', 'right', 'down', 'left'] as const;
      state = {
        ...state,
        snakes: [
          {
            body: [cell(1, 18), cell(1, 19), cell(0, 19), cell(0, 18)],
            dir: 'up',
            alive: true,
            apples: 0,
            bot: null,
          },
          state.snakes[1] ?? { body: [], dir: 'left', alive: true, apples: 0, bot: level },
        ],
      };
      let i = 0;
      while (!state.over && state.ticks < 400) {
        state = tick(state, [{ snake: 0, dir: loop[i % 4] ?? 'up' }]);
        i += 1;
      }
      return state.snakes[1]?.apples ?? 0;
    };
    let easy = 0;
    let strong = 0;
    for (const n of [1, 2, 3]) {
      easy += outcome('easy', n);
      strong += outcome('hard', n) + outcome('expert', n);
    }
    expect(strong / 2).toBeGreaterThan(easy);
  }, 60_000);

  it('round-trips through the serializer and passes conformance', () => {
    let state = start([null, 'medium'], 3);
    for (let i = 0; i < 10; i += 1) state = tick(state);
    const json = serializer.serialize(state);
    expect(serializer.deserialize(json, 1).snakes).toEqual(state.snakes);
    expect(() => serializer.deserialize({ ...(json as object), setup: { bots: ['easy'] } }, 1)).toThrow();
    expect(runConformance(definition, { playouts: 2, maxPlies: 2000 }).failures).toEqual([]);
    expect(Object.keys(fa).sort()).toEqual(Object.keys(en).sort());
  }, 120_000);
});
